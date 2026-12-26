import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import '../app.css';
import '../appearance.css';

const { gotoMock } = vi.hoisted(() => ({ gotoMock: vi.fn() }));
vi.mock('$app/navigation', () => ({ goto: gotoMock, afterNavigate: vi.fn() }));
vi.mock('$app/paths', () => ({
	asset: (file: string) => file,
	resolve: (route: string, params: Record<string, string> = {}) =>
		Object.entries(params).reduce((path, [key, value]) => path.replace(`[${key}]`, value), route)
}));

import MapNav from './MapNav.svelte';
import VersionBadge from './VersionBadge.svelte';
import { setLanguage } from './i18n.svelte';
import { dispatch as tutorialDispatch } from './tutorial.svelte';
import { flushSync } from 'svelte';
import {
	forgetDetailed,
	isSeenDetailed,
	recordVisit,
	setDetailedMapsShown,
	setMapNavHidden
} from './mapPrefs.svelte';

describe('MapNav sibling map buttons', () => {
	it('preserves horizontal padding while reducing vertical padding on all top controls', async () => {
		const original = document.documentElement.style.fontSize;
		try {
			document.documentElement.style.fontSize = '200%';
			setLanguage('en');
			const screen = await render(MapNav, {
				mapId: 'italy-regions',
				mapName: 'Italy',
				active: 'quiz'
			});
			const rootSize = parseFloat(getComputedStyle(document.documentElement).fontSize);
			for (const [selector, rightRem] of [
				['.map-type-btn', 0.6],
				['.detailed-toggle', 0.55],
				['.terrain-btn', 0.55],
				['[data-testid=sound-toggle]', 0.55],
				['.tutorial-btn', 0.55],
				['.lang-button', 0.4]
			] as const) {
				const button = screen.container.querySelector<HTMLElement>(selector)!;
				expect(button, selector).not.toBeNull();
				const style = getComputedStyle(button);
				expect(parseFloat(style.paddingRight), selector).toBeCloseTo(rootSize * rightRem);
				expect(parseFloat(style.paddingTop), selector).toBeLessThanOrEqual(2);
			}
			const language = getComputedStyle(screen.container.querySelector('.lang-button')!);
			expect(parseFloat(language.paddingLeft)).toBeCloseTo(rootSize * 0.5);
		} finally {
			document.documentElement.style.fontSize = original;
		}
	});
	it('starts with Settings collapsed and can show and hide its controls', async () => {
		setLanguage('en');
		const screen = await render(MapNav, {
			mapId: 'italy-regions',
			mapName: 'Italy',
			active: 'quiz'
		});
		const panel = screen.container.querySelector<HTMLDetailsElement>('.settings-panel')!;
		const appearance = screen.container.querySelector<HTMLButtonElement>('.appearance-button')!;
		expect(panel.open).toBe(false);
		await expect
			.element(screen.container.querySelector<HTMLElement>('.detailed-toggle')!)
			.not.toBeVisible();
		await expect.element(appearance).not.toBeVisible();
		await screen.getByText('Settings', { exact: true }).click();
		expect(panel.open).toBe(true);
		await expect.element(appearance).toBeVisible();
		await screen.getByText('Settings', { exact: true }).click();
		expect(panel.open).toBe(false);
		await expect
			.element(screen.container.querySelector<HTMLElement>('.detailed-toggle')!)
			.not.toBeVisible();
		await expect.element(appearance).not.toBeVisible();
	});
	afterEach(() => {
		gotoMock.mockClear();
		setLanguage('en');
		setDetailedMapsShown(false);
	});

	it('orders the activities and opens another map in Overview from a Quiz', async () => {
		await render(MapNav, {
			mapId: 'italy-regions',
			mapName: 'Italy — Regions',
			active: 'quiz'
		});

		const activities = document.querySelectorAll('.nav-btn--action');
		expect(Array.from(activities, (link) => link.textContent?.trim())).toEqual([
			'Overview',
			'Learn',
			'Quiz',
			'Tour'
		]);
		expect(activities[2]).toHaveAttribute('aria-current', 'page');
		document.querySelector<HTMLButtonElement>('.map-type-btn[data-map-id="italy-rivers"]')!.click();
		expect(gotoMock).toHaveBeenCalledWith('/map/italy-rivers/overview');
	});

	it('offers only maps from the current country and keeps Overview on another map', async () => {
		await render(MapNav, {
			mapId: 'italy-provinces',
			mapName: 'Italy — Provinces',
			active: 'overview'
		});

		const group = document.querySelector<HTMLDivElement>('.map-type-scroll[role="group"]');
		expect(group).not.toBeNull();
		expect(group).toHaveAttribute('aria-label', 'Map type for Italy');
		// Wraps instead of scrolling, so a row that fits never has a scrollbar.
		expect(getComputedStyle(group!).overflowX).toBe('visible');
		expect(getComputedStyle(group!).flexWrap).toBe('wrap');
		const buttons = [...group!.querySelectorAll<HTMLButtonElement>('.map-type-btn')];
		// The open map is an advanced one, so it is listed with the standard maps;
		// the other provinces maps are not (v0.17).
		expect(buttons.map((button) => button.dataset.mapId)).toEqual([
			'italy-regions',
			'italy-towns-100k',
			'italy-rivers',
			'italy-provinces'
		]);
		expect(buttons.map((button) => button.textContent?.trim())).toEqual([
			'Regions',
			'Towns',
			'Rivers',
			'Provinces'
		]);
		expect(
			buttons.find((button) => button.getAttribute('aria-pressed') === 'true')?.textContent
		).toBe('Provinces');
		expect(document.querySelector('.map-type-row .star')).not.toBeNull();

		buttons[0].click();
		expect(gotoMock).toHaveBeenCalledWith('/map/italy-regions/overview');
		buttons[2].click();
		expect(gotoMock).toHaveBeenLastCalledWith('/map/italy-rivers/overview');
	});

	it('leaves the advanced maps out of the row while a standard map is open', async () => {
		await render(MapNav, {
			mapId: 'germany-states',
			mapName: 'Germany — States',
			active: 'overview'
		});

		const buttons = [...document.querySelectorAll<HTMLButtonElement>('.map-type-btn')];
		expect(buttons.map((button) => button.dataset.mapId)).toEqual([
			'germany-states',
			'germany-towns-100k',
			'germany-rivers'
		]);
	});

	it('offers the continent maps as map-type buttons', async () => {
		await render(MapNav, {
			mapId: 'europe-countries',
			mapName: 'Europe — Countries',
			active: 'overview'
		});

		const group = document.querySelector<HTMLDivElement>('.map-type-scroll[role="group"]');
		expect(group).not.toBeNull();
		expect(group).toHaveAttribute('aria-label', 'Map type for Europe');
		const buttons = [...group!.querySelectorAll<HTMLButtonElement>('.map-type-btn')];
		expect(buttons.map((button) => button.dataset.mapId)).toEqual([
			'europe-countries',
			'europe-capitals',
			'europe-cities',
			'europe-rivers'
		]);
		expect(
			buttons.find((button) => button.getAttribute('aria-pressed') === 'true')?.textContent
		).toBe('Countries');
		expect(document.querySelector('.map-label')).toBeNull();

		buttons[1].click();
		expect(gotoMock).toHaveBeenCalledWith('/map/europe-capitals/overview');
	});

	it('keeps the map title when the country has no map switcher', async () => {
		// After v0.20 every catalog country has 2+ maps, so the no-switcher
		// branch in MapNav.svelte is reached when the rendered mapId does not
		// match any group (mapGroups.find returns undefined). Guard the
		// {:else} path the same way the previous one-map fixture did.
		await render(MapNav, {
			mapId: 'synthetic-no-switcher',
			mapName: 'Atlantis — Regions',
			active: 'explore'
		});

		expect(document.querySelector('.map-type-scroll')).toBeNull();
		expect(document.querySelector('.map-label')).not.toBeNull();
	});

	it('shows the detailed maps once "Show detailed maps" is ticked', async () => {
		await render(MapNav, {
			mapId: 'germany-states',
			mapName: 'Germany — States',
			active: 'overview'
		});
		const ids = () =>
			[...document.querySelectorAll<HTMLButtonElement>('.map-type-btn')].map(
				(b) => b.dataset.mapId
			);
		expect(ids()).toEqual(['germany-states', 'germany-towns-100k', 'germany-rivers']);

		(document.querySelector('.settings-panel > summary') as HTMLElement).click();
		const box = document.querySelector<HTMLInputElement>('.detailed-toggle input');
		expect(box).not.toBeNull();
		expect(box!.checked).toBe(false);
		box!.click();
		await vi.waitFor(() => expect(ids().length).toBeGreaterThan(2));
		expect(ids()).toContain('germany-districts-north');
		expect(ids()).toContain('germany-towns-center');

		box!.click();
		await vi.waitFor(() =>
			expect(ids()).toEqual(['germany-states', 'germany-towns-100k', 'germany-rivers'])
		);
	});

	it('keeps Singapore detail discovery available before a visit and after hiding it (#249)', async () => {
		setLanguage('en');
		setDetailedMapsShown(false);
		forgetDetailed('singapore-planning-areas');
		await render(MapNav, {
			mapId: 'singapore-regions',
			mapName: 'Singapore — Regions',
			active: 'explore'
		});
		const ids = () =>
			[...document.querySelectorAll<HTMLElement>('[data-map-id]')].map((el) => el.dataset.mapId);
		expect(ids()).toEqual(['singapore-regions']);
		(document.querySelector('.settings-panel > summary') as HTMLElement).click();
		const box = document.querySelector<HTMLInputElement>('.detailed-toggle input')!;
		expect(box).not.toBeNull();
		box.click();
		await vi.waitFor(() => expect(ids()).toContain('singapore-planning-areas'));
		recordVisit('singapore-planning-areas');
		box.click();
		await vi.waitFor(() =>
			expect(document.querySelector('[data-forget-id="singapore-planning-areas"]')).not.toBeNull()
		);
		(
			document.querySelector('[data-forget-id="singapore-planning-areas"]') as HTMLButtonElement
		).click();
		await vi.waitFor(() => expect(ids()).toEqual(['singapore-regions']));
		expect(document.querySelector('.detailed-toggle input')).not.toBeNull();
		box.click();
		await vi.waitFor(() => expect(ids()).toContain('singapore-planning-areas'));
		forgetDetailed('singapore-planning-areas');
	});

	it('gives each map mode a title that follows language changes (#250)', async () => {
		setLanguage('en');
		await render(MapNav, {
			mapId: 'singapore-regions',
			mapName: 'Singapore — Regions',
			active: 'overview'
		});
		await vi.waitFor(() =>
			expect(document.title).toBe('Singapore — Regions · Overview · Geoclick')
		);
		setLanguage('de');
		await vi.waitFor(() =>
			expect(document.title).toBe('Singapore — Regions · Übersicht · Geoclick')
		);
		setLanguage('it');
		await vi.waitFor(() =>
			expect(document.title).toBe('Singapore — Regions · Panoramica · Geoclick')
		);
	});

	it('keeps the version above the map navigation', async () => {
		await render(MapNav, { mapId: 'singapore-regions', mapName: 'Singapore', active: 'overview' });
		await render(VersionBadge);
		const badge = document.querySelector<HTMLElement>('.version-badge')!;
		const nav = document.querySelector<HTMLElement>('.nav-overlay')!;
		expect(badge.getBoundingClientRect().bottom).toBeLessThanOrEqual(
			nav.getBoundingClientRect().top
		);
	});

	it('has no toggle for a country without detailed maps', async () => {
		await render(MapNav, {
			mapId: 'chile-regions',
			mapName: 'Chile — Regions',
			active: 'overview'
		});
		expect(document.querySelector('.detailed-toggle')).toBeNull();
	});

	it('keeps a detailed map in the row once the player has opened it', async () => {
		recordVisit('germany-districts-north');
		await render(MapNav, {
			mapId: 'germany-states',
			mapName: 'Germany — States',
			active: 'overview'
		});
		const ids = [...document.querySelectorAll<HTMLButtonElement>('.map-type-btn')].map(
			(b) => b.dataset.mapId
		);
		expect(ids).toEqual([
			'germany-states',
			'germany-towns-100k',
			'germany-rivers',
			'germany-districts-north'
		]);
	});

	it('puts a detailed map away again with its X', async () => {
		recordVisit('germany-districts-west');
		await render(MapNav, {
			mapId: 'germany-states',
			mapName: 'Germany — States',
			active: 'overview'
		});
		const ids = () =>
			[...document.querySelectorAll<HTMLButtonElement>('.map-type-btn')].map(
				(b) => b.dataset.mapId
			);
		expect(ids()).toContain('germany-districts-west');
		// Only the maps that are there because they were opened carry an X.
		const x = document.querySelector<HTMLButtonElement>(
			'[data-forget-id="germany-districts-west"]'
		);
		expect(x).not.toBeNull();
		expect(document.querySelector('[data-forget-id="germany-states"]')).toBeNull();
		x!.click();
		await vi.waitFor(() => expect(ids()).not.toContain('germany-districts-west'));
		expect(isSeenDetailed('germany-districts-west')).toBe(false);
	});

	it('shows no X while the tick shows every detailed map', async () => {
		recordVisit('germany-districts-west');
		setDetailedMapsShown(true);
		await render(MapNav, {
			mapId: 'germany-states',
			mapName: 'Germany — States',
			active: 'overview'
		});
		expect(document.querySelector('.map-type-x')).toBeNull();
	});
});

it('keeps the badge with tutorial-forced visible controls even when the map preference is hidden', async () => {
	const seenBefore = localStorage.getItem('geoclick:tutorial-seen:v1');
	const badge = await render(VersionBadge, { onMap: true });
	tutorialDispatch({ type: 'start' });
	await new Promise((resolve) => requestAnimationFrame(resolve));
	setMapNavHidden(true);
	flushSync();
	try {
		expect(document.querySelector<HTMLElement>('.version-badge')!.hidden).toBe(false);
	} finally {
		tutorialDispatch({ type: 'skip' });
		if (seenBefore === null) localStorage.removeItem('geoclick:tutorial-seen:v1');
		else localStorage.setItem('geoclick:tutorial-seen:v1', seenBefore);
		setMapNavHidden(false);
		badge.unmount();
	}
});
