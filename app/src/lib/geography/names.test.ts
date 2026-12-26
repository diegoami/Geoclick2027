import { describe, expect, it } from 'vitest';
import asiaCapitals from '../../../../data/maps/asia-capitals/map.json';
import { SUPPORTED_LANGUAGES } from '../i18n/languages';
import { mapGroups } from '../mapCatalog';
import type { Target } from '../mapDefinition';
import { countryNameForLanguage, localizedTargetName, targetNameForLanguage } from './names';
import { translatedRegionName } from './regions';
import { displayName, needsMatchedNames } from './displayNames';
import { withMatchedNames } from './matchedNames';

describe('geographic display names', () => {
	it.each(SUPPORTED_LANGUAGES)('localizes every existing catalogue group in %s', (language) => {
		for (const { country } of mapGroups) {
			expect(translatedRegionName(country, language), country).toBeTruthy();
		}
	});

	it('preserves the scope of Great Britain and uses Brazilian language metadata for country names', () => {
		expect(countryNameForLanguage('Great Britain', 'fr')).toBe('Grande-Bretagne');
		expect(countryNameForLanguage('United Kingdom', 'fr')).toBe('Royaume-Uni');
		expect(countryNameForLanguage('United Arab Emirates', 'pt')).toBe('Emirados Árabes Unidos');
		expect(countryNameForLanguage('North America', 'es')).toBe('América del Norte');
	});

	it.each(SUPPORTED_LANGUAGES)(
		'resolves every current Asia Capitals association in %s',
		(language) => {
			const targets = asiaCapitals.targets as unknown as Target[];
			for (const target of targets) {
				expect(target.country, target.id).toBeTruthy();
				expect(localizedTargetName(target, language).status, target.id).not.toBe('unverified');
				expect(translatedRegionName(target.country!, language), target.id).toBeTruthy();
			}
			const astana = targets.find((target) => target.id === 'astana')!;
			expect(astana.country).toBe('Kazakhstan');
			expect(targetNameForLanguage(astana, language)).toBe('Astana');
		}
	);

	it('shares the same verified naming path for exonyms and unchanged names', () => {
		const beijing = { id: 'beijing', name: 'Beijing', country: 'China', type: 'city' } as const;
		const doha = { id: 'doha', name: 'Doha', country: 'Qatar', type: 'city' } as const;
		expect(localizedTargetName(beijing, 'pt')).toEqual({ name: 'Pequim', status: 'translated' });
		expect(localizedTargetName(doha, 'es')).toEqual({ name: 'Doha', status: 'same' });
		expect(localizedTargetName({ ...doha, country: 'Canada' }, 'es')).toEqual({
			name: 'Doha',
			status: 'unverified'
		});
	});

	it('can skip the large source table for fully supported maps', () => {
		const targets = asiaCapitals.targets as unknown as Target[];
		expect(needsMatchedNames(targets)).toBe(false);
	});

	it('prepares other map labels before the client asks for them', () => {
		const milan: Target = {
			id: 'milano',
			name: 'Milano',
			type: 'city',
			centroid: [9.19, 45.4669],
			tier: 0,
			aliases: [],
			bbox: [9.19, 45.4669, 9.19, 45.4669]
		};
		expect(needsMatchedNames([milan])).toBe(true);
		const prepared = withMatchedNames(milan);
		expect(displayName(prepared, 'pl')).toBe('Mediolan');
		expect(displayName(prepared, 'pt')).toBe('Milão');
		expect(prepared.id).toBe(milan.id);
		expect(prepared.name).toBe(milan.name);
		expect(milan.names).toBeUndefined();
	});

	it('uses certified multilingual town names as invariant proper names', () => {
		const carpi = {
			id: 'carpi',
			name: 'Carpi',
			type: 'city',
			centroid: [10.885, 44.78333]
		} satisfies Partial<Target>;
		for (const language of SUPPORTED_LANGUAGES) {
			expect(localizedTargetName(carpi, language)).toEqual({ name: 'Carpi', status: 'same' });
		}
	});

	it('retains a verified multilingual German town name at its exact coordinates', () => {
		const witten = {
			id: 'witten',
			name: 'Witten',
			type: 'city',
			centroid: [7.3333, 51.4333]
		} satisfies Partial<Target>;
		for (const language of SUPPORTED_LANGUAGES) {
			expect(localizedTargetName(witten, language)).toEqual({ name: 'Witten', status: 'same' });
		}
		expect(localizedTargetName({ ...witten, centroid: [7, 51] }, 'fr').status).toBe('unverified');
	});

	it('resolves the Italian town and region labels independently', () => {
		expect(
			targetNameForLanguage(
				{
					type: 'city',
					id: 'milano',
					name: 'Milano',
					centroid: [9.19, 45.4669]
				},
				'pl'
			)
		).toBe('Mediolan');
		expect(
			targetNameForLanguage(
				{
					type: 'region',
					id: 'veneto',
					name: 'Veneto',
					centroid: [11, 45]
				},
				'pl'
			)
		).toBe('Wenecja Euganejska');
	});
});
