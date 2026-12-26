// Display labels can change language. Map joins and progress keep using the
// authored target IDs and canonical names.
import { displayName, type GeographicTarget } from './geography/displayNames';
import { getLanguage, type Language } from './i18n.svelte';

export function targetName(target: GeographicTarget, language: Language = getLanguage()): string {
	return displayName(target, language) ?? target.name;
}
