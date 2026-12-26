"""Extract localized river names for the existing playable manifest.

Pass the Natural Earth ZIP directory used by build-river-maps.py. River
packages and geometries are independent of this display label table.
"""

import argparse
from collections import defaultdict
import json
from pathlib import Path
import re
import unicodedata

import shapefile


ROOT = Path(__file__).resolve().parents[2]
SOURCES = (
    "ne_10m_rivers_lake_centerlines",
    "ne_10m_rivers_europe",
    "ne_10m_rivers_north_america",
    "ne_10m_rivers_australia",
)
LANGUAGES = ("de", "it", "es", "fr", "pt", "pl")
LABEL_FIXUPS = {
    "yellow": {"es": "Río Amarillo", "fr": "Fleuve Jaune", "pt": "Rio Amarelo"},
    "irtysh": {"pt": "Irtysh"},
}


def slug(name):
    ascii_name = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", ascii_name.lower()).strip("-")


def source_rows(source, playable):
    for dataset_rank, dataset in enumerate(SOURCES):
        with shapefile.Reader(str(source / (dataset + ".zip"))) as archive:
            for record in archive.iterRecords():
                row = record.as_dict()
                name = row["name_en"] or row["name"]
                if row["featurecla"] != "River" or not name:
                    continue
                target_id = slug(name)
                item = row["wikidataid"]
                if target_id == "hvita":
                    target_id = {"Q410410": "hvita-south", "Q1303762": "hvita-west"}.get(
                        item, target_id
                    )
                if target_id in playable:
                    yield target_id, item, (
                        dataset_rank, row["name"] != name, row["scalerank"]
                    ), row


def build_table(source, playable):
    candidates = defaultdict(list)
    for target_id, item, rank, row in source_rows(source, playable):
        candidates[target_id, item or ""].append((rank, row))
    table = defaultdict(dict)
    for (target_id, item), rows in sorted(candidates.items()):
        best = min(rank for rank, _ in rows)
        names = {}
        for language in LANGUAGES:
            labels = {
                row["name_" + language].strip()
                for rank, row in rows
                if rank == best and row["name_" + language]
            }
            if len(labels) == 1:
                names[language] = labels.pop()
        if names:
            names.update(LABEL_FIXUPS.get(target_id, {}))
            # Do not let a generic source label erase the authored distinction.
            if target_id == "hvita-south":
                names = {lang: f"{name} (Gullfoss)" for lang, name in names.items()}
            if target_id == "hvita-west":
                names = {lang: f"{name} (Borgarfjörður)" for lang, name in names.items()}
            table[target_id][item] = names
    return table


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, required=True)
    parser.add_argument(
        "--out", type=Path, default=ROOT / "app/src/lib/geography/riverNames.json"
    )
    args = parser.parse_args()
    manifest = json.loads((ROOT / "app/src/lib/riverMaps.json").read_text(encoding="utf-8"))
    playable = {target_id for targets in manifest.values() for target_id in targets}
    table = build_table(args.source, playable)
    args.out.write_text(json.dumps(table, ensure_ascii=False, indent="\t") + "\n", encoding="utf-8")
    print(f"{len(table)} playable river IDs have sourced localized labels ({len(playable)} unique IDs)")


if __name__ == "__main__":
    main()
