"""Join verified town identifiers to the playable catalogue's existing points."""

from collections import defaultdict
import json
from math import floor
from pathlib import Path
import unicodedata


ROOT = Path(__file__).resolve().parents[2]
EUROPEAN_SOURCES = (
    "denmark", "estonia", "germany", "hungary", "latvia", "lithuania",
    "slovakia", "slovenia",
)
TOWN_MATCH_RADIUS = 0.0001  # Roughly 11 metres at the equator.


def name_key(name):
    if not name:
        return ""
    letters = unicodedata.normalize("NFKD", name).casefold()
    return "".join(char for char in letters if char.isalnum())


def target_key(target):
    x, y = (floor(number * 10000 + 0.5) for number in target["centroid"])
    return f"{target['type']}:{target['id']}:{x},{y}"


def map_inventory():
    directory = ROOT / "data/maps"
    inventory = json.loads((directory / "index.json").read_text(encoding="utf-8"))
    for item in inventory:
        yield json.loads((directory / item["id"] / "map.json").read_text(encoding="utf-8"))


def town_identity_index(countries):
    index = defaultdict(list)
    for country in countries:
        path = ROOT / "data/places" / (country + ".geojson")
        source = json.loads(path.read_text(encoding="utf-8"))
        for feature in source["features"]:
            properties = feature["properties"]
            item = properties.get("WIKIDATA") or properties.get("wikidata")
            if item:
                x, y = feature["geometry"]["coordinates"]
                index[name_key(properties["NAME"])].append((x, y, item.rsplit("/", 1)[-1]))
    return index


def matching_town_id(target, index):
    x, y = target["centroid"]
    matches = {
        item for px, py, item in index.get(name_key(target["name"]), [])
        if (px - x) ** 2 + (py - y) ** 2 <= TOWN_MATCH_RADIUS**2
    }
    return matches.pop() if len(matches) == 1 else None
