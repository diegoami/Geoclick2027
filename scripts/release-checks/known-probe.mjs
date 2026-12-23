// A release check, used for v1.4.0 and v1.4.1: see docs/RELEASES.md, "Before the tag".
// Run from the repository root.
// In Known (the view a Rivers map opens on), does a tap on a course show the
// river's name with its card, and does a tap on that name put it away?
//   node known-probe.mjs <base url>
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';

// Screenshots go to a folder the gates keep ignored.
mkdirSync('rendered', { recursive: true });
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
await page.waitForTimeout(3000);
await page.screenshot({ path: 'rendered/known-before.png' });
const analysis = execFileSync(
	'node',
	[
		'scripts/release-checks/android-rivers.mjs',
		'rendered/known-before.png',
		'app/static/rivers/italy.json'
	],
	{ encoding: 'utf8' }
);
const line = analysis.split('\n').find((l) => l.startsWith('Tiber'));
const m = /tap (\d+),(\d+) \((\d+) px clear\)\s+(\w+)/.exec(line);
console.log(
	`Known view, Tiber: tap at ${m[1]},${m[2]} (${m[3]} px from every other course), drawn ${m[4]}`
);
const names = () =>
	page.evaluate(() =>
		[...document.querySelectorAll('.maplibregl-popup-content')].map((e) => e.textContent?.trim())
	);
const card = () =>
	page.evaluate(
		() =>
			document
				.querySelector('[data-testid="fact-card"]')
				?.textContent.replace(/\s+/g, ' ')
				.trim() ?? ''
	);
await page.mouse.click(Number(m[1]), Number(m[2]));
await page.waitForTimeout(900);
console.log(
	`tap on the course: names on the map ${JSON.stringify(await names())}; card: ${JSON.stringify((await card()).slice(0, 60))}`
);
const box = await page.evaluate(() => {
	const el = [...document.querySelectorAll('.maplibregl-popup-content')].find(
		(e) => e.textContent?.trim() === 'Tiber'
	);
	const r = el?.getBoundingClientRect();
	return r ? { x: r.left, y: r.top, w: r.width, h: r.height } : null;
});
if (box) {
	await page.mouse.click(box.x + box.w / 2, box.y + box.h / 2);
	await page.waitForTimeout(900);
	console.log(
		`tap on the name (a ${Math.round(box.w)} x ${Math.round(box.h)} px box at ${Math.round(box.x)},${Math.round(box.y)}): names ${JSON.stringify(await names())}; card: ${JSON.stringify(await card())}`
	);
} else console.log('no name box found for the Tiber');
await page.screenshot({ path: 'rendered/known-after.png' });
await browser.close();
