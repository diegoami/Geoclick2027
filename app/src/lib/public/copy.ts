import type { Language } from '$lib/i18n/languages';

export type MapFamily = 'capitals' | 'countries' | 'points' | 'areas' | 'rivers';

interface PublicCopy {
	referenceTitle: string;
	catalogue: string;
	catalogueTitle: string;
	activities: string;
	languages: string;
	related: string;
	places: string;
	facts: string;
	findMap: string;
	noResults: string;
	loading: string;
	loadError: string;
	notFound: string;
	count: (count: string) => string;
	title: (map: string) => string;
	description: (map: string, count: string, family: MapFamily) => string;
}

export const publicCopy: Record<Language, PublicCopy> = {
	en: {
		referenceTitle: 'Learn Asia Capitals',
		catalogue: 'Map catalogue',
		catalogueTitle: 'Geography map quizzes',
		activities: 'Map activities',
		languages: 'Languages',
		related: 'Related maps',
		places: 'Places on the map',
		facts: 'Did you know?',
		findMap: 'Find a map',
		noResults: 'No maps match your search.',
		loading: 'Loading the map…',
		loadError: 'The activity could not be loaded. Reload the page to try again.',
		notFound: 'Map not found',
		count: (count) => `Places to learn: ${count}`,
		title: (map) => `${map} map quiz | Geoclick`,
		description: (map, count, family) =>
			({
				capitals: `Play the ${map} quiz to match capital cities to their locations. Explore the city and country list below. Capitals to learn: ${count}.`,
				countries: `Learn where countries lie and recognise their outlines in the ${map} quiz. Countries to learn: ${count}.`,
				points: `Learn to locate towns or cities on the map with the ${map} quiz. Places to learn: ${count}.`,
				areas: `Practise finding and recognising geographic areas in the ${map} quiz. Areas to learn: ${count}.`,
				rivers: `Follow rivers across the landscape and learn to recognise their courses in the ${map} quiz. Rivers to learn: ${count}.`
			})[family]
	},
	de: {
		referenceTitle: 'Hauptstädte Asiens lernen',
		catalogue: 'Kartenübersicht',
		catalogueTitle: 'Geografie-Quiz auf der Karte',
		activities: 'Aktivitäten zur Karte',
		languages: 'Sprachen',
		related: 'Ähnliche Karten',
		places: 'Orte auf der Karte',
		facts: 'Schon gewusst?',
		findMap: 'Karte suchen',
		noResults: 'Deine Suche hat keine Karten gefunden.',
		loading: 'Karte wird geladen …',
		loadError: 'Die Aktivität konnte nicht geladen werden. Lade die Seite erneut.',
		notFound: 'Karte nicht gefunden',
		count: (count) => `Lernziele auf dieser Karte: ${count}`,
		title: (map) => `${map} · Kartenquiz | Geoclick`,
		description: (map, count, family) =>
			({
				capitals: `Finde die Hauptstädte im Quiz „${map}“ auf der Karte. In der Liste unten siehst du die zugehörigen Länder. Anzahl der Hauptstädte: ${count}.`,
				countries: `Lerne im Quiz „${map}“, wo die Länder liegen und wie ihre Umrisse aussehen. Anzahl der Länder: ${count}.`,
				points: `Übe im Quiz „${map}“, Städte und Ortschaften auf der Karte zu finden. Anzahl der Orte: ${count}.`,
				areas: `Erkenne im Quiz „${map}“ die Gebiete an ihrer Lage und ihren Umrissen. Anzahl der Gebiete: ${count}.`,
				rivers: `Verfolge im Quiz „${map}“ die Flussläufe und finde sie auf der Karte wieder. Anzahl der Flüsse: ${count}.`
			})[family]
	},
	it: {
		referenceTitle: 'Impara le capitali dell’Asia',
		catalogue: 'Catalogo delle mappe',
		catalogueTitle: 'Quiz di geografia con mappe',
		activities: 'Attività della mappa',
		languages: 'Lingue',
		related: 'Mappe correlate',
		places: 'Luoghi sulla mappa',
		facts: 'Lo sapevi?',
		findMap: 'Cerca una mappa',
		noResults: 'Nessuna mappa corrisponde alla ricerca.',
		loading: 'Caricamento della mappa…',
		loadError: 'Non è stato possibile caricare l’attività. Ricarica la pagina per riprovare.',
		notFound: 'Mappa non trovata',
		count: (count) => `Luoghi da imparare: ${count}`,
		title: (map) => `${map} · Quiz con mappa | Geoclick`,
		description: (map, count, family) =>
			({
				capitals: `Individua le capitali sulla mappa con il quiz «${map}». Nell’elenco qui sotto trovi le città e i rispettivi paesi. Capitali da imparare: ${count}.`,
				countries: `Impara a riconoscere i contorni e a individuare i paesi nel quiz «${map}». Paesi da imparare: ${count}.`,
				points: `Esercitati a individuare città e centri abitati nel quiz «${map}». Luoghi da imparare: ${count}.`,
				areas: `Impara a individuare le aree geografiche per posizione e contorno nel quiz «${map}». Aree da imparare: ${count}.`,
				rivers: `Segui i fiumi sulla mappa e impara a riconoscerne il corso con il quiz «${map}». Fiumi da imparare: ${count}.`
			})[family]
	},
	es: {
		referenceTitle: 'Aprende las capitales de Asia',
		catalogue: 'Catálogo de mapas',
		catalogueTitle: 'Juegos de geografía con mapas',
		activities: 'Actividades del mapa',
		languages: 'Idiomas',
		related: 'Mapas relacionados',
		places: 'Lugares del mapa',
		facts: '¿Sabías que…?',
		findMap: 'Buscar un mapa',
		noResults: 'No hay mapas que coincidan con tu búsqueda.',
		loading: 'Cargando el mapa…',
		loadError: 'No se pudo cargar la actividad. Recarga la página para volver a intentarlo.',
		notFound: 'No se encontró el mapa',
		count: (count) => `Lugares que puedes aprender: ${count}`,
		title: (map) => `${map} · Juego con mapa | Geoclick`,
		description: (map, count, family) =>
			({
				capitals: `Ubica las capitales en el juego «${map}». En la lista de abajo puedes consultar a qué país pertenece cada capital. Capitales para aprender: ${count}.`,
				countries: `Aprende a reconocer el contorno y la ubicación de cada país en el juego «${map}». Países para aprender: ${count}.`,
				points: `Practica cómo ubicar ciudades y localidades en el juego «${map}». Lugares para aprender: ${count}.`,
				areas: `Aprende a identificar zonas por su ubicación y su contorno en el juego «${map}». Zonas para aprender: ${count}.`,
				rivers: `Sigue el recorrido de los ríos para aprender a reconocerlos en el juego «${map}». Ríos para aprender: ${count}.`
			})[family]
	},
	fr: {
		referenceTitle: 'Apprendre les capitales de l’Asie',
		catalogue: 'Catalogue des cartes',
		catalogueTitle: 'Quiz de géographie sur des cartes',
		activities: 'Activités de la carte',
		languages: 'Langues',
		related: 'Cartes associées',
		places: 'Lieux sur la carte',
		facts: 'Le saviez-vous ?',
		findMap: 'Chercher une carte',
		noResults: 'Aucune carte ne correspond à votre recherche.',
		loading: 'Chargement de la carte…',
		loadError: 'Impossible de charger l’activité. Rechargez la page pour réessayer.',
		notFound: 'Carte introuvable',
		count: (count) => `Lieux à apprendre : ${count}`,
		title: (map) => `${map} · Quiz sur carte | Geoclick`,
		description: (map, count, family) =>
			({
				capitals: `Situez les capitales dans le quiz « ${map} ». Retrouvez chaque capitale et son pays dans la liste ci-dessous. Capitales à apprendre : ${count}.`,
				countries: `Apprenez à situer les pays et à reconnaître leurs contours dans le quiz « ${map} ». Pays à apprendre : ${count}.`,
				points: `Entraînez-vous à situer les villes et localités dans le quiz « ${map} ». Lieux à apprendre : ${count}.`,
				areas: `Apprenez à reconnaître les zones géographiques par leur position et leurs contours dans le quiz « ${map} ». Zones à apprendre : ${count}.`,
				rivers: `Suivez les cours d’eau sur la carte et apprenez à reconnaître leur tracé dans le quiz « ${map} ». Cours d’eau à apprendre : ${count}.`
			})[family]
	},
	pt: {
		referenceTitle: 'Aprenda as capitais da Ásia',
		catalogue: 'Catálogo de mapas',
		catalogueTitle: 'Quizzes de geografia com mapas',
		activities: 'Atividades do mapa',
		languages: 'Idiomas',
		related: 'Mapas relacionados',
		places: 'Lugares no mapa',
		facts: 'Você sabia?',
		findMap: 'Buscar um mapa',
		noResults: 'Nenhum mapa corresponde à sua busca.',
		loading: 'Carregando o mapa…',
		loadError: 'Não foi possível carregar a atividade. Recarregue a página para tentar de novo.',
		notFound: 'Mapa não encontrado',
		count: (count) => `Lugares para aprender: ${count}`,
		title: (map) => `${map} · Quiz com mapa | Geoclick`,
		description: (map, count, family) =>
			({
				capitals: `Localize as capitais no quiz «${map}». Confira na lista abaixo as capitais e os respectivos países. Capitais para aprender: ${count}.`,
				countries: `Aprenda a localizar os países e a reconhecer seus contornos no quiz «${map}». Países para aprender: ${count}.`,
				points: `Pratique a localização de cidades e localidades no quiz «${map}». Lugares para aprender: ${count}.`,
				areas: `Aprenda a identificar áreas geográficas pela localização e pelo contorno no quiz «${map}». Áreas para aprender: ${count}.`,
				rivers: `Acompanhe os rios no mapa e aprenda a reconhecer seus cursos no quiz «${map}». Rios para aprender: ${count}.`
			})[family]
	},
	pl: {
		referenceTitle: 'Poznaj stolice Azji',
		catalogue: 'Katalog map',
		catalogueTitle: 'Quizy geograficzne z mapami',
		activities: 'Tryby na mapie',
		languages: 'Języki',
		related: 'Powiązane mapy',
		places: 'Miejsca na mapie',
		facts: 'Czy wiesz, że…?',
		findMap: 'Szukaj mapy',
		noResults: 'Nie znaleziono map pasujących do wyszukiwania.',
		loading: 'Wczytywanie mapy…',
		loadError: 'Nie udało się wczytać trybu gry. Odśwież stronę, aby spróbować ponownie.',
		notFound: 'Nie znaleziono mapy',
		count: (count) => `Liczba miejsc do nauki: ${count}`,
		title: (map) => `${map} · Quiz na mapie | Geoclick`,
		description: (map, count, family) =>
			({
				capitals: `Odszukaj stolice na mapie w quizie „${map}”. Poniższa lista pokazuje, do którego kraju należy każda stolica. Liczba stolic: ${count}.`,
				countries: `Naucz się rozpoznawać położenie i kształt krajów w quizie „${map}”. Liczba krajów: ${count}.`,
				points: `Poćwicz odnajdywanie miast i miejscowości na mapie w quizie „${map}”. Liczba miejsc: ${count}.`,
				areas: `Naucz się rozpoznawać obszary na podstawie ich położenia i kształtu w quizie „${map}”. Liczba obszarów: ${count}.`,
				rivers: `Prześledź rzeki na mapie i naucz się rozpoznawać ich bieg w quizie „${map}”. Liczba rzek: ${count}.`
			})[family]
	}
};
