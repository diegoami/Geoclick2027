import type { Language } from './i18n/languages';

export type TerrainLabelLayer = 'physical_labels' | 'peaks' | 'lines';
export type TerrainLabelTable = Record<string, string>;
type TerrainNames = Partial<Record<TerrainLabelLayer, TerrainLabelTable>>;

const loaders: Partial<Record<Language, () => Promise<{ default: TerrainNames }>>> = {
	es: () => import('../../../data/terrain-names/es.json'),
	fr: () => import('../../../data/terrain-names/fr.json'),
	pt: () => import('../../../data/terrain-names/pt.json'),
	pl: () => import('../../../data/terrain-names/pl.json')
};

const names: Partial<Record<Language, TerrainNames | Promise<TerrainNames>>> = {};

/** Shares one optional data chunk across every terrain archive in a locale. */
export function terrainNamesFor(language: Language): TerrainNames | Promise<TerrainNames> {
	const load = loaders[language];
	if (!load) return {};
	return (names[language] ??= load()
		.then((module) => module.default)
		.catch(() => ({}))
		.then((labels) => (names[language] = labels)));
}
