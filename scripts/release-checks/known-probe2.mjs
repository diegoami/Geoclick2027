// A release check, used for v1.4.0 and v1.4.1: see docs/RELEASES.md, "Before the tag".
// Run from the repository root.
// In Known on the owner's profile (the rivers are known, so their names are
// drawn): a tap on a shown name puts it away; a tap on a hidden river's course
// brings the name back with its card.
//   node known-probe2.mjs --cdp=<url>
import { chromium } from 'playwright';
const cdp = process.argv.find((a) => a.startsWith('--cdp='))?.slice(6);
const browser = await chromium.connectOverCDP(cdp);
const page = browser.contexts()[0].pages()[0];
const state = () =>
	page.evaluate(() => ({
		url: location.href,
		names: [...document.querySelectorAll('.maplibregl-popup-content')]
			.filter((el) => el.getBoundingClientRect().width > 0)
			.map((el) => el.textContent.trim()),
		card:
			document
				.querySelector('[data-testid="fact-card"]')
				?.textContent.replace(/\s+/g, ' ')
				.trim() ?? ''
	}));
const boxOf = (name) =>
	page.evaluate((n) => {
		const el = [...document.querySelectorAll('.maplibregl-popup-content')].find(
			(e) => e.textContent.trim() === n && e.getBoundingClientRect().width > 0
		);
		const r = el?.getBoundingClientRect();
		return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height } : null;
	}, name);
// Open Known of Italy — Rivers, the way a player does.
await page.goto('http://tauri.localhost/');
await page.waitForTimeout(1500);
const row = page.locator('li.row[data-picker-id="italy"]');
await row.waitFor({ timeout: 15000 });
await row.locator('select').selectOption('italy-rivers');
await page.waitForURL(/italy-rivers(?!.*(quiz|overview|tour))/, { timeout: 20000 });
await page.waitForTimeout(3000);
const s = await state();
console.log(`on ${s.url}: ${s.names.length} names drawn: ${s.names.join(', ')}`);
// The Tiber: drawn far from the cluster in the north, and with a course the
// earlier probe found at page (624, 424).
const target = 'Tiber';
const box = s.names.includes(target) ? await boxOf(target) : null;
if (!box) {
	console.log(`the ${target} is not drawn on this profile, or has no box`);
	await browser.close().catch(() => {});
	process.exit(0);
}
await page.mouse.click(box.x, box.y);
await page.waitForTimeout(800);
let after = await state();
console.log(
	`tap on the name "${target}" (box ${Math.round(box.w)} x ${Math.round(box.h)} px): drawn now ${after.names.length}; ${target} drawn: ${after.names.includes(target)}; card: ${JSON.stringify(after.card)}`
);
// The same river, put away: its course brings it back.
const course = [624, 424];
await page.mouse.click(course[0], course[1]);
await page.waitForTimeout(800);
after = await state();
console.log(
	`tap on the ${target}'s course (page ${course.join(',')}): ${target} drawn: ${after.names.includes(target)}; card: ${JSON.stringify(after.card.slice(0, 70))}`
);
await browser.close().catch(() => {});
