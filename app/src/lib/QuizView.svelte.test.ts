// FT-59: one test across QuizView's own seams - the drop and its grading,
// the save, leaving mid-round and coming back, and the summary saved once.
// The parts are unit-tested alone (quizDrop, difficulty, quizRound, the
// scheduler, the engine); this is the component that wires them together.
//
// MapLibre is replaced by a small fake: regions are fixed rectangles in
// container px, and the projection is the identity, so a target's centroid
// is its point on screen. Geometry stays in the pure tests.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { rate } from '@geoclick/srs';
import QuizView from './QuizView.svelte';
import { createAccountProgressRepository } from './accountProgressRepository';
import { IndexedDbProgressJournal } from './indexedDbProgressJournal';
import { setLanguage } from './i18n.svelte';
import { createInMemoryProgressRepository, todayLocalDate } from './progressRepository';
import type { ProgressRepository, QuizProgressWriter } from './progressRepository';
import { forgetRound } from './quizRound';
import { quizMode, setQuizMode } from './mapPrefs.svelte';
import type { MapDefinition } from './mapDefinition';

const fake = vi.hoisted(() => {
	type Point = [number, number];
	const NAMES = ['Alpha', 'Beta', 'Gamma', 'Delta', 'Epsilon', 'Zeta', 'Eta', 'Theta'];
	const MORE = ['Iota', 'Kappa', 'Lambda', 'Mu', 'Nu', 'Xi', 'Omicron', 'Pi'];
	// Sixteen regions, 70 px squares 20 px apart. Two placed still leaves
	// more than a hand of ten, so which names the tray offers is something a
	// resume can get wrong.
	const targets = [...NAMES, ...MORE].map((name, i) => {
		const left = 20 + (i % 4) * 90;
		const top = 80 + Math.floor(i / 4) * 90;
		return {
			id: name.toLowerCase(),
			name,
			type: 'region' as const,
			tier: 0,
			aliases: [],
			centroid: [left + 35, top + 35] as [number, number],
			bbox: [left, top, left + 70, top + 70] as [number, number, number, number],
			spine: {
				curve: [
					[left + 2, top + 35],
					[left + 35, top + 30],
					[left + 68, top + 35]
				] as [[number, number], [number, number], [number, number]],
				aspect: 1
			},
			colorIndex: i % 6
		};
	});
	const mapDef = {
		id: 'ft59-test',
		name: 'Test map',
		country: 'test',
		attribution: '',
		tiles: '',
		targets,
		tourOrder: targets.map((t) => t.id)
	};

	// A Rivers map (#381): sixteen straight courses 20 px apart, further than
	// the 13 px an answer may be off. As in the bundled files a river's id is
	// a slug and its course is named, so the river hit and the river asked
	// for are not the same string.
	const RIVER_NAMES = [...NAMES, ...MORE];
	const courseY = (name: string) => 70 + RIVER_NAMES.indexOf(name) * 20;
	const riverTargets = RIVER_NAMES.map((name) => ({
		id: 'river-' + name.toLowerCase(),
		name,
		type: 'river' as const,
		tier: 1,
		aliases: [],
		centroid: [220, courseY(name)] as [number, number],
		bbox: [40, courseY(name), 400, courseY(name)] as [number, number, number, number]
	}));
	const riverMapDef: MapDefinition = {
		id: 'test-rivers',
		name: 'Test rivers',
		country: 'test',
		attribution: '',
		tiles: '',
		targets: riverTargets,
		tourOrder: riverTargets.map((t) => t.id),
		bounds: [40, 70, 400, courseY(MORE[MORE.length - 1])],
		riverLines: riverTargets.map((target) => ({
			id: target.name,
			geometry: {
				type: 'MultiLineString',
				coordinates: [
					[
						[40, courseY(target.name)],
						[400, courseY(target.name)]
					]
				]
			}
		}))
	};

	const state = {
		container: undefined as HTMLElement | undefined,
		repository: undefined as ProgressRepository | undefined,
		// The map to open instead of the region map, for one test.
		mapDef: undefined as MapDefinition | undefined,
		// The map's own listeners (a tap on the map, #260), by event type.
		handlers: {} as Record<string, ((e: { point: { x: number; y: number } }) => void)[]>,
		// The place lit up by quizHover: the one Name-it mode asks about (#264).
		hovered: undefined as string | undefined
	};

	const inRect = (x0: number, y0: number, x1: number, y1: number) =>
		targets
			.filter(({ bbox: [l, t, r, b] }) => x1 >= l && x0 <= r && y1 >= t && y0 <= b)
			.map((t) => ({ properties: { name: t.name } }));

	function createMap(container: HTMLElement) {
		state.container = container;
		const map = {
			getContainer: () => container,
			getCanvasContainer: () => container,
			once: (type: string, fn: () => void) => {
				if (type === 'load') queueMicrotask(fn);
			},
			on: (type: string, fn: unknown) => {
				if (typeof fn === 'function') (state.handlers[type] ??= []).push(fn as never);
				return map;
			},
			off: () => map,
			// A point, or a box [[x0, y0], [x1, y1]] for the drop tolerance.
			queryRenderedFeatures: (at: Point | [Point, Point]) => {
				const [[x0, y0], [x1, y1]] = (typeof at[0] === 'number' ? [at, at] : at) as [Point, Point];
				return inRect(x0, y0, x1, y1);
			},
			project: ([x, y]: [number, number]) => ({ x, y }),
			setFeatureState: ({ id }: { id: string }, value: { quizHover?: boolean }) => {
				if (value.quizHover) state.hovered = id;
				else if (value.quizHover === false && state.hovered === id) state.hovered = undefined;
			},
			easeTo: () => map,
			fitBounds: () => map,
			remove: () => {}
		};
		const terrain = { setVisible: async () => {}, refreshLabels: () => {} };
		return { map, terrain };
	}

	// maplibregl.Popup, as far as QuizView and the collision pass use it: an
	// element in the map container, which is where the names are read back.
	class Popup {
		private readonly el = document.createElement('div');
		constructor({ className = '' }: { className?: string }) {
			this.el.className = `maplibregl-popup ${className}`;
		}
		setLngLat() {
			return this;
		}
		setText(text: string) {
			this.el.textContent = text;
			return this;
		}
		addTo(map: { getContainer(): HTMLElement }) {
			map.getContainer().append(this.el);
			return this;
		}
		getElement() {
			return this.el;
		}
		setOffset() {
			return this;
		}
		remove() {
			this.el.remove();
			return this;
		}
	}

	return { mapDef, riverMapDef, courseY, state, createMap, Popup };
});

