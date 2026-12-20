// #378: the start screen's "how to start" line is for a player with nothing
// to suggest. Until saved progress has been read there is no telling a
// first-time player from a returning one, so the line waits for it. Shown on
// mount, it appeared under the bar for every returning player until the
// suggestion replaced it, and the page below jumped back up.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { rate, type CardState } from '@geoclick/srs';
import Home from '../routes/+page.svelte';
import { setLanguage } from './i18n.svelte';
import { recordVisit, setHomeView } from './mapPrefs.svelte';
import { mapTargetIndex } from './mapTargetIndex';
import { createInMemoryProgressRepository, type ProgressRepository } from './progressRepository';

// Saved progress that arrives only when the test lets it, as on a cold start
// of the Windows and Android apps, where the database is opened first.
const held = vi.hoisted(() => ({
	repository: undefined as ProgressRepository | undefined,
	fails: false,
	gate: Promise.resolve(),
	release: () => {}
}));

vi.mock('$app/navigation', () => ({ goto: vi.fn(), afterNavigate: vi.fn() }));
vi.mock('$app/paths', () => ({
	asset: (file: string) => file,
	resolve: (route: string, params: Record<string, string> = {}) =>
		Object.entries(params).reduce((value, [key, text]) => value.replace(`[${key}]`, text), route)
}));
vi.mock('./platform', async (importOriginal) => ({
	...(await importOriginal<typeof import('./platform')>()),
	isNativeShell: async () => false
}));
vi.mock('./progressRepository', async (importOriginal) => {
	const actual = await importOriginal<typeof import('./progressRepository')>();
	return {
		...actual,
		createProgressRepository: async () => {
			if (held.fails) throw new Error('The database could not be opened.');
			const real = held.repository!;
			const delayed =
				<A extends unknown[], R>(read: (...args: A) => Promise<R>) =>
				async (...args: A) => {
					await held.gate;
					return read(...args);
				};
			return {
				...real,
				getCardStates: delayed(real.getCardStates),
				getLastSessionSummary: delayed(real.getLastSessionSummary),
				getMapRecords: delayed(real.getMapRecords)
			};
		}
	};
});

const firstPrompt = () => document.querySelector('.first');

beforeEach(() => {
	setLanguage('en');
	setHomeView('list');
	held.repository = createInMemoryProgressRepository();
	held.fails = false;
	held.gate = new Promise<void>((release) => (held.release = release));
});

afterEach(() => {
	setLanguage('en');
	setHomeView('map');
});

/** Opens the start screen and waits for its first render after mount. */
async function open() {
	const screen = await render(Home);
	await expect.poll(() => screen.container.querySelector('.search')).not.toBeNull();
	return screen;
}

it("keeps the first-timer prompt off a returning player's screen until progress is read (#378)", async () => {
	const repository = held.repository!;
	const targetId = mapTargetIndex.find((entry) => entry.id === 'denmark-regions')!.targetIds[0];
	let known: CardState | undefined;
	for (const date of ['2026-12-16', '2026-12-17', '2026-12-18']) known = rate(known, 'good', date);
	await repository.saveCardState('denmark-regions', { ...known!, targetId });
	recordVisit('denmark-regions');

	const screen = await open();
	// One unfinished round is saved: the player is coming back, not starting.
	expect(await repository.getCardStates('denmark-regions')).toHaveLength(1);
	expect(firstPrompt()).toBeNull();

	held.release();
	await expect.element(screen.getByTestId('suggestion')).toHaveTextContent(/Continue Denmark/);
	expect(firstPrompt()).toBeNull();
});

// #404: after one clean round no name is known, and the line used to read
// "0 / N known" for it.
it('counts the names on their way in the suggestion (#404)', async () => {
	const repository = held.repository!;
	const denmark = mapTargetIndex.find((entry) => entry.id === 'denmark-regions')!;
	for (const targetId of denmark.targetIds) {
		await repository.saveCardState('denmark-regions', {
			...rate(undefined, 'good', '2026-12-18'),
			targetId
		});
	}
	recordVisit('denmark-regions');
	const screen = await open();
	held.release();
	await expect
		.element(screen.getByTestId('suggestion'))
		.toHaveTextContent(
			`Continue Denmark — Regions — 0 known · ${denmark.targetIds.length} on the way`
		);
});

it('shows the prompt to a first-time player once progress is in', async () => {
	const screen = await open();
	expect(firstPrompt()).toBeNull();

	held.release();
	await expect
		.element(screen.getByText('Pick a map. Choose a name, then tap where it belongs.'))
		.toBeVisible();
	await expect
		.element(screen.getByRole('link', { name: /Play Italy — Regions/ }))
		.toHaveAttribute('href', '/map/italy-regions/quiz');
	expect(screen.container.querySelector('[data-testid="suggestion"]')).toBeNull();
});

it('shows the prompt when saved progress cannot be opened', async () => {
	held.fails = true;
	const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
	try {
		const screen = await open();
		await expect.element(screen.getByRole('link', { name: /Play Italy — Regions/ })).toBeVisible();
		expect(error).toHaveBeenCalledTimes(1);
	} finally {
		error.mockRestore();
	}
});
