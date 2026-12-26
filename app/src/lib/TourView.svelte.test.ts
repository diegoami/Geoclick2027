import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import TourView from './TourView.svelte';
import { riverView } from './riverViews.fixture';
import { getLanguage, setLanguage, type Language } from './i18n.svelte';

const fixture = vi.hoisted(() => ({ load: undefined as (() => void) | undefined }));
vi.mock('$app/navigation', () => ({ goto: vi.fn(), afterNavigate: vi.fn() }));
vi.mock('$app/paths', () => ({ asset: (file: string) => file, resolve: (route: string) => route }));
vi.mock('maplibre-gl', async () => ({
	Popup: (await import('./riverViews.fixture')).riverView.Popup
}));
vi.mock('./geoclickMap', async () => {
	const { riverView } = await import('./riverViews.fixture');
	return {
		fetchMapDefAndStyle: async () => ({ mapDef: riverView.mapDef, style: {} }),
		createMap(container: HTMLElement) {
			const result = riverView.createMap(container);
			result.map.once = (type, callback) => {
				if (type === 'load') fixture.load = callback;
			};
			return result;
		}
	};
});
vi.mock('./tour', async () => {
	const { riverView } = await import('./riverViews.fixture');
	return {
		fetchTour: async () => ({
			mapId: riverView.mapId,
			steps: riverView.targets.map(({ id }) => ({ targetId: id, dwellMs: 300 }))
		})
	};
});
vi.mock('./facts', async (importOriginal) => ({
	...(await importOriginal<typeof import('./facts')>()),
	fetchFacts: async () => ({})
}));

const LANGUAGE_KEY = 'geoclick:language:v1';
let previousLanguage: Language;
let previousPreference: string | null;

beforeEach(() => {
	fixture.load = undefined;
	previousLanguage = getLanguage();
	previousPreference = localStorage.getItem(LANGUAGE_KEY);
	// These accessibility queries use English regardless of browser preferences.
	setLanguage('en');
});
afterEach(() => {
	setLanguage(previousLanguage);
	if (previousPreference === null) localStorage.removeItem(LANGUAGE_KEY);
	else localStorage.setItem(LANGUAGE_KEY, previousPreference);
});

it('keeps the tour paused through map loading, manual steps, speed changes, and the final stop', async () => {
	const screen = await render(TourView, { mapId: riverView.mapId });
	const play = screen.getByRole('button', { name: '▶ Play' });
	const next = screen.getByRole('button', { name: 'Next ›' });
	const prev = screen.getByRole('button', { name: '‹ Prev' });
	const step = (index: number) => screen.getByRole('status', { name: `Step ${index} of 3` });
	await screen.getByRole('button', { name: 'Pause' }).click();
	await next.click();
	fixture.load!();
	await expect.element(step(2)).toBeVisible();
	await expect.element(play).toBeVisible();
	await prev.click();
	await next.click();
	await next.click();
	await expect.element(step(3)).toBeVisible();
	await expect.element(next).toBeDisabled();
	await screen.getByRole('combobox', { name: 'Tour speed' }).selectOptions('3');
	await prev.click();
	await new Promise((resolve) => setTimeout(resolve, 400));
	await expect.element(step(2)).toBeVisible();
	await play.click();
	await expect.element(step(3)).toBeVisible();
});
