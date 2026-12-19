// #393: on a Rivers map the collision pass moves the names off their courses,
// and only the courses, 14 px wide, answered a tap. A tap on a name now opens
// that river's card, even where another river's course runs under the name.
import { expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import OverviewView from './OverviewView.svelte';
import { riverView } from './riverViews.fixture';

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

const card = () => document.querySelector('[data-testid="fact-card"]')?.textContent ?? '';
const names = () =>
	[...document.querySelectorAll('.maplibregl-popup-content')].map((e) => e.textContent);

it('opens the card of the river whose name was tapped, whatever runs under the name (#393)', async () => {
	await render(OverviewView, { mapId: riverView.mapId });
	await expect.poll(() => names().sort()).toEqual(['Alpha', 'Beta', 'Gamma']);

	riverView.click(300, 270); // the Alpha's name, with the Beta's course under it
	await expect.poll(card).toContain('Alpha');

	riverView.click(300, 520); // the Gamma's course, away from every name
	await expect.poll(card).toContain('Gamma');

	riverView.click(100, 450); // neither a river nor a name
	await new Promise((resolve) => setTimeout(resolve, 200));
	expect(card()).toContain('Gamma');
});
