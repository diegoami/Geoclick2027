import { SUPPORTED_LANGUAGES, type Language } from '../i18n/languages';

// The twenty regions after dissolving Natural Earth's provincial shapes.
// These labels are conventional region names, independent of the provinces
// with different names that supply their geometry.
const names: Readonly<Record<string, readonly string[]>> = {
	abruzzo: ['Abruzzo', 'Abruzzen', 'Abruzzo', 'Abruzos', 'Abruzzes', 'Abruzos', 'Abruzja'],
	basilicata: [
		'Basilicata',
		'Basilikata',
		'Basilicata',
		'Basilicata',
		'Basilicate',
		'Basilicata',
		'Basilicata'
	],
	calabria: ['Calabria', 'Kalabrien', 'Calabria', 'Calabria', 'Calabre', 'Calábria', 'Kalabria'],
	campania: ['Campania', 'Kampanien', 'Campania', 'Campania', 'Campanie', 'Campânia', 'Kampania'],
	'emilia-romagna': [
		'Emilia-Romagna',
		'Emilia-Romagna',
		'Emilia-Romagna',
		'Emilia-Romaña',
		'Émilie-Romagne',
		'Emília-Romanha',
		'Emilia-Romania'
	],
	'friuli-venezia-giulia': [
		'Friuli Venezia Giulia',
		'Friaul-Julisch Venetien',
		'Friuli-Venezia Giulia',
		'Friuli-Venecia Julia',
		'Frioul-Vénétie Julienne',
		'Friul-Veneza Júlia',
		'Friuli-Wenecja Julijska'
	],
	lazio: ['Lazio', 'Latium', 'Lazio', 'Lacio', 'Latium', 'Lácio', 'Lacjum'],
	liguria: ['Liguria', 'Ligurien', 'Liguria', 'Liguria', 'Ligurie', 'Ligúria', 'Liguria'],
	lombardia: [
		'Lombardy',
		'Lombardei',
		'Lombardia',
		'Lombardía',
		'Lombardie',
		'Lombardia',
		'Lombardia'
	],
	marche: ['Marche', 'Marken', 'Marche', 'Marcas', 'Marches', 'Marcas', 'Marche'],
	molise: ['Molise', 'Molise', 'Molise', 'Molise', 'Molise', 'Molise', 'Molise'],
	piemonte: ['Piedmont', 'Piemont', 'Piemonte', 'Piamonte', 'Piémont', 'Piemonte', 'Piemont'],
	puglia: ['Apulia', 'Apulien', 'Puglia', 'Apulia', 'Pouilles', 'Apúlia', 'Apulia'],
	sardegna: ['Sardinia', 'Sardinien', 'Sardegna', 'Cerdeña', 'Sardaigne', 'Sardenha', 'Sardynia'],
	sicilia: ['Sicily', 'Sizilien', 'Sicilia', 'Sicilia', 'Sicile', 'Sicília', 'Sycylia'],
	toscana: ['Tuscany', 'Toskana', 'Toscana', 'Toscana', 'Toscane', 'Toscana', 'Toskania'],
	'trentino-alto-adige': [
		'Trentino-South Tyrol',
		'Trentino-Südtirol',
		'Trentino-Alto Adige',
		'Trentino-Alto Adigio',
		'Trentin-Haut-Adige',
		'Trentino-Alto Ádige',
		'Trydent-Górna Adyga'
	],
	umbria: ['Umbria', 'Umbrien', 'Umbria', 'Umbría', 'Ombrie', 'Úmbria', 'Umbria'],
	'valle-d-aosta': [
		'Aosta Valley',
		'Aostatal',
		'Valle d’Aosta',
		'Valle de Aosta',
		'Vallée d’Aoste',
		'Vale de Aosta',
		'Dolina Aosty'
	],
	veneto: ['Veneto', 'Venetien', 'Veneto', 'Véneto', 'Vénétie', 'Vêneto', 'Wenecja Euganejska']
};

export function italianRegionName(
	id: string,
	[lon, lat]: readonly [number, number],
	language: Language
): string | undefined {
	if (lon < 6 || lon > 19 || lat < 35 || lat > 48) return undefined;
	return names[id]?.[SUPPORTED_LANGUAGES.indexOf(language)];
}
