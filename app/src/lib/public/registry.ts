import type { ActivityMode } from '$lib/activityHost';
import { SUPPORTED_LANGUAGES, type Language } from '$lib/i18n/languages';
import { mapGroups } from '$lib/mapCatalog';
import activitySlugs from './activitySlugs.json';
import geographySlugs from './geographySlugs.json';

export const asiaCapitalsId = 'asia-capitals';
export const activityModes = ['quiz', 'learn', 'overview', 'tour'] as const;

export function activityUrl(path: string, mode: ActivityMode): string {
	return mode === 'quiz' ? path : path + '?mode=' + mode;
}

export function activityMode(value: string | null): ActivityMode {
	return value === 'learn' || value === 'overview' || value === 'tour' ? value : 'quiz';
}

export function cataloguePath(language: Language): string {
	return language === 'en' ? '/' : '/' + language;
}

type CatalogueMap = (typeof mapGroups)[number]['maps'][number];

export interface PublicRoute {
	id: string;
	language: Language;
	path: string;
	geography: string;
	labelKey: CatalogueMap['labelKey'];
	partKey: CatalogueMap['partKey'];
	advanced: boolean;
	threshold: string | undefined;
}

const segment = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const byPath = new Map<string, PublicRoute>();
const byLocale = new Map<Language, Map<string, PublicRoute>>();
const localizedGeography = geographySlugs as Record<string, Record<Language, string>>;
const types: Record<string, Record<Language, string>> = activitySlugs;

function validSlug(slug: string | undefined, field: string): string {
	if (!slug || !segment.test(slug)) throw new Error('Missing or invalid slug: ' + field);
	return slug;
}

// Slugs are published route data. Editing a display label never changes a URL.
for (const language of SUPPORTED_LANGUAGES) {
	const prefix = language === 'en' ? '' : '/' + language;
	const routes = new Map<string, PublicRoute>();
	const seenGroups = new Set<string>();
	for (const { country, maps } of mapGroups) {
		const group = validSlug(localizedGeography[country]?.[language], country + ' ' + language);
		if (
			seenGroups.has(group) ||
			['map', 'maps', 'styles', 'rivers', 'geoclick2027'].includes(group) ||
			SUPPORTED_LANGUAGES.some((locale) => locale === group)
		) {
			throw new Error('Duplicate or reserved geographic slug: ' + group + ' ' + language);
		}
		seenGroups.add(group);
		for (const { id, labelKey, partKey, advanced } of maps) {
			const threshold = /-(\d+k)(?:-|$)/.exec(id)?.[1];
			const type = validSlug(types[labelKey]?.[language], labelKey + ' ' + language);
			const part = partKey && validSlug(types[partKey]?.[language], partKey + ' ' + language);
			const suffix = [type, labelKey === 'mapType.towns50k' ? undefined : threshold, part]
				.filter(Boolean)
				.join('-');
			const path = prefix + '/' + group + '/' + suffix;
			if (routes.has(id) || byPath.has(path)) throw new Error('Duplicate public route: ' + path);
			const route = {
				id,
				language,
				path,
				geography: country,
				labelKey,
				partKey,
				advanced: !!advanced,
				threshold
			};
			routes.set(id, route);
			byPath.set(path, route);
		}
	}
	byLocale.set(language, routes);
}

export function routesInLanguage(language: Language): PublicRoute[] {
	return [...(byLocale.get(language)?.values() ?? [])];
}

export function routeForMap(id: string, language: Language): PublicRoute | undefined {
	return byLocale.get(language)?.get(id);
}

export function routeForPath(path: string): PublicRoute | undefined {
	return byPath.get(path);
}

export function languageForPath(pathname: string): Language {
	const prefix = pathname.split('/')[1];
	return SUPPORTED_LANGUAGES.find((language) => language === prefix) ?? 'en';
}

export function legacyTarget(pathname: string, hash = ''): string | undefined {
	const source = hash.startsWith('#/map/') ? hash.slice(1) : pathname;
	const match = /^(?:\/Geoclick2027)?\/map\/([a-z0-9-]+)(?:\/(quiz|overview|tour))?\/?$/i.exec(
		source
	);
	if (!match) return;
	const route = routeForMap(match[1].toLowerCase(), 'en');
	if (!route) return;
	return activityUrl(route.path, match[2] ? activityMode(match[2].toLowerCase()) : 'learn');
}
