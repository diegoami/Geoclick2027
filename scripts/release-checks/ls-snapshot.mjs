// A release check, used for v1.4.0 and v1.4.1: see docs/RELEASES.md, "Before the tag".
// Run from the repository root.
// Saves and puts back the start screen's stored settings of the desktop app
// over CDP, so a check leaves the owner's preferences as they were.
//   node ls-snapshot.mjs --cdp=<url> dump <file>
//   node ls-snapshot.mjs --cdp=<url> restore <file>
import { chromium } from 'playwright';
import { readFileSync, writeFileSync } from 'node:fs';
const cdp = process.argv.find((a) => a.startsWith('--cdp='))?.slice(6);
const [mode, file] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const browser = await chromium.connectOverCDP(cdp);
const page = browser.contexts()[0].pages()[0];
await page.goto('http://tauri.localhost/');
await page.waitForTimeout(1200);
if (mode === 'dump') {
	const entries = await page.evaluate(() => Object.entries(localStorage));
	writeFileSync(file, JSON.stringify(entries, null, 1));
	console.log(`saved ${entries.length} stored entries: ${entries.map(([k]) => k).join(', ')}`);
} else {
	const entries = JSON.parse(readFileSync(file, 'utf8'));
	const result = await page.evaluate((list) => {
		const before = Object.keys(localStorage);
		localStorage.clear();
		for (const [key, value] of list) localStorage.setItem(key, value);
		return { before: before.length, after: Object.keys(localStorage).length };
	}, entries);
	console.log(
		`restored ${result.after} stored entries (${result.before} were there from the check)`
	);
}
await browser.close().catch(() => {});
