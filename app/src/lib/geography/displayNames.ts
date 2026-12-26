import { SUPPORTED_LANGUAGES, type Language } from '../i18n/languages';
import type { Target } from '../mapDefinition';
import { asiaCapitalName, hasAsiaCapitalName } from './asiaCapitalNames';
import { italianRegionName } from './italianRegionNames';
import { translatedRegionName, regionCodeForName } from './regions';

export interface GeographicTarget
	extends
		Pick<Target, 'name' | 'names'>,
		Partial<Pick<Target, 'id' | 'type' | 'country' | 'centroid'>> {}

function knownCapitalName(target: GeographicTarget, language: Language): string | undefined {
	if (target.type !== 'city' || !target.id || !target.country) return undefined;
	const code = regionCodeForName(target.country);
	if (!code || !hasAsiaCapitalName(target.id, code)) return undefined;
	return asiaCapitalName(target.id, code, language) ?? target.name;
}

/** Names in the map package or in the small, preloaded reference dictionaries. */
export function displayName(target: GeographicTarget, language: Language): string | undefined {
	const authored = target.names?.[language];
	if (authored !== undefined) return authored;
	if (target.type === 'country') return translatedRegionName(target.name, language);
	if (target.type === 'region' && target.id && target.centroid) {
		const region = italianRegionName(target.id, target.centroid, language);
		if (region !== undefined) return region;
	}
	return knownCapitalName(target, language) ?? (language === 'en' ? target.name : undefined);
}

export function needsMatchedNames(targets: readonly GeographicTarget[]): boolean {
	return targets.some(
		(target) =>
			target.type !== 'country' &&
			target.type !== 'river' &&
			SUPPORTED_LANGUAGES.some((language) => displayName(target, language) === undefined)
	);
}
