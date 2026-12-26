import type { Language } from '../i18n/languages';
import type { Target } from '../mapDefinition';
import { asiaCapitalName } from './asiaCapitalNames';
import { translatedRegionName, regionCodeForName } from './regions';

export { countryNameForLanguage } from './regions';

interface GeographicTarget
	extends Pick<Target, 'name' | 'names'>, Partial<Pick<Target, 'id' | 'type' | 'country'>> {}

export interface DisplayedTargetName {
	name: string;
	// Invariant proper names with explicit source support count as same.
	// An unverified name was retained because the source has no locale entry.
	status: 'translated' | 'same' | 'unverified';
}

/** Return a display name and its source coverage for catalogue validation. */
export function localizedTargetName(
	target: GeographicTarget,
	language: Language
): DisplayedTargetName {
	let name = target.names?.[language];
	if (name === undefined && target.type === 'country') {
		name = translatedRegionName(target.name, language);
	}
	if (name === undefined && target.type === 'city' && target.id && target.country) {
		const code = regionCodeForName(target.country);
		if (code) name = asiaCapitalName(target.id, code, language);
	}
	return {
		name: name ?? target.name,
		status:
			name === undefined && language !== 'en'
				? 'unverified'
				: name && name !== target.name
					? 'translated'
					: 'same'
	};
}

/** A target's display name, independent of browser preference or route state. */
export function targetNameForLanguage(target: GeographicTarget, language: Language): string {
	return localizedTargetName(target, language).name;
}
