// FT-83 (#87): the start screen's Back waits for the map. `pickerShown` is
// set in MapLibre's `load` callback, not when the picker JSON arrives, so a
// Back during a slow - or failed - load exits the app instead of being
// swallowed and needing a second press.
//
// MapLibre is replaced by a small fake: the Map records its `load` handler
// and the test fires it by hand, which is the one ordering the bug was in.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { setLanguage, t } from './i18n.svelte';
import WorldPicker from './WorldPicker.svelte';
import { pickerGoUp, setPickerShown, setPickerView } from './mapPrefs.svelte';

const fake = vi.hoisted(() => {
	const state = {
		load: undefined as (() => void) | undefined,
		mapClick: undefined as ((event: unknown) => void) | undefined,
		countryFeatures: [] as { properties: Record<string, string> }[],
		mapOptions: undefined as
			| {
					doubleClickZoom?: boolean;
					locale?: Record<string, string>;
					style?: { layers: { id: string; paint?: Record<string, unknown> }[] };
			  }
			| undefined,
		featureStates: {} as Record<string, Record<string, unknown>>,
		paintProperties: {} as Record<string, unknown>,
		countryLabels: {} as Record<string, HTMLElement>,
		countryLabelPosition: undefined as [number, number] | undefined
	};
	const picker = {
		attribution: '',
		continents: [
			{ id: 'europe', view: [-10, 35, 30, 60] as [number, number, number, number] },
			{
				id: 'north-america',
				view: [-170, 5, -50, 84] as [number, number, number, number]
			}
		],
		countries: [
			{
				id: 'united-states',
				name: 'United States',
				continent: 'north-america',
				centroid: [-100, 39] as [number, number],
				bbox: [-125, 25, -66, 49] as [number, number, number, number]
			},
			{
				id: 'italy',
				name: 'Italy',
				continent: 'europe',
				centroid: [12, 42] as [number, number],
				bbox: [6, 36, 18, 47] as [number, number, number, number]
			},
			{
				id: 'belarus',
				name: 'Belarus',
				continent: 'europe',
				centroid: [28, 53] as [number, number],
				bbox: [23, 51, 33, 57] as [number, number, number, number]
			},
			{
				id: 'russia',
				name: 'Russia',
				continent: 'europe',
				centroid: [90, 60] as [number, number],
				bbox: [20, 40, 180, 80] as [number, number, number, number]
			},
			{
				id: 'france',
				name: 'France',
				continent: 'europe',
				centroid: [2, 47] as [number, number],
				bbox: [-5, 42, 8, 51] as [number, number, number, number]
			}
		]
	};
	function createMap(container: HTMLElement) {
		const removed: (() => void)[] = [];
		const map = {
			getContainer: () => container,
			once: (event: string, callback: () => void) => {
				if (event === 'remove') removed.push(callback);
				return map;
			},
			on: (type: string, layerOrCallback: string | ((event: unknown) => void)) => {
				if (type === 'load' && typeof layerOrCallback === 'function')
					state.load = () => layerOrCallback(undefined);
				if (type === 'click' && typeof layerOrCallback === 'function')
					state.mapClick = layerOrCallback;
				return map;
			},
			addControl: (control: { onAdd?: () => HTMLElement }) => {
				const element = control.onAdd?.();
				if (element) container.append(element);
				return map;
			},
			setFeatureState: (target: { id: string }, change: Record<string, unknown>) => {
				state.featureStates[target.id] = { ...state.featureStates[target.id], ...change };
			},
			queryRenderedFeatures: () => state.countryFeatures,
			setPaintProperty: (layer: string, property: string, value: unknown) => {
				state.paintProperties[`${layer}:${property}`] = value;
			},
			fitBounds: () => map,
			getCanvas: () => ({ style: {} }),
			resize: () => map,
			remove: () => removed.forEach((callback) => callback())
		};
		return map;
	}
	class Marker {
		setLngLat() {
			return this;
		}
		addTo() {
			return this;
		}
		remove() {}
	}
	class Popup {
		element = document.createElement('div');
		content = document.createElement('div');
		constructor() {
			this.content.className = 'maplibregl-popup-content';
			this.element.append(this.content);
		}
		setLngLat(position: [number, number]) {
			fake.state.countryLabelPosition = position;
			return this;
		}
		setText(text: string) {
			this.content.textContent = text;
			fake.state.countryLabels[text] = this.element;
			return this;
		}
		addTo() {
			return this;
		}
		getElement() {
			return this.element;
		}
		remove() {}
	}
	return { state, picker, createMap, Marker, Popup };
});

