import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	groupProgress,
	ladderStarted,
	loadHomeProgress,
	sumProgress,
	worldProgress
} from './homeProgress';
import {
	createInMemoryProgressRepository,
	type CardState,
	type ProgressRepository,
	type SessionSummary
} from './progressRepository';

const summary = (perfect: number): SessionSummary => ({
	total: 10,
	perfect,
	totalErrors: 0,
	completedAt: '2026-09-22T10:00:00.000Z'
});

const card = (targetId: string, cleanStreak: number): CardState => ({
	targetId,
	easeFactor: 2.5,
	interval: 1,
	repetitions: cleanStreak,
	cleanStreak,
	dueDate: '2026-09-22',
	lastReviewedAt: '2026-09-22'
});

describe('loadHomeProgress', () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('reads every map it is given', async () => {
		const repository = createInMemoryProgressRepository();
		await repository.saveLastSessionSummary('italy-regions', summary(9));
		await repository.saveCardState('italy-regions', card('piemonte', 3));

		const { summaries, masteries } = await loadHomeProgress(
			repository,
			['italy-regions', 'usa-states'],
			new Map([
				['italy-regions', ['piemonte', 'lombardia']],
				['usa-states', ['texas']]
			])
		);

		expect(summaries['italy-regions']).toEqual(summary(9));
		expect(summaries['usa-states']).toBeUndefined();
		// One of two names known: 3 is the known streak, 0 is "never played".
		expect(masteries['italy-regions']).toEqual({
			seen: 0,
			nearly: 0,
			known: 1,
			total: 2,
			level: 1
		});
		expect(masteries['usa-states']).toBeUndefined();
	});

	it('counts the names at each step of the ladder (#404)', async () => {
		const repository = createInMemoryProgressRepository();
		// One clean placement, two, three, and an old streak above three.
		for (const streak of [1, 2, 3, 5]) {
			await repository.saveCardState('italy-regions', card(`name-${streak}`, streak));
		}
		const { masteries } = await loadHomeProgress(
			repository,
			['italy-regions'],
			new Map([['italy-regions', ['name-1', 'name-2', 'name-3', 'name-5', 'never-played']]])
		);
		expect(masteries['italy-regions']).toMatchObject({
			seen: 1,
			nearly: 1,
			known: 2,
			total: 5
		});
	});

	it('reads the best time of a mastered map only (#267)', async () => {
		const repository = createInMemoryProgressRepository();
		await repository.saveCardState('italy-regions', card('piemonte', 3));
		await repository.saveMapRecords('italy-regions', { bestTimeMs: 42_000 });
		await repository.saveCardState('usa-states', card('texas', 2));
		await repository.saveMapRecords('usa-states', { bestTimeMs: 9_000 });
		const { masteries } = await loadHomeProgress(
			repository,
			['italy-regions', 'usa-states'],
			new Map([
				['italy-regions', ['piemonte']],
				['usa-states', ['texas']]
			])
		);
		expect(masteries['italy-regions']?.bestTimeMs).toBe(42_000);
		expect(masteries['usa-states']?.bestTimeMs).toBeUndefined();
	});

	it('lets one map fail without losing the others', async () => {
		const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
		const repository = createInMemoryProgressRepository();
		await repository.saveLastSessionSummary('italy-regions', summary(9));
		await repository.saveCardState('italy-regions', card('piemonte', 3));

		// The shape of a real transient failure: one map's rows come back
		// unreadable, every other map is fine.
		const broken: ProgressRepository = {
			...repository,
			async getLastSessionSummary(mapId) {
				if (mapId === 'usa-states') throw new Error('row is unreadable');
				return repository.getLastSessionSummary(mapId);
			},
			async getCardStates(mapId) {
				if (mapId === 'usa-states') throw new Error('row is unreadable');
				return repository.getCardStates(mapId);
			}
		};

		const { summaries, masteries } = await loadHomeProgress(
			broken,
			['italy-regions', 'usa-states'],
			new Map([
				['italy-regions', ['piemonte']],
				['usa-states', ['texas']]
			])
		);

		expect(summaries['italy-regions']).toEqual(summary(9));
		expect(masteries['italy-regions']).toMatchObject({ known: 1, total: 1 });
		expect(summaries['usa-states']).toBeUndefined();
		expect(masteries['usa-states']).toBeUndefined();
		expect(logged).toHaveBeenCalled();
	});

	it('counts a name seen once on a map with none known yet', async () => {
		// After one clean round every name is at the first step: no count of
		// known names moves, and the two below it do (#404).
		const repository = createInMemoryProgressRepository();
		await repository.saveCardState('italy-regions', card('piemonte', 1));
		const { masteries } = await loadHomeProgress(
			repository,
			['italy-regions'],
			new Map([['italy-regions', ['piemonte']]])
		);
		expect(masteries['italy-regions']).toEqual({
			seen: 1,
			nearly: 0,
			known: 0,
			total: 1,
			level: 0
		});
	});
});

