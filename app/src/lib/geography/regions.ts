import { LANGUAGE_METADATA, SUPPORTED_LANGUAGES, type Language } from '../i18n/languages';

// ISO 3166-1 alpha-2, plus Kosovo (CLDR XK). Display names come from ICU.
// By iterating assigned codes, this index never depends on translated route strings.
const assignedCodes = `
AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF
BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG
CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC
EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL
GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN
IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA
LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN
MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP
NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO
RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV
SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG
UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW
XK
`
	.trim()
	.split(/\s+/);

const regionNames = Object.fromEntries(
	SUPPORTED_LANGUAGES.map((language) => [
		language,
		new Intl.DisplayNames(LANGUAGE_METADATA[language].locale, {
			type: 'region',
			fallback: 'none'
		})
	])
) as Record<Language, Intl.DisplayNames>;

function nameKey(name: string): string {
	return name
		.normalize('NFKD')
		.replace(/\p{Mark}+/gu, '')
		.toLowerCase()
		.replace(/['’]/g, '')
		.replace(/[^a-z0-9]+/g, ' ')
		.trim();
}

const codesByName = new Map<string, string>();
for (const code of assignedCodes) {
	const name = regionNames.en.of(code);
	if (name) codesByName.set(nameKey(name), code);
}

// Source names that differ from current ICU English. The application stores
// these names and target IDs unchanged and uses codes only for display.
const aliases = {
	Africa: '002',
	'North America': '003',
	'South America': '005',
	Oceania: '009',
	Asia: '142',
	Europe: '150',
	'United States of America': 'US',
	USA: 'US',
	'Great Britain': 'GB',
	'Congo-Kinshasa': 'CD',
	'Democratic Republic of the Congo': 'CD',
	'Democratic Republic of Congo': 'CD',
	'Republic of the Congo': 'CG',
	'Congo-Brazzaville': 'CG',
	Congo: 'CG',
	'Czech Republic': 'CZ',
	'Federated States of Micronesia': 'FM',
	Swaziland: 'SZ',
	'East Timor': 'TL',
	'Ivory Coast': 'CI',
	'Cape Verde': 'CV',
	'The Gambia': 'GM',
	'The Bahamas': 'BS',
	'The Netherlands': 'NL',
	Macedonia: 'MK',
	'Republic of North Macedonia': 'MK',
	Türkiye: 'TR',
	Turkey: 'TR',
	'Viet Nam': 'VN',
	'Russian Federation': 'RU',
	'Syrian Arab Republic': 'SY',
	'Lao PDR': 'LA',
	Burma: 'MM',
	Myanmar: 'MM',
	Tanzania: 'TZ',
	'United Republic of Tanzania': 'TZ',
	'Brunei Darussalam': 'BN',
	'Bolivia, Plurinational State of': 'BO',
	'Venezuela, Bolivarian Republic of': 'VE',
	'Iran, Islamic Republic of': 'IR',
	'State of Palestine': 'PS',
	Palestine: 'PS',
	'West Bank': 'PS',
	'Sahrawi Arab Democratic Republic': 'EH',
	"People's Republic of China": 'CN',
	'Republic of Korea': 'KR',
	"Democratic People's Republic of Korea": 'KP',
	'Bosnia and Herzegovina': 'BA',
	'Bosnia and Herz.': 'BA',
	'Central African Rep.': 'CF',
	'Dem. Rep. Congo': 'CD',
	'Dominican Rep.': 'DO',
	'Eq. Guinea': 'GQ',
	'S. Sudan': 'SS',
	'W. Sahara': 'EH',
	'Solomon Is.': 'SB',
	'Falkland Is.': 'FK',
	'Fr. S. Antarctic Lands': 'TF'
};
for (const [name, code] of Object.entries(aliases)) codesByName.set(nameKey(name), code);

// Great Britain excludes Northern Ireland in Geoclick's authored maps.
// Northern Cyprus is a separately authored polygon and has no ISO code.
const geographyNames = {
	'great britain': {
		de: 'Großbritannien',
		it: 'Gran Bretagna',
		es: 'Gran Bretaña',
		fr: 'Grande-Bretagne',
		pt: 'Grã-Bretanha',
		pl: 'Wielka Brytania',
		uk: 'Велика Британія'
	},
	'northern cyprus': {
		de: 'Nordzypern',
		it: 'Cipro del Nord',
		es: 'Chipre del Norte',
		fr: 'Chypre du Nord',
		pt: 'Chipre do Norte',
		pl: 'Cypr Północny',
		uk: 'Північний Кіпр'
	}
} satisfies Record<string, Partial<Record<Language, string>>>;

// These self-designations are already preferred by the map builders.
const officialNames: Readonly<Record<string, string>> = {
	CI: "Côte d'Ivoire",
	CV: 'Cabo Verde',
	TL: 'Timor-Leste'
};

export function regionCodeForName(sourceName: string): string | undefined {
	return codesByName.get(nameKey(sourceName));
}

export function translatedRegionName(sourceName: string, language: Language): string | undefined {
	const key = nameKey(sourceName);
	const special: Partial<Record<Language, string>> | undefined =
		geographyNames[key as keyof typeof geographyNames];
	if (special) return special[language] ?? sourceName;
	const code = codesByName.get(key);
	if (!code) return undefined;
	return language === 'en' ? sourceName : (officialNames[code] ?? regionNames[language].of(code));
}

export function countryNameForLanguage(sourceName: string, language: Language): string {
	return translatedRegionName(sourceName, language) ?? sourceName;
}
