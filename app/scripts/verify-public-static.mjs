import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const build = fileURLToPath(new URL('../build-public', import.meta.url));
const reportPath = fileURLToPath(
	new URL('../rendered/public-translation-coverage.json', import.meta.url)
);

const read = (file) => readFileSync(join(build, file), 'utf8');
const readJson = (file) => JSON.parse(read(file));
const htmlFile = (path) => (path === '/' ? 'index.html' : path.slice(1) + '.html');
const coverage = JSON.parse(readFileSync(reportPath, 'utf8'));
const standard = readJson('maps/index.json');
const rivers = JSON.parse(
	readFileSync(new URL('../src/lib/riverMaps.json', import.meta.url), 'utf8')
);
const playable = new Map([
	...standard.map(({ id, targetIds }) => [id, targetIds]),
	...Object.entries(rivers)
]);
const localeCodes = { en: 'en', de: 'de', it: 'it', es: 'es', fr: 'fr', pt: 'pt-BR', pl: 'pl' };
assert.equal(playable.size, standard.length + Object.keys(rivers).length);
assert.deepEqual(
	coverage.locales.map(({ language }) => language),
	Object.keys(localeCodes)
);
assert.equal(
	coverage.canonicalMapCount,
	coverage.locales.reduce((sum, { maps }) => sum + maps.length, 0)
);
const expected = new Set(['/']);
const titles = new Set();
const descriptions = new Set();
const documents = new Map();
for (const { language, maps } of coverage.locales) {
	assert.equal(
		coverage.indexable ? maps.length : maps.length * 7,
		coverage.indexable ? playable.size : coverage.canonicalMapCount
	);
	if (language !== 'en') expected.add('/' + language);
	for (const { id, path } of maps) {
		assert(!expected.has(path), 'Duplicate map path: ' + path);
		expected.add(path);
		const byMap = documents.get(id) ?? new Map();
		assert(!byMap.has(language), 'Duplicate map language: ' + id + ' ' + language);
		byMap.set(language, path);
		documents.set(id, byMap);
	}
}

function links(html, rel) {
	return [...html.matchAll(/<link\b[^>]*>/g)]
		.filter(([tag]) => tag.includes('rel="' + rel + '"'))
		.map(([tag]) => ({
			href: /\bhref="([^"]+)"/.exec(tag)?.[1],
			locale: /\bhreflang="([^"]+)"/.exec(tag)?.[1]
		}));
}

