// Display labels can change language. Map joins and progress keep using the
// authored target IDs and canonical names.
import { targetNameForLanguage } from './geography/names';
import { getLanguage, type Language } from './i18n.svelte';

export function targetName(
	target: Parameters<typeof targetNameForLanguage>[0],
	language: Language = getLanguage()
): string {
	return targetNameForLanguage(target, language);
}
