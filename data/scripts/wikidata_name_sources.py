"""Freeze explicit and multilingual CC0 labels with their Wikidata revisions."""

import json
import re
from urllib.parse import urlencode
from urllib.request import Request, urlopen


LANGUAGES = ("de", "it", "es", "fr", "pt", "pl")
API = "https://www.wikidata.org/w/api.php"
USER_AGENT = "Geoclick/1.15 (https://github.com/diegoami/Geoclick2027)"
ITEM_ID = re.compile(r"Q[1-9][0-9]*")


def wikidata_json(endpoint, arguments, mime="application/json"):
    request = Request(
        endpoint + "?" + urlencode(arguments),
        headers={"User-Agent": USER_AGENT, "Accept": mime},
    )
    with urlopen(request, timeout=60) as response:
        return json.load(response)


def snapshot_labels(item_ids):
    item_ids = sorted(set(item_ids))
    if any(not ITEM_ID.fullmatch(item_id) for item_id in item_ids):
        raise ValueError("Invalid Wikidata ID in the source snapshot")
    snapshot = {}
    for start in range(0, len(item_ids), 40):
        ids = item_ids[start : start + 40]
        payload = wikidata_json(API, {
            "action": "wbgetentities", "ids": "|".join(ids),
            "props": "labels|info", "languages": "|".join((*LANGUAGES, "pt-br", "mul")),
            "format": "json", "maxlag": 5, "redirects": "yes",
        })
        redirects = {record["from"]: record["to"] for record in payload.get("redirects", [])}
        for item_id in ids:
            entity = payload["entities"].get(redirects.get(item_id, item_id), {})
            if "lastrevid" not in entity:
                continue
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
            if entity["id"] != item_id:
                captured["redirect"] = entity["id"]
            snapshot[item_id] = captured
    return snapshot
