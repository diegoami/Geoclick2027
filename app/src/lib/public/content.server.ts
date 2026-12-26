import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Fact, Facts } from '$lib/facts';
import {
	countryNameForLanguage,
	localizedTargetName,
	targetNameForLanguage
} from '$lib/geography/names';
import {
	formatNumber,
	LANGUAGE_METADATA,
	SUPPORTED_LANGUAGES,
	type Language
} from '$lib/i18n/languages';
import { tForLanguage, translationProblems, uiMessageCount } from '$lib/i18n/messages';
import type { MapDefinition, Target } from '$lib/mapDefinition';
import { mapTargetIndex } from '$lib/mapTargetIndex';
import { isRiverMap, makeRiverMapDefinition, type RiverMapData } from '$lib/riverMaps';
import { asiaFacts } from './asiaFacts.server';
import { publicCopy, type MapFamily } from './copy';
import type { CataloguePageData, MapPageData, PublicMapLink } from './pageData';
import {
	asiaCapitalsId,
	cataloguePath,
	routeForMap,
	routesInLanguage,
	type PublicRoute
} from './registry';

const sampleMaps = new Set([
	asiaCapitalsId,
	'asia-countries',
	'asia-cities',
	'italy-regions',
	'italy-towns-50k-north',
	'asia-rivers'
]);
const checkpoint = process.env.GEOCLICK_PUBLIC_CHECKPOINT;
if (checkpoint && checkpoint !== 'reference' && checkpoint !== 'samples') {
	throw new Error('Invalid GEOCLICK_PUBLIC_CHECKPOINT');
}

export function isPublished(id: string) {
	if (checkpoint === 'reference') return id === asiaCapitalsId;
	if (checkpoint === 'samples') return sampleMaps.has(id);
	return true;
}

export const indexable = !checkpoint;
export const publicRoutes = SUPPORTED_LANGUAGES.flatMap((language) =>
	routesInLanguage(language).filter(({ id }) => isPublished(id))
);

const inventory = new Map(mapTargetIndex.map(({ id, targetIds }) => [id, targetIds]));
if (inventory.size !== mapTargetIndex.length)
	throw new Error('Duplicate map ID in playable inventory');
for (const language of SUPPORTED_LANGUAGES) {
	const problems = translationProblems(language);
	if (problems.length) throw new Error(language + ': ' + problems.join(', '));
	const entries = routesInLanguage(language);
	if (entries.length !== inventory.size || entries.some(({ id }) => !inventory.has(id))) {
		throw new Error('Public route registry differs from the playable inventory in ' + language);
	}
}

export function publicOrigin(): string {
	const url = new URL(process.env.GEOCLICK_PUBLIC_ORIGIN ?? 'https://geoclick.net');
	if (
		url.protocol !== 'https:' ||
		url.username ||
		url.password ||
		url.pathname !== '/' ||
		url.search ||
		url.hash ||
		!url.hostname.includes('.') ||
		url.hostname.endsWith('.chatgpt.site') ||
		/^\d+(?:\.\d+){3}$/.test(url.hostname) ||
		/(^|\.)(example\.(com|net|org)|example|invalid|localhost|test)$/.test(url.hostname)
	) {
		throw new Error('GEOCLICK_PUBLIC_ORIGIN needs an HTTPS origin with a production hostname');
	}
	return url.origin;
}

function readJson<T>(path: string): T {
	return JSON.parse(readFileSync(path, 'utf8')) as T;
}

function mapTitle(route: PublicRoute): string {
	const { geography, language, labelKey, partKey, threshold } = route;
	const thresholdLabel = threshold && labelKey !== 'mapType.towns50k' ? ' · ' + threshold : '';
	return [
		countryNameForLanguage(geography, language),
		tForLanguage(labelKey, language) + thresholdLabel,
		partKey && tForLanguage(partKey, language)
	]
		.filter(Boolean)
		.join(' — ');
}

function linkFor(route: PublicRoute): PublicMapLink {
	return { id: route.id, label: mapTitle(route), path: route.path, advanced: route.advanced };
}

type PublicTarget = Pick<Target, 'id' | 'name' | 'type' | 'country' | 'names'>;
interface SourceMap {
	targets: PublicTarget[];
	facts: Facts;
}

