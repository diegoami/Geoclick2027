// The start screen's sections (#58, amended 2026-09-26): the catalog grouped
// by continent, the same in the map's panel and in the list. A Continents
// section holds the six continents' own maps; then each continent has a
// section of its countries with maps. Which continent a country is on comes
// from the world picker (data/maps/world-picker/picker.json, FT-76) - the
// continent whose Countries map lists it - bundled at build time like
// data/maps/index.json, so the prerendered list is grouped too.
import picker from '../../../data/maps/world-picker/picker.json';
import { getLanguage, tForLanguage, type Language, type TranslationKey } from './i18n.svelte';
import { countryNameForLanguage } from './geography/names';
import { LANGUAGE_METADATA } from './i18n/languages';
import { mapGroups, pickerIdOf } from './mapCatalog';

/** The continents, in the picker's order (Europe first). */
export const CONTINENT_IDS: string[] = picker.continents.map((c) => c.id);

const continentOfCountry = new Map(picker.countries.map((c) => [c.id, c.continent]));

// The picker's per-language country names, by picker id (#71, FT-84).
const countryNames = new Map<string, Partial<Record<Language, string>>>(
	(picker.countries as { id: string; names?: Partial<Record<Language, string>> }[]).map((c) => [
		c.id,
		c.names ?? {}
	])
);

type Grouped = { country: string; pickerId?: string };

/** Whether a catalog group is a continent's own (Europe), not a country's. */
export function isContinentGroup(group: Grouped): boolean {
	return CONTINENT_IDS.includes(pickerIdOf(group));
}

/** The continent a group belongs to: its own id for a continent's group. */
export function continentOf(group: Grouped): string | undefined {
	const id = pickerIdOf(group);
	return CONTINENT_IDS.includes(id) ? id : continentOfCountry.get(id);
}

/** The six continents' own groups, in the picker's order. */
export function continentGroups<G extends Grouped>(groups: G[]): G[] {
	return CONTINENT_IDS.flatMap((id) => groups.filter((g) => pickerIdOf(g) === id));
}

/** Standard quiz choices, with other maps from the same area first. */
export function quizMapCandidates(mapId: string): string[] {
	const currentGroup = mapGroups.find((group) => group.maps.some((map) => map.id === mapId));
	const continent = currentGroup && continentOf(currentGroup);
	const rank = (group: (typeof mapGroups)[number]) =>
		group === currentGroup ? 0 : continent && continentOf(group) === continent ? 1 : 2;
	return [...mapGroups]
		.sort((a, b) => rank(a) - rank(b))
		.flatMap((group) => group.maps)
		.filter((map) => !map.advanced && map.id !== mapId)
		.map((map) => map.id);
}

/** A continent's country groups, by name. */
export function countryGroupsOf<G extends Grouped>(
	continent: string,
	groups: G[],
	language = getLanguage()
): G[] {
	const collator = new Intl.Collator(LANGUAGE_METADATA[language].locale);
	return groups
		.filter((g) => !isContinentGroup(g) && continentOf(g) === continent)
		.sort((a, b) =>
			collator.compare(localizeCountryName(a, language), localizeCountryName(b, language))
		);
}

/** A country group's name in the player's language, or the catalog's English
 * when the picker has none (FT-84). "Great Britain" and "USA" keep their
 * catalog names, since the picker's `names` carries the names shipped in the picker. */
export function countryNameOf(group: Grouped): string {
	return localizeCountryName(group, getLanguage());
}

function localizeCountryName(group: Grouped, language: Language): string {
	if (group.country === 'Great Britain') return countryNameForLanguage(group.country, language);
	return (
		countryNames.get(pickerIdOf(group))?.[language] ??
		countryNameForLanguage(group.country, language)
	);
}

/** The exact name MapRows renders for a continent or country group. */
export function rowNameOf(group: Grouped, language = getLanguage()): string {
	return isContinentGroup(group)
		? tForLanguage(`continent.${pickerIdOf(group)}` as TranslationKey, language)
		: localizeCountryName(group, language);
}

/** Add the row's displayed name as the group's localized search alias. */
export function withRowNameSearchAliases<G extends Grouped>(
	groups: G[],
	language = getLanguage()
): (G & { countryAliases: string[] })[] {
	return groups.map((group) => ({ ...group, countryAliases: [rowNameOf(group, language)] }));
}
