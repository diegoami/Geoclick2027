import type { Language } from '../i18n/languages';
import type { Target } from '../mapDefinition';
import { asiaCapitalName, hasAsiaCapitalName } from './asiaCapitalNames';
import { italianRegionName } from './italianRegionNames';
import { translatedRegionName, regionCodeForName } from './regions';
import geographicNames from './targetNames.json';

export { countryNameForLanguage } from './regions';

interface GeographicTarget
	extends
		Pick<Target, 'name' | 'names'>,
		Partial<Pick<Target, 'id' | 'type' | 'country' | 'centroid'>> {}

const sourceNames: Readonly<Record<string, (string | boolean | null)[]>> = geographicNames;
const sourceLanguageIndex: Partial<Record<Language, number>> = {
	de: 0,
	it: 1,
	es: 2,
	fr: 3,
	pt: 4,
	pl: 5
};

export interface DisplayedTargetName {
	name: string;
	// Invariant proper names with explicit source support count as same.
	// An unverified name was retained because the source has no locale entry.
	status: 'translated' | 'same' | 'unverified';
}

function sourceName(target: GeographicTarget, language: Language): string | undefined {
	const index = sourceLanguageIndex[language];
	if (index === undefined || !target.type || !target.id || !target.centroid) return undefined;
	const [x, y] = target.centroid.map((coordinate) => Math.round(coordinate * 10000));
	const label = sourceNames[`${target.type}:${target.id}:${x},${y}`]?.[index];
	return typeof label === 'string' ? label : label === true ? target.name : undefined;
}

function knownCapitalName(target: GeographicTarget, language: Language): string | undefined {
	if (target.type !== 'city' || !target.id || !target.country) return undefined;
	const code = regionCodeForName(target.country);
	if (!code || !hasAsiaCapitalName(target.id, code)) return undefined;
	return asiaCapitalName(target.id, code, language) ?? target.name;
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
	if (name === undefined && target.type === 'region' && target.id && target.centroid) {
		name = italianRegionName(target.id, target.centroid, language);
	}
	name ??= knownCapitalName(target, language) ?? sourceName(target, language);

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
