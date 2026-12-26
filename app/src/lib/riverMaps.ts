import type { FeatureCollection, MultiLineString, Point, Polygon, MultiPolygon } from 'geojson';
import type { StyleSpecification } from 'maplibre-gl';
import { asset } from './appPaths';
import type { RiverFact } from './facts';
import type { MapDefinition, Target } from './mapDefinition';
import manifest from './riverMaps.json';
import riverNames from './geography/riverNames.json';
import type { Language } from './i18n/languages';

const localizedNames: Readonly<Record<string, Record<string, Partial<Record<Language, string>>>>> =
	riverNames;

const riverIndex = new Map(Object.entries(manifest));
export const riverMapIndex = Object.entries(manifest).map(([id, targetIds]) => ({ id, targetIds }));

export function isRiverMap(mapId: string): boolean {
	return riverIndex.has(mapId);
}

export function targetFeature(mapId: string, id: string | number) {
	return isRiverMap(mapId)
		? { source: 'targets', id }
		: { source: 'targets', sourceLayer: 'targets', id };
}

interface RiverProperties {
	facts: RiverFact;
	id: string;
	name: string;
	item?: string;
	de?: string;
	it?: string;
}

export interface RiverMapData {
	bounds: [number, number, number, number];
	water: FeatureCollection<Polygon | MultiPolygon>;
	cities: FeatureCollection<Point>;
	rivers: FeatureCollection<MultiLineString, RiverProperties>;
}

const cache = new Map<string, Promise<RiverMapData>>();

export function fetchRiverMapData(mapId: string): Promise<RiverMapData> {
	const cached = cache.get(mapId);
	if (cached) return cached;
	const geography = mapId.slice(0, -'-rivers'.length);
	const pending = fetch(asset(`/rivers/${geography}.json`))
		.then((response) => {
			if (!response.ok) throw new Error(`Could not load map "${mapId}".`);
			return response.json() as Promise<RiverMapData>;
		})
		.catch((error) => {
			cache.delete(mapId);
			throw error;
		});
	cache.set(mapId, pending);
	return pending;
}

function riverTarget(geometry: MultiLineString, properties: RiverProperties): Target {
	const bounds: Target['bbox'] = [Infinity, Infinity, -Infinity, -Infinity];
	let longest = -1;
	let anchor: Target['centroid'] = [0, 0];
	for (const course of geometry.coordinates) {
		let length = 0;
		let previous: number[] | undefined;
		for (const coordinates of course) {
			const [lon, lat] = coordinates;
			if (previous) length += Math.hypot(lon - previous[0], lat - previous[1]);
			previous = coordinates;
			bounds[0] = Math.min(bounds[0], lon);
			bounds[1] = Math.min(bounds[1], lat);
			bounds[2] = Math.max(bounds[2], lon);
			bounds[3] = Math.max(bounds[3], lat);
		}
		if (length > longest && course.length) {
			const [lon, lat] = course[Math.floor(course.length / 2)];
			anchor = [lon, lat];
			longest = length;
		}
	}
	const names = { ...localizedNames[properties.id]?.[properties.item ?? ''] };
	if (properties.de) names.de = properties.de;
	if (properties.it) names.it = properties.it;
	return {
		id: properties.id,
		name: properties.name,
		names,
		type: 'river',
		tier: 1,
		aliases: [],
		centroid: anchor,
		bbox: bounds
	};
}

export function makeRiverMapDefinition(
	mapId: string,
	country: string,
	data: RiverMapData
): MapDefinition {
	const targets = data.rivers.features.map(({ geometry, properties }) =>
		riverTarget(geometry, properties)
	);
	return {
		id: mapId,
		name: `${country} — Rivers`,
		country,
		attribution: 'Natural Earth',
		tiles: '',
		targets,
		tourOrder: targets.map(({ id }) => id),
		bounds: data.bounds,
		riverLines: data.rivers.features.map(({ geometry, properties }) => ({
			id: properties.name,
			geometry
		}))
	};
}

export function riverMapStyle(data: RiverMapData): StyleSpecification {
	return {
		version: 8,
		sources: {
			water: { type: 'geojson', data: data.water },
			cities: { type: 'geojson', data: data.cities },
			targets: { type: 'geojson', data: data.rivers, promoteId: 'name' }
		},
		layers: [
			{ id: 'land', type: 'background', paint: { 'background-color': '#f4eeda' } },
			{ id: 'water', type: 'fill', source: 'water', paint: { 'fill-color': '#c5dcea' } },
			{
				id: 'cities',
				type: 'circle',
				source: 'cities',
				paint: { 'circle-color': '#756d61', 'circle-opacity': 0.62, 'circle-radius': 2.5 }
			},
			{
				id: 'targets-river',
				type: 'line',
				source: 'targets',
				layout: { 'line-cap': 'round', 'line-join': 'round' },
				paint: {
					'line-color': [
						'case',
						['boolean', ['feature-state', 'quizWrong'], false],
						'#a72521',
						['boolean', ['feature-state', 'quizCorrect'], false],
						'#187746',
						['boolean', ['feature-state', 'quizRevealed'], false],
						'#a94622',
						['boolean', ['feature-state', 'quizHover'], false],
						'#16416b',
						['boolean', ['feature-state', 'highlighted'], false],
						'#16416b',
						'#326a96'
					],
					'line-width': [
						'case',
						[
							'any',
							['boolean', ['feature-state', 'quizWrong'], false],
							['boolean', ['feature-state', 'quizCorrect'], false],
							['boolean', ['feature-state', 'quizRevealed'], false],
							['boolean', ['feature-state', 'quizHover'], false],
							['boolean', ['feature-state', 'highlighted'], false]
						],
						4,
						2
					]
				}
			},
			{
				id: 'targets-river-hit',
				type: 'line',
				source: 'targets',
				layout: { 'line-cap': 'round', 'line-join': 'round' },
				paint: { 'line-width': 14, 'line-opacity': 0 }
			}
		]
	};
}
