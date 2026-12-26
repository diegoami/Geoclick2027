"""Refresh CC0 language labels for municipalities in the authored Italy source."""

import json
from pathlib import Path
import re
from urllib.parse import urlencode
from urllib.request import Request, urlopen


ROOT = Path(__file__).resolve().parents[2]
LANGUAGES = ("de", "it", "es", "fr", "pt", "pl")
API = "https://www.wikidata.org/w/api.php"
USER_AGENT = "Geoclick/1.15 (https://github.com/diegoami/Geoclick2027)"


def main():
    source = json.loads((ROOT / "data/places/italy.geojson").read_text(encoding="utf-8"))
    item_ids = sorted({feature["properties"]["WIKIDATA"] for feature in source["features"]})
    if any(not re.fullmatch(r"Q[1-9][0-9]*", item_id) for item_id in item_ids):
        raise ValueError("Invalid Wikidata ID in the authored Italy source")

    snapshot = {}
    for start in range(0, len(item_ids), 40):
        ids = item_ids[start : start + 40]
        query = urlencode({
            "action": "wbgetentities", "ids": "|".join(ids),
            "props": "labels|info", "languages": "|".join((*LANGUAGES, "pt-br", "mul")),
            "format": "json", "maxlag": 5,
        })
        request = Request(API + "?" + query, headers={"User-Agent": USER_AGENT})
        with urlopen(request, timeout=30) as response:
            entities = json.load(response)["entities"]
        for item_id in ids:
            entity = entities[item_id]
            labels = entity.get("labels", {})
            names = {
                language: labels[language]["value"]
                for language in LANGUAGES
                if language in labels
            }
            if "pt-br" in labels:
                names["pt"] = labels["pt-br"]["value"]
            captured = {"revision": entity["lastrevid"], "names": names}
            if "mul" in labels:
                captured["multilingual"] = labels["mul"]["value"]
            snapshot[item_id] = captured

    output = ROOT / "data/names/italian-town-labels.json"
    output.write_text(json.dumps(snapshot, ensure_ascii=False, indent="\t") + "\n", encoding="utf-8")
    print(f"Recorded labels and revisions for {len(snapshot)} Wikidata municipalities")


if __name__ == "__main__":
    main()
