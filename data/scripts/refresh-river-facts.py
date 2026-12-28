"""Refresh the structured Wikidata input for the bundled river fact cards."""

from collections import defaultdict
from datetime import datetime, timezone
import json
from pathlib import Path
import re
import time
from urllib.error import URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[2]
LANGUAGES = ("en", "de", "it")
API = "https://www.wikidata.org/w/api.php"
ITEM_PROPERTIES = {"mouth": "P403", "headwaters": "P885", "namesake": "P138"}
LENGTH_UNITS = {"Q828224": 1, "Q11573": 0.001, "Q253276": 1.609344}


def entities(ids, props):
    ids = sorted(set(ids))
    for start in range(0, len(ids), 35):
        batch = ids[start:start + 35]
        query = urlencode({
            "action": "wbgetentities", "ids": "|".join(batch), "format": "json",
            "props": props, "languages": "|".join(LANGUAGES), "redirects": "yes",
            "maxlag": 5,
        })
        request = Request(API + "?" + query, headers={
            "User-Agent": "GeoclickRiverFacts/1.0 (https://github.com/opengameslab/Geoclick2027)"
        })
        for attempt in range(3):
            try:
                with urlopen(request, timeout=30) as response:
                    data = json.load(response)
                if "entities" not in data:
                    raise ValueError(f"Wikidata returned no entities for {batch[0]}")
                break
            except (URLError, ValueError):
                if attempt == 2:
                    raise
                time.sleep(2 ** attempt)
        rows = data["entities"]
        redirects = {row["from"]: row["to"] for row in data.get("redirects", [])}
        for item in batch:
            yield item, rows.get(redirects.get(item, item), {})


def best_claims(entity, prop):
    claims = [
        claim for claim in entity.get("claims", {}).get(prop, [])
        if claim["rank"] != "deprecated" and "datavalue" in claim["mainsnak"]
    ]
    preferred = [claim for claim in claims if claim["rank"] == "preferred"]
    if preferred:
        claims = preferred
    referenced = [claim for claim in claims if claim.get("references")]
    values = [claim["mainsnak"]["datavalue"]["value"] for claim in referenced or claims]
    return values


def matching_item(entity, prop):
    ids = {value["id"] for value in best_claims(entity, prop) if "id" in value}
    return next(iter(ids)) if len(ids) == 1 else None


def length_km(entity):
    lengths = []
    for value in best_claims(entity, "P2043"):
        unit = LENGTH_UNITS.get(value["unit"].rsplit("/", 1)[-1])
        if unit is not None:
            lengths.append(float(value["amount"]) * unit)
    if not lengths or min(lengths) < 1 or max(lengths) > min(lengths) * 1.05:
        return None
    return round(sum(set(lengths)) / len(set(lengths)))


def clean_label(entity):
    labels = entity.get("labels", {})
    return {
        language: labels[language]["value"]
        for language in LANGUAGES
        if language in labels and not re.fullmatch(r"Q\d+", labels[language]["value"])
    }


# A related place that is only a generic term says nothing a player could
# find on a map ("It rises near confluence.", #379). Its fact is left out and
# the card falls back to the map's own context.
GENERIC_LABELS = ("confluence",)
GENERIC_LABEL_PREFIXES = ("source of",)


def generic_label(labels):
    label = labels.get("en", "").strip().casefold()
    return label in GENERIC_LABELS or label.startswith(GENERIC_LABEL_PREFIXES)


def main():
    assets = ROOT / "app/static/rivers"
    source_items = defaultdict(set)
    for file in sorted(assets.glob("*.json")):
        data = json.loads(file.read_text(encoding="utf-8"))
        for feature in data["rivers"]["features"]:
            properties = feature["properties"]
            if "item" in properties:
                source_items[properties["item"]].add(properties["name"])
    result = {}
    labels_for = set()
    for item, entity in entities(source_items, "claims"):
        row = {}
        for label, prop in ITEM_PROPERTIES.items():
            value = matching_item(entity, prop)
            if value and value != item:
                row[label] = value
                labels_for.add(value)
        length = length_km(entity)
        if length is not None:
            row["lengthKm"] = length
        if row:
            result[item] = row
    labels = {item: clean_label(entity) for item, entity in entities(labels_for, "labels")}
    for item, row in result.items():
        for label in ITEM_PROPERTIES.keys() & row.keys():
            related_item = row[label]
            translated = labels.get(related_item, {})
            if "en" not in translated or generic_label(translated):
                del row[label]
            else:
                row[label] = {"item": related_item, **translated}
    output = ROOT / "data/rivers"
    output.mkdir(exist_ok=True)
    (output / "wikidata-facts.json").write_text(json.dumps({
        "retrieved": datetime.now(timezone.utc).date().isoformat(),
        "items": {item: row for item, row in sorted(result.items()) if row},
    }, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")
    print(f"Recorded structured facts on {sum(bool(v) for v in result.values())} of {len(source_items)} river items")


if __name__ == "__main__":
    main()
