// #393: in Known too, a tap on a name means the river it names. On a Rivers
// map the collision pass moves the names off their courses, so a tap on a
// name used to reach whatever course ran there, or nothing.
import { beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import MapView from './MapView.svelte';
import { riverView } from './riverViews.fixture';
import { clearNameOverrides, nameOverride } from './mapPrefs.svelte';
import { setLanguage } from './i18n.svelte';
import { rate } from '@geoclick/srs';
import { createInMemoryProgressRepository } from './progressRepository';

vi.mock('$app/navigation', () => ({ goto: vi.fn(), afterNavigate: vi.fn() }));
vi.mock('$app/paths', () => ({
	asset: (file: string) => file,
	resolve: (route: string, params: Record<string, string> = {}) =>
		Object.entries(params).reduce((value, [key, text]) => value.replace(`[${key}]`, text), route)
}));
vi.mock('maplibre-gl', async () => {
	const { riverView: view } = await import('./riverViews.fixture');
	return { Popup: view.Popup };
});
vi.mock('./geoclickMap', async () => {
	const { riverView: view } = await import('./riverViews.fixture');
	return {
		fetchMapDefAndStyle: async () => ({ mapDef: view.mapDef, style: {} }),
		createMap: view.createMap
	};
});
vi.mock('./progressRepository', async (importOriginal) => {
	const actual = await importOriginal<typeof import('./progressRepository')>();
	return {
		...actual,
		createProgressRepository: async () => repository
	};
});
vi.mock('./facts', async (importOriginal) => {
	const actual = await importOriginal<typeof import('./facts')>();
	const { riverView: view } = await import('./riverViews.fixture');
	return {
		...actual,
		fetchFacts: async () =>
			Object.fromEntries(
				view.targets.map((t) => [t.id, { hooks: [`${t.name} is a river of the fixture.`] }])
			)
	};
});
// The collision pass measures the real map; here the fixture places the names.
vi.mock('./labelCollision', async (importOriginal) => ({
	...(await importOriginal<typeof import('./labelCollision')>()),
	registerLabel: () => {}
}));

let repository = createInMemoryProgressRepository();

beforeEach(() => {
	riverView.handlers = {};
	riverView.loaded = false;
	setLanguage('en');
	repository = createInMemoryProgressRepository();
	clearNameOverrides(riverView.mapId);
});

const card = () => document.querySelector('[data-testid="fact-card"]')?.textContent ?? '';
const names = () =>
	[...document.querySelectorAll('.maplibregl-popup-content')].map((e) => e.textContent);

it("answers a tap on a river's name with that river, not with the course under the name (#393)", async () => {
	await render(MapView, { mapId: riverView.mapId });
	await expect.poll(() => riverView.handlers.click?.length ?? 0).toBe(1);
	await expect.poll(() => riverView.loaded).toBe(true);

	riverView.click(300, 300); // the Alpha's course: its name shows, with its card
	await expect.poll(card).toContain('Alpha');
	expect(names()).toEqual(['Alpha']);

	riverView.click(300, 270); // the Alpha's name, with the Beta's course under it
	// The Alpha is put away; the Beta, whose course runs there, is not shown;
	// and a tap that puts a name away opens no card.
	await expect.poll(names).toEqual([]);
	expect(card()).toBe('');
});

it('clears displayed labels without changing earned progress', async () => {
	const alpha = { ...rate(undefined, 'good', '2026-12-23'), targetId: 'river-alpha' };
	await repository.saveCardState(riverView.mapId, alpha);
	const screen = await render(MapView, { mapId: riverView.mapId });
	await expect.poll(names).toEqual(['Alpha']);

	riverView.click(300, 520);
	await expect.poll(names).toEqual(['Alpha', 'Gamma']);

	await screen.getByRole('button', { name: 'Clear', exact: true }).click();
	await expect.poll(names).toEqual([]);
	expect(card()).toBe('');
	expect(await repository.getCardStates(riverView.mapId)).toEqual([alpha]);
	expect(nameOverride(riverView.mapId, 'river-gamma')).toBeUndefined();
	expect(screen.getByRole('link', { name: 'Learn' })).toBeVisible();

	riverView.click(300, 300);
	await expect.poll(names).toEqual(['Alpha']);
});
