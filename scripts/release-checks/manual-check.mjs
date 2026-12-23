// A release check, used for v1.4.0 and v1.4.1: see docs/RELEASES.md, "Before the tag".
// Run from the repository root.
// Opens the in-app manual in EN, DE and IT from the served HTML5 ZIP and
// checks that every picture in it loads.
//   node manual-check.mjs <base url>
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

// Screenshots go to a folder the gates keep ignored.
mkdirSync('rendered/check-html5', { recursive: true });
const base = process.argv[2];
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const bad = [];
page.on('requestfailed', (r) => bad.push(`failed ${r.url()}`));
page.on('response', (r) => {
	if (r.status() >= 400) bad.push(`${r.status()} ${r.url()}`);
});
let pass = 0;
let fail = 0;
for (const lang of ['en', 'de', 'it']) {
	await page.goto(base);
	await page.waitForTimeout(1200);
	await page.evaluate((l) => localStorage.setItem('geoclick:language:v1', l), lang);
	await page.goto('about:blank');
	await page.goto(base + '#/manual');
	await page.waitForSelector('article.manual', { timeout: 30000 });
	// The pictures load as they come into view: scroll the whole manual through.
	const height = await page.evaluate(() => document.documentElement.scrollHeight);
	for (let y = 0; y < height + 2000; y += 500) {
		await page.evaluate((top) => {
			window.scrollTo(0, top);
			for (const el of document.querySelectorAll('*'))
				if (el.scrollHeight > el.clientHeight + 20) el.scrollTop = top;
		}, y);
		await page.waitForTimeout(250);
	}
	let info;
	for (let i = 0; i < 100; i++) {
		info = await page.evaluate(() => {
			const article = document.querySelector('article.manual');
			const images = [...(article?.querySelectorAll('img') ?? [])];
			return {
				lang: article?.lang ?? document.documentElement.lang,
				heading: article?.querySelector('h1')?.textContent.trim() ?? null,
				images: images.length,
				loaded: images.filter((img) => img.complete && img.naturalWidth > 0).length,
				broken: images
					.filter((img) => img.complete && img.naturalWidth === 0)
					.map((img) => img.getAttribute('src')),
				text: (article?.innerText ?? '').trim().length
			};
		});
		if (info && info.images > 0 && info.loaded + info.broken.length === info.images) break;
		await page.waitForTimeout(400);
	}
	const ok =
		!!info &&
		info.images > 0 &&
		info.broken.length === 0 &&
		info.loaded === info.images &&
		info.text > 5000 &&
		info.lang === lang;
	if (ok) pass++;
	else fail++;
	console.log(
		`${ok ? 'PASS' : 'FAIL'}  ${lang}: "${info?.heading}" (${info?.lang}), ${info?.loaded}/${info?.images} pictures load, ${info?.text} characters${info?.broken.length ? ', broken: ' + info.broken.join(', ') : ''}`
	);
	await page.screenshot({ path: `rendered/check-html5/manual-${lang}.png` });
}
console.log(
	`requests that failed or answered 4xx/5xx: ${bad.length}${bad.length ? ' ' + bad.slice(0, 4).join(' | ') : ''}`
);
console.log(`${pass} passed, ${fail} failed`);
await browser.close();
