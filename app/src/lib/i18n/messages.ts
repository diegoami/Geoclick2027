import de from './de';
import en from './en';
import it from './it';
import { formatNumber, LANGUAGE_METADATA, SUPPORTED_LANGUAGES, type Language } from './languages';
import type {
	Dictionary,
	PluralBase,
	PolishDictionary,
	TranslationKey,
	TranslationParams
} from './types';

type LocaleDictionaries = { [Lang in Language]: Lang extends 'pl' ? PolishDictionary : Dictionary };

// Register a language when its complete dictionary is ready. This list also
// determines what the standalone switcher offers and accepts from storage.
const dictionaries: Partial<LocaleDictionaries> & Pick<LocaleDictionaries, 'en'> = { en, de, it };
export const LANGUAGES: readonly Language[] = SUPPORTED_LANGUAGES.filter(
	(language) => dictionaries[language] !== undefined
);

function dictionaryFor(language: Language): Dictionary | PolishDictionary {
	const dictionary = dictionaries[language];
	if (!dictionary) throw new Error(`No UI dictionary registered for "${language}"`);
	return dictionary;
}

const placeholder = /\{(\w+)\}/g;

function interpolate(template: string, language: Language, params?: TranslationParams): string {
	if (!params) return template;
	return template.replace(placeholder, (match, key: string) => {
		const value = Object.hasOwn(params, key) ? params[key] : undefined;
		return typeof value === 'number' ? formatNumber(value, language) : (value ?? match);
	});
}

/** Translate explicitly in statically generated pages or other locale-independent work. */
export function tForLanguage(
	key: TranslationKey,
	language: Language,
	params?: TranslationParams
): string {
	return interpolate(dictionaryFor(language)[key], language, params);
}

const pluralRules = new Map(
	SUPPORTED_LANGUAGES.map((language) => [
		language,
		new Intl.PluralRules(LANGUAGE_METADATA[language].locale)
	])
);

export function tPluralForLanguage(
	base: PluralBase,
	count: number,
	language: Language,
	params: TranslationParams = {}
): string {
	const dictionary: Readonly<Record<string, string>> = dictionaryFor(language);
	const category = pluralRules.get(language)?.select(count);
	const template = dictionary[`${base}.${category}`] ?? dictionary[`${base}.other`];
	return interpolate(template, language, { count, ...params });
}

function placeholdersOf(message: string): string[] {
	return [...new Set(Array.from(message.matchAll(placeholder), (match) => match[1]))].sort();
}

/** Audit keys and placeholders against English, including Polish's additional plural forms. */
export function translationProblems(
	language: Language,
	dictionary: Readonly<Record<string, string>> = dictionaryFor(language)
): string[] {
	const reference: Record<string, string> = { ...en };
	if (language === 'pl') {
		for (const [key, message] of Object.entries(en)) {
			if (!key.endsWith('.other')) continue;
			const prefix = key.slice(0, -'other'.length);
			reference[`${prefix}few`] = message;
			reference[`${prefix}many`] = message;
		}
	}
	const problems: string[] = [];
	for (const [key, message] of Object.entries(reference)) {
		const translated = dictionary[key];
		if (!translated?.trim()) {
			problems.push(`Missing message: ${key}`);
			continue;
		}
		const expected = placeholdersOf(message);
		const actual = placeholdersOf(translated);
		if (
			actual.join(',') !== expected.join(',') ||
			/[{}]/.test(translated.replace(placeholder, ''))
		) {
			problems.push(`Invalid placeholders: ${key} (expected ${expected.join(', ') || 'none'})`);
		}
	}
	for (const key of Object.keys(dictionary)) {
		if (!Object.hasOwn(reference, key)) problems.push(`Unknown message: ${key}`);
	}
	return problems;
}