vi.mock('maplibre-gl', () => ({
	Popup: fake.Popup,
	// Pick the name' "?" on the asked place (#264): an element in the container.
	Marker: class {
		private readonly el: HTMLElement;
		constructor({ element }: { element: HTMLElement }) {
			this.el = element;
		}
		setLngLat() {
			return this;
		}
		addTo(map: { getContainer(): HTMLElement }) {
			map.getContainer().append(this.el);
			return this;
		}
		remove() {
			this.el.remove();
		}
	}
}));
vi.mock('./geoclickMap', () => ({
	fetchMapDefAndStyle: async () => ({ mapDef: fake.state.mapDef ?? fake.mapDef, style: {} }),
	createMap: fake.createMap
}));
vi.mock('./progressRepository', async (importOriginal) => {
	const actual = await importOriginal<typeof import('./progressRepository')>();
	return {
		...actual,
		loadPlayableCardStates: async (mapId: string) => ({
			repository: fake.state.repository!,
			cardStates: await fake.state.repository!.getCardStates(mapId),
			failed: false
		})
	};
});
vi.mock('./facts', async (importOriginal) => ({
	...(await importOriginal<typeof import('./facts')>()),
	fetchFacts: async () =>
		Object.fromEntries(
			fake.mapDef.targets.map((t) => [t.id, { hooks: [`${t.name} is named after a river.`] }])
		)
}));

const MAP_ID = fake.mapDef.id;
const slipNames = () =>
	[...document.querySelectorAll('.slip')].map((s) => s.textContent?.trim() ?? '');
const placedNames = () =>
	[...fake.state.container!.querySelectorAll('.maplibregl-popup')].map((p) => p.textContent);

/** Lets the named slip go at a point of the map container, in px. pointerId 1
 * is the mouse's own: setPointerCapture rejects a synthetic touch. */
