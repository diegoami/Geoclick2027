import { describe, expect, it } from 'vitest';
import type { MultiLineString } from 'geojson';
import { riverAt } from './riverHit';

const river = (id: string, coordinates: MultiLineString['coordinates']) => ({
	id,
	geometry: { type: 'MultiLineString' as const, coordinates }
});
const project = ([x, y]: [number, number]) => ({ x, y });

describe('riverAt', () => {
	it('accepts a tap near the middle of a course and ignores empty space', () => {
		const rivers = [
			river('po', [
				[
					[0, 0],
					[100, 0]
				]
			])
		];
		expect(riverAt(rivers, { x: 50, y: 8 }, project, 'po', 8)).toBe('po');
		expect(riverAt(rivers, { x: 50, y: 9 }, project, 'po', 8)).toBeUndefined();
	});

	it('chooses the nearest river and uses the prompt to break a confluence tie', () => {
		const rivers = [
			river('po', [
				[
					[0, 0],
					[100, 0]
				]
			]),
			river('adda', [
				[
					[0, 0],
					[0, 100]
				]
			])
		];
		expect(riverAt(rivers, { x: 2, y: 6 }, project, 'po', 8)).toBe('adda');
		expect(riverAt(rivers, { x: 3, y: 3 }, project, 'po', 8)).toBe('po');
	});

	it('does not make the gap between separate visible segments tappable', () => {
		const rivers = [
			river('po', [
				[
					[0, 0],
					[10, 0]
				],
				[
					[90, 0],
					[100, 0]
				]
			])
		];
		expect(riverAt(rivers, { x: 50, y: 0 }, project, 'po', 8)).toBeUndefined();
	});
});