function verifyHead(html, path, language, variants) {
	assert(html.includes('<html lang="' + localeCodes[language] + '">'), 'Wrong language: ' + path);
	assert.deepEqual(
		links(html, 'canonical'),
		[{ href: coverage.origin + path, locale: undefined }],
		'Canonical: ' + path
	);
	const alternates = links(html, 'alternate');
	assert.equal(alternates.length, 8, 'Alternate count: ' + path);
	assert.deepEqual(
		new Map(alternates.map(({ href, locale }) => [locale, href])),
		new Map([
			...[...variants].map(([language, path]) => [localeCodes[language], coverage.origin + path]),
			['x-default', coverage.origin + variants.get('en')]
		])
	);
	const title = /<title>([^<]+)<\/title>/.exec(html)?.[1];
	assert(title && !titles.has(title), 'Missing or duplicate title: ' + path);
	titles.add(title);
	const description = /<meta name="description" content="([^"]+)"/.exec(html)?.[1];
	assert(
		description && !descriptions.has(description),
		'Missing or duplicate description: ' + path
	);
	descriptions.add(description);

	// Prerendered HTML contains the same ordinary anchors the browser hydrates.
	for (const [, href] of html.matchAll(/<a\b[^>]*\bhref="([^"]+)"/g)) {
		assert(href.startsWith('/'), 'Unexpected external anchor: ' + href);
		assert(expected.has(href.split(/[?#]/)[0]), 'Broken anchor from ' + path + ' to ' + href);
	}
	for (const [, href, module] of html.matchAll(
		/(?:href|src)="(\/_app\/[^"]+)"|import\("(\/_app\/[^"]+)"\)/g
	)) {
		const asset = href ?? module;
		assert(existsSync(join(build, asset.slice(1))), 'Missing client asset: ' + asset);
	}
}

const cataloguePaths = new Map(
	Object.keys(localeCodes).map((language) => [language, language === 'en' ? '/' : '/' + language])
);
for (const { language, maps } of coverage.locales) {
	const catalogue = cataloguePaths.get(language);
	const html = read(htmlFile(catalogue));
	verifyHead(html, catalogue, language, cataloguePaths);
	const catalogueIds = [...html.matchAll(/data-map-link="([^"]+)"/g)].map(([, id]) => id);
	assert.deepEqual(
		catalogueIds.sort(),
		maps.map(({ id }) => id).sort(),
		'Catalogue reachability: ' + language
	);
	for (const { id, path, targets, publicFacts } of maps) {
		const doc = read(htmlFile(path));
		verifyHead(doc, path, language, documents.get(id));
		assert(
			doc.includes(`data-map-id="${id}" data-target-count="${targets}"`),
			'Map identity: ' + path
		);
		assert(/<h1\b[^>]*>[^<]+<\/h1>/.test(doc), 'Missing H1: ' + path);
		assert.deepEqual(
			[...doc.matchAll(/data-target-id="([^"]+)"/g)].map(([, target]) => target).sort(),
			[...(playable.get(id) ?? [])].sort(),
			'Target identity: ' + path
		);
		assert.equal(
			[...doc.matchAll(/data-fact-target="/g)].length,
			publicFacts,
			'Fact count: ' + path
		);
	}
}

for (const [id] of documents) {
	if (id in rivers) {
		assert(statSync(join(build, 'rivers', id.replace(/-rivers$/, '') + '.json')).size > 0);
	} else {
		for (const asset of ['map.json', 'facts.json', 'tour.json', 'tiles.pmtiles']) {
			assert(statSync(join(build, 'maps', id, asset)).size > 0, 'Missing ' + id + '/' + asset);
		}
	}
}
assert(existsSync(join(build, 'styles/base.json')));
const sitemap = [...read('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, url]) => url);
assert.deepEqual(
	sitemap.sort(),
	coverage.indexable ? [...expected].map((path) => coverage.origin + path).sort() : []
);
assert(
	read('robots.txt').includes(
		coverage.indexable ? 'Sitemap: ' + coverage.origin + '/sitemap.xml' : 'Disallow: /'
	)
);

for (const [id, variants] of documents) {
	const url = variants.get('en');
	for (const prefix of ['map', 'Geoclick2027/map']) {
		for (const [suffix, query] of [
			['', '?mode=learn'],
			['/quiz', ''],
			['/overview', '?mode=overview'],
			['/tour', '?mode=tour']
		]) {
			const redirect = read(prefix + '/' + id + suffix + '.html');
			assert(redirect.includes('http-equiv="refresh" content="0;url=' + url + query + '"'));
			assert(!redirect.includes('rel="canonical"'), 'Legacy alias is indexable: ' + id + suffix);
		}
	}
}

const files = readdirSync(build, { recursive: true, withFileTypes: true })
	.filter((entry) => entry.isFile())
	.map((entry) => {
		const path = join(entry.parentPath, entry.name);
		return { path: relative(build, path), size: statSync(path).size };
	});
const mapFiles = files
	.filter(({ path }) => path.endsWith('.html'))
	.filter(({ path }) => /data-map-id="/.test(read(path)));
assert.equal(mapFiles.length, coverage.canonicalMapCount, 'Unexpected canonical map documents');
const mapTilePaths = files.filter(({ path }) => /^maps[/\\][^/\\]+[/\\]tiles\.pmtiles$/.test(path));
assert.equal(mapTilePaths.length, standard.length, 'Unexpected copy of a shared map tileset');
assert.equal(new Set(mapTilePaths.map(({ path }) => path.split(/[/\\]/)[1])).size, standard.length);

console.log(
	JSON.stringify(
		{
			playableMaps: playable.size,
			publishedMaps: documents.size,
			canonicalMapDocuments: mapFiles.length,
			catalogueDocuments: cataloguePaths.size,
			fileCount: files.length,
			bytes: files.reduce((total, { size }) => total + size, 0),
			referenceHtmlBytes: statSync(join(build, 'asia/capitals.html')).size,
			largest: [...files].sort((a, b) => b.size - a.size).slice(0, 5)
		},
		null,
		2
	)
);
