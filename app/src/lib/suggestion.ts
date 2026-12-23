import { quizMapCandidates } from './catalogSections';
import type { HomeProgress } from './homeProgress';
import type { ProgressRepository } from './progressRepository';

/** After a quiz, suggest a standard map without any saved quiz play. */
export function suggestNext({ summaries, masteries }: HomeProgress): string | undefined {
	const latest = Object.keys(summaries).reduce<string | undefined>((latest, id) => {
		const date = summaries[id]?.completedAt;
		if (!date) return latest;
		return !latest || date > (summaries[latest]?.completedAt ?? '') ? id : latest;
	}, undefined);
	const current = latest ?? Object.keys(masteries).find((id) => masteries[id]);
	if (!current) return undefined;
	return quizMapCandidates(current).find((id) => !summaries[id] && !masteries[id]);
}

/** Look up candidates as needed so the score screen need not load the whole catalogue. */
export async function suggestAfterQuiz(
	repository: ProgressRepository,
	mapId: string,
	signal: AbortSignal
): Promise<string | undefined> {
	for (const candidate of quizMapCandidates(mapId)) {
		if (signal.aborted) return undefined;
		const summary = await repository.getLastSessionSummary(candidate);
		if (!summary) {
			const cards = await repository.getCardStates(candidate);
			if (cards.length === 0) return candidate;
		}
	}
	return undefined;
}
