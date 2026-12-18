"""Build the bundled Rivers quiz data from Natural Earth zip archives.

Run with Python, pyshp and Shapely 2. See MAPS.md for sources and commands.
Without --write this audits the catalogue and prints the candidate sets.
"""

import argparse
from collections import defaultdict
import json
from math import asin, cos, radians, sin, sqrt
from pathlib import Path
import re
import unicodedata

import shapefile
from shapely import make_valid
from shapely.affinity import scale
from shapely.geometry import MultiLineString, Point, box, mapping, shape
from shapely.ops import linemerge, unary_union
from shapely.strtree import STRtree


ROOT = Path(__file__).resolve().parents[2]
CONTINENTS = {
    "Africa": (-19, -36, 53, 38),
    "Asia": (26, -11, 180, 78),
    "Europe": (-25, 34, 60, 72),
    "North America": (-169, 5, -50, 77),
    "Oceania": (110, -48, 180, 0),
    "South America": (-85, -56, -32, 14),
}
COUNTRY_BOUNDS = {
    "Australia": (110, -45, 154, -9),
    "Chile": (-77, -56, -65, -17),
    "China": (73, 17, 136, 55),
    "France": (-6, 41, 10, 52),
    "Great Britain": (-8, 49, 3, 60),
    "Norway": (3, 57, 32, 72),
    "Portugal": (-10, 36, -6, 43),
    "Russia": (19, 41, 180, 79),
    "Spain": (-10, 35, 5, 44),
    "USA": (-126, 23, -66, 50),
}
COUNTRY_ALIASES = {
    "Congo-Kinshasa": "Democratic Republic of the Congo",
    "Czechia": "Czech Republic",
    "Great Britain": "United Kingdom",
    "USA": "United States of America",
}
RIVER_SOURCES = (
    "ne_10m_rivers_lake_centerlines",
    "ne_10m_rivers_europe",
    "ne_10m_rivers_north_america",
    "ne_10m_rivers_australia",
)
MIN_RIVERS = 8
MAX_RIVERS = 14
# Published sets are curated from the audit. An empty geography is not offered.
CURATED = {
    "africa":
        "nile blue-nile congo kasai niger zambezi ubangi orange benue senegal okavango limpopo chari".split(),
    "angola":
        "kasai zambezi okavango kwango cuanza cuando cunene lungwebungu kwilu lucala cuito".split(),
    "argentina":
        "parana-river negro neuquen colorado santa-cruz salado uruguay desaguadero chubut bermejo dulce limay".split(),
    "asia":
        "lena yangtze irrawaddy ob mekong brahmaputra irtysh yellow amur ganges indus euphrates yenisey salween".split(),
    "australia":
        "murray darling lachlan macquarie mackenzie swan mitchell burdekin derwent daly blackwood murrumbidgee-river snowy-river goulburn-river".split(),
    "bolivia":
        "guapore mamore grande madeira pilcomayo-river madre-de-dios beni yapacani bermejo san-martin".split(),
    "brazil":
        "amazon parana-river madeira negro guapore araguaia tocantins sao-francisco tapajos xingu japura purus uruguay branco".split(),
    "bulgaria":
        "danube maritsa struma kamchiya tundzha yantra ogosta nestos timok arda iskar".split(),
    "canada":
        "mackenzie peace slave yukon columbia north-saskatchewan la-grande fraser athabasca stikine thelon liard albany saint-john".split(),
    "china":
        "yangtze mekong brahmaputra yellow amur salween xi songhua tarim dadu gan huai".split(),
    "colombia":
        "amazon negro orinoco magdalena japura meta putumayo atrato mira cauca".split(),
    "croatia":
        "danube mur sava drava kupa neretva ljubljanica una".split(),
    "czechia":
        "oder elbe morava vltava svitava uhlava ohre sazava thaya lusatian-neisse svratka".split(),
    "democratic-republic-of-the-congo":
        "congo lualaba uele kasai ubangi kibali tshuapa kwango semliki lomami ituri aruwimi sankuru".split(),
    "ethiopia":
        "blue-nile omo tekeze genale shebelle akobo sobat awash".split(),
    "europe":
        "danube volga dnieper rhine oder seine vistula ebro loire elbe dniester don douro po".split(),
    "finland":
        "kemijoki vuoksa kokemaenjoki tornelven lutto muonio oulujoki kyronjoki siikajoki iijoki kymi kitinen ounasjoki".split(),
    "france":
        "seine rhine loire rhone garonne moselle meuse doubs dordogne marne vienne tarn durance saone".split(),
    "germany":
        "danube rhine oder elbe weser moselle main ems inn saale neckar isar spree ruhr".split(),
    "greece":
        "maritsa haliacmon struma pineios nestos achelous vjose loudias arda".split(),
    "hungary":
        "danube tisza mur mures raba zagyva zala hornad koros latorica ipoly sajo".split(),
    "iceland":
        "jorsa skjalfandafljot jokulsa-a-dal hvita-south hvita-west jokulsa-i-fljotsdal blanda herasvotn kaldakvisl".split(),
    "india":
        "brahmaputra ganges indus godavari narmada yamuna krishna chenab sutlej mahanadi tapti ghaghara chambal kaveri".split(),
    "indonesia":
        "kapuas barito digul kayan batang-indragiri mamberamo mahakam baliem masi pembuang".split(),
    "iran":
        "shatt-al-arab atrek karkheh aras talkheh hari qezel-uzan sefid-rud zarrineh".split(),
    "italy":
        "po tiber adige ticino dora-baltea ofanto arno piave tanaro reno volturno oglio simeto adda".split(),
    "kazakhstan":
        "irtysh ural syr-dar tobol ishim ili ilek or".split(),
    "lithuania":
        "neris neman musa venta dysna sventoji merkys nemunelis".split(),
    "mexico":
        "grande usumacinta colorado grande-de-santiago panuco balsas conchos grijalva papaloapan lerma yaqui fuerte coatzacoalcos".split(),
    "nigeria":
        "niger benue sokoto kaduna mariga gongola bunga yobe hadejia ogun".split(),
    "north-america":
        "mississippi missouri mackenzie yukon ohio arkansas north-saskatchewan snake grande fraser athabasca liard brazos saint-john".split(),
    "norway":
        "glomma vorma klaralven paatsjoki altaelva begna barduelva numedalslagen namsen otta hallingdalselva rena".split(),
    "oceania":
        "murray darling barwon lachlan macquarie digul purari sepik ramu murrumbidgee-river".split(),
    "peru":
        "ucayali amazon maranon madre-de-dios purus putumayo napo huallaga tumbes jurua javary santa tambo".split(),
    "poland":
        "oder vistula warta western-bug narew notec san wieprz dunajec pilica lusatian-neisse bobr".split(),
    "portugal":
        "tagus douro guadiana minho sorraia mondego zezere sado".split(),
    "romania":
        "danube tisza prut mures olt ialomita siret timis moldova trotus arges jiu buzau bistrita".split(),
    "russia":
        "lena ob irtysh angara amur volga yenisey aldan kolyma pechora northern-dvina ural tobol vilyuy".split(),
    "serbia":
        "danube tisza great-morava sava drina timok timis lim west-morava nisava".split(),
    "slovakia":
        "danube morava vah hornad dunajec hron latorica ipoly sajo".split(),
    "south-africa":
        "orange vaal limpopo caledon tugela gamka marico gourits molopo great-kei olifants pongola gamtoos".split(),
    "south-america":
        "amazon parana-river negro orinoco madeira araguaia tocantins sao-francisco magdalena maranon tapajos xingu colorado uruguay".split(),
    "spain":
        "ebro tagus douro guadiana guadalquivir esla minho segre segura jucar-xuquer sil turia genil".split(),
    "sweden":
        "dalalven gota-alv skellefte tornelven angerman lule-lv muonio indalsalven kalix vindel pite ljusnan ljungan ume-alv".split(),
    "switzerland":
        "rhine rhone inn doubs ticino aare reuss limmat adda".split(),
    "tanzania":
        "kagera ruvuma rufiji pangani luwegu great-ruaha ugalla malagarasi wami igombe rungwa".split(),
    "thailand":
        "mekong salween ping yom chao-phraya mae-klong chi mun".split(),
    "turkey":
        "euphrates tigris kzlrmak maritsa buyuk-menderes aras sakarya kura murat ceyhan coruh seyhan gediz yesilrmak".split(),
    "ukraine":
        "danube dnieper dniester tisza donets desna prypiat prut southern-bug western-bug seym horyn teteriv styr".split(),
    "united-kingdom":
        "thames severn trent great-ouse swale tweed tay wye".split(),
    "united-states":
        "mississippi missouri ohio columbia arkansas snake grande colorado tennessee sacramento klamath brazos hudson potomac".split(),
    "venezuela":
        "orinoco negro meta apure caroni cuyuni ventuari guarico cojedes".split(),
}


