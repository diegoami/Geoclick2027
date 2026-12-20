// The home page's per-map progress (FT-57): every map's last-session summary
// and mastery, read so that one map's storage failing costs that one card
// rather than the whole page. Apart from the repository it is handed, this is
// pure - no DOM, no Svelte - so it is unit-tested directly.
import { levelCounts, mapLevel, type LadderCounts, type Level } from './difficulty';
import type { ProgressRepository, SessionSummary } from './progressRepository';

/** The names of one map, one country or the whole world at each step of the
 * ladder (#404), over all their names. The steps below known are counted
 * too: one clean round leaves every name of a map at "seen once", and a count
 * of known names alone does not move for it. */
export interface ProgressCounts extends LadderCounts {
	total: number;
}

/** `bestTimeMs` only once every name is known and a clean round was timed (#267). */
export type Mastery = ProgressCounts & { level: Level; bestTimeMs?: number };

export interface HomeProgress {
	summaries: Record<string, SessionSummary | undefined>;
	masteries: Record<string, Mastery | undefined>;
}

/** Whether a name has taken the first step. */
export function ladderStarted(counts: LadderCounts): boolean {
	return counts.known + counts.nearly + counts.seen > 0;
}

/** Adds a map's names to a running count. */
function add(into: ProgressCounts, counts: LadderCounts | undefined, total: number): void {
	into.seen += counts?.seen ?? 0;
	into.nearly += counts?.nearly ?? 0;
	into.known += counts?.known ?? 0;
	into.total += total;
}

/** Adds counts already made, names and total, as a country's to a continent's. */
function addAll(into: ProgressCounts, counts: ProgressCounts): void {
	add(into, counts, counts.total);
}

/** How well one map is known (FT-26), or undefined if it was never played. */
async function readMastery(
	repository: ProgressRepository,
	mapId: string,
	targetIds: string[]
): Promise<Mastery | undefined> {
	const cardStates = await repository.getCardStates(mapId);
	if (cardStates.length === 0) return undefined;
	const byId = new Map(cardStates.map((c) => [c.targetId, c]));
	// Over the map's CURRENT target ids: a name with no card state counts as
	// unknown, and progress for a since-renamed or removed target is ignored -
	// the same semantics the due counts had.
	const streaks = targetIds.map((id) => byId.get(id)?.cleanStreak ?? 0);
	const { seen, nearly, known } = levelCounts(streaks);
	// Records are read only for a mastered map: the rest have no best time.
	const bestTimeMs =
		known === targetIds.length && known > 0
			? (await repository.getMapRecords(mapId)).bestTimeMs
			: undefined;
	return { seen, nearly, known, total: targetIds.length, level: mapLevel(streaks), bestTimeMs };
}

/**
 * Reads every map's progress for the home page. Each map is read on its own:
 * a read that throws leaves that map without data and the rest untouched
 * (FT-57).
 */
export async function loadHomeProgress(
	repository: ProgressRepository,
	mapIds: string[],
	targetIdsByMap: Map<string, string[]>
): Promise<HomeProgress> {
	const summaries: Record<string, SessionSummary | undefined> = {};
	const masteries: Record<string, Mastery | undefined> = {};

	await Promise.all(
		mapIds.map(async (mapId) => {
			try {
				summaries[mapId] = await repository.getLastSessionSummary(mapId);
			} catch (e) {
				console.error(`Could not read the last session for ${mapId}:`, e);
				summaries[mapId] = undefined;
			}
			try {
				masteries[mapId] = await readMastery(repository, mapId, targetIdsByMap.get(mapId) ?? []);
			} catch (e) {
				console.error(`Could not read progress for ${mapId}:`, e);
				masteries[mapId] = undefined;
			}
		})
	);

	return { summaries, masteries };
}

/**
 * How well a whole country (or continent) is known, for its row in the list
 * (FT-78): the names at each step across its maps, over the names on them.
 * Nothing until a name has taken the first step, like a map's own bar (FT-65).
 */
export function groupProgress(
	mapIds: string[],
	masteries: Record<string, Mastery | undefined>,
	targetCount: (mapId: string) => number
): ProgressCounts | undefined {
	const counts: ProgressCounts = { seen: 0, nearly: 0, known: 0, total: 0 };
	for (const id of mapIds) add(counts, masteries[id], targetCount(id));
	return ladderStarted(counts) ? counts : undefined;
}

/**
 * Country completion and world totals (#262, #296). Country fill colors
 * remain independent of learning progress. Only played groups are listed;
 * detailed maps do not count toward completing a country's main maps.
 */
export function worldProgress(
	groups: readonly { id: string; mapIds: readonly string[] }[],
	masteries: Record<string, Mastery | undefined>,
	targetCount: (mapId: string) => number,
	isDetailed: (mapId: string) => boolean
): ProgressCounts & { byGroup: Map<string, ProgressCounts> } {
	const byGroup = new Map<string, ProgressCounts>();
	const world: ProgressCounts = { seen: 0, nearly: 0, known: 0, total: 0 };
	for (const group of groups) {
		const mapIds = group.mapIds.filter((id) => !isDetailed(id));
		const counts: ProgressCounts = { seen: 0, nearly: 0, known: 0, total: 0 };
		let played = false;
		for (const id of mapIds) {
			const mastery = masteries[id];
			if (mastery) played = true;
			add(counts, mastery, targetCount(id));
		}
		addAll(world, counts);
		if (played && counts.total > 0) byGroup.set(group.id, counts);
	}
	return { byGroup, ...world };
}

/** Adds up the counts of several groups, for the countries of one continent (#404). */
export function sumProgress(counts: Iterable<ProgressCounts>): ProgressCounts {
	const sum: ProgressCounts = { seen: 0, nearly: 0, known: 0, total: 0 };
	for (const count of counts) addAll(sum, count);
	return sum;
}
