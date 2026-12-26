"""Match translated Natural Earth labels to the existing Geoclick target IDs.

The city source is the Natural Earth 5.1.2 populated places GeoJSON. The
subdivision source is the Natural Earth admin-1 shapefile ZIP. Resolve names
and location independently before recording a match. The playable inventory
names the exact map inputs and their committed packages are left untouched.
"""

import argparse
from collections import defaultdict
import json
from math import floor
from pathlib import Path
import unicodedata

import shapefile


ROOT = Path(__file__).resolve().parents[2]
LANGUAGES = ("de", "it", "es", "fr", "pt", "pl")
LABEL_LANGUAGES = ("en", *LANGUAGES)
CITIES = "city"
IGNORED_TYPES = {"river", "country"}

# Keep official names that were corrected after the Natural Earth snapshot,
# even when an English or historical exonym still appears in the source.
CURRENT_NAMES = {
    "Astana", "Odesa", "Kyiv", "Dnipro", "Chornomorsk", "Kropyvnytskyi",
    "Khmelnytskyi", "Nowa Huta", "Ourense", "Sitges", "Ngerulmud",
}

# The Portuguese fields in Natural Earth sometimes follow European usage.
BRAZILIAN_CITY_NAMES = {
    "Bangkok": "Bangcoc",
    "Beijing": "Pequim",
    "Copenhagen": "Copenhague",
    "Lisbon": "Lisboa",
    "Moscow": "Moscou",
    "New York": "Nova York",
    "Tehran": "Teerã",
    "Warsaw": "Varsóvia",
}


def name_key(name):
    if not name:
        return ""
    letters = unicodedata.normalize("NFKD", name).casefold()
    return "".join(char for char in letters if char.isalnum())


def observed_names(row, field):
    keys = [field, *(f"{field}_{language}" for language in LABEL_LANGUAGES)]
    return {name_key(row.get(key)) for key in keys} - {""}


def target_key(target):
    x, y = (floor(number * 10000 + 0.5) for number in target["centroid"])
    return f"{target['type']}:{target['id']}:{x},{y}"


def languages_for(row, field):
    return [row.get(f"{field}_{locale}") or None for locale in LANGUAGES]


def city_rows(source):
    index = defaultdict(list)
    for feature in json.loads(source.read_text(encoding="utf-8"))["features"]:
        row = {key.lower(): value for key, value in feature["properties"].items()}
        names = languages_for(row, "name")
        if not any(names):
            continue
        x, y = feature["geometry"]["coordinates"]
        if row["name"] in BRAZILIAN_CITY_NAMES:
            names[LANGUAGES.index("pt")] = BRAZILIAN_CITY_NAMES[row["name"]]
        for alias in observed_names(row, "name"):
            index[alias].append((x, y, names))
    return index


def italian_city_rows():
    source = json.loads((ROOT / "data/places/italy.geojson").read_text(encoding="utf-8"))
    labels = json.loads((ROOT / "data/names/italian-town-labels.json").read_text(encoding="utf-8"))
    index = defaultdict(list)
    for feature in source["features"]:
        properties = feature["properties"]
        row = labels.get(properties["WIKIDATA"], {})
        explicit = row.get("names", {})
        names = tuple(explicit.get(language, row.get("multilingual")) for language in LANGUAGES)
        if any(names):
            x, y = feature["geometry"]["coordinates"]
            entry = x, y, names
            index[name_key(properties["NAME"])].append(entry)
    return index


def subdivision_rows(source):
    index = defaultdict(list)
    with shapefile.Reader(str(source)) as archive:
        for record in archive.iterShapeRecords():
            row = record.record.as_dict()
            if not getattr(record.shape, "bbox", None):
                continue
            names = languages_for(row, "name")
            if not any(names):
                continue
            for alias in observed_names(row, "name"):
                index[alias].append((*record.shape.bbox, names))
    return index


def name_match(target, cities, italian_cities, subdivisions):
    if target["name"] in CURRENT_NAMES:
        return [target["name"]] * len(LANGUAGES)
    key = name_key(target["name"])
    x, y = target["centroid"]
    if target["type"] == CITIES:
        authored = {
            names for px, py, names in italian_cities.get(key, [])
            if (px - x) ** 2 + (py - y) ** 2 <= 0.0001**2
        }
        candidates = [
            tuple(names)
            for px, py, names in cities.get(key, [])
            if (px - x) ** 2 + (py - y) ** 2 <= 0.02**2
        ]
    else:
        candidates = [
            tuple(names)
            for west, south, east, north, names in subdivisions.get(key, [])
            if west <= x <= east and south <= y <= north
        ]
    matches = set(candidates)
    primary = matches.pop() if len(matches) == 1 else None
    if target["type"] == CITIES and len(authored) == 1:
        labels = authored.pop()
        return [label or backup for label, backup in zip(labels, primary or (None,) * len(LANGUAGES))]
    return list(primary) if primary else None


def suppress_ambiguous_labels(maps, entries):
    def folded(label):
        return unicodedata.normalize("NFC", label).strip().casefold()

    suppressed = set()
    for targets in maps:
        for index, language in enumerate(LANGUAGES):
            authored = defaultdict(set)
            proposed = defaultdict(list)
            for target in targets:
                key = target_key(target)
                base_name = target.get("names", {}).get(language) or target["name"]
                authored[folded(base_name)].add(key)
                candidate = entries.get(key, [None] * len(LANGUAGES))[index]
                if not target.get("names", {}).get(language) and isinstance(candidate, str):
                    proposed[folded(candidate)].append(key)
            for label, keys in proposed.items():
                for key in keys:
                    if len(keys) > 1 or authored[label] - {key}:
                        suppressed.add((key, index))
    for key, index in suppressed:
        entries[key][index] = None
    return len(suppressed)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--places", type=Path, required=True)
    parser.add_argument("--subdivisions", type=Path, required=True)
    parser.add_argument("--out", type=Path, default=ROOT / "app/src/lib/geography/targetNames.json")
    args = parser.parse_args()
    cities = city_rows(args.places)
    italian_cities = italian_city_rows()
    subdivisions = subdivision_rows(args.subdivisions)
    directory = ROOT / "data/maps"
    inventory = json.loads((directory / "index.json").read_text(encoding="utf-8"))
    entries = {}
    counts = defaultdict(int)
    matched = defaultdict(int)
    map_targets = []
    for item in inventory:
        definition = json.loads((directory / item["id"] / "map.json").read_text(encoding="utf-8"))
        map_targets.append(definition["targets"])
        for target in definition["targets"]:
            kind = target["type"]
            if kind in IGNORED_TYPES:
                continue
            counts[kind] += 1
            names = name_match(target, cities, italian_cities, subdivisions)
            if names is not None:
                key = target_key(target)
                names = [True if name == target["name"] else name for name in names]
                if key in entries and entries[key] != names:
                    raise ValueError(f"Conflicting source labels for {key}")
                entries[key] = names
                matched[kind] += 1
    suppressed = suppress_ambiguous_labels(map_targets, entries)
    entries = {key: values for key, values in entries.items() if any(value is not None for value in values)}
    args.out.write_text(
        json.dumps(entries, ensure_ascii=False, indent="\t", sort_keys=True) + "\n",
        encoding="utf-8",
    )
    for kind, count in sorted(counts.items()):
        print(f"{kind}: {matched[kind]} of {count} target occurrences matched")
    print(f"{len(entries)} unique target-name entries; {suppressed} ambiguous labels suppressed")


if __name__ == "__main__":
    main()
