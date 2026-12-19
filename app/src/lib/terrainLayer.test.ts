import { it, expect } from 'vitest';
import { quizNames } from './terrainLayer';
it('matches quiz terrain clues across languages and aliases', () => {
	const hidden = quizNames([
		{ name: 'Calabria', aliases: ['Calabre'], names: { de: 'Kalabrien' } }
	]);
	expect([...hidden]).toEqual(['calabria', 'calabre', 'kalabrien']);
	expect(hidden.has('alps')).toBe(false);
});
it('skips a language a target does not have', () => {
	// What riverTarget builds for a river with one translated name.
	const hidden = quizNames([{ name: 'Po', aliases: [], names: { it: 'Po', de: undefined } }]);
	expect([...hidden]).toEqual(['po']);
});
