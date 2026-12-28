import { describe, expect, it } from 'vitest';
import en from './en';
import { formatNumber, isLanguage, LANGUAGE_METADATA } from './languages';
import { LANGUAGES, tForLanguage, tPluralForLanguage, translationProblems } from './messages';

describe('UI dictionaries', () => {
	it.each(LANGUAGES)('has exactly the required messages and placeholders in %s', (language) => {
		expect(translationProblems(language)).toEqual([]);
	});

	it('detects missing keys, unknown keys and malformed or changed placeholders', () => {
		const altered: Record<string, string> = {
			...en,
			'quiz.find': 'Find {wrong}',
			'fact.cityIn': 'In {{region}}.',
			'nav.unknown': 'Unknown'
		};
		delete altered['nav.tour'];
		expect(translationProblems('de', altered).sort()).toEqual([
			'Invalid placeholders: fact.cityIn (expected region)',
			'Invalid placeholders: quiz.find (expected name)',
			'Missing message: nav.tour',
			'Unknown message: nav.unknown'
		]);
	});

	it('renders explicitly selected languages in parallel without storage', async () => {
		expect(typeof localStorage).toBe('undefined');
		const names = await Promise.all(
			(['de', 'en', 'it', 'de'] as const).map(async (language) => {
				await Promise.resolve();
				return tForLanguage('continent.asia', language);
			})
		);
		expect(names).toEqual(['Asien', 'Asia', 'Asia', 'Asien']);
		expect(tForLanguage('quiz.find', 'en', { name: 'Astana' })).toBe('Tap Astana on the map');
	});

	it('uses Polish one, few, many and fractional forms', () => {
		expect(tPluralForLanguage('home.mistakeCount', 1, 'pl')).toBe('(1 błąd)');
		expect(tPluralForLanguage('home.mistakeCount', 2, 'pl')).toBe('(2 błędy)');
		expect(tPluralForLanguage('home.mistakeCount', 12, 'pl')).toBe('(12 błędów)');
		expect(tPluralForLanguage('home.mistakeCount', 22, 'pl')).toBe('(22 błędy)');
		expect(tPluralForLanguage('home.mistakeCount', 1.5, 'pl')).toBe('(1,5 błędu)');
	});

	it('uses Ukrainian plural forms for whole and fractional counts', () => {
		expect(tPluralForLanguage('home.mistakeCount', 1, 'uk')).toBe('(1 помилка)');
		expect(tPluralForLanguage('home.mistakeCount', 2, 'uk')).toBe('(2 помилки)');
		expect(tPluralForLanguage('home.mistakeCount', 12, 'uk')).toBe('(12 помилок)');
		expect(tPluralForLanguage('home.mistakeCount', 1.5, 'uk')).toBe('(помилок: 1,5)');
	});

	it('uses locale-sensitive numbers and the existing translations for singular and plural', () => {
		expect(tPluralForLanguage('home.mistakeCount', 1, 'en')).toBe('(1 mistake)');
		expect(tPluralForLanguage('home.mistakeCount', 15000, 'en')).toBe('(15,000 mistakes)');
		expect(tPluralForLanguage('home.mistakeCount', 15000, 'it')).toBe('(15.000 errori)');
		expect(isLanguage('pt')).toBe(true);
		expect(isLanguage('pt-BR')).toBe(false);
		expect(LANGUAGE_METADATA.pt.locale).toBe('pt-BR');
		expect(formatNumber(1234.5, 'pt')).toBe('1.234,5');
	});
});
