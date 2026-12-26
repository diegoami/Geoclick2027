// Exports the Natural Earth name columns missing from older terrain archives.
// Run fetch-natural-earth.sh first, or pass the directory containing the four
// ne_10m_*.zip archives. The label tables contain no coordinates.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { PEAK_CLASSES, REPO_ROOT, TERRAIN_SKIP } from './mapBuildUtils.js';

const locales = ['es', 'fr', 'pt', 'pl'] as const;
type Locale = (typeof locales)[number];

const layerIds = ['physical_labels', 'peaks', 'lines'] as const;
type Layer = (typeof layerIds)[number];

const sourceDir = path.resolve(process.argv[2] ?? path.join(REPO_ROOT, 'data', 'source'));
const outputDir = path.join(REPO_ROOT, 'data', 'terrain-names');
const sqlList = (values: string[]) => values.map((value) => `'${value}'`).join(', ');

const sources: { name: string; layer: Layer; kind?: boolean; filter?: string }[] = [
	{
		name: 'ne_10m_geography_regions_polys',
		layer: 'physical_labels',
		kind: true,
		filter: `featurecla NOT IN (${sqlList(TERRAIN_SKIP)})`
	},
	{ name: 'ne_10m_geography_marine_polys', layer: 'physical_labels', kind: true },
	{
		name: 'ne_10m_geography_regions_elevation_points',
		layer: 'peaks',
		kind: true,
		filter: `featurecla IN (${sqlList(PEAK_CLASSES)})`
	},
	{ name: 'ne_10m_geographic_lines', layer: 'lines' }
];

type Row = Record<'name' | 'kind' | Locale, string | null>;
type Names = Partial<Record<Locale, Set<string | null>>>;
const rows = new Map(layerIds.map((layer) => [layer, new Map<string, Names>()]));

for (const { name, layer, kind, filter } of sources) {
	const shapefile = path.join(sourceDir, name, `${name}.shp`);
	const archive = path.join(sourceDir, `${name}.zip`);
	const source = existsSync(shapefile) ? shapefile : `/vsizip/${archive}`;
	const columns = ['name AS name', ...locales.map((locale) => `name_${locale} AS ${locale}`)];
	if (kind) columns.push('featurecla AS kind');
	const features = JSON.parse(
		execFileSync(
			'ogr2ogr',
			[
				'-f',
				'GeoJSON',
				'/vsistdout/',
				source,
				'-dialect',
				'OGRSQL',
				'-nlt',
				'NONE',
				'-sql',
				`SELECT ${columns.join(', ')} FROM ${name} WHERE name IS NOT NULL${filter ? ` AND ${filter}` : ''}`
			],
			{ encoding: 'utf8' }
		)
	).features as { properties: Row }[];

	const layerRows = rows.get(layer)!;
	for (const { properties } of features) {
		const name = properties.name?.trim().normalize('NFC');
		if (!name) continue;
		const key = `${properties.kind ?? ''}\t${name}`;
		const names = layerRows.get(key) ?? {};
		for (const locale of locales) {
			const label = properties[locale]?.trim().normalize('NFC') || null;
			(names[locale] ??= new Set()).add(label);
		}
		layerRows.set(key, names);
	}
}

mkdirSync(outputDir, { recursive: true });
const total = [...rows.values()].reduce((sum, layer) => sum + layer.size, 0);
for (const locale of locales) {
	let translated = 0;
	let unchanged = 0;
	let ambiguous = 0;
	const table = Object.fromEntries(
		[...rows.entries()].map(([layer, layerRows]) => {
			const entries: [string, string][] = [];
			for (const key of [...layerRows.keys()].sort()) {
				const labels = layerRows.get(key)?.[locale];
				if (!labels?.size) continue;
				// Duplicate source names sometimes designate different features of
				// the same class. Keep the tile's original when the match is ambiguous.
				if (labels.size > 1) {
					ambiguous++;
					continue;
				}
				const [label] = labels;
				if (!label) continue;
				if (label === key.slice(key.indexOf('\t') + 1)) unchanged++;
				else entries.push([key, label]);
			}
			translated += entries.length;
			return [layer, Object.fromEntries(entries)];
		})
	);
	writeFileSync(path.join(outputDir, `${locale}.json`), JSON.stringify(table, null, '\t') + '\n');
	console.log(
		`${locale}: ${translated} alternate names, ${unchanged} unchanged, ` +
			`${ambiguous} ambiguous, ${total - translated - unchanged - ambiguous} unavailable (${total} source features)`
	);
}