const { gotoMock } = vi.hoisted(() => ({ gotoMock: vi.fn() }));
vi.mock('$app/navigation', () => ({ goto: gotoMock }));
vi.mock('$app/paths', () => ({
	asset: (file: string) => file,
	resolve: (route: string, params: { mapId: string }) => route.replace('[mapId]', params.mapId)
}));

vi.mock('maplibre-gl', () => ({
	Map: class {
		constructor(options: {
			container: HTMLElement;
			doubleClickZoom?: boolean;
			locale?: Record<string, string>;
			style?: { layers: { id: string; paint?: Record<string, unknown> }[] };
		}) {
			fake.state.mapOptions = options;
			Object.assign(this, fake.createMap(options.container));
		}
	},
	Marker: fake.Marker,
	Popup: fake.Popup,
	NavigationControl: class {
		onAdd() {
			const host = document.createElement('div');
			const button = document.createElement('button');
			button.className = 'maplibregl-ctrl-zoom-in';
			button.title = fake.state.mapOptions?.locale?.['NavigationControl.ZoomIn'] ?? 'Zoom in';
			host.append(button);
			return host;
		}
	}
}));
vi.mock('./geoclickMap', () => ({ foldCreditOnNarrowScreens: () => {} }));
vi.mock('./labelCollision', () => ({
	enableLabelCollision: () => () => {},
	registerLabel: () => {}
}));
vi.mock('./worldPicker', () => ({
	WORLD_VIEW: [-180, -60, 180, 75] as [number, number, number, number],
	fetchPicker: async () => ({ picker: fake.picker, tilesUrl: 'test' }),
	hasMaps: (id: string) =>
		id === 'italy' || id === 'russia' || id === 'france' || id === 'united-states',
	validView: (p: typeof fake.picker, v: string) =>
		v === 'world' || p.continents.some((c) => c.id === v) ? v : 'world'
}));

