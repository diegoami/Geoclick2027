import type { FeatureCollection, MultiLineString, Point, Polygon, MultiPolygon } from 'geojson';
import { mapGroups, pickerIdOf } from './mapCatalog';
import manifest from './riverMaps.json';

const available = new Set<string>(manifest);

export function riverMapFor(mapId: string): string | undefined {
	const group = mapGroups.find(({ maps }) => maps.some(({ id }) => id === mapId));
	if (!group) return;
	const id = pickerIdOf(group);
	return available.has(id) ? id : undefined;
}

export interface RiverProperties {
	id: string;
	name: string;
	de?: string;
	it?: string;
}

export interface RiverMapData {
	bounds: [number, number, number, number];
	water: FeatureCollection<Polygon | MultiPolygon>;
	cities: FeatureCollection<Point>;
	rivers: FeatureCollection<MultiLineString, RiverProperties>;
}
