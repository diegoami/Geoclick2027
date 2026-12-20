// A release check, used for v1.4.0 and v1.4.1: see docs/RELEASES.md, "Before the tag".
// Run from the repository root.
// Does the manual in the app carry the sentence #401 added, in each language?
//   node manual-sentence.mjs <base url>
import { chromium } from 'playwright';
const base = process.argv[2];
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const wanted = {
	en: 'names already on the map fill the choice',
	de: 'füllen Namen von der Karte die Auswahl auf',
	it: 'i nomi già sulla mappa completano la scelta'
};
for (const [lang, sentence] of Object.entries(wanted)) {
	await page.goto(base);
	await page.waitForTimeout(1200);
	await page.evaluate((l) => localStorage.setItem('geoclick:language:v1', l), lang);
	await page.goto('about:blank');
	await page.goto(base + '#/manual');
	await page.waitForSelector('article.manual', { timeout: 30000 });
	await page.waitForTimeout(1500);
	const found = await page.evaluate(
		(s) =>
			(document.querySelector('article.manual')?.innerText ?? '').replace(/\s+/g, ' ').includes(s),
		sentence
	);
	console.log(
		`${found ? 'PASS' : 'FAIL'}  ${lang}: the manual ${found ? 'carries' : 'lacks'} the sentence on names already on the map filling the choice`
	);
}
await browser.close();