def slug(name):
    ascii_name = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", ascii_name.lower()).strip("-")


def records(directory, filename):
    with shapefile.Reader(str(directory / (filename + ".zip"))) as source:
        for record in source.iterShapeRecords():
            if record.shape.shapeType != shapefile.NULL:
                yield record.record.as_dict(), shape(record.shape.__geo_interface__)


def parts(geometry, kind):
    if geometry.is_empty:
        return
    if geometry.geom_type == kind:
        yield geometry
    elif hasattr(geometry, "geoms"):
        for member in geometry.geoms:
            yield from parts(member, kind)


def catalogue():
    text = (ROOT / "app/src/lib/mapCatalog.ts").read_text(encoding="utf-8")
    for match in re.finditer(r"\n\t\tcountry: '([^']+)',\n(?:\t\tpickerId: '([^']+)',\n)?", text):
        country, picker_id = match.groups()
        yield country, picker_id or slug(country)


def rivers(directory):
    # Both supplemental files provide extra detail on top of the global layer.
    # Preserve the global record's localization when the sources overlap.
    by_name = defaultdict(list)
    for source in RIVER_SOURCES:
        for row, geometry in records(directory, source):
            if row["featurecla"] != "River" or not (row["name_en"] or row["name"]):
                continue
            key = slug(row["name_en"] or row["name"])
            if key == "hvita":
                # These names identify different rivers on opposite sides of Iceland.
                suffixes = {"Q410410": ("south", "Gullfoss"), "Q1303762": ("west", "Borgarfjörður")}
                distinct = suffixes.get(row["wikidataid"])
                if distinct:
                    suffix, landmark = distinct
                    key += "-" + suffix
                    for field in ("name", "name_en", "name_de", "name_it"):
                        if row[field]:
                            row[field] += f" ({landmark})"
            if key:
                by_name[key].append((row, geometry))
    return by_name


