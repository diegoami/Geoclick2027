"""Refresh compact Wikidata label evidence for exact playable town matches."""

import json

from town_name_sources import EUROPEAN_SOURCES, ROOT, map_inventory, matching_town_id, town_identity_index
from wikidata_name_sources import snapshot_labels


def main():
    source_towns = town_identity_index(EUROPEAN_SOURCES)
    item_ids = {
        item
        for definition in map_inventory()
        for target in definition["targets"]
        if target["type"] == "city"
        for item in [matching_town_id(target, source_towns)]
        if item is not None
    }
    snapshot = snapshot_labels(item_ids)
    output = ROOT / "data/names/european-town-labels.json"
    output.write_text(json.dumps(snapshot, ensure_ascii=False, indent="\t") + "\n", encoding="utf-8")
    print(f"Recorded labels and revisions for {len(snapshot)} matched European towns")


if __name__ == "__main__":
    main()
