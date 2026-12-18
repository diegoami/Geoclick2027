import { it, expect } from 'vitest';
import { quizNames } from './terrainLayer';
it('matches quiz terrain clues across languages and aliases', () => {
	const hidden = quizNames([
		{ name: 'Calabria', aliases: ['Calabre'], names: { de: 'Kalabrien' } }
	]);
	expect([...hidden]).toEqual(['calabria', 'calabre', 'kalabrien']);
	expect(hidden.has('alps')).toBe(false);
});
