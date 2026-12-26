"""Match playable German districts and Dutch municipalities to official IDs.

Read the Destatis district register and the CBS municipality register, then
retrieve CC0 labels via their Wikidata German district key (P440) and CBS
municipality code (P382). Ambiguous and unmatched records stay unresolved.
The XLSX sources and exact Wikidata entity revisions are recorded in the
frozen snapshot. Neither geometry nor target IDs are changed.
"""

import argparse
from collections import defaultdict
from hashlib import sha256
import json
from pathlib import Path
import re
from xml.etree import ElementTree
from zipfile import ZipFile

from town_name_sources import ROOT, map_inventory, name_key, target_key
from wikidata_name_sources import snapshot_labels, wikidata_json


REGISTERS = {
    "germany": {
        "mapPrefix": "germany-districts-",
        "country": "Germany",
        "url": "https://www.destatis.de/DE/Themen/Laender-Regionen/Regionales/Gemeindeverzeichnis/Administrativ/04-kreise.xlsx?__blob=publicationFile",
        "edition": "31.12.2024",
        "property": "P440",
        "width": 5,
    },
    "netherlands": {
        "mapPrefix": "netherlands-municipalities-",
        "country": "Netherlands",
        "url": "https://www.cbs.nl/-/media/cbs/onze-diensten/methoden/classificaties/overig/gemeenten-alfabetisch-2026.xlsx",
        "edition": "2026-01-01",
        "property": "P382",
        "width": 4,
    },
}
# Keep the register's administrative kind separate from its place-name text.
GERMAN_EXPANSIONS = {
    "Mühldorf a. Inn": "Mühldorf am Inn",
    "Pfaffenhofen a.d. Ilm": "Pfaffenhofen an der Ilm",
    "Neumarkt i.d. OPf.": "Neumarkt in der Oberpfalz",
    "Neustadt a.d. Waldnaab": "Neustadt an der Waldnaab",
    "Wunsiedel i. Fichtelgebirge": "Wunsiedel im Fichtelgebirge",
    "Neustadt a.d. Aisch-Bad Windsheim": "Neustadt an der Aisch-Bad Windsheim",
    "Dillingen a.d. Donau": "Dillingen an der Donau",
    "Weiden i.d. Opf": "Weiden in der Oberpfalz",
}
GERMAN_EXPANSIONS = {name_key(short): full for short, full in GERMAN_EXPANSIONS.items()}
GERMAN_CITY_KINDS = {"Kreisfreie Stadt", "Stadtkreis"}

DUTCH_ALIASES = {
    "'s-Gravenhage": ("Den Haag",),
    "Bergen (L.)": ("Bergen (Limburg)",),
    "Bergen (NH.)": ("Bergen (Noord-Holland)",),
}


