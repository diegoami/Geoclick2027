export const SUPPORTED_LANGUAGES = ['en', 'de', 'it', 'es', 'fr', 'pt', 'pl', 'uk'] as const;

export type Language = (typeof SUPPORTED_LANGUAGES)[number];

export const LANGUAGE_METADATA = {
	en: { locale: 'en', shortName: 'EN', nativeName: 'English' },
	de: { locale: 'de', shortName: 'DE', nativeName: 'Deutsch' },
	it: { locale: 'it', shortName: 'IT', nativeName: 'Italiano' },
	es: { locale: 'es', shortName: 'ES', nativeName: 'Español' },
	fr: { locale: 'fr', shortName: 'FR', nativeName: 'Français' },
	pt: { locale: 'pt-BR', shortName: 'PT', nativeName: 'Português (Brasil)' },
	pl: { locale: 'pl', shortName: 'PL', nativeName: 'Polski' },
	uk: { locale: 'uk', shortName: 'UK', nativeName: 'Українська' }
} as const satisfies Record<Language, { locale: string; shortName: string; nativeName: string }>;

export function isLanguage(value: unknown): value is Language {
	return SUPPORTED_LANGUAGES.some((language) => language === value);
}

export function formatNumber(value: number, language: Language): string {
	return value.toLocaleString(LANGUAGE_METADATA[language].locale);
}
