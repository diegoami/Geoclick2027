"""Verify current French regions and Polish voivodeships by INSEE/ISO codes."""

import argparse
from collections import defaultdict
from hashlib import sha256
import json
from pathlib import Path

from town_name_sources import ROOT, map_inventory, name_key, target_key
from wikidata_name_sources import snapshot_labels, wikidata_json


FRENCH_REGISTER = "https://geo.api.gouv.fr/regions?fields=nom,code"
QUERY_ENDPOINT = "https://query.wikidata.org/sparql"


def bindings(query):
    payload = wikidata_json(
        QUERY_ENDPOINT, {"query": query, "format": "json"}, "application/sparql-results+json"
    )
    return payload["results"]["bindings"]


def french_regions(register):
    query = """SELECT ?item ?code WHERE {
        ?item wdt:P2585 ?code.
        FILTER NOT EXISTS { ?item wdt:P576 [] }
    }"""
    items_by_code = defaultdict(set)
    for row in bindings(query):
        items_by_code[row["code"]["value"]].add(row["item"]["value"].rsplit("/", 1)[-1])
    verified = defaultdict(set)
    for row in json.loads(register.read_text(encoding="utf-8")):
        code = row["code"]
        candidates = items_by_code[code]
        if len(candidates) == 1:
            verified[name_key(row["nom"])].add((code, next(iter(candidates))))
    return verified


def polish_voivodeships():
    query = """SELECT ?item ?code ?label WHERE {
        ?item wdt:P300 ?code; rdfs:label ?label.
        FILTER(LANG(?label) = "pl")
        FILTER(REGEX(STR(?code), "^PL-[0-9]{2}$"))
        FILTER NOT EXISTS { ?item wdt:P576 [] }
    }"""
    verified = defaultdict(set)
    for row in bindings(query):
        label = row["label"]["value"].removeprefix("województwo ")
        verified[name_key(label)].add((row["code"]["value"], row["item"]["value"].rsplit("/", 1)[-1]))
    return verified


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--france-register", type=Path, required=True)
    args = parser.parse_args()
    matches = {}
    regions = {"france-regions": french_regions(args.france_register), "poland-regions": polish_voivodeships()}
    for definition in map_inventory():
        index = regions.get(definition["id"])
        if index is None:
            continue
        count = 0
        for target in definition["targets"]:
            candidates = index.get(name_key(target["name"]), set())
            if len(candidates) == 1:
                code, item = next(iter(candidates))
                matches[target_key(target)] = {"authority": definition["id"], "code": code, "item": item}
                count += 1
        print(f"{definition['id']}: {count}/{len(definition['targets'])} official region IDs matched")

    labels = snapshot_labels(record["item"] for record in matches.values())
    entries = {
        key: {**record, **labels[record["item"]]}
        for key, record in sorted(matches.items())
        if record["item"] in labels
    }
    sources = {
        "france": {"url": FRENCH_REGISTER, "sha256": sha256(args.france_register.read_bytes()).hexdigest(), "property": "P2585"},
        "poland": {"url": "https://www.wikidata.org/wiki/Property:P300", "identifier": "ISO 3166-2:PL"},
    }
    payload = {"sources": sources, "targets": entries}
    output = ROOT / "data/names/european-regional-labels.json"
    output.write_text(json.dumps(payload, ensure_ascii=False, indent="\t") + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
