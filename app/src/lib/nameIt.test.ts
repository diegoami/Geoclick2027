import { describe, expect, it } from 'vitest';
import { CHOICE_COUNTS, choiceCount, choicesFor, nearestOthers } from './nameIt';

const places = [
	{ id: 'centre', centroid: [10, 45] as [number, number] },
	{ id: 'near', centroid: [10.5, 45] as [number, number] },
	{ id: 'north', centroid: [10, 46] as [number, number] },
	{ id: 'far', centroid: [20, 50] as [number, number] },
	{ id: 'east', centroid: [11.2, 45] as [number, number] }
];

describe('Name-it choices (#264)', () => {
	it('offers more names as the map is known better', () => {
		expect(CHOICE_COUNTS.map((_, level) => choiceCount(level as 0 | 1 | 2 | 3))).toEqual([
			4, 4, 5, 6
		]);
	});

	it('picks the nearest places, scaling longitude by latitude', () => {
		// At 45°, a degree east is ~0.71 of a degree north: 1.2° east is nearer
		// than 1° north.
		expect(nearestOthers(places, 'centre', 3)).toEqual(['near', 'east', 'north']);
	});

	it('includes the right name once, among its neighbours, shuffled', () => {
		const choices = choicesFor(places, 'centre', 4, () => 0);
		expect([...choices].sort()).toEqual(['centre', 'east', 'near', 'north']);
		expect(choicesFor(places, 'centre', 4, () => 0.999)).not.toEqual(choices);
	});

	it('offers what there is on a map smaller than the count', () => {
		expect(choicesFor(places.slice(0, 2), 'centre', 6)).toHaveLength(2);
	});

	it('leaves out a name already on the map while others are still to be found (#392)', () => {
		// `near` is the nearest to `centre` and is on the map: `far`, the farthest,
		// is offered before it.
		expect([...choicesFor(places, 'centre', 4, () => 0, new Set(['near']))].sort()).toEqual([
			'centre',
			'east',
			'far',
			'north'
		]);
	});

	it('offers names already on the map only to keep the count, nearest first (#392)', () => {
		const onMap = new Set(['near', 'east', 'north']);
		// Only `far` is left to be found: `near`, the nearest shown, fills the count.
		expect([...choicesFor(places, 'centre', 4, () => 0, onMap)].sort()).toEqual([
			'centre',
			'east',
			'far',
			'near'
		]);
		// With one more wanted, `east`, the next nearest shown, comes too.
		expect([...choicesFor(places, 'centre', 5, () => 0, onMap)].sort()).toEqual(
			places.map((p) => p.id).sort()
		);
	});

	it('fills the count with the nearest names shown, and only as many as needed (#392)', () => {
		const six = [...places, { id: 'south', centroid: [10, 44] as [number, number] }];
		const onMap = new Set(['near', 'east', 'north']);
		// `far` and `south` are left to be found: one shown name is needed for
		// four, and it is `near`, the nearest; `east`, the next, makes five.
		// `north`, the third, is left out both times.
		expect([...choicesFor(six, 'centre', 4, () => 0, onMap)].sort()).toEqual([
			'centre',
			'far',
			'near',
			'south'
		]);
		expect([...choicesFor(six, 'centre', 5, () => 0, onMap)].sort()).toEqual([
			'centre',
			'east',
			'far',
			'near',
			'south'
		]);
	});

	it('always offers the name asked for', () => {
		expect(
			[...choicesFor(places, 'centre', 4, () => 0, new Set(['centre', 'near']))].sort()
		).toEqual(['centre', 'east', 'far', 'north']);
	});
});
