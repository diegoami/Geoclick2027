"""Rebuild the four pinned boundary snapshots in data/boundaries."""

import argparse
import hashlib
import io
import json
import subprocess
from pathlib import Path
from zipfile import ZipFile


ROOT = Path(__file__).resolve().parents[2]
GEOBOUNDARIES = (
    "https://www.geoboundaries.org/data/snapshots/"
    "1c423398df24ddf6e730b116567d2181c9782778d0459c3f3b76ca2f9f12b6bc"
    "/gbOpen/{code}/ADM1/geoBoundaries-{code}-ADM1_simplified.geojson"
)
LIBYA = (
    "https://data.humdata.org/dataset/fd9fb749-5b68-4942-b5f9-115f20b5c00e/"
    "resource/4b835a0d-4b3c-4d02-99d6-1a0bf04e5bb4/download/lby_admin_boundaries.geojson.zip"
)
SOURCES = {
    "BIH": (
        "bosnia-and-herzegovina", "Bosnia and Herzegovina", GEOBOUNDARIES.format(code="BIH"),
        "0d8bab843c8d574f9b28f4ea43e21bf4f6c89d0750198c9e1798669a4e7eb59b",
        "Wikimedia Commons via geoBoundaries, 2013, public domain",
        {
            "Brčko District": ("Brčko District", "Округ Брчко"),
            "Republika Srpska": ("Republika Srpska", "Республіка Сербська"),
            "Federation of Bosnia and Herzegovina": (
                "Federation of Bosnia and Herzegovina", "Федерація Боснії і Герцеговини",
            ),
        },
    ),
    "LBY": (
        "libya", "Libya", LIBYA,
        "a2c496ab413c83dfc0c106fa141ef361ceabb538feae5b2342e62ac77391cc1e",
        "OCHA Common Operational Dataset, 2026-12-18, CC BY 3.0 IGO",
        {
            "East": ("East", "Схід"),
            "South": ("South", "Південь"),
            "West": ("West", "Захід"),
        },
    ),
    "SYR": (
        "syria", "Syria", GEOBOUNDARIES.format(code="SYR"),
        "2321153c89a596b15c7254b407f776e0ab6bf8a9ee379ee235a713a801f9744d",
        "UN Cartographic Section and OCHA via geoBoundaries, 2017, CC BY 3.0 IGO",
        {
            "Damascus": ("Damascus", "Дамаск"),
            "Aleppo": ("Aleppo", "Алеппо"),
            "Rural Damascus": ("Rif Dimashq", "Дамаська провінція"),
            "Homs": ("Homs", "Хомс"),
            "Hama": ("Hama", "Хама"),
            "Lattakia": ("Latakia", "Латакія"),
            "Idleb": ("Idlib", "Ідліб"),
            "Al-Hasakeh": ("Al-Hasakah", "Ель-Хасака"),
            "Deir-ez-Zor": ("Deir ez-Zor", "Дейр-ез-Зор"),
            "Tartous": ("Tartus", "Тартус"),
            "Ar-Raqqa": ("Raqqa", "Ер-Ракка"),
            "Dar'a": ("Daraa", "Дар’а"),
            "As-Sweida": ("As-Suwayda", "Ес-Сувейда"),
            "Quneitra": ("Quneitra", "Ель-Кунейтра"),
        },
    ),
    "TUN": (
        "tunisia", "Tunisia", GEOBOUNDARIES.format(code="TUN"),
        "4f84b7899b55d80d0f5a26c9458b1607dc21ac684fe9634297c4c8aa5351c3db",
        "OpenStreetMap contributors and Wambacher via geoBoundaries, 2017, ODbL 1.0",
        {
            "Tunis": ("Tunis", "Туніс"),
            "Ben Arous": ("Ben Arous", "Бен-Арус"),
            "El Kef": ("El Kef", "Ель-Кеф"),
            "Sousse": ("Sousse", "Сус"),
            "Sfax": ("Sfax", "Сфакс"),
            "Jendouba": ("Jendouba", "Джендуба"),
            "Kairouan": ("Kairouan", "Кайруан"),
            "Kasserine": ("Kasserine", "Кассерін"),
            "Mahdia": ("Mahdia", "Махдія"),
            "Manouba": ("Manouba", "Мануба"),
            "Sidi Bouzid": ("Sidi Bouzid", "Сіді-Бузід"),
            "Kébili": ("Kébili", "Кебілі"),
            "Béja": ("Béja", "Беджа"),
            "Tataouine": ("Tataouine", "Татауїн"),
            "Gabès": ("Gabès", "Габес"),
            "Bizerte": ("Bizerte", "Бізерта"),
            "Ariana": ("Ariana", "Аріана"),
            "Nabeul": ("Nabeul", "Набуль"),
            "Monastir": ("Monastir", "Монастір"),
            "Siliana": ("Siliana", "Сільяна"),
            "Zaghouan": ("Zaghouan", "Загуан"),
            "Gafsa": ("Gafsa", "Гафса"),
            "Médenine": ("Médenine", "Меденін"),
            "Tozeur": ("Tozeur", "Тозер"),
        },
    ),
}


def refresh(code, cache):
    slug, country, url, digest, attribution, labels = SOURCES[code]
    filename = code + (".zip" if code == "LBY" else ".geojson")
    raw = (
        (cache / filename).read_bytes() if cache else
        subprocess.check_output(["curl", "--fail", "--silent", "--show-error", "--location", url])
    )
    if hashlib.sha256(raw).hexdigest() != digest:
        raise ValueError(f"{country}: source checksum differs from the pinned snapshot")
    if code == "LBY":
        with ZipFile(io.BytesIO(raw)) as archive:
            data = json.loads(archive.read("lby_admin1.geojson"))
        name_field, code_field = "adm1_name", "adm1_pcode"
    else:
        data = json.loads(raw)
        name_field, code_field = "shapeName", "shapeISO"
    features = []
    used = set()
    for feature in data["features"]:
        properties = feature["properties"]
        original = properties[name_field]
        if original in used or original not in labels:
            raise ValueError(f"{country}: unexpected or repeated boundary {original}")
        used.add(original)
        name, ukrainian = labels[original]
        geometry = feature["geometry"]
        if geometry["type"] not in ("Polygon", "MultiPolygon"):
            raise ValueError(f"{country}: invalid boundary geometry for {original}")
        features.append({
            "type": "Feature",
            "properties": {
                "name": name,
                "admin": country,
                "shapeName": name,
                "originalName": original,
                "code": properties[code_field],
                "name_uk": ukrainian,
            },
            "geometry": geometry,
        })
    if used != labels.keys():
        raise ValueError(f"{country}: some expected boundaries are missing")
    result = {
        "type": "FeatureCollection",
        "source": {"url": url, "sha256": digest, "attribution": attribution},
        "features": features,
    }
    destination = ROOT / "data" / "boundaries" / (slug + "-regional.geojson")
    destination.write_text(
        json.dumps(result, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8"
    )
    print(f"{country}: {len(features)} boundaries")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path, help="directory with the pinned raw downloads")
    args = parser.parse_args()
    for country_code in SOURCES:
        refresh(country_code, args.cache)
