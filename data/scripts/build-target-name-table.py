"""Match translated Natural Earth labels to the existing Geoclick target IDs.

The city source is the Natural Earth 5.1.2 populated places GeoJSON. The
subdivision source is the Natural Earth admin-1 shapefile ZIP. Resolve names
and location independently before recording a match. The playable inventory
names the exact map inputs and their committed packages are left untouched.
"""

import argparse
from collections import defaultdict
import json
import re
from pathlib import Path
import unicodedata

import shapefile

from town_name_sources import EUROPEAN_SOURCES, ROOT, map_inventory, matching_town_id, name_key, target_key, town_identity_index
from wikidata_name_sources import LANGUAGES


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


def observed_names(row, field):
    keys = [field, *(f"{field}_{language}" for language in LABEL_LANGUAGES)]
    return {name_key(row.get(key)) for key in keys} - {""}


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


def town_labels():
    labels = {}
    for name in ("italian-town-labels", "european-town-labels"):
        labels.update(json.loads((ROOT / "data/names" / (name + ".json")).read_text(encoding="utf-8")))
    return labels


def snapshot_names(row):
    explicit = row.get("names", {})
    return tuple(explicit.get(language, row.get("multilingual")) for language in LANGUAGES)


DISTRICT_PREFIXES = ("Landkreis ", "Circondario di ", "Distrito de ",
                     "Arrondissement de ", "Distrito de ", "Powiat ")


def registered_subdivision_names(target, row):
    names = snapshot_names(row)
    official = target["name"]
    authority = row.get("authority")
    if authority == "germany" and official.startswith("Landkreis "):
        base = official.removeprefix("Landkreis ")
        return tuple(
            prefix + label if label and name_key(label) == name_key(base) else label
            for prefix, label in zip(DISTRICT_PREFIXES, names)
        )
    if authority == "netherlands":
        qualifier = re.fullmatch(r"(.+)( \([^)]+\))", official)
        if qualifier:
            base, suffix = qualifier.groups()
            return tuple(
                label + suffix if label and name_key(label) == name_key(base) else label
                for label in names
            )
    if authority == "poland-regions":
        return tuple(
            official if language == "pl" and label
            and name_key(label.casefold().removeprefix("województwo ")) == name_key(official)
            else label
            for language, label in zip(LANGUAGES, names)
        )
    if authority == "poland":
        qualifier = re.fullmatch(r"(.+)( \([^)]+\))", official)
        qualified_names = []
        for language, label in zip(LANGUAGES, names):
            if label and language == "pl" and label.casefold().startswith("powiat "):
                # The authored county views omit the class name from their labels.
                label = label[len("powiat "):]
            if label and qualifier and not re.search(r"\([^)]+\)$", label):
                label += qualifier.group(2)
            qualified_names.append(label)
        return tuple(qualified_names)
    return names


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


def name_match(target, cities, town_ids, labels, subdivisions, registered_subdivisions):
    if target["name"] in CURRENT_NAMES:
        return [target["name"]] * len(LANGUAGES)
    key = name_key(target["name"])
    x, y = target["centroid"]
    if target["type"] == CITIES:
        authored = snapshot_names(labels.get(matching_town_id(target, town_ids), {}))
        candidates = [
            tuple(names)
            for px, py, names in cities.get(key, [])
            if (px - x) ** 2 + (py - y) ** 2 <= 0.02**2
        ]
    else:
        authored = registered_subdivision_names(target, registered_subdivisions.get(target_key(target), {}))
        candidates = [
            tuple(names)
            for west, south, east, north, names in subdivisions.get(key, [])
            if west <= x <= east and south <= y <= north
        ]
    matches = set(candidates)
    primary = matches.pop() if len(matches) == 1 else None
    if any(authored):
        return [label or backup for label, backup in zip(authored, primary or (None,) * len(LANGUAGES))]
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
    town_ids = town_identity_index((*EUROPEAN_SOURCES, "italy"))
    labels = town_labels()
    subdivisions = subdivision_rows(args.subdivisions)
    registered_subdivisions = {}
    for name in ("european-subdivision-labels", "polish-county-labels", "european-regional-labels"):
        path = ROOT / "data/names" / (name + ".json")
        registered_subdivisions.update(json.loads(path.read_text(encoding="utf-8"))["targets"])
    entries = {}
    counts = defaultdict(int)
    matched = defaultdict(int)
    map_targets = []
    for definition in map_inventory():
        map_targets.append(definition["targets"])
        for target in definition["targets"]:
            kind = target["type"]
            if kind in IGNORED_TYPES:
                continue
            counts[kind] += 1
            names = name_match(target, cities, town_ids, labels, subdivisions, registered_subdivisions)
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
