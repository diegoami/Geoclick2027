// A map's standing bar (FT-65, docs/PLAN_V0.10.md). Runs in the browser
// project: the bar is DOM, and the accessible name comes from the dictionary.
import { beforeEach, describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import KnownProgress from './KnownProgress.svelte';
import { setLanguage } from './i18n.svelte';

describe('KnownProgress', () => {
	beforeEach(() => setLanguage('en'));

	it('shows nothing until a name has taken the first step', async () => {
		// The line used to read "0 / 49 known" on a map that had been played
		// but had no name at a clean streak yet; a bar at zero is worse.
		const screen = await render(KnownProgress, { known: 0, total: 49 });
		expect(screen.container.querySelector('[role="progressbar"]')).toBeNull();
	});

	it('draws a bar as soon as a name is seen once (#404)', async () => {
		// One clean round on a map never played: every name seen, none known.
		// Until #404 this showed no bar at all.
		const screen = await render(KnownProgress, { known: 0, seen: 14, total: 14 });
		const bar = screen.container.querySelector('[role="progressbar"]')!;
		expect(bar.getAttribute('aria-valuenow')).toBe('14');
		expect(bar.getAttribute('aria-label')).toBe('0 known · 14 on the way, of 14 names');
		const fills = [...bar.querySelectorAll<HTMLElement>('.known-bar-fill')];
		expect(fills.map((fill) => fill.style.width)).toEqual(['0%', '0%', '100%']);
		expect(fills[2].classList.contains('faint')).toBe(true);
	});

	it('fills in the three strengths of the Known map, in order (#404)', async () => {
		const screen = await render(KnownProgress, { known: 2, nearly: 1, seen: 3, total: 20 });
		const bar = screen.container.querySelector('[role="progressbar"]')!;
		expect(bar.getAttribute('aria-valuenow')).toBe('6');
		expect(bar.getAttribute('aria-label')).toBe('2 known · 4 on the way, of 20 names');
		const fills = [...bar.querySelectorAll<HTMLElement>('.known-bar-fill')];
		expect(fills.map((fill) => [fill.style.left, fill.style.width])).toEqual([
			['0%', '10%'],
			['10%', '5%'],
			['15%', '15%']
		]);
		expect(fills[1].classList.contains('lighter')).toBe(true);
		expect(fills[2].classList.contains('faint')).toBe(true);
	});

	it('draws the bar, with the count as its accessible name', async () => {
		const screen = await render(KnownProgress, { known: 3, total: 6 });
		const bar = screen.container.querySelector('[role="progressbar"]')!;
		expect(bar.getAttribute('aria-valuenow')).toBe('3');
		expect(bar.getAttribute('aria-valuemax')).toBe('6');
		expect(bar.getAttribute('aria-label')).toBe('3 known · 0 on the way, of 6 names');
		expect(bar.querySelector<HTMLElement>('.known-bar-fill')!.style.width).toBe('50%');
	});

	it('marks a map with nothing left to learn as done', async () => {
		const screen = await render(KnownProgress, { known: 4, total: 4, allKnown: true });
		expect(screen.container.querySelector('.known-bar')!.classList.contains('all-known')).toBe(
			true
		);
	});

	it('cannot be pushed past its bounds by a bad caller', async () => {
		// A map always has targets, and `loadHomeProgress` bounds known by
		// total - but the component takes arbitrary props.
		const none = await render(KnownProgress, { known: 5, total: 0 });
		expect(none.container.querySelector('[role="progressbar"]')).toBeNull();
		const negative = await render(KnownProgress, { known: -1, total: 4 });
		expect(negative.container.querySelector('[role="progressbar"]')).toBeNull();
		const over = await render(KnownProgress, { known: 5, total: 4 });
		const bar = over.container.querySelector('[role="progressbar"]')!;
		expect(bar.getAttribute('aria-valuenow')).toBe('4');
		expect(bar.querySelector<HTMLElement>('.known-bar-fill')!.style.width).toBe('100%');
	});
});
