// A release check, used for v1.4.0 and v1.4.1: see docs/RELEASES.md, "Before the tag".
// Run from the repository root.
// In the Overview of Italy — Rivers: which taps around a river's name reach
// the river? A tap that reaches it either opens the fact card or puts the
// name away (then the next tap brings it back with the card).
//   node tap-grid.mjs <base url>
import { chromium } from 'playwright';
const base = process.argv[2];
// --cdp=<url> attaches to the running desktop app instead of starting a browser.
const cdp = process.argv.find((a) => a.startsWith('--cdp='))?.slice(6);
const browser = cdp ? await chromium.connectOverCDP(cdp) : await chromium.launch();
const page = cdp
	? browser.contexts()[0].pages()[0]
	: await browser.newPage({ viewport: { width: 1280, height: 800 } });
const go = (route) => page.goto(base + route);
await go('');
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
await page.waitForURL(/italy-rivers/, { timeout: 20000 });
await page.waitForTimeout(1500);
await page.getByRole('link', { name: 'Overview', exact: true }).first().click();
await page.waitForTimeout(3000);
const labels = () =>
	page.evaluate(() =>
		[...document.querySelectorAll('.maplibregl-popup')]
			.filter((el) => el.getBoundingClientRect().width > 0)
			.map((el) => {
				const r = el.getBoundingClientRect();
				return { text: el.textContent.trim(), x: r.left, y: r.top, w: r.width, h: r.height };
			})
	);
const fact = () =>
	page.evaluate(
		() =>
			document
				.querySelector('[data-testid="fact-card"]')
				?.textContent.replace(/\s+/g, ' ')
				.trim() ?? null
	);
const closeCard = async () => {
	await page
		.locator('.fact-close')
		.first()
		.click()
		.catch(() => {});
	await page.waitForTimeout(250);
};
let l = (await labels()).find((x) => x.text === 'Po');
console.log(
	`label "Po": ${Math.round(l.w)} x ${Math.round(l.h)} px at ${Math.round(l.x)},${Math.round(l.y)}`
);
const points = [];
for (const [fx, fy, what] of [
	[0.5, 0.5, 'centre'],
	[0.15, 0.5, 'left end'],
	[0.85, 0.5, 'right end'],
	[0.5, 0.12, 'top edge'],
	[0.5, 0.88, 'bottom edge']
])
	points.push({ x: l.x + l.w * fx, y: l.y + l.h * fy, what });
for (const d of [6, 12, 18, 24, 30, 40])
	for (const [dx, dy] of [
		[0, d],
		[d, 0],
		[-d, 0],
		[0, -d]
	])
		points.push({
			x: l.x + l.w / 2 + dx,
			y: l.y + l.h / 2 + dy,
			what: `${d} px ${dy > 0 ? 'below' : dy < 0 ? 'above' : dx > 0 ? 'right' : 'left'} of the centre`
		});
let reached = 0;
for (const p of points) {
	if (p.y > 730 || p.y < 110) continue;
	const before = (await labels()).some((x) => x.text === 'Po');
	await page.mouse.click(p.x, p.y);
	await page.waitForTimeout(500);
	const card = await fact();
	const after = (await labels()).some((x) => x.text === 'Po');
	const hit = card !== null || after !== before;
	if (hit) reached++;
	console.log(
		`${hit ? 'REACHES' : 'nothing'}  ${p.what.padEnd(24)} at ${Math.round(p.x)},${Math.round(p.y)}  ${card ? 'card: ' + JSON.stringify(card) : after !== before ? 'the name was put away' : ''}`
	);
	if (card) await closeCard();
	if (!after) {
		// Put the name back.
		await page.mouse.click(p.x, p.y);
		await page.waitForTimeout(400);
		await closeCard();
	}
}
console.log(`${reached} of ${points.length} taps reached the river`);
await browser.close();
