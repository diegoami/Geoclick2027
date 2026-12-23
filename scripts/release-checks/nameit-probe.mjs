// A release check, used for v1.4.0 and v1.4.1: see docs/RELEASES.md, "Before the tag".
// Run from the repository root.
// In the real app: does "Pick the name" ever offer a name that is already on
// the map? Answers with the first choice, right or wrong, and looks.
//   node nameit-probe.mjs <base url>
import { chromium } from 'playwright';
const base = process.argv[2];
// --cdp=<url> attaches to the running desktop app instead of starting a browser.
const cdp = process.argv.find((a) => a.startsWith('--cdp='))?.slice(6);
const browser = cdp ? await chromium.connectOverCDP(cdp) : await chromium.launch();
const page = cdp
	? browser.contexts()[0].pages()[0]
	: await browser.newPage({ viewport: { width: 1280, height: 800 } });
await page.goto(base);
await page.waitForTimeout(1500);
if (
	!(await page
		.locator('#map-search')
		.isVisible()
		.catch(() => false))
) {
	await page.getByRole('button', { name: 'List' }).first().click();
	await page.waitForTimeout(400);
}
const row = page.locator('li.row[data-picker-id="italy"]');
await row.waitFor({ timeout: 15000 });
await row.locator('select').selectOption('italy-rivers');
await page.waitForURL(/italy-rivers(?!.*(quiz|overview|tour))/, { timeout: 20000 });
await page.waitForTimeout(1500);
await page.getByRole('link', { name: 'Quiz', exact: true }).first().click();
await page.waitForURL(/italy-rivers\/quiz/, { timeout: 20000 });
await page.getByRole('button', { name: 'Pick the name' }).click();
const read = () =>
	page.evaluate(() => ({
		onMap: [...document.querySelectorAll('.maplibregl-popup.geoclick-solved-popup')]
			.filter((el) => el.getBoundingClientRect().width > 0)
			.map((el) => el.textContent.trim()),
		choices: [...document.querySelectorAll('button.slip.choice')].map((e) =>
			e.textContent.replace(/^\s*\d+\s*/, '').trim()
		),
		hint: document.querySelector('.tap-hint')?.textContent.replace(/\s+/g, ' ').trim() ?? '',
		marker: document.querySelector('.ask-marker')?.getBoundingClientRect().top ?? null
	}));
let overlaps = 0;
let questions = 0;
for (let i = 0; i < 9; i++) {
	// The next question is up once the tray offers names again.
	await page.waitForSelector('button.slip.choice', { timeout: 15000 });
	await page.waitForTimeout(700);
	const s = await read();
	const offered = s.choices.filter((c) => s.onMap.includes(c));
	questions++;
	if (offered.length) overlaps++;
	console.log(
		`Q${questions}: ${s.onMap.length} names on the map, choices ${JSON.stringify(s.choices)}, offered from the map: ${JSON.stringify(offered)}`
	);
	await page.locator('button.slip.choice').first().click();
	await page.waitForTimeout(900);
}
console.log(`${questions} questions; a name already on the map was offered in ${overlaps} of them`);
await browser.close();
