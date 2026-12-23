import { describe, expect, it } from 'vitest';
import { suggestAfterQuiz, suggestNext } from './suggestion';
import { createInMemoryProgressRepository } from './progressRepository';
import type { SessionSummary } from './progressRepository';

const round = (completedAt: string): SessionSummary => ({
	completedAt,
	total: 10,
	perfect: 10,
	totalErrors: 0
});

describe('new map suggestions', () => {
	it('uses the newest completed quiz and skips maps with saved play', () => {
		expect(
			suggestNext({
				summaries: {
					'asia-countries': round('2026-12-20T10:00:00Z'),
					'italy-regions': round('2026-12-22T10:00:00Z')
				},
				masteries: { 'italy-towns-100k': { known: 0, total: 32, level: 0 } }
			})
		).toBe('italy-rivers');
	});

	it('leaves the first-play prompt to handle profiles with no quiz play', () => {
		expect(suggestNext({ summaries: {}, masteries: {} })).toBeUndefined();
	});

	it('skips previously quizzed maps on the result screen too', async () => {
		const repository = createInMemoryProgressRepository();
		await repository.saveLastSessionSummary('italy-towns-100k', round('2026-12-22T10:00:00Z'));
		await expect(
			suggestAfterQuiz(repository, 'italy-regions', new AbortController().signal)
		).resolves.toBe('italy-rivers');
	});
});
