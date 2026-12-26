// FT-84 (#87's list): a country's row on the start screen reads in the
// player's language, from the picker's names, the same as the map. A country
// the picker has no name for - and English, whose names it does not carry -
// keeps the catalog's name.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';

const { gotoMock } = vi.hoisted(() => ({ gotoMock: vi.fn() }));
vi.mock('$app/navigation', () => ({ goto: gotoMock }));
vi.mock('$app/paths', () => ({
	asset: (file: string) => file,
	resolve: (route: string, params: Record<string, string> = {}) =>
		Object.entries(params).reduce((path, [key, value]) => path.replace(`[${key}]`, value), route)
}));

import MapRows from './MapRows.svelte';
import MapSections from './MapSections.svelte';
import { endTutorialSandbox, startTutorialSandbox } from './tutorialSandbox.svelte';
import { setLanguage } from './i18n.svelte';
import { forgetDetailed, recordVisit } from './mapPrefs.svelte';

const group = (country: string, pickerId?: string) => ({
	country,
	pickerId,
	maps: [
		{ id: `${pickerId ?? country.toLowerCase().replace(/\s+/g, '-')}-regions`, label: 'Regions' }
	]
});

const rows = [
	group('Europe', 'europe'),
	group('Germany'),
	group('Great Britain', 'united-kingdom'),
	group('Iran')
];

const names = () => [...document.querySelectorAll('.name')].map((n) => n.textContent?.trim());
const MAP_TYPE_SELECTIONS_KEY = 'geoclick:map-type-selections:v1';

