"""Refresh CC0 language labels for municipalities in the authored Italy source."""

import json
from town_name_sources import ROOT
from wikidata_name_sources import snapshot_labels


def main():
    source = json.loads((ROOT / "data/places/italy.geojson").read_text(encoding="utf-8"))
    item_ids = sorted({feature["properties"]["WIKIDATA"] for feature in source["features"]})
    snapshot = snapshot_labels(item_ids)
    output = ROOT / "data/names/italian-town-labels.json"
    output.write_text(json.dumps(snapshot, ensure_ascii=False, indent="\t") + "\n", encoding="utf-8")
    print(f"Recorded labels and revisions for {len(snapshot)} Wikidata municipalities")


if __name__ == "__main__":
    main()
