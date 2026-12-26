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

	it('keeps German cities distinct from their surrounding districts', () => {
		const city = {
			id: 'leipzig',
			name: 'Leipzig',
			type: 'county',
			centroid: [12.3876, 51.3345]
		} satisfies Partial<Target>;
		const district = {
			id: 'landkreis-leipzig',
			name: 'Landkreis Leipzig',
			type: 'county',
			centroid: [12.5416, 51.2248]
		} satisfies Partial<Target>;
		expect(targetNameForLanguage(city, 'fr')).toBe('Leipzig');
		expect(targetNameForLanguage(district, 'fr')).toBe('Arrondissement de Leipzig');
	});

	it('preserves the official municipality qualifiers for the two Dutch Bergens', () => {
		const limburg = {
			id: 'bergen-l',
			name: 'Bergen (L.)',
			type: 'region',
			centroid: [6.095, 51.5897]
		} satisfies Partial<Target>;
		const northHolland = {
			id: 'bergen-nh',
			name: 'Bergen (NH.)',
			type: 'region',
			centroid: [4.6679, 52.6669]
		} satisfies Partial<Target>;
		expect(localizedTargetName(limburg, 'pl')).toEqual({ name: 'Bergen (L.)', status: 'same' });
		expect(localizedTargetName(northHolland, 'pl')).toEqual({
			name: 'Bergen (NH.)',
			status: 'same'
		});
	});

	it('separates same-named Polish counties by the verified TERC voivodeship', () => {
		const opolskie = {
			id: 'powiat-brzeski-opolskie',
			name: 'powiat brzeski (Opolskie)',
			type: 'county',
			centroid: [17.4842, 50.7917]
		} satisfies Partial<Target>;
		const malopolskie = {
			id: 'powiat-brzeski-ma-opolskie',
			name: 'powiat brzeski (Małopolskie)',
			type: 'county',
			centroid: [20.6448, 49.9814]
		} satisfies Partial<Target>;
		expect(targetNameForLanguage(opolskie, 'fr')).toBe('Brzeg (Opolskie)');
		expect(targetNameForLanguage(malopolskie, 'fr')).toBe('Brzesko (Małopolskie)');
		expect(targetNameForLanguage(malopolskie, 'pl')).toBe('brzeski (Małopolskie)');
	});

	it('matches the renamed Karkonosze county without changing the historical target ID', () => {
		const source = {
			id: 'powiat-jeleniogorski',
			name: 'powiat jeleniogórski',
			type: 'county',
			centroid: [15.6651, 50.8744]
		} satisfies Partial<Target>;
		expect(targetNameForLanguage(source, 'pl')).toBe('karkonoski');
		expect(source.id).toBe('powiat-jeleniogorski');
	});

	it('uses the verified French and Polish region names', () => {
		const brittany = {
			id: 'bretagne',
			name: 'Bretagne',
			type: 'region',
			centroid: [-2.912, 48.162]
		} satisfies Partial<Target>;
		const mazovia = {
			id: 'mazowieckie',
			name: 'Mazowieckie',
			type: 'province',
			centroid: [21.1915, 52.2284]
		} satisfies Partial<Target>;
		expect(targetNameForLanguage(brittany, 'pl')).toBe('Bretania');
		expect(targetNameForLanguage(mazovia, 'fr')).toBe('voïvodie de Mazovie');
		expect(localizedTargetName(mazovia, 'pl')).toEqual({ name: 'Mazowieckie', status: 'same' });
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
