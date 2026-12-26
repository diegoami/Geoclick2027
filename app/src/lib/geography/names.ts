import type { Language } from '../i18n/languages';
import { displayName, type GeographicTarget } from './displayNames';
import { matchedName } from './matchedNames';

export { countryNameForLanguage } from './regions';

export interface DisplayedTargetName {
	name: string;
	// Invariant proper names with explicit source support count as same.
	// An unverified name was retained because the source has no locale entry.
	status: 'translated' | 'same' | 'unverified';
}

/** Return a display name and its source coverage during catalogue generation. */
export function localizedTargetName(
	target: GeographicTarget,
	language: Language
): DisplayedTargetName {
	const name = displayName(target, language) ?? matchedName(target, language);
	return {
		name: name ?? target.name,
		status:
			name === undefined && language !== 'en'
				? 'unverified'
				: name !== undefined && name !== target.name
					? 'translated'
					: 'same'
	};
}

/** Translate explicitly in statically generated content. */
export function targetNameForLanguage(target: GeographicTarget, language: Language): string {
	return localizedTargetName(target, language).name;
}
