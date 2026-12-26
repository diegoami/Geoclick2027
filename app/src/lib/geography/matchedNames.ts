import type { Language } from '../i18n/languages';
import type { Target } from '../mapDefinition';
import { displayName, type GeographicTarget } from './displayNames';
import geographicNames from './targetNames.json';

const sourceNames: Readonly<Record<string, (string | boolean | null)[]>> = geographicNames;
const supplementalLanguages = ['de', 'it', 'es', 'fr', 'pt', 'pl'] as const;

export function matchedName(target: GeographicTarget, language: Language): string | undefined {
	const index = supplementalLanguages.findIndex((entry) => entry === language);
	if (index < 0 || !target.type || !target.id || !target.centroid) return undefined;
	const [x, y] = target.centroid.map((coordinate) => Math.round(coordinate * 10000));
	const label = sourceNames[`${target.type}:${target.id}:${x},${y}`]?.[index];
	return typeof label === 'string' ? label : label === true ? target.name : undefined;
}

/** Fill supplemental names once, before the activity creates its first question. */
export function withMatchedNames(target: Target): Target {
	const names = { ...target.names };
	let changed = false;
	for (const language of supplementalLanguages) {
		if (displayName(target, language) !== undefined) continue;
		const name = matchedName(target, language);
		if (name !== undefined) {
			names[language] = name;
			changed = true;
		}
	}
	return changed ? { ...target, names } : target;
}
