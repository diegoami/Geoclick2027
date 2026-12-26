import type { Language } from '../i18n/languages';
import type { Target } from '../mapDefinition';
import { countryNameForLanguage } from './regions';

export { countryNameForLanguage };

interface GeographicTarget
	extends Pick<Target, 'name' | 'names'>, Partial<Pick<Target, 'id' | 'type' | 'country'>> {}

/** A target's display name, independent of browser preference or route state. */
export function targetNameForLanguage(target: GeographicTarget, language: Language): string {
	return (
		target.names?.[language] ??
		(target.type === 'country' ? countryNameForLanguage(target.name, language) : target.name)
	);
}
