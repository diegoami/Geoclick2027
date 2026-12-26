import { describe, expect, it } from 'vitest';
import { SUPPORTED_LANGUAGES } from '$lib/i18n/languages';
import { mapTargetIndex } from '$lib/mapTargetIndex';
import { activityUrl, legacyTarget, routeForMap, routeForPath, routesInLanguage } from './registry';

const referencePaths = [
	'/asia/capitals',
	'/de/asien/hauptstaedte',
	'/it/asia/capitali',
	'/es/asia/capitales',
	'/fr/asie/capitales',
	'/pt/asia/capitais',
	'/pl/azja/stolice'
];

describe('public map routes', () => {
	it('matches the independent standard and river inventories in every language', () => {
		const inventory = mapTargetIndex.map(({ id }) => id).sort();
		expect(inventory.length).toBe(new Set(inventory).size);
		const paths = new Set<string>();
		for (const language of SUPPORTED_LANGUAGES) {
			const routes = routesInLanguage(language);
			expect(routes.map(({ id }) => id).sort(), language).toEqual(inventory);
			for (const route of routes) {
				expect(routeForMap(route.id, language)).toBe(route);
				expect(routeForPath(route.path)).toBe(route);
				expect(paths.has(route.path)).toBe(false);
				paths.add(route.path);
			}
		}
		expect(paths.size).toBe(7 * inventory.length);
	});

	it('preserves the approved Asia Capitals URLs and canonical activity shape', () => {
		expect(
			SUPPORTED_LANGUAGES.map((language) => routeForMap('asia-capitals', language)?.path)
		).toEqual(referencePaths);
		expect(activityUrl('/asia/capitals', 'quiz')).toBe('/asia/capitals');
		expect(activityUrl('/asia/capitals', 'tour')).toBe('/asia/capitals?mode=tour');
	});

	it('maps legacy links to the current map and rejects unknown map IDs', () => {
		expect(legacyTarget('/map/asia-capitals')).toBe('/asia/capitals?mode=learn');
		expect(legacyTarget('/Geoclick2027/map/asia-capitals/overview')).toBe(
			'/asia/capitals?mode=overview'
		);
		expect(legacyTarget('/Geoclick2027/', '#/map/asia-capitals/quiz')).toBe('/asia/capitals');
		expect(legacyTarget('/map/unknown')).toBeUndefined();
	});
});