describe('MapRows (FT-84)', () => {
	beforeEach(() => localStorage.removeItem(MAP_TYPE_SELECTIONS_KEY));
	afterEach(() => {
		gotoMock.mockClear();
		localStorage.removeItem(MAP_TYPE_SELECTIONS_KEY);
		setLanguage('en');
	});

	it("reads a country's row in the player's language, like the map", async () => {
		setLanguage('it');
		await render(MapRows, { groups: rows, masteries: {}, targetCount: () => 0 });
		expect(names()).toEqual(['Europa', 'Germania', 'Regno Unito', 'Iran']);
	});

	it('keeps the catalog name in English and where the picker has none', async () => {
		setLanguage('en');
		await render(MapRows, { groups: rows, masteries: {}, targetCount: () => 0 });
		expect(names()).toEqual(['Europe', 'Germany', 'Great Britain', 'Iran']);
	});

	it('shows the first listed map selected for country and continent rows', async () => {
		await render(MapRows, {
			groups: [
				{
					country: 'Germany',
					maps: [
						{ id: 'germany-states', label: 'States' },
						{ id: 'germany-districts', label: 'Districts' }
					]
				},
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

		const germany = document.querySelector<HTMLSelectElement>('#maps-germany-states')!;
		const europe = document.querySelector<HTMLSelectElement>('#maps-europe-countries')!;
		expect(
			[...germany.options].filter((option) => !option.hidden).map((option) => option.value)
		).toEqual(['germany-states', 'germany-districts']);
		expect(
			[...europe.options].filter((option) => !option.hidden).map((option) => option.value)
		).toEqual(['europe-countries', 'europe-capitals']);
		expect(germany.selectedOptions[0]?.text).toBe('States');
		expect(europe.selectedOptions[0]?.text).toBe('Countries');
	});

	it('puts continent maps first and links continent names to their catalogues', async () => {
		const screen = await render(MapSections, {
			groups: rows,
			masteries: {},
			targetCount: () => 0
		});
		const continents = screen.getByRole('region', { name: 'Continents', exact: true });
		const europe = continents.getByRole('link', { name: 'Europe', exact: true });
		await expect.element(europe).toHaveAttribute('href', '/catalogue/europe');
		const countries = screen.getByRole('region', { name: 'Europe', exact: true });
		await expect
			.element(countries.getByRole('button', { name: 'Germany', exact: true }))
			.toBeVisible();
		expect(
			continents.element().compareDocumentPosition(countries.element()) &
				Node.DOCUMENT_POSITION_FOLLOWING
		).toBeTruthy();
	});

	it('keeps the continent and its countries in separate sections on a continent page', async () => {
		const screen = await render(MapSections, {
			groups: rows,
			only: 'europe',
			masteries: {},
			targetCount: () => 0
		});
		const continents = screen.getByRole('region', { name: 'Continents', exact: true });
		await expect
			.element(continents.getByRole('button', { name: 'Europe', exact: true }))
			.toBeVisible();
		const countries = screen.getByRole('region', { name: 'Countries', exact: true });
		await expect
			.element(countries.getByRole('button', { name: 'Germany', exact: true }))
			.toBeVisible();
		await expect.element(screen.getByRole('button', { name: 'Iran' })).not.toBeInTheDocument();
		expect(
			continents.element().compareDocumentPosition(countries.element()) &
				Node.DOCUMENT_POSITION_FOLLOWING
		).toBeTruthy();
	});

	it('opens the selected first map when the country or continent button is pressed', async () => {
		await render(MapRows, {
			groups: [
				{
					country: 'Italy',
					pickerId: 'italy',
					maps: [
						{ id: 'italy-regions', label: 'Regions' },
						{ id: 'italy-provinces', label: 'Provinces' }
					]
				}
			],
			masteries: {},
			targetCount: () => 0
		});

		const italy = document.querySelector<HTMLSelectElement>('#maps-italy-regions')!;
		expect(italy.selectedOptions[0]?.text).toBe('Regions');
		document.querySelector<HTMLButtonElement>('.name')!.click();
		expect(gotoMock).toHaveBeenCalledWith('/map/italy-regions/overview');
	});

	it('changing the combobox remembers and opens that map; the row button keeps opening it', async () => {
		await render(MapRows, {
			groups: [
				{
					country: 'Italy',
					pickerId: 'italy',
					maps: [
						{ id: 'italy-regions', label: 'Regions' },
						{ id: 'italy-provinces', label: 'Provinces' }
					]
				}
			],
			masteries: {},
			targetCount: () => 0
		});

		const italy = document.querySelector<HTMLSelectElement>('#maps-italy-regions')!;
		italy.dispatchEvent(
			new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0 })
		);
		expect(gotoMock).not.toHaveBeenCalled();
		italy.value = 'italy-provinces';
		italy.dispatchEvent(new Event('input', { bubbles: true }));
		expect(gotoMock).not.toHaveBeenCalled();
		italy.dispatchEvent(new Event('change', { bubbles: true }));
		expect(italy.value).toBe('');
		expect(gotoMock).toHaveBeenCalledTimes(1);
		expect(gotoMock).toHaveBeenCalledWith('/map/italy-provinces/overview');
		expect(JSON.parse(localStorage.getItem(MAP_TYPE_SELECTIONS_KEY)!)).toEqual({
			italy: 'italy-provinces'
		});

		// The control returns to a disabled display option, so choosing the
		// remembered map is another real change even though the label matches.
		await expect.poll(() => italy.selectedOptions[0]?.text).toBe('Provinces');
		italy.value = 'italy-provinces';
		italy.dispatchEvent(new Event('change', { bubbles: true }));
		expect(gotoMock).toHaveBeenCalledTimes(2);

		gotoMock.mockClear();
		document.querySelector<HTMLButtonElement>('.name')!.click();
		expect(gotoMock).toHaveBeenCalledWith('/map/italy-provinces/overview');
	});

	it('ignores a remembered map type while the tutorial sandbox is active (#154)', async () => {
		localStorage.setItem(MAP_TYPE_SELECTIONS_KEY, JSON.stringify({ italy: 'italy-provinces' }));
		startTutorialSandbox();
		try {
			await render(MapRows, {
				groups: [
					{
						country: 'Italy',
						pickerId: 'italy',
						maps: [
							{ id: 'italy-regions', label: 'Regions' },
							{ id: 'italy-provinces', label: 'Provinces' }
						]
					}
				],
				masteries: {},
				targetCount: () => 0
			});
			document.querySelector<HTMLButtonElement>('.name')!.click();
			expect(gotoMock).toHaveBeenCalledWith('/map/italy-regions');
		} finally {
			endTutorialSandbox();
		}
	});

	it('opens a single-option map on deliberate pointer activation, but not on focus alone', async () => {
		await render(MapRows, {
			groups: [{ country: 'Croatia', maps: [{ id: 'croatia-regions', label: 'Regions' }] }],
			masteries: {},
			targetCount: () => 0
		});

		const croatia = document.querySelector<HTMLSelectElement>('#maps-croatia-regions')!;
		croatia.focus();
		expect(gotoMock).not.toHaveBeenCalled();

		const activation = new PointerEvent('pointerdown', {
			bubbles: true,
			cancelable: true,
			button: 0
		});
		croatia.dispatchEvent(activation);
		expect(activation.defaultPrevented).toBe(true);
		expect(gotoMock).toHaveBeenCalledWith('/map/croatia-regions/overview');
	});

	it('opens a single-option map on explicit keyboard activation, not arrow navigation', async () => {
		await render(MapRows, {
			groups: [{ country: 'Croatia', maps: [{ id: 'croatia-regions', label: 'Regions' }] }],
			masteries: {},
			targetCount: () => 0
		});

		const croatia = document.querySelector<HTMLSelectElement>('#maps-croatia-regions')!;
		const arrow = new KeyboardEvent('keydown', {
			key: 'ArrowDown',
			bubbles: true,
			cancelable: true
		});
		croatia.dispatchEvent(arrow);
		expect(arrow.defaultPrevented).toBe(false);
		expect(gotoMock).not.toHaveBeenCalled();

		const activation = new KeyboardEvent('keydown', {
			key: 'Enter',
			bubbles: true,
			cancelable: true
		});
		croatia.dispatchEvent(activation);
		expect(activation.defaultPrevented).toBe(true);
		expect(gotoMock).toHaveBeenCalledWith('/map/croatia-regions/overview');
	});

	it('restores a manual choice from local storage', async () => {
		localStorage.setItem(MAP_TYPE_SELECTIONS_KEY, JSON.stringify({ italy: 'italy-provinces' }));
		await render(MapRows, {
			groups: [
				{
					country: 'Italy',
					pickerId: 'italy',
					maps: [
						{ id: 'italy-regions', label: 'Regions' },
						{ id: 'italy-provinces', label: 'Provinces' }
					]
				}
			],
			masteries: {},
			targetCount: () => 0
		});
		expect(
			document.querySelector<HTMLSelectElement>('#maps-italy-regions')!.selectedOptions[0]?.text
		).toBe('Provinces');
	});

	it('falls back to the first listed map when a search filters the remembered one out', async () => {
		localStorage.setItem(MAP_TYPE_SELECTIONS_KEY, JSON.stringify({ italy: 'italy-regions' }));
		const maps = [
			{ id: 'italy-regions', label: 'Regions' },
			{ id: 'italy-towns-100k', label: 'Towns' }
		];
		const props = (shown: typeof maps) => ({
			groups: [{ country: 'Italy', pickerId: 'italy', maps: shown }],
			masteries: {},
			targetCount: () => 0
		});
		const { rerender } = await render(MapRows, props(maps));
		expect(
			document.querySelector<HTMLSelectElement>('#maps-italy-regions')!.selectedOptions[0]?.text
		).toBe('Regions');
		// The search box narrows the list after the page has loaded.
		await rerender(props([maps[1]]));
		const select = document.querySelector<HTMLSelectElement>('#maps-italy-towns-100k')!;
		expect(select.value).toBe('');
		expect(select.selectedOptions[0]?.text).toBe('Towns');
	});
});

describe('MapRows: advanced maps (v0.17)', () => {
	afterEach(() => localStorage.removeItem(MAP_TYPE_SELECTIONS_KEY));

	it('lists the advanced maps after a disabled separator line', async () => {
		await render(MapRows, {
			groups: [
				{
					country: 'Germany',
					maps: [
						{ id: 'germany-states', label: 'States' },
						{ id: 'germany-towns-100k', label: 'Towns' },
						{ id: 'germany-districts-east', label: 'Districts — East', advanced: true },
						{ id: 'germany-towns-east', label: 'Towns — East', advanced: true }
					]
				}
			],
			masteries: {},
			targetCount: () => 0
		});
		const options = [
			...document.querySelectorAll<HTMLOptionElement>('select option:not([hidden])')
		];
		expect(options.map((o) => o.textContent?.trim())).toEqual([
			'States',
			'Towns',
			'──────',
			'Districts — East',
			'Towns — East'
		]);
		expect(options[2].disabled).toBe(true);
		const select = document.querySelector<HTMLSelectElement>('#maps-germany-states')!;
		expect(select.selectedOptions[0]?.text).toBe('States');
		expect([...select.options].filter((option) => option.value === select.value)).toHaveLength(1);
	});

	it('draws no separator for a country without advanced maps', async () => {
		await render(MapRows, {
			groups: [
				{
					country: 'Peru',
					maps: [
						{ id: 'peru-regions', label: 'Regions' },
						{ id: 'peru-towns-100k', label: 'Towns' }
					]
				}
			],
			masteries: {},
			targetCount: () => 0
		});
		expect(
			[...document.querySelectorAll('select option')].some((o) => o.textContent === '──────')
		).toBe(false);
	});
});

describe('MapRows: a detailed map the player has opened (v0.17)', () => {
	afterEach(() => forgetDetailed('germany-districts-east'));

	it('moves in among the normal maps, above the line', async () => {
		recordVisit('germany-districts-east');
		await render(MapRows, {
			groups: [
				{
					country: 'Germany',
					maps: [
						{ id: 'germany-states', label: 'States' },
						{ id: 'germany-towns-100k', label: 'Towns' },
						{ id: 'germany-districts-east', label: 'Districts — East', advanced: true },
						{ id: 'germany-towns-east', label: 'Towns — East', advanced: true }
					]
				}
			],
			masteries: {},
			targetCount: () => 0
		});
		const options = [
			...document.querySelectorAll<HTMLOptionElement>('select option:not([hidden])')
		];
		expect(options.map((o) => o.textContent?.trim())).toEqual([
			'States',
			'Towns',
			'Districts — East',
			'──────',
			'Towns — East'
		]);
	});
});