const sources = new Map<string, SourceMap>();
function sourceMap(id: string): SourceMap {
	const cached = sources.get(id);
	if (cached) return cached;
	let source: SourceMap;
	if (isRiverMap(id)) {
		const geography = id.slice(0, -'-rivers'.length);
		const data = readJson<RiverMapData>(resolve('static/rivers', geography + '.json'));
		const properties = data.rivers.features.map((feature) => feature.properties);
		source = {
			targets: makeRiverMapDefinition(id, geography, data).targets,
			facts: Object.fromEntries(
				properties.map(({ id, facts }) => [id, { kind: 'river', river: facts }])
			)
		};
	} else {
		const folder = resolve('../data/maps', id);
		const def = readJson<MapDefinition>(resolve(folder, 'map.json'));
		if (def.id !== id) throw new Error('Map ID differs from map package: ' + id);
		source = { targets: def.targets, facts: readJson<Facts>(resolve(folder, 'facts.json')) };
	}
	const ids = new Set(source.targets.map((target) => target.id));
	const indexed = inventory.get(id);
	if (
		!indexed ||
		ids.size !== source.targets.length ||
		ids.size !== indexed.length ||
		indexed.some((target) => !ids.has(target))
	) {
		throw new Error('Public target set differs from playable inventory for ' + id);
	}
	sources.set(id, source);
	return source;
}

function familyFor(route: PublicRoute, targets: PublicTarget[]): MapFamily {
	if (route.labelKey === 'mapType.capitals') return 'capitals';
	if (route.labelKey === 'mapType.countries') return 'countries';
	if (isRiverMap(route.id)) return 'rivers';
	return targets.every((target) => target.type === 'city') ? 'points' : 'areas';
}

function derivedFact(
	fact: Fact | undefined,
	language: Language,
	nameFor: (source: string) => string
): string | undefined {
	if (!fact) return;
	if (fact.river?.lengthKm)
		return tForLanguage('fact.riverLength', language, { km: fact.river.lengthKm });
	if (fact.river?.mappedStretchKm)
		return tForLanguage('fact.riverMappedStretch', language, { km: fact.river.mappedStretchKm });
	if (fact.river?.nearCity)
		return tForLanguage('fact.riverNearCity', language, { name: nameFor(fact.river.nearCity) });
	if (fact.largestCity) {
		const { name, nameDe, nameIt, population } = fact.largestCity;
		return tForLanguage('fact.largestCity', language, {
			name: targetNameForLanguage({ name, names: { de: nameDe, it: nameIt } }, language),
			population
		});
	}
	if (fact.populationRank)
		return tForLanguage('fact.cityRank', language, { rank: fact.populationRank });
	if (fact.region) return tForLanguage('fact.cityIn', language, { region: nameFor(fact.region) });
	if (fact.population)
		return tForLanguage('fact.population', language, { population: fact.population });
	if (fact.peak) {
		return tForLanguage('fact.peak', language, {
			name: nameFor(fact.peak.name),
			elevation: fact.peak.elevation
		});
	}
	if (fact.borders?.length) {
		const list = new Intl.ListFormat(LANGUAGE_METADATA[language].locale);
		return tForLanguage('fact.borders', language, {
			names: list.format(fact.borders.map(nameFor))
		});
	}
	if (typeof fact.coastal === 'boolean') {
		return tForLanguage(fact.coastal ? 'fact.coastal' : 'fact.landlocked', language);
	}
}

const collators = new Map(
	SUPPORTED_LANGUAGES.map((language) => [
		language,
		new Intl.Collator(LANGUAGE_METADATA[language].locale)
	])
);

function sortByName<T extends { name: string }>(items: T[], language: Language): T[] {
	const compare = collators.get(language)?.compare;
	if (!compare) throw new Error('Missing collation language: ' + language);
	return items.sort((a, b) => compare(a.name, b.name));
}