describe("groupProgress (a country's row, FT-78)", () => {
	const counts: Record<string, number> = { a: 10, b: 20, c: 5 };
	const count = (id: string) => counts[id] ?? 0;

	it('adds the names at each step across its maps, over all their names', () => {
		const masteries = {
			a: { seen: 2, nearly: 0, known: 4, total: 10, level: 0 as const },
			b: { seen: 0, nearly: 3, known: 6, total: 20, level: 0 as const }
		};
		expect(groupProgress(['a', 'b', 'c'], masteries, count)).toEqual({
			seen: 2,
			nearly: 3,
			known: 10,
			total: 35
		});
	});

	it('says nothing until a name has taken the first step', () => {
		const nothing = { seen: 0, nearly: 0, known: 0, total: 10, level: 0 as const };
		expect(groupProgress(['a', 'c'], { a: nothing }, count)).toBeUndefined();
		const seenOnce = { ...nothing, seen: 1 };
		expect(groupProgress(['a'], { a: seenOnce }, count)).toMatchObject({ seen: 1, total: 10 });
	});
});

describe('worldProgress (#262)', () => {
	const counts: Record<string, number> = {
		'italy-regions': 20,
		'italy-towns': 40,
		'italy-provinces': 107,
		'spain-regions': 17,
		'japan-regions': 47
	};
	const groups = [
		{ id: 'italy', mapIds: ['italy-regions', 'italy-towns', 'italy-provinces'] },
		{ id: 'spain', mapIds: ['spain-regions'] },
		{ id: 'japan', mapIds: ['japan-regions'] }
	];
	const run = (masteries: Parameters<typeof worldProgress>[1]) =>
		worldProgress(
			groups,
			masteries,
			(id) => counts[id],
			(id) => id === 'italy-provinces'
		);

	it('lists only countries with a map played, without their detailed maps', () => {
		const { byGroup, known, total } = run({
			'italy-regions': { seen: 0, nearly: 0, known: 20, total: 20, level: 3 },
			'italy-provinces': { seen: 0, nearly: 0, known: 50, total: 107, level: 1 },
			'spain-regions': { seen: 0, nearly: 0, known: 0, total: 17, level: 0 }
		});
		expect(byGroup.get('italy')).toEqual({ seen: 0, nearly: 0, known: 20, total: 60 });
		expect(byGroup.get('spain')).toEqual({ seen: 0, nearly: 0, known: 0, total: 17 });
		expect(byGroup.has('japan')).toBe(false);
		expect({ known, total }).toEqual({ known: 20, total: 124 });
	});

	it('counts the names below known too, so one clean round moves the total (#404)', () => {
		const { byGroup, seen, nearly, known } = run({
			'italy-regions': { seen: 14, nearly: 2, known: 4, total: 20, level: 1 },
			'spain-regions': { seen: 17, nearly: 0, known: 0, total: 17, level: 0 }
		});
		expect(byGroup.get('italy')).toMatchObject({ seen: 14, nearly: 2, known: 4 });
		expect(byGroup.get('spain')).toMatchObject({ seen: 17, known: 0 });
		expect({ seen, nearly, known }).toEqual({ seen: 31, nearly: 2, known: 4 });
	});

	it('is empty before any map is played', () => {
		expect(run({}).byGroup.size).toBe(0);
	});
});

describe('the ladder as a whole (#404)', () => {
	it('has started once a name has taken any step', () => {
		const nothing = { seen: 0, nearly: 0, known: 0 };
		expect(ladderStarted(nothing)).toBe(false);
		expect(ladderStarted({ ...nothing, seen: 1 })).toBe(true);
		expect(ladderStarted({ ...nothing, nearly: 1 })).toBe(true);
		expect(ladderStarted({ ...nothing, known: 1 })).toBe(true);
	});

	it('adds up the counts of several groups, as for one continent', () => {
		expect(
			sumProgress([
				{ seen: 14, nearly: 0, known: 0, total: 14 },
				{ seen: 2, nearly: 3, known: 5, total: 40 }
			])
		).toEqual({ seen: 16, nearly: 3, known: 5, total: 54 });
		expect(sumProgress([])).toEqual({ seen: 0, nearly: 0, known: 0, total: 0 });
	});
});
