// Reactive language selection for the browser. Static renderers use
// i18n/messages.ts directly and supply the locale for each document.
import { isLanguage, type Language } from './i18n/languages';
import { LANGUAGES, tForLanguage, tPluralForLanguage } from './i18n/messages';
import type { PluralBase, TranslationKey, TranslationParams } from './i18n/types';

export { LANGUAGES, tForLanguage };
export type { Language, TranslationKey };

const STORAGE_KEY = 'geoclick:language:v1';

function loadInitialLanguage(): Language {
	try {
		const stored = typeof localStorage === 'undefined' ? null : localStorage.getItem(STORAGE_KEY);
		return isLanguage(stored) && LANGUAGES.includes(stored) ? stored : 'en';
	} catch {
		return 'en';
	}
}

let preferredLanguage = $state<Language>(loadInitialLanguage());
let routeLanguage = $state<Language | undefined>();

export function getLanguage(): Language {
	return routeLanguage ?? preferredLanguage;
}

export function setLanguage(language: Language): void {
	preferredLanguage = language;
	try {
		if (typeof localStorage !== 'undefined') localStorage.setItem(STORAGE_KEY, language);
	} catch {
		// The language still changes for this session when storage is disabled.
	}
}

/** Apply an explicit public URL language for the browser view without changing preferences. */
export function setRouteLanguage(language: Language | undefined): void {
	routeLanguage = language;
}

export function t(key: TranslationKey, params?: TranslationParams): string {
	return tForLanguage(key, getLanguage(), params);
}

export function tPlural(base: PluralBase, count: number, params?: TranslationParams): string {
	return tPluralForLanguage(base, count, getLanguage(), params);
}