def geometry_index(geometries):
    return STRtree(geometries), geometries


def candidates(area, by_name, continent):
    west, south, east, north = area.bounds
    longitude_scale = cos(radians((south + north) / 2))
    span = max((east - west) * longitude_scale, north - south)
    coverage = area.buffer(0.055) if not continent else area
    results = []
    for key, records_for_name in by_name.items():
        relevant = [(row, geo) for row, geo in records_for_name if coverage.intersects(geo)]
        if not relevant:
            continue
        row = min(relevant, key=lambda member: (member[0]["scalerank"], not member[0]["name_en"]))[0]
        lines = [
            line
            for _, geo in relevant
            for line in parts(coverage.intersection(geo), "LineString")
        ]
        if not lines:
            continue
        merged = unary_union(lines)
        if merged.geom_type == "MultiLineString":
            merged = linemerge(merged)
        longest = max(
            (scale(line, xfact=longitude_scale, origin=(0, 0)).length
             for line in parts(merged, "LineString")),
            default=0,
        )
        if longest < span * (0.055 if continent else 0.026):
            continue
        properties = {"id": key, "name": row["name_en"] or row["name"]}
        item = row["wikidataid"]
        if item and re.fullmatch(r"Q[1-9][0-9]*", item):
            properties["item"] = item
        for language in ("de", "it"):
            localized = row["name_" + language]
            if localized and localized != properties["name"]:
                properties[language] = localized
        lines = [
            line for line in parts(merged.simplify(span / 1350), "LineString")
            if scale(line, xfact=longitude_scale, origin=(0, 0)).length >= span * 0.003
        ]
        if lines:
            results.append((row["scalerank"], -longest, properties, MultiLineString(lines)))
    results.sort(key=lambda member: (member[0], member[1], member[2]["id"]))
    return results