def spreadsheet_rows(path):
    ns = {"s": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
    with ZipFile(path) as workbook:
        strings = [
            "".join(text.text or "" for text in row.findall(".//s:t", ns))
            for row in ElementTree.fromstring(workbook.read("xl/sharedStrings.xml"))
        ]
        worksheet = ElementTree.fromstring(workbook.read("xl/worksheets/sheet2.xml"))
    for row in worksheet.findall("s:sheetData/s:row", ns):
        cells = {}
        for cell in row.findall("s:c", ns):
            value = cell.find("s:v", ns)
            if value is not None:
                column = re.sub(r"[0-9]+$", "", cell.attrib["r"])
                cells[column] = strings[int(value.text)] if cell.attrib.get("t") == "s" else value.text
        yield cells


def german_register(path):
    rows = iter(spreadsheet_rows(path))
    title = next(rows).get("A", "")
    if REGISTERS["germany"]["edition"] not in title:
        raise ValueError(f"Unexpected Destatis edition: {title}")
    for row in rows:
        code = row.get("A", "")
        official = row.get("C", "")
        if not re.fullmatch(r"[0-9]{5}", code) or not official:
            continue
        base = official.split(",", 1)[0].strip()
        expanded = GERMAN_EXPANSIONS.get(name_key(base), base)
        kind = row.get("B", "")
        aliases = {official, base, expanded}
        if kind == "Landkreis":
            aliases.add(f"Landkreis {expanded}")
        yield code, official, aliases, kind


def dutch_register(path):
    rows = iter(spreadsheet_rows(path))
    headers = next(rows)
    if headers.get("A") != "Gemeentecode" or headers.get("C") != "Gemeentenaam":
        raise ValueError("Unexpected CBS municipality columns")
    for row in rows:
        official = row.get("C", "").strip()
        code = row.get("A", "")
        if not code.isdigit() or not official:
            continue
        plain = re.sub(r"\s+\([A-Z.]+\)$", "", official)
        yield code.zfill(4), official, {official, plain, *DUTCH_ALIASES.get(official, ())}, "municipality"


def wikidata_codes(property_id, width):
    query = f"""SELECT ?item ?code WHERE {{
        ?item wdt:{property_id} ?code.
        FILTER NOT EXISTS {{ ?item wdt:P576 [] }}
    }}"""
    payload = wikidata_json(
        "https://query.wikidata.org/sparql",
        {"query": query, "format": "json"},
        "application/sparql-results+json",
    )
    candidates = defaultdict(set)
    for row in payload["results"]["bindings"]:
        code = row["code"]["value"]
        if code.isdigit():
            candidates[code.zfill(width)].add(row["item"]["value"].rsplit("/", 1)[-1])
    return candidates


def match_register(targets, register, candidates):
    index = defaultdict(set)
    for code, official, variants, kind in register:
        for name in variants:
            index[name_key(name)].add((code, official, kind))

    matches = {}
    playable_names = {name_key(target["name"]) for target in targets}
    for target in targets:
        records = index.get(name_key(target["name"]), set())
        if len(records) == 2 and name_key(f"Landkreis {target['name']}") in playable_names:
            # The authored map contains the city and a separately named Landkreis.
            urban = {row for row in records if row[2] in GERMAN_CITY_KINDS}
            rural = {row for row in records if row[2] == "Landkreis"}
            if len(urban) == len(rural) == 1:
                records = urban
        if len(records) != 1:
            continue
        code, official, _ = next(iter(records))
        items = candidates.get(code, set())
        if len(items) == 1:
            matches[target_key(target)] = {
                "code": code,
                "officialName": official,
                "item": next(iter(items)),
            }
    return matches


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--german-register", type=Path, required=True)
    parser.add_argument("--dutch-register", type=Path, required=True)
    args = parser.parse_args()
    maps = list(map_inventory())
    registers = {
        "germany": (german_register, args.german_register),
        "netherlands": (dutch_register, args.dutch_register),
    }
    sources = {}
    matches = {}
    for country, (read, workbook) in registers.items():
        spec = REGISTERS[country]
        targets = [
            target for definition in maps
            if definition["country"] == spec["country"]
            and definition["id"].startswith(spec["mapPrefix"])
            for target in definition["targets"]
        ]
        candidates = wikidata_codes(spec["property"], spec["width"])
        selected = match_register(targets, read(workbook), candidates)
        for record in selected.values():
            record["authority"] = country
        matches.update(selected)
        sources[country] = {**spec, "sha256": sha256(workbook.read_bytes()).hexdigest()}
        print(f"{country}: {len(selected)}/{len(targets)} register IDs matched uniquely")

    labels = snapshot_labels(record["item"] for record in matches.values())
    entries = {
        key: {**record, **labels[record["item"]]}
        for key, record in sorted(matches.items())
        if record["item"] in labels
    }
    output = ROOT / "data/names/european-subdivision-labels.json"
    payload = {"sources": sources, "targets": entries}
    output.write_text(json.dumps(payload, ensure_ascii=False, indent="\t") + "\n", encoding="utf-8")
    print(f"Recorded labels and revisions for {len(entries)} playable subdivisions")


if __name__ == "__main__":
    main()