describe('WorldPicker (FT-83, FT-86, #87)', () => {
	it('keeps USA/continent fills constant while progress counts and completion change (#296)', async () => {
		const groups = [
			{
				country: 'USA',
				pickerId: 'united-states',
				maps: [
					{ id: 'usa-states', label: 'States' },
					{ id: 'usa-cities', label: 'Cities' }
				]
			}
		];
		const targetCount = (id: string) => (id === 'usa-states' ? 48 : 50);
		const screen = await render(WorldPicker, { groups, masteries: {}, targetCount });
		await expect.poll(() => fake.state.load !== undefined).toBe(true);
		fake.state.load!();
		const initial = fake.state.mapOptions!.style!.layers.find(
			(layer) => layer.id === 'countries-fill'
		)!.paint!['fill-color'];
		// Availability may choose neutral land; learning progress never chooses color.
		expect(initial).toEqual([
			'case',
			['boolean', ['feature-state', 'hasMaps'], false],
			expect.arrayContaining(['north-america', '#8b86d4', 'europe', '#5b9fc8']),
			'#e4ded0'
		]);
		await expect.poll(() => fake.state.featureStates['united-states']?.hasMaps).toBe(true);
		expect(fake.state.featureStates.italy?.hasMaps).toBe(true);
		expect(fake.state.featureStates.belarus?.hasMaps).toBe(false);
		expect(fake.state.featureStates.belarus?.complete).toBe(false);
		const cases = [
			{ known: 0, complete: false },
			{ known: 24, complete: false },
			{ known: 48, complete: true },
			{ known: 0, complete: false }
		];
		for (const step of cases) {
			const masteries = {
				'usa-states': { seen: 0, nearly: 0, known: step.known, total: 48, level: 0 as const },
				...(step.complete
					? { 'usa-cities': { seen: 0, nearly: 0, known: 50, total: 50, level: 3 as const } }
					: {})
			};
			await screen.rerender({ groups, masteries, targetCount });
			await expect
				.poll(() => fake.state.featureStates['united-states']?.complete)
				.toBe(step.complete);
			expect(fake.state.featureStates['united-states']?.hasMaps).toBe(true);
			expect(fake.state.featureStates.belarus?.hasMaps).toBe(false);
			const current = fake.state.paintProperties['countries-fill:fill-color'] ?? initial;
			expect(current).toEqual(initial);
			const expected = t('picker.namesLadder', {
				known: String(step.complete ? 98 : step.known),
				onTheWay: '0',
				total: '98'
			});
			await expect
				.poll(() => screen.container.querySelector('[data-testid="world-progress"]')?.textContent)
				.toContain(expected);
		}
		const complete = fake.state.mapOptions!.style!.layers.find(
			(layer) => layer.id === 'countries-complete'
		)!;
		expect(JSON.stringify(complete.paint)).toContain('complete');
	});

	it('counts the names on their way, and gives an open continent its own totals (#404)', async () => {
		const groups = [
			{
				country: 'Italy',
				pickerId: 'italy',
				maps: [
					{ id: 'italy-regions', label: 'Regions' },
					{ id: 'italy-rivers', label: 'Rivers' }
				]
			},
			{
				country: 'USA',
				pickerId: 'united-states',
				maps: [{ id: 'usa-states', label: 'States' }]
			}
		];
		const targetCount = (id: string) =>
			({ 'italy-regions': 20, 'italy-rivers': 14, 'usa-states': 48 })[id] ?? 0;
		// One clean round on each of Italy's maps: every name seen once, none known.
		const masteries = {
			'italy-regions': { seen: 20, nearly: 0, known: 0, total: 20, level: 0 as const },
			'italy-rivers': { seen: 11, nearly: 0, known: 0, total: 14, level: 0 as const },
			'usa-states': { seen: 8, nearly: 2, known: 38, total: 48, level: 2 as const }
		};
		const screen = await render(WorldPicker, { groups, masteries, targetCount });
		await expect.poll(() => fake.state.load !== undefined).toBe(true);
		fake.state.load!();
		const legend = async () =>
			(await screen.container.querySelector('[data-testid="world-progress"]')?.textContent) ?? '';
		// One continent open: its countries' and its own maps' counts, a total a
		// player can see themselves climbing.
		setPickerView('europe');
		await expect.poll(legend).toContain('0 known · 31 on the way, of 34 names');
		// The world: both counts, so the line moves after a first round; it did
		// not, and read "0 / 82 names known".
		setPickerView('world');
		await expect.poll(legend).toContain('38 known · 41 on the way, of 82 names');
	});
	beforeEach(() => {
		setLanguage('en');
		fake.state.load = undefined;
		fake.state.mapClick = undefined;
		fake.state.countryFeatures = [];
		fake.state.mapOptions = undefined;
		fake.state.featureStates = {};
		fake.state.paintProperties = {};
		fake.state.countryLabels = {};
		fake.state.countryLabelPosition = undefined;
		localStorage.removeItem('geoclick:map-type-selections:v1');
		gotoMock.mockClear();
		setPickerShown(false);
		setPickerView('europe');
	});
	afterEach(() => {
		setLanguage('en');
		setPickerShown(false);
		setPickerView('world');
	});

	it('wires the initial and live control locale into the created world map (#251)', async () => {
		setLanguage('de');
		const screen = await render(WorldPicker, { groups: [], masteries: {}, targetCount: () => 0 });
		await expect.poll(() => fake.state.load !== undefined).toBe(true);
		expect(fake.state.mapOptions?.locale?.['NavigationControl.ZoomIn']).toBe('Vergrößern');
		const zoom = screen.container.querySelector<HTMLButtonElement>('.maplibregl-ctrl-zoom-in')!;
		await expect.poll(() => zoom.title).toBe('Vergrößern');
		setLanguage('it');
		await expect.poll(() => zoom.title).toBe('Ingrandisci');
		expect(zoom.getAttribute('aria-label')).toBe('Ingrandisci');
	});

	it('is shown only once the map has loaded, so Back exits during a slow load', async () => {
		await render(WorldPicker, { groups: [], masteries: {}, targetCount: () => 0 });
		// The picker has arrived and the map is built, but `load` has not fired:
		// there is no continent on screen, so Back must not be swallowed.
		await expect.poll(() => fake.state.load !== undefined).toBe(true);
		expect(pickerGoUp()).toBe(false);
		// The map loads: Back goes up from the continent again.
		fake.state.load!();
		expect(pickerGoUp()).toBe(true);
	});

	it('reveals a hidden country label at the tap and opens it when tapped next', async () => {
		setPickerView('world');
		await render(WorldPicker, {
			groups: [
				{
					country: 'Italy',
					pickerDefaultMapId: 'italy-regions',
					maps: [
						{ id: 'italy-provinces', label: 'Provinces' },
						{ id: 'italy-regions', label: 'Regions' }
					]
				}
			],
			masteries: {},
			targetCount: () => 0
		});
		await expect.poll(() => fake.state.load !== undefined).toBe(true);
		expect(fake.state.mapOptions?.doubleClickZoom).toBe(false);
		fake.state.load!();
		await expect.poll(() => fake.state.mapClick !== undefined).toBe(true);

		const tap = (point = { x: 10, y: 10 }) =>
			fake.state.mapClick!({
				point,
				lngLat: { lng: 22, lat: 55 },
				originalEvent: { target: { closest: () => null } }
			});
		setPickerView('europe');
		await expect.poll(() => document.querySelector('.continent')?.textContent).toBe('Europe');
		fake.state.countryFeatures = [{ properties: { id: 'italy', continent: 'europe' } }];
		const italyLabel = fake.state.countryLabels.Italy;
		italyLabel.classList.add('is-crowded');
		tap();
		expect(gotoMock).not.toHaveBeenCalled();
		expect(fake.state.countryLabelPosition).toEqual([22, 55]);
		expect(italyLabel.classList.contains('is-crowded')).toBe(false);
		expect(
			italyLabel.querySelector('.maplibregl-popup-content')?.classList.contains('is-magnified')
		).toBe(true);

		const mapBounds = document.querySelector('.map')!.getBoundingClientRect();
		italyLabel.getBoundingClientRect = () =>
			new DOMRect(mapBounds.left, mapBounds.top, mapBounds.width, mapBounds.height);
		italyLabel.classList.remove('is-crowded');
		fake.state.countryFeatures = [];
		fake.state.mapClick!({
			point: { x: 10, y: 10 },
			lngLat: { lng: 12, lat: 42 },
			originalEvent: { target: { closest: () => null } }
		});
		expect(gotoMock).toHaveBeenCalledWith('/map/italy-regions');
	});

	it('reveals and opens Russia at its tapped location inside the Europe view', async () => {
		await render(WorldPicker, {
			groups: [
				{
					country: 'Russia',
					pickerId: 'russia',
					maps: [{ id: 'russia-regions', label: 'Regions' }]
				}
			],
			masteries: {},
			targetCount: () => 0
		});
		await expect.poll(() => fake.state.load !== undefined).toBe(true);
		fake.state.load!();
		await expect.poll(() => fake.state.mapClick !== undefined).toBe(true);

		const russiaLabel = fake.state.countryLabels.Russia;
		russiaLabel.classList.add('is-crowded');
		fake.state.countryFeatures = [{ properties: { id: 'russia', continent: 'europe' } }];
		fake.state.mapClick!({
			point: { x: 10, y: 10 },
			lngLat: { lng: 45, lat: 55 },
			originalEvent: { target: { closest: () => null } }
		});
		expect(fake.state.countryLabelPosition).toEqual([45, 55]);
		expect(russiaLabel.classList.contains('is-crowded')).toBe(false);

		const mapBounds = document.querySelector('.map')!.getBoundingClientRect();
		russiaLabel.getBoundingClientRect = () =>
			new DOMRect(mapBounds.left, mapBounds.top, mapBounds.width, mapBounds.height);
		fake.state.countryFeatures = [];
		fake.state.mapClick!({
			point: { x: 10, y: 10 },
			lngLat: { lng: 45, lat: 55 },
			originalEvent: { target: { closest: () => null } }
		});
		expect(gotoMock).toHaveBeenCalledWith('/map/russia-regions');
	});

	it('keeps the no-maps notice for a country with no playable maps', async () => {
		setPickerView('europe');
		await render(WorldPicker, { groups: [], masteries: {}, targetCount: () => 0 });
		await expect.poll(() => fake.state.load !== undefined).toBe(true);
		fake.state.load!();
		await expect.poll(() => fake.state.mapClick !== undefined).toBe(true);

		fake.state.countryFeatures = [{ properties: { id: 'belarus', continent: 'europe' } }];
		fake.state.mapClick!({
			point: { x: 10, y: 10 },
			lngLat: { lng: 28, lat: 53 },
			originalEvent: { target: { closest: () => null } }
		});
		await expect.poll(() => document.querySelector('.note')?.textContent).toContain('Belarus');
		expect(gotoMock).not.toHaveBeenCalled();
	});

	it('ocean clicks switch to a nearer continent view or open the current continent map', async () => {
		setPickerView('world');
		await render(WorldPicker, {
			groups: [
				{
					country: 'Europe',
					pickerId: 'europe',
					maps: [
						{ id: 'europe-countries', label: 'Countries' },
						{ id: 'europe-capitals', label: 'Capitals' }
					]
				}
			],
			masteries: {},
			targetCount: () => 0
		});
		await expect.poll(() => fake.state.load !== undefined).toBe(true);
		fake.state.load!();
		await expect.poll(() => fake.state.mapClick !== undefined).toBe(true);

		fake.state.mapClick!({
			point: { x: 10, y: 10 },
			lngLat: { lng: 0, lat: 50 },
			originalEvent: { target: { closest: () => null } }
		});
		await expect.poll(() => document.querySelector('.continent')?.textContent).toBe('Europe');
		expect(gotoMock).not.toHaveBeenCalled();

		gotoMock.mockClear();
		setPickerView('north-america');
		await expect
			.poll(() => document.querySelector('.continent')?.textContent)
			.toBe('North America');
		fake.state.mapClick!({
			point: { x: 10, y: 10 },
			lngLat: { lng: 0, lat: 50 },
			originalEvent: { target: { closest: () => null } }
		});
		await expect.poll(() => document.querySelector('.continent')?.textContent).toBe('Europe');
		expect(gotoMock).not.toHaveBeenCalled();

		setPickerView('europe');
		await expect.poll(() => document.querySelector('.continent')?.textContent).toBe('Europe');
		fake.state.mapClick!({
			point: { x: 10, y: 10 },
			lngLat: { lng: 0, lat: 40 },
			originalEvent: { target: { closest: () => null } }
		});
		expect(gotoMock).toHaveBeenCalledWith('/map/europe-countries');
	});

	it('switches continent and reveals the tapped country when clicking across continents', async () => {
		setPickerView('north-america');
		await render(WorldPicker, {
			groups: [
				{
					country: 'France',
					pickerId: 'france',
					maps: [{ id: 'france-regions', label: 'Regions' }]
				}
			],
			masteries: {},
			targetCount: () => 0
		});
		await expect.poll(() => fake.state.load !== undefined).toBe(true);
		fake.state.load!();
		await expect.poll(() => fake.state.mapClick !== undefined).toBe(true);

		fake.state.countryFeatures = [{ properties: { id: 'france', continent: 'europe' } }];
		fake.state.mapClick!({
			point: { x: 10, y: 10 },
			lngLat: { lng: 2, lat: 47 },
			originalEvent: { target: { closest: () => null } }
		});

		await expect.poll(() => document.querySelector('.continent')?.textContent).toBe('Europe');
		await expect.poll(() => fake.state.countryLabelPosition).toEqual([2, 47]);
		expect(gotoMock).not.toHaveBeenCalled();
	});
});
