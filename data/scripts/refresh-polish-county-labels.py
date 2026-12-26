"""Match Polish county names to current TERC identifiers published by Wikidata.

The match requires the authored Polish name and the TERC prefix of the
voivodeship qualifier for ambiguous names. Unique current labels and their
published aliases can also resolve a county with an older source name. City-counties can use the
TERC county identifier or the corresponding city municipality identifier.
"""

import json
from collections import defaultdict
import re

from town_name_sources import ROOT, map_inventory, name_key, target_key
from wikidata_name_sources import snapshot_labels, wikidata_json


REGIONS = {
    name_key(name): code for name, code in {
        "dolnośląskie": "02", "kujawsko-pomorskie": "04", "lubelskie": "06",
        "lubuskie": "08", "łódzkie": "10", "małopolskie": "12", "mazowieckie": "14",
        "opolskie": "16", "podkarpackie": "18", "podlaskie": "20", "pomorskie": "22",
        "śląskie": "24", "świętokrzyskie": "26", "warmińsko-mazurskie": "28",
        "wielkopolskie": "30", "zachodniopomorskie": "32",
    }.items()
}
MAP_REGIONS = {
    "poland-counties-north": {"04", "22", "28", "32"},
    "poland-counties-west": {"02", "08", "30"},
    "poland-counties-east": {"10", "14", "20"},
    "poland-counties-southeast": {"06", "18", "26"},
    "poland-counties-south": {"12", "16", "24"},
}
TERC = r"^[0-9]{4}$|^[0-9]{2}(6[1-9]|[7-9][0-9])011$"


def split_qualifier(name):
    qualified = re.fullmatch(r"(.+) \(([^)]+)\)", name)
    if qualified:
        suffix = qualified.group(2).casefold().removeprefix("województwo ")
        return qualified.group(1), REGIONS.get(name_key(suffix))
    return name, None


def county_candidates():
    query = f"""SELECT ?item ?code ?label ?kind WHERE {{
        ?item wdt:P1653 ?code.
        {{ ?item rdfs:label ?label. BIND("label" AS ?kind) }}
        UNION {{ ?item skos:altLabel ?label. BIND("alias" AS ?kind) }}
        FILTER(LANG(?label) IN ("pl", "mul"))
        FILTER(REGEX(STR(?code), "{TERC}"))
        FILTER NOT EXISTS {{ ?item wdt:P576 [] }}
    }}"""
    payload = wikidata_json(
        "https://query.wikidata.org/sparql",
        {"query": query, "format": "json"},
        "application/sparql-results+json",
    )
    candidates = {"label": defaultdict(set), "alias": defaultdict(set)}
    for row in payload["results"]["bindings"]:
        code = row["code"]["value"]
        full_label = row["label"]["value"]
        label, region = split_qualifier(full_label)
        if label != full_label and region != code[:2]:
            continue
        item = row["item"]["value"].rsplit("/", 1)[-1]
        candidates[row["kind"]["value"]][name_key(label)].add((code[:4], item))
    return candidates


def current_county(target, regions, candidates):
    label, region = split_qualifier(target["name"])
    if label != target["name"] and region is None:
        return None
    for kind in ("label", "alias"):
        matches = candidates[kind].get(name_key(label), set())
        if region:
            matches = {(code, item) for code, item in matches if code[:2] == region}
        elif len(matches) > 1:
            matches = {(code, item) for code, item in matches if code[:2] in regions}
        if len(matches) == 1:
            code, item = next(iter(matches))
            return code, item, kind
        if matches:
            return None
    return None


def main():
    candidates = county_candidates()
    matches = {}
    count = 0
    for definition in map_inventory():
        regions = MAP_REGIONS.get(definition["id"])
        if definition["country"] != "Poland" or not regions:
            continue
        for target in definition["targets"]:
            count += 1
            match = current_county(target, regions, candidates)
            if match:
                code, item, kind = match
                matches[target_key(target)] = {
                    "authority": "poland",
                    "code": code,
                    "item": item,
                    "matchedBy": kind,
                }

    labels = snapshot_labels(record["item"] for record in matches.values())
    entries = {
        key: {**record, **labels[record["item"]]}
        for key, record in sorted(matches.items())
        if record["item"] in labels
    }
    payload = {
        "source": "https://www.wikidata.org/wiki/Property:P1653",
        "targets": entries,
    }
    output = ROOT / "data/names/polish-county-labels.json"
    output.write_text(json.dumps(payload, ensure_ascii=False, indent="\t") + "\n", encoding="utf-8")
    print(f"Recorded labels and revisions for {len(entries)}/{count} Polish counties")


if __name__ == "__main__":
    main()