def rounded(coordinates):
    return [
        rounded(value) if isinstance(value, (tuple, list)) else round(value, 4)
        for value in coordinates
    ]


def feature(geometry, properties=None):
    representation = mapping(geometry)
    representation["coordinates"] = rounded(representation["coordinates"])
    return {"type": "Feature", "geometry": representation, "properties": properties or {}}


def collection(features):
    return {"type": "FeatureCollection", "features": list(features)}


def stretch_km(geometry):
    def distance(first, second):
        lon1, lat1, lon2, lat2 = map(radians, (*first, *second))
        value = sin((lat2 - lat1) / 2) ** 2 + (
            cos(lat1) * cos(lat2) * sin((lon2 - lon1) / 2) ** 2
        )
        return 12_742 * asin(min(1, sqrt(value)))

    return max(1, round(max(
        sum(distance(a, b) for a, b in zip(line.coords, line.coords[1:]))
        for line in geometry.geoms
    )))


def nearby_river_city(geometry, city_index):
    tree, cities = city_index
    nearby = [
        cities[index] for index in tree.query(geometry.buffer(0.13), predicate="intersects")
    ]
    if not nearby:
        return None
    _, name, _ = min(nearby, key=lambda city: (city[0], city[1]))
    return name


def river_feature(map_id, geometry, properties, structured, notes, cities):
    item = properties.get("item")
    facts = {**structured.get(item, {})}
    note = notes.get(map_id + ":" + properties["id"]) or notes.get(item)
    if note:
        facts["note"] = {language: note[language] for language in ("en", "de", "it")}
    if not facts.get("mouth") or not facts.get("headwaters"):
        nearby = nearby_river_city(geometry, cities)
        if nearby:
            facts["nearCity"] = nearby
    if not facts.get("lengthKm"):
        facts["mappedStretchKm"] = stretch_km(geometry)
    return feature(geometry, {**properties, "facts": facts})


