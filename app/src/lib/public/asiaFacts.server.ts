import type { Language } from '$lib/i18n/languages';
import japan from '../../../../data/facts/japan.json';
import kazakhstan from '../../../../data/facts/kazakhstan.json';
import southKorea from '../../../../data/facts/south-korea.json';

type AdditionalLanguage = Exclude<Language, 'en' | 'de' | 'it'>;

interface PublicFact {
	id: string;
	text: Record<Language, string>;
}

function fact(
	id: string,
	source: Record<'en' | 'de' | 'it', string[]>,
	index: number,
	translations: Record<AdditionalLanguage, string>
): PublicFact {
	const text = {
		en: source.en[index],
		de: source.de[index],
		it: source.it[index],
		...translations
	};
	if (Object.values(text).some((sentence) => !sentence?.trim())) {
		throw new Error(`Missing public fact translation for Asia Capitals target ${id}`);
	}
	return { id, text };
}

const facts = [
	fact('astana', kazakhstan.astana.city, 1, {
		es: 'Su torre Bayterek representa un árbol que sostiene un huevo de oro.',
		fr: 'Sa tour Bayterek représente un arbre qui porte un œuf d’or.',
		pt: 'A torre Bayterek representa uma árvore que sustenta um ovo de ouro.',
		pl: 'Wieża Bajterek przedstawia drzewo, które podtrzymuje złote jajo.'
	}),
	fact('tokyo', japan.tokyo, 0, {
		es: 'Tokio significa «capital del este». Edo recibió ese nombre en 1868, cuando el emperador se trasladó allí desde Kioto, la antigua capital en el oeste.',
		fr: 'Tokyo signifie « capitale de l’Est ». Edo a reçu ce nom en 1868, quand l’empereur a quitté Kyoto, l’ancienne capitale située à l’ouest, pour s’y installer.',
		pt: 'Tóquio significa “capital do leste”. Edo recebeu esse nome em 1868, quando o imperador se mudou para lá, vindo de Quioto, a antiga capital a oeste.',
		pl: 'Tokio znaczy „wschodnia stolica”. Edo otrzymało tę nazwę w 1868 r., gdy cesarz przeniósł się tam z Kioto, dawnej stolicy położonej dalej na zachód.'
	}),
	fact('seoul', southKorea.seoul, 0, {
		es: 'A diferencia de muchos topónimos del país, Seúl viene del coreano nativo y no del vocabulario de origen chino. La palabra seoul significa «capital».',
		fr: 'Contrairement à de nombreux noms de lieux en Corée, Séoul est un nom d’origine coréenne et non sino-coréenne. Le mot seoul signifie tout simplement « capitale ».',
		pt: 'Ao contrário de muitos nomes de lugares na Coreia, Seul vem do vocabulário de origem coreana, sem influência chinesa. A palavra seoul significa “capital”.',
		pl: 'W odróżnieniu od wielu nazw miejsc w Korei nazwa Seul ma rodzime koreańskie pochodzenie. Koreańskie słowo seoul oznacza po prostu „stolicę”.'
	})
];

export function asiaFacts(language: Language): { id: string; text: string }[] {
	return facts.map(({ id, text }) => ({ id, text: text[language] }));
}
