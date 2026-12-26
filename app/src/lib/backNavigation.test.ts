import { describe, expect, it } from 'vitest';
import { parentRoute } from './backNavigation';

describe('parentRoute (Android back button)', () => {
	it('sends Learn, Quiz, and Tour back to Overview', () => {
		for (const suffix of ['', '/quiz', '/tour'])
			expect(parentRoute(`/map/italy-regions${suffix}`)).toEqual({
				kind: 'map',
				mapId: 'italy-regions'
			});
	});

	it('sends Overview to the map list, and the map list out of the app', () => {
		expect(parentRoute('/map/italy-regions/overview')).toEqual({ kind: 'home' });
		expect(parentRoute('/')).toEqual({ kind: 'exit' });
		expect(parentRoute('')).toEqual({ kind: 'exit' });
	});

	it('ignores trailing slashes', () => {
		expect(parentRoute('/map/usa-states/quiz/')).toEqual({ kind: 'map', mapId: 'usa-states' });
		expect(parentRoute('/map/usa-states/overview/')).toEqual({ kind: 'home' });
	});

	it('honours a base path', () => {
		expect(parentRoute('/geoclick/map/usa-states/tour', '/geoclick')).toEqual({
			kind: 'map',
			mapId: 'usa-states'
		});
		expect(parentRoute('/geoclick/map/usa-states/overview', '/geoclick')).toEqual({ kind: 'home' });
		expect(parentRoute('/geoclick/', '/geoclick')).toEqual({ kind: 'exit' });
		expect(parentRoute('/geoclick', '/geoclick')).toEqual({ kind: 'exit' });
	});

	it('decodes a map id that needed escaping', () => {
		expect(parentRoute('/map/c%C3%B4te/quiz')).toEqual({ kind: 'map', mapId: 'côte' });
	});

	it('sends continent catalogues and other routes to the map list', () => {
		expect(parentRoute('/nonsense')).toEqual({ kind: 'home' });
		// The start screen's toolbar pages (FT-82) go back to it.
		expect(parentRoute('/my-maps')).toEqual({ kind: 'home' });
		expect(parentRoute('/catalogue/asia')).toEqual({ kind: 'home' });
		expect(parentRoute('/about/')).toEqual({ kind: 'home' });
		expect(parentRoute('/map/a/b/c')).toEqual({ kind: 'home' });
	});
});