def map_data(map_id, bounds, targets, water, city_index, structured, notes):
    west, south, east, north = bounds
    margin = max(east - west, north - south) * 0.75
    viewport = box(max(-180, west - margin), max(-85, south - margin),
                   min(180, east + margin), min(85, north + margin))
    tree, polygons = water
    tolerance = max(east - west, north - south) / 1550
    water_shapes = []
    for index in sorted(tree.query(viewport, predicate="intersects")):
        clipped = polygons[index].intersection(viewport).simplify(tolerance)
        water_shapes.extend(p for p in parts(clipped, "Polygon") if p.area >= tolerance ** 2)
    inner = box(*bounds)
    visible_cities = []
    for _, _, city in city_index[1]:
        if inner.covers(city) and all(city.distance(previous) > tolerance * 95
                                     for previous in visible_cities):
            visible_cities.append(city)
        if len(visible_cities) >= 10:
            break
    return {
        "bounds": rounded(bounds),
        "water": collection(feature(polygon) for polygon in water_shapes),
        "cities": collection(feature(city) for city in visible_cities),
        "rivers": collection(
            river_feature(map_id, geometry, properties, structured, notes, city_index)
            for _, _, properties, geometry in targets
        ),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("sources", type=Path)
    parser.add_argument("--write", action="store_true")
    args = parser.parse_args()
    by_name = rivers(args.sources)
    countries = {}
    for row, geometry in records(args.sources, "ne_10m_admin_0_countries"):
        for field in ("ADMIN", "NAME", "NAME_LONG"):
            countries.setdefault(row[field], make_valid(geometry))
    if args.write:
        water = geometry_index([
            part for source in ("ne_50m_ocean", "ne_50m_lakes")
            for _, geometry in records(args.sources, source)
            for part in parts(make_valid(geometry), "Polygon")
        ])
        cities = sorted(
            ((-row["POP_MAX"], row["NAME"], Point(geometry.x, geometry.y))
             for row, geometry in records(args.sources, "ne_50m_populated_places")),
            key=lambda entry: (entry[0], entry[1]),
        )
        city_index = STRtree([city for _, _, city in cities]), cities
        fact_dir = ROOT / "data/rivers"
        snapshot = fact_dir / "wikidata-facts.json"
        note_path = fact_dir / "notes.json"
        structured = json.loads(snapshot.read_text(encoding="utf-8"))["items"] if snapshot.exists() else {}
        notes = json.loads(note_path.read_text(encoding="utf-8")) if note_path.exists() else {}
        target_directory = ROOT / "app/static/rivers"
        target_directory.mkdir(exist_ok=True)
    enabled = {}
    for country, map_id in catalogue():
        if country == "Austria":
            print(f"{country}: excluded by scope")
            continue
        continent = country in CONTINENTS
        if continent:
            area = box(*CONTINENTS[country])
        else:
            area = countries.get(COUNTRY_ALIASES.get(country, country))
            if area is None:
                area = countries.get(country)
            if area is None:
                print(f"{country}: no country boundary match")
                continue
            if country in COUNTRY_BOUNDS:
                area = area.intersection(box(*COUNTRY_BOUNDS[country]))
        available = candidates(area, by_name, continent)
        print(f"{country}: {len(available)} | " + ", ".join(
            entry[2]["id"] for entry in available[:24]
        ))
        curated = CURATED.get(map_id)
        if not args.write or curated is None:
            continue
        by_id = {entry[2]["id"]: entry for entry in available}
        if len(set(curated)) != len(curated) or not MIN_RIVERS <= len(curated) <= MAX_RIVERS:
            raise ValueError(f"{country}: invalid curated set size or duplicate ID")
        missing = set(curated) - by_id.keys()
        if missing:
            raise ValueError(f"{country}: unavailable river IDs {sorted(missing)}")
        selected = [by_id[river_id] for river_id in curated]
        if map_id in {"mexico", "north-america", "united-states"}:
            for _, _, properties, _ in selected:
                if properties["id"] == "grande":
                    properties.update(name="Rio Grande", de="Rio Grande", it="Rio Grande")
        if continent or country in {"Canada", "Russia"}:
            bounds = unary_union([entry[3] for entry in selected]).bounds
        else:
            bounds = area.bounds
        product = map_data(map_id, bounds, selected, water, city_index, structured, notes)
        (target_directory / (map_id + ".json")).write_text(
            json.dumps(product, ensure_ascii=False, separators=(",", ":")) + "\n",
            encoding="utf-8", newline="\n",
        )
        enabled[map_id + "-rivers"] = curated
    if args.write:
        if {key.removesuffix("-rivers") for key in enabled} != CURATED.keys():
            raise ValueError("Curated geography missing from the catalogue")
        (ROOT / "app/src/lib/riverMaps.json").write_text(
            json.dumps(enabled, sort_keys=True, indent="\t") + "\n", encoding="utf-8"
        )


if __name__ == "__main__":
    main()