export function cataloguePage(language: Language): CataloguePageData {
	const routes = publicRoutes.filter((route) => route.language === language);
	const grouped = Map.groupBy(routes, ({ geography }) => geography);
	const groups = sortByName(
		[...grouped].map(([geography, routes]) => ({
			name: countryNameForLanguage(geography, language),
			maps: routes.map(linkFor)
		})),
		language
	);
	const origin = publicOrigin();
	const copy = publicCopy[language];
	return {
		kind: 'catalogue',
		language,
		title: copy.catalogueTitle + ' · Geoclick',
		description: copy.catalogueTitle + ' · ' + copy.count(formatNumber(routes.length, language)),
		canonical: origin + cataloguePath(language),
		alternates: SUPPORTED_LANGUAGES.map((language) => ({
			language,
			path: cataloguePath(language)
		})),
		groups,
		origin,
		indexable
	};
}

export function mapPage(route: PublicRoute): MapPageData {
	const { id, language, path, geography } = route;
	const copy = publicCopy[language];
	const origin = publicOrigin();
	const source = sourceMap(id);
	const heading = id === asiaCapitalsId ? copy.referenceTitle : mapTitle(route);
	const targets = source.targets.map((target) => ({
		id: target.id,
		name: targetNameForLanguage(target, language),
		country: target.country ? countryNameForLanguage(target.country, language) : undefined
	}));
	const localizedPlaces = new Map(
		targets.map((target, index) => [source.targets[index].name, target.name])
	);
	const nameFor = (name: string) =>
		localizedPlaces.get(name) ?? countryNameForLanguage(name, language);
	const factChoices = id === asiaCapitalsId ? asiaFacts(language) : [];
	if (id !== asiaCapitalsId) {
		for (const target of source.targets) {
			const text = derivedFact(source.facts[target.id], language, nameFor);
			if (text) factChoices.push({ id: target.id, text });
			if (factChoices.length === 3) break;
		}
	}
	const names = new Map(targets.map(({ id, name }) => [id, name]));
	const facts = factChoices.map((fact) => {
		const name = names.get(fact.id);
		if (!name) throw new Error('Public fact has no playable target: ' + id + '/' + fact.id);
		return { ...fact, name };
	});
	return {
		kind: 'map',
		id,
		language,
		path,
		heading,
		origin,
		indexable,
		facts,
		geography: countryNameForLanguage(geography, language),
		title: id === asiaCapitalsId ? heading + ' · Geoclick' : copy.title(heading),
		description: copy.description(
			mapTitle(route),
			formatNumber(targets.length, language),
			familyFor(route, source.targets)
		),
		canonical: origin + path,
		alternates: SUPPORTED_LANGUAGES.map((language) => {
			const alternate = routeForMap(id, language);
			if (!alternate) throw new Error('Missing language route: ' + id + ' ' + language);
			return { language, path: alternate.path };
		}),
		targets: sortByName(targets, language),
		related: publicRoutes
			.filter(
				(other) => other.language === language && other.geography === geography && other.id !== id
			)
			.map(linkFor)
	};
}

export function catalogueCoverage() {
	return SUPPORTED_LANGUAGES.map((language) => {
		const maps = publicRoutes
			.filter((route) => route.language === language)
			.map((route) => {
				const page = mapPage(route);
				const source = sourceMap(route.id);
				const nameStatus = source.targets.map(
					(target) => localizedTargetName(target, language).status
				);
				const authored = Object.values(source.facts).map((fact) => fact.hooks);
				const originalSentences = authored.reduce(
					(total, hooks) =>
						total + (Array.isArray(hooks) ? hooks.length : (hooks?.en?.length ?? 0)),
					0
				);
				const localizedSentences = authored.reduce(
					(total, hooks) =>
						total +
						(Array.isArray(hooks)
							? language === 'en'
								? hooks.length
								: 0
							: (hooks?.[language]?.length ?? 0)),
					0
				);
				return {
					id: route.id,
					path: route.path,
					targets: page.targets.length,
					targetIds: page.targets.map(({ id }) => id).sort(),
					localizedNames: nameStatus.filter((status) => status === 'translated').length,
					unchangedNames: nameStatus.filter((status) => status === 'same').length,
					unverifiedNames: nameStatus.filter((status) => status === 'unverified').length,
					associatedCountries: page.targets.filter(({ country }) => !!country).length,
					publicProse: 1,
					publicFacts: page.facts.length,
					originalSentences,
					localizedSentences
				};
			});
		return { language, uiMessages: uiMessageCount(language), maps };
	});
}
