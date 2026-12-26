// Natural Earth 5.1.2 populated places, matched by coordinates and authored country.
// The names are in ES, FR, PT-BR and PL order. The capital currently called
// Astana keeps that name across all locales. Brazilian forms such as Teerã
// and Bangcoc supersede Portugal-specific labels in the source.
type NewLocale = 'es' | 'fr' | 'pt' | 'pl';

const labelIndex: Record<NewLocale, 1 | 2 | 3 | 4> = { es: 1, fr: 2, pt: 3, pl: 4 };

const names: Readonly<Record<string, readonly [string, string, string, string, string]>> = {
	'abu-dhabi': ['AE', 'Abu Dhabi', 'Abou Dabi', 'Abu Dhabi', 'Abu Zabi'],
	amman: ['JO', 'Amán', 'Amman', 'Amã', 'Amman'],
	ankara: ['TR', 'Ankara', 'Ankara', 'Ancara', 'Ankara'],
	ashgabat: ['TM', 'Asjabad', 'Achgabat', 'Asgabate', 'Aszchabad'],
	astana: ['KZ', 'Astana', 'Astana', 'Astana', 'Astana'],
	baghdad: ['IQ', 'Bagdad', 'Bagdad', 'Bagdade', 'Bagdad'],
	baku: ['AZ', 'Bakú', 'Bakou', 'Baku', 'Baku'],
	'bandar-seri-begawan': [
		'BN',
		'Bandar Seri Begawan',
		'Bandar Seri Begawan',
		'Bandar Seri Begawan',
		'Bandar Seri Begawan'
	],
	bangkok: ['TH', 'Bangkok', 'Bangkok', 'Bangcoc', 'Bangkok'],
	beijing: ['CN', 'Pekín', 'Pékin', 'Pequim', 'Pekin'],
	beirut: ['LB', 'Beirut', 'Beyrouth', 'Beirute', 'Bejrut'],
	bishkek: ['KG', 'Biskek', 'Bichkek', 'Bisqueque', 'Biszkek'],
	colombo: ['LK', 'Colombo', 'Colombo', 'Colombo', 'Kolombo'],
	damascus: ['SY', 'Damasco', 'Damas', 'Damasco', 'Damaszek'],
	dhaka: ['BD', 'Dacca', 'Dacca', 'Daca', 'Dhaka'],
	dili: ['TL', 'Dili', 'Dili', 'Díli', 'Dili'],
	doha: ['QA', 'Doha', 'Doha', 'Doha', 'Doha'],
	dushanbe: ['TJ', 'Dusambé', 'Douchanbé', 'Duchambe', 'Duszanbe'],
	'ha-noi': ['VN', 'Hanói', 'Hanoï', 'Hanói', 'Hanoi'],
	islamabad: ['PK', 'Islamabad', 'Islamabad', 'Islamabad', 'Islamabad'],
	jakarta: ['ID', 'Yakarta', 'Jakarta', 'Jacarta', 'Dżakarta'],
	jerusalem: ['IL', 'Jerusalén', 'Jérusalem', 'Jerusalém', 'Jerozolima'],
	kabul: ['AF', 'Kabul', 'Kaboul', 'Cabul', 'Kabul'],
	kathmandu: ['NP', 'Katmandú', 'Katmandou', 'Catmandu', 'Katmandu'],
	'kuala-lumpur': ['MY', 'Kuala Lumpur', 'Kuala Lumpur', 'Kuala Lumpur', 'Kuala Lumpur'],
	'kuwait-city': ['KW', 'Ciudad de Kuwait', 'Koweït', 'Kuwait', 'Kuwejt'],
	manama: ['BH', 'Manama', 'Manama', 'Manama', 'Manama'],
	manila: ['PH', 'Manila', 'Manille', 'Manila', 'Manila'],
	muscat: ['OM', 'Mascate', 'Mascate', 'Mascate', 'Maskat'],
	naypyidaw: ['MM', 'Naipyidó', 'Naypyidaw', 'Naypyidaw', 'Naypyidaw'],
	'new-delhi': ['IN', 'Nueva Delhi', 'New Delhi', 'Nova Deli', 'Nowe Delhi'],
	nicosia: ['CY', 'Nicosia', 'Nicosie', 'Nicósia', 'Nikozja'],
	'phnom-penh': ['KH', 'Nom Pen', 'Phnom Penh', 'Phnom Penh', 'Phnom Penh'],
	pyongyang: ['KP', 'Pionyang', 'Pyongyang', 'Pyongyang', 'Pjongjang'],
	riyadh: ['SA', 'Riad', 'Riyad', 'Riade', 'Rijad'],
	sanaa: ['YE', 'Saná', 'Sanaa', 'Sana', 'Sana'],
	seoul: ['KR', 'Seúl', 'Séoul', 'Seul', 'Seul'],
	singapore: ['SG', 'Singapur', 'Singapour', 'Singapura', 'Singapur'],
	taipei: ['TW', 'Taipéi', 'Taipei', 'Taipé', 'Tajpej'],
	tashkent: ['UZ', 'Taskent', 'Tachkent', 'Tasquente', 'Taszkent'],
	tbilisi: ['GE', 'Tiflis', 'Tbilissi', 'Tiblíssi', 'Tbilisi'],
	tehran: ['IR', 'Teherán', 'Téhéran', 'Teerã', 'Teheran'],
	thimphu: ['BT', 'Timbu', 'Thimphou', 'Thimbu', 'Thimphu'],
	tokyo: ['JP', 'Tokio', 'Tokyo', 'Tóquio', 'Tokio'],
	ulaanbaatar: ['MN', 'Ulán Bator', 'Oulan-Bator', 'Ulan Bator', 'Ułan Bator'],
	vientiane: ['LA', 'Vientián', 'Vientiane', 'Vienciana', 'Wientian'],
	yerevan: ['AM', 'Ereván', 'Erevan', 'Erevan', 'Erywań']
};

export function hasAsiaCapitalName(id: string, countryCode: string): boolean {
	return names[id]?.[0] === countryCode;
}

export function asiaCapitalName(
	id: string,
	countryCode: string,
	language: string
): string | undefined {
	const name = names[id];
	const index = labelIndex[language as NewLocale];
	return name && name[0] === countryCode && index ? name[index] : undefined;
}