function dropAt(name: string, x: number, y: number) {
	const slip = [...document.querySelectorAll<HTMLElement>('.slip')].find(
		(s) => s.textContent?.trim() === name
	)!;
	const box = fake.state.container!.getBoundingClientRect();
	const from = slip.getBoundingClientRect();
	const event = (type: string, clientX: number, clientY: number) =>
		new PointerEvent(type, {
			bubbles: true,
			cancelable: true,
			pointerId: 1,
			pointerType: 'mouse',
			clientX,
			clientY
		});
	slip.dispatchEvent(event('pointerdown', from.left + 5, from.top + 5));
	slip.dispatchEvent(event('pointerup', box.left + x, box.top + y));
}

/** Drags the named slip onto a region, the way a mouse does. */
async function drop(name: string, onto: string) {
	const target = fake.mapDef.targets.find((t) => t.name === onto)!;
	dropAt(name, target.centroid[0], target.centroid[1]);
	await expect.poll(() => slipNames()).not.toContain(name);
}

/** A tap on the map at a target's centroid, as MapLibre reports it (#260). */
function tapMap(onto: string) {
	const target = fake.mapDef.targets.find((t) => t.name === onto)!;
	const point = { x: target.centroid[0], y: target.centroid[1] };
	for (const fn of fake.state.handlers.click ?? []) fn({ point });
}

/** Places every name left, each on its own region. */
async function finish() {
	for (let left = slipNames(); left.length > 0; left = slipNames()) await drop(left[0], left[0]);
}

async function mount() {
	const screen = await render(QuizView, { mapId: MAP_ID });
	await expect.poll(() => slipNames().length).toBe(10);
	return screen;
}

