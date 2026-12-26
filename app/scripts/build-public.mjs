import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';

const run = (...args) => execFileSync(process.execPath, args, { stdio: 'inherit' });

const started = performance.now();
process.env.VITE_GEOCLICK_PUBLIC = '1';
run('scripts/prepare-assets.mjs');
const { build } = await import('vite');
await build();
rmSync('build-public/_redirects', { force: true });
rmSync('build-public/maps/world-picker', { recursive: true, force: true });
const coverage = JSON.parse(readFileSync('build-public/coverage.json', 'utf8'));
mkdirSync('rendered', { recursive: true });
renameSync('build-public/coverage.json', 'rendered/public-translation-coverage.json');
writeFileSync(
	'build-public/robots.txt',
	coverage.indexable
		? `User-agent: *\nDisallow:\nSitemap: ${coverage.origin}/sitemap.xml\n`
		: 'User-agent: *\nDisallow: /\n'
);
// Legacy documents are redirects, not SvelteKit pages. Keeping URL variants
// out of prerendering also avoids query characters in Windows filenames.
const english = coverage.locales.find(({ language }) => language === 'en');
for (const { id, path } of english.maps) {
	for (const prefix of ['map', 'Geoclick2027/map']) {
		for (const mode of ['learn', 'quiz', 'overview', 'tour']) {
			const destination = mode === 'quiz' ? path : path + '?mode=' + mode;
			const file = join(
				'build-public',
				prefix,
				mode === 'learn' ? id + '.html' : id + '/' + mode + '.html'
			);
			mkdirSync(dirname(file), { recursive: true });
			writeFileSync(
				file,
				`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Open map · Geoclick</title><meta name="robots" content="noindex"><meta http-equiv="refresh" content="0;url=${destination}"></head><body><a href="${destination}">Open map</a></body></html>
`
			);
		}
	}
}
run('scripts/check-build-assets.mjs', 'build-public');
run('scripts/copy-maplibre-worker.mjs', 'build-public');
run('scripts/verify-public-static.mjs');
console.log(
	`Public build and verification: ${((performance.now() - started) / 1000).toFixed(1)} s`
);
