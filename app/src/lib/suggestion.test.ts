import { describe, expect, it } from 'vitest';
import { suggestNext } from './suggestion';

const siblings: Record<string, string[]> = {
	'italy-regions': ['italy-towns'],
	'italy-towns': ['italy-regions'],
	'spain-regions': ['spain-towns']
};
const siblingsOf = (id: string) => siblings[id] ?? [];
const played = (seen: number, nearly: number, known: number, total: number) => ({
	seen,
	nearly,
	known,
	total,
	level: 0 as const
});

describe('suggestNext (#263)', () => {
	it('continues the most recent map that is not complete', () => {
		expect(
			suggestNext({
				recent: ['spain-regions', 'italy-regions'],
				masteries: {
					'spain-regions': played(0, 0, 17, 17),
					'italy-regions': played(2, 4, 14, 20)
				},
				slipped: {},
				siblingsOf
			})
		).toEqual({ kind: 'continue', mapId: 'italy-regions', known: 14, onTheWay: 6, total: 20 });
	});

	it('counts the names on their way for a map whose first round is done (#404)', () => {
		expect(
			suggestNext({
				recent: ['italy-regions'],
				masteries: { 'italy-regions': played(20, 0, 0, 20) },
				slipped: {},
				siblingsOf
			})
		).toEqual({ kind: 'continue', mapId: 'italy-regions', known: 0, onTheWay: 20, total: 20 });
	});

	it('says when that map slipped last time', () => {
		expect(
			suggestNext({
				recent: ['italy-regions'],
				masteries: { 'italy-regions': played(2, 4, 14, 20) },
				slipped: { 'italy-regions': 3 },
				siblingsOf
			})
		).toEqual({ kind: 'slipped', mapId: 'italy-regions', slipped: 3 });
	});

	it("suggests a complete map's next sibling when nothing is unfinished", () => {
		expect(
			suggestNext({
				recent: ['italy-regions'],
				masteries: { 'italy-regions': played(0, 0, 20, 20) },
				slipped: {},
				siblingsOf
			})
		).toEqual({ kind: 'next', mapId: 'italy-towns', from: 'italy-regions' });
	});

	it('suggests nothing when every recent map and its siblings are complete, or nothing was played', () => {
		const full = { ...played(0, 0, 1, 1), level: 3 as const };
		expect(
			suggestNext({
				recent: ['italy-regions'],
				masteries: { 'italy-regions': full, 'italy-towns': full },
				slipped: {},
				siblingsOf
			})
		).toBeUndefined();
		expect(suggestNext({ recent: [], masteries: {}, slipped: {}, siblingsOf })).toBeUndefined();
		expect(
			suggestNext({ recent: ['italy-regions'], masteries: {}, slipped: {}, siblingsOf })
		).toBeUndefined();
	});
});