describe('QuizView (FT-59)', () => {
	let saveCardState: ReturnType<typeof vi.spyOn>;
	let saveSummary: ReturnType<typeof vi.spyOn>;

	beforeEach(() => {
		setLanguage('en');
		setQuizMode('place');
		forgetRound(MAP_ID);
		const repository = createInMemoryProgressRepository();
		saveCardState = vi.spyOn(repository, 'saveCardState');
		saveSummary = vi.spyOn(repository, 'saveLastSessionSummary');
		fake.state.repository = repository;
	});
	// The fake map's `off` does nothing, so a view unmounted between tests
	// leaves its listeners behind: drop them with its round.
	afterEach(() => {
		forgetRound(MAP_ID);
		fake.state.handlers = {};
	});

	it('captures actual answer operations and one completion across a resumed sitting', async () => {
		const answer = vi.fn<QuizProgressWriter['answer']>(async () => undefined),
			round = vi.fn<QuizProgressWriter['round']>(async () => undefined);
		fake.state.repository!.quizOperations = () => ({ answer, round });
		fake.state.repository!.progressScope = () => 'account:A';
		const saveRecords = vi.spyOn(fake.state.repository!, 'saveMapRecords');
		const first = await mount();
		const [right, wrong] = slipNames();
		await drop(right, right);
		await drop(wrong, right);
		expect(answer).toHaveBeenNthCalledWith(1, {
			roundId: expect.any(String),
			targetId: right.toLowerCase(),
			grade: 'good',
			date: todayLocalDate()
		});
		expect(answer).toHaveBeenNthCalledWith(2, {
			roundId: expect.any(String),
			targetId: wrong.toLowerCase(),
			grade: 'again',
			date: todayLocalDate(),
			chosenId: right.toLowerCase()
		});
		const id = answer.mock.calls[0][0].roundId;
		first.unmount();
		await mount();
		await finish();
		await expect.poll(() => round.mock.calls.length).toBe(1);
		expect(answer).toHaveBeenCalledTimes(16);
		expect(answer.mock.calls.every(([operation]) => operation.roundId === id)).toBe(true);
		expect(round).toHaveBeenCalledWith({
			roundId: id,
			summary: { total: 16, perfect: 15, totalErrors: 1, completedAt: expect.any(String) },
			slipped: 0
		});
		expect(saveCardState).not.toHaveBeenCalled();
		expect(saveRecords).not.toHaveBeenCalled();
		expect(saveSummary).not.toHaveBeenCalled();
	});
	it('starts a fresh sitting when the repository namespace changes while away', async () => {
		fake.state.repository!.progressScope = () => 'account:A';
		const first = await mount();
		const right = slipNames()[0];
		await drop(right, right);
		first.unmount();
		const other = createInMemoryProgressRepository();
		other.progressScope = () => 'account:B';
		fake.state.repository = other;
		await mount();
		expect(placedNames()).toEqual([]);
		await finish();
		expect(await other.getCardStates(MAP_ID)).toHaveLength(16);
	});
	it('shows the storage warning when an account operation cannot be committed', async () => {
		fake.state.repository!.quizOperations = () => ({
			answer: async () => {
				throw new Error('durable append denied');
			},
			round: async () => undefined
		});
		const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
		try {
			const screen = await mount();
			const right = slipNames()[0];
			await drop(right, right);
			await expect
				.poll(() => screen.container.querySelector('.storage-warning')?.textContent?.length ?? 0)
				.toBeGreaterThan(0);
			expect(saveCardState).not.toHaveBeenCalled();
		} finally {
			error.mockRestore();
		}
	});
	it('durably journals a real quiz into IndexedDB and restores the same results after reopen', async () => {
		const databaseName = 'quiz-journal-test-' + crypto.randomUUID();
		const owner = { projectId: 'test-project', uid: 'quiz-account' };
		let journal = new IndexedDbProgressJournal(owner, { databaseName });
		const repository = createAccountProgressRepository(
			journal,
			async () => new Set(fake.mapDef.targets.map((t) => t.id))
		);
		fake.state.repository = repository;
		const screen = await mount();
		let mounted = true;
		try {
			const [right, wrong] = slipNames();
			await drop(right, right);
			await drop(wrong, right);
			await finish();
			await expect
				.poll(async () => (await repository.getLastSessionSummary(MAP_ID))?.total)
				.toBe(16);
			expect(screen.container.querySelector('.storage-warning')).toBeNull();
			const events = await journal.pending();
			expect(events.map((event) => event.operation.kind)).toEqual([
				...Array(16).fill('answer'),
				'round'
			]);
			const cards = await repository.getCardStates(MAP_ID);
			expect(cards.find((card) => card.targetId === wrong.toLowerCase())?.cleanStreak).toBe(0);
			expect(cards.find((card) => card.targetId === right.toLowerCase())?.cleanStreak).toBe(1);
			const records = await repository.getMapRecords(MAP_ID);
			expect(records.confusions).toEqual([
				{ targetId: wrong.toLowerCase(), chosenId: right.toLowerCase(), count: 1 }
			]);
			screen.unmount();
			mounted = false;
			await journal.close();
			journal = new IndexedDbProgressJournal(owner, { databaseName });
			const reopened = createAccountProgressRepository(
				journal,
				async () => new Set(fake.mapDef.targets.map((t) => t.id))
			);
			expect(await reopened.getCardStates(MAP_ID)).toEqual(cards);
			expect(await reopened.getMapRecords(MAP_ID)).toEqual(records);
			expect((await reopened.getLastSessionSummary(MAP_ID))?.totalErrors).toBe(1);
		} finally {
			if (mounted) screen.unmount();
			await journal.close();
			await new Promise<void>((resolve, reject) => {
				const request = indexedDB.deleteDatabase(databaseName);
				request.onsuccess = () => resolve();
				request.onerror = () => reject(request.error);
			});
		}
	});
	it('keeps both quiz modes visible outside collapsed Settings, without an instruction line', async () => {
		const screen = await mount();
		const panel = screen.container.querySelector<HTMLDetailsElement>('.settings-panel')!;
		expect(panel.open).toBe(false);
		await expect
			.element(screen.getByRole('button', { name: 'Find on map', exact: true }))
			.toBeVisible();
		await expect
			.element(screen.getByRole('button', { name: 'Pick the name', exact: true }))
			.toBeVisible();
		const controls = screen.container.querySelector('[data-testid="quiz-controls"]')!;
		expect(controls.closest('details')).toBeNull();
		expect(controls.textContent?.replace(/\s+/g, ' ').trim()).toBe('Find on mapPick the name');
		expect(screen.container.querySelector('.subtitle')).toBeNull();
		await screen.getByRole('button', { name: 'Pick the name', exact: true }).click();
		await expect.poll(() => screen.container.querySelectorAll('.choice').length).toBe(4);
		expect(panel.open).toBe(false);
	});

	// The hand is dealt at random, so each test plays the names it was dealt:
	// the first placed right, the second dropped on the first's region.
	it('keeps quiz slips on the pointer-driven drag path, not native browser drag', async () => {
		const screen = await mount();
		const slip = screen.container.querySelector<HTMLButtonElement>('.slip')!;
		expect(slip.draggable).toBe(false);
		expect(slip.dispatchEvent(new Event('dragstart', { bubbles: true, cancelable: true }))).toBe(
			false
		);
	});

	it('remeasures a live round at 200% and keeps tap and drag answers working (#284)', async () => {
		const screen = await mount();
		const names = slipNames();
		const original = document.documentElement.style.fontSize;
		const slip = screen.container.querySelector<HTMLElement>('.slip')!;
		const before = slip.getBoundingClientRect().height;
		try {
			await screen.getByRole('button', { name: names[0], exact: true }).click();
			document.documentElement.style.fontSize = '200%';
			window.dispatchEvent(new Event('geoclick:appearancechange'));
			await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
			expect(slipNames()).toEqual(names);
			expect(slip.getBoundingClientRect().height).toBeGreaterThan(before);
			const tray = screen.container.querySelector<HTMLElement>('.tray')!;
			const handle = screen.container.querySelector<HTMLElement>('.tray-handle-row')!;
			expect(tray.getBoundingClientRect().height).toBeGreaterThanOrEqual(
				slip.getBoundingClientRect().height + handle.getBoundingClientRect().height
			);
			expect(screen.container.querySelector('.slip.selected')?.textContent?.trim()).toBe(names[0]);
			tapMap(names[0]);
			await expect.poll(() => slipNames()).not.toContain(names[0]);
			await drop(names[1], names[1]);
			expect(placedNames()).toEqual([names[0], names[1]]);
		} finally {
			document.documentElement.style.fontSize = original;
		}
	});

	it('grades a correct drop good, and a revealed one again with its fact card', async () => {
		const screen = await mount();
		const [right, wrong] = slipNames();
		const today = todayLocalDate();

		await drop(right, right);
		expect(saveCardState).toHaveBeenLastCalledWith(MAP_ID, {
			targetId: right.toLowerCase(),
			...rate(undefined, 'good', today)
		});
		expect(screen.container.querySelector('.fact-card')).toBeNull();

		await drop(wrong, right);
		expect(saveCardState).toHaveBeenLastCalledWith(MAP_ID, {
			targetId: wrong.toLowerCase(),
			...rate(undefined, 'again', today)
		});
		expect(placedNames()).toEqual([right, wrong]);
		await expect.element(screen.getByText('Read fact')).toBeVisible();
		await screen.getByText('Read fact').click();
		expect(fake.state.container!.querySelector('.revealed')?.textContent).toBe(wrong);
		expect(document.querySelector('.geoclick-stretched text.retention-seen')).not.toBeNull();
		setLanguage('de');
		expect(document.querySelector('.geoclick-stretched text.retention-seen')).not.toBeNull();
		await expect.element(screen.getByText(`${wrong} is named after a river.`)).toBeVisible();
	});

	it('resumes the same hand and the same placed names after leaving mid-round', async () => {
		const first = await mount();
		const [right, wrong] = slipNames();
		await drop(right, right);
		await drop(wrong, right);
		const hand = slipNames();
		expect(hand).toHaveLength(10); // of the 14 still to place
		first.unmount();

		await mount();
		expect(slipNames()).toEqual(hand);
		await expect.poll(placedNames).toEqual([right, wrong]);
		expect(fake.state.container!.querySelector('.revealed')?.textContent).toBe(wrong);
		expect(saveSummary).not.toHaveBeenCalled();
	});

	it('saves exactly one summary per finished round', async () => {
		const screen = await mount();
		await finish();
		await expect.poll(() => saveSummary.mock.calls.length).toBe(1);
		expect(screen.getByRole('button', { name: 'Close and view the map' })).toBeVisible();
		expect(screen.container.querySelector('.score-panel-actions')).toBeNull();
		expect(saveSummary).toHaveBeenCalledWith(MAP_ID, {
			total: 16,
			perfect: 16,
			totalErrors: 0,
			completedAt: expect.any(String)
		});
		// Nor later, once the tray has measured itself. (Nothing re-runs the
		// completion effect today, so this checks the outcome; the summarySaved
		// guard itself is defensive and no test can remove it and fail.)
		await new Promise((r) => setTimeout(r, 100));
		expect(saveSummary).toHaveBeenCalledTimes(1);

		const otherMap = screen.getByRole('link', { name: 'Try Africa — Countries' });
		await expect.element(otherMap).toHaveAttribute('href', '/map/africa-countries/quiz');
		await expect
			.element(screen.getByRole('link', { name: 'Revise' }))
			.toHaveAttribute('href', `/map/${MAP_ID}/overview`);
		expect(screen.container.querySelector('.score-panel')?.textContent).not.toMatch(
			/known|levels gained|slipped a level/i
		);

		// Closing leaves the new map suggestion on the finished map.
		await screen.getByRole('button', { name: 'Close and view the map' }).click();
		expect(screen.container.querySelector('.score-panel')).toBeNull();
		await expect.element(otherMap).toBeVisible();
		await screen.getByRole('button', { name: 'Retry' }).click();
		await expect.poll(() => slipNames().length).toBe(10);
		expect(document.querySelectorAll('.geoclick-stretched text')).toHaveLength(0);
		expect(screen.container.querySelector('.map-again')).toBeNull();
		await finish();
		await expect.poll(() => saveSummary.mock.calls.length).toBe(2);
	});
	it('places a name with a tap on the slip and a tap on the map (#260)', async () => {
		const screen = await mount();
		const [name] = slipNames();
		const slip = screen.getByRole('button', { name, exact: true });
		await slip.click();
		await expect.element(slip).toHaveAttribute('aria-pressed', 'true');
		await expect.element(screen.getByText(`Tap ${name} on the map`)).toBeVisible();
		tapMap(name);
		await expect.poll(slipNames).not.toContain(name);
		expect(saveCardState).toHaveBeenLastCalledWith(MAP_ID, {
			targetId: name.toLowerCase(),
			...rate(undefined, 'good', todayLocalDate())
		});
	});

	// #381: a Rivers map has no regions to query, so the answer is the course
	// nearest the point, and it is right when that course is the river asked
	// for. Hover is exact (7 px); an answer may be 13 px off.
	it('scores a river by the course it lands on, with a tap or a drop (#381)', async () => {
		const RIVER_ID = fake.riverMapDef.id;
		const idOf = (name: string) => 'river-' + name.toLowerCase();
		const y = fake.courseY;
		const tapAt = (x: number, at: number) => {
			for (const fn of fake.state.handlers.click ?? []) fn({ point: { x, y: at } });
		};
		const saved = () => saveCardState.mock.calls.at(-1);
		fake.state.mapDef = fake.riverMapDef;
		try {
			const screen = await render(QuizView, { mapId: RIVER_ID });
			await expect.poll(() => slipNames().length).toBe(10);
			const today = todayLocalDate();

			// With a slip selected, the course lights up within 7 px of the
			// pointer and not at 10; a tap answers within 13 px of a course.
			const [name] = slipNames();
			await screen.getByRole('button', { name, exact: true }).click();
			const hover = (at: number) =>
				fake.state.handlers.mousemove!.at(-1)!({ point: { x: 220, y: y(name) + at } });
			hover(5);
			await expect.poll(() => fake.state.hovered).toBe(name);
			hover(10);
			await expect.poll(() => fake.state.hovered).toBeUndefined();
			tapAt(220, y(name) + 9);
			await expect.poll(slipNames).not.toContain(name);
			await expect
				.poll(saved)
				.toEqual([RIVER_ID, { targetId: idOf(name), ...rate(undefined, 'good', today) }]);

			// A drop on the course asked for is right. One on a neighbour's
			// course is a miss that names both rivers and offers the fact.
			await expect.poll(() => slipNames().length).toBe(10);
			const [own, other] = slipNames();
			dropAt(own, 220, y(own));
			await expect.poll(slipNames).not.toContain(own);
			await expect
				.poll(saved)
				.toEqual([RIVER_ID, { targetId: idOf(own), ...rate(undefined, 'good', today) }]);

			await expect.poll(() => slipNames().length).toBe(10);
			dropAt(other, 220, y(own));
			await expect
				.element(screen.getByText(new RegExp(`Your answer: ${own}\\. Correct answer: ${other}\\.`)))
				.toBeVisible();
			await expect.element(screen.getByText('Read fact')).toBeVisible();
			await expect
				.poll(saved)
				.toEqual([RIVER_ID, { targetId: idOf(other), ...rate(undefined, 'again', today) }]);
			await expect
				.poll(() => fake.state.repository!.getMapRecords(RIVER_ID))
				.toEqual({ confusions: [{ targetId: idOf(other), chosenId: idOf(own), count: 1 }] });

			// A drop on no course at all records nothing and keeps the slip.
			await expect.poll(() => slipNames().length).toBe(10);
			const [loose] = slipNames();
			dropAt(loose, 20, y(loose));
			expect(slipNames()).toContain(loose);
			expect(saveCardState).toHaveBeenCalledTimes(3);
		} finally {
			fake.state.mapDef = undefined;
			fake.state.hovered = undefined;
			forgetRound(RIVER_ID);
		}
	});

	it('lets a selected slip go on a second tap, and ignores map taps with none selected', async () => {
		const screen = await mount();
		const [name] = slipNames();
		const slip = screen.getByRole('button', { name, exact: true });
		await slip.click();
		await slip.click();
		await expect.element(slip).toHaveAttribute('aria-pressed', 'false');
		tapMap(name);
		expect(slipNames()).toContain(name);
		expect(saveCardState).not.toHaveBeenCalled();
	});

	it('lists the names to work on and the mix-ups at the end of a round (#259, #266)', async () => {
		const saveRecords = vi.spyOn(fake.state.repository!, 'saveMapRecords');
		const screen = await mount();
		const [right, wrong] = slipNames();
		await drop(right, right);
		await drop(wrong, right);
		expect(saveRecords).toHaveBeenLastCalledWith(MAP_ID, {
			confusions: [{ targetId: wrong.toLowerCase(), chosenId: right.toLowerCase(), count: 1 }]
		});
		await finish();
		const toWorkOn = screen.container.querySelector('[data-testid="to-work-on"]');
		expect(toWorkOn?.textContent).toContain(wrong);
		expect(toWorkOn?.textContent).not.toContain(right);
		await expect.element(screen.getByRole('button', { name: 'Revise' })).toBeVisible();
		expect(screen.container.querySelector('[data-testid="confusions"]')?.textContent).toContain(
			`${wrong} placed on ${right}`
		);
	});
	it('offers a practice round of the names not yet known, with the known ones placed (#265)', async () => {
		const today = todayLocalDate();
		const known = fake.mapDef.targets.slice(0, 12);
		const repository = fake.state.repository!;
		for (const target of known) {
			let card = rate(undefined, 'good', today);
			card = rate(rate(card, 'good', today), 'good', today);
			await repository.saveCardState(MAP_ID, { targetId: target.id, ...card });
		}
		const screen = await render(QuizView, { mapId: MAP_ID });
		await screen.getByText('Settings', { exact: true }).click();
		const practise = screen.getByRole('button', { name: 'Practise (4)' });
		await practise.click();
		// 12 of 16 known is level 2: the four left are dealt three at a time.
		await expect.poll(() => slipNames().length).toBe(3);
		expect(slipNames().some((n) => known.some((t) => t.name === n))).toBe(false);
		await expect.poll(placedNames).toHaveLength(known.length);
		expect(screen.container.querySelector('[data-testid="quiz-controls"]')?.textContent).toContain(
			'Practice'
		);
		await expect.element(practise).not.toBeInTheDocument();

		await finish();
		await expect.element(screen.getByRole('button', { name: 'Practise (4)' })).toBeVisible();
		await screen.getByRole('button', { name: 'Retry' }).click();
		await expect.poll(placedNames).toEqual([]);
		expect(
			screen.container.querySelector('[data-testid="quiz-controls"]')?.textContent
		).not.toContain('Practice');
	});
	it('times a round on a fully known map and keeps a clean best (#267)', async () => {
		const today = todayLocalDate();
		const repository = fake.state.repository!;
		const saveRecords = vi.spyOn(repository, 'saveMapRecords');
		for (const target of fake.mapDef.targets) {
			const card = rate(rate(rate(undefined, 'good', today), 'good', today), 'good', today);
			await repository.saveCardState(MAP_ID, { targetId: target.id, ...card });
		}
		const screen = await render(QuizView, { mapId: MAP_ID });
		await expect.poll(() => slipNames().length).toBe(1);
		await finish();
		await expect.element(screen.getByText('New best!')).toBeVisible();
		expect(screen.container.querySelector('[data-testid="round-time"]')?.textContent).toMatch(
			/Time: \d+:\d\d/
		);
		expect(saveRecords).toHaveBeenCalledWith(MAP_ID, { bestTimeMs: expect.any(Number) });
	});
	// #392: a name the round has put on the map is ruled out by looking, not by
	// knowing, so it is not offered while others are still to be found.
	it('does not offer a name that is already on the map in Name-it mode (#392)', async () => {
		// The picks made fixed, so the questions are the same every time.
		const random = vi.spyOn(Math, 'random').mockReturnValue(0);
		try {
			const screen = await mount();
			await screen.getByRole('button', { name: 'Pick the name' }).click();
			const choices = () =>
				[...document.querySelectorAll<HTMLElement>('[data-testid="choice"]')].map((c) =>
					c.textContent?.replace(/^\s*\d+\s*/, '').trim()
				);
			const placed: string[] = [];
			for (let question = 0; question < 4; question++) {
				await expect.poll(() => fake.state.hovered).toBeDefined();
				await expect.poll(() => choices().length).toBe(4);
				const asked = fake.state.hovered!;
				expect(choices()).toContain(asked);
				// Twelve names or more are still to be found: none already on the
				// map is offered.
				expect(choices().filter((c) => placed.includes(c))).toEqual([]);
				placed.push(asked);
				window.dispatchEvent(
					new KeyboardEvent('keydown', { key: String(choices().indexOf(asked) + 1) })
				);
				await expect.poll(() => saveCardState.mock.calls.length).toBe(question + 1);
			}
		} finally {
			random.mockRestore();
		}
	});
	it('does not offer a name that a miss has shown on the map either (#392)', async () => {
		// Nothing is shuffled, so the first place asked is the Alpha and the
		// Beta next: the Alpha is the Beta's nearest neighbour.
		const random = vi.spyOn(Math, 'random').mockReturnValue(0.999);
		try {
			const screen = await mount();
			await screen.getByRole('button', { name: 'Pick the name' }).click();
			const choices = () =>
				[...document.querySelectorAll<HTMLElement>('[data-testid="choice"]')].map((c) =>
					c.textContent?.replace(/^\s*\d+\s*/, '').trim()
				);
			const answer = (name: string) => {
				window.dispatchEvent(
					new KeyboardEvent('keydown', { key: String(choices().indexOf(name) + 1) })
				);
			};
			await expect.poll(() => fake.state.hovered).toBe('Alpha');
			await expect.poll(() => choices().length).toBe(4);
			// The fixture's px are read as degrees, so a step east counts for
			// less than one north: the Gamma, two steps east, is nearer than
			// the Zeta, one of each.
			expect([...choices()].sort()).toEqual(['Alpha', 'Beta', 'Epsilon', 'Gamma']);

			// A miss: the Alpha is shown where it belongs.
			answer('Beta');
			await expect
				.poll(() => fake.state.container!.querySelector('.revealed')?.textContent)
				.toBe('Alpha');

			// The Beta is asked next. Its nearest neighbour, the Alpha, is on the
			// map now, and is not offered.
			await expect.poll(() => fake.state.hovered).toBe('Beta');
			await expect.poll(() => choices().length).toBe(4);
			expect(choices()).toContain('Beta');
			expect(choices()).not.toContain('Alpha');
		} finally {
			random.mockRestore();
		}
	});
	it('asks for the name of a lit-up place in Name-it mode, and keeps the choice (#264)', async () => {
		const screen = await mount();
		await screen.getByRole('button', { name: 'Pick the name' }).click();
		const choices = () => [...document.querySelectorAll<HTMLElement>('[data-testid="choice"]')];
		await expect.poll(() => choices().length).toBe(4);
		await expect.poll(() => fake.state.hovered).toBeDefined();
		const asked = fake.state.hovered!;
		expect(choices().some((c) => c.textContent?.includes(asked))).toBe(true);
		expect(document.querySelectorAll('.ask-marker')).toHaveLength(1);

		// The number key of the right name answers it.
		const index = choices().findIndex((c) => c.textContent?.includes(asked));
		window.dispatchEvent(new KeyboardEvent('keydown', { key: String(index + 1) }));
		await expect.poll(() => saveCardState.mock.calls.length).toBe(1);
		expect(saveCardState).toHaveBeenLastCalledWith(MAP_ID, {
			targetId: asked.toLowerCase(),
			...rate(undefined, 'good', todayLocalDate())
		});
		expect(quizMode()).toBe('name');
	});
	it("keeps a round's mix-ups through a trip away and back (#276)", async () => {
		const first = await mount();
		const [right, wrong] = slipNames();
		await drop(right, right);
		await drop(wrong, right);
		first.unmount();

		const screen = await mount();
		await finish();
		expect(screen.container.querySelector('[data-testid="confusions"]')?.textContent).toContain(
			`${wrong} placed on ${right}`
		);
	});
});
