// A release check, used for v1.4.0 and v1.4.1: see docs/RELEASES.md, "Before the tag".
// Run from the repository root.
// In the Overview of a map, does a tap on a place open its fact card?
//   node overview-probe.mjs <base url> <map id> <rivers json or ->
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { mkdirSync } from 'node:fs';

// Screenshots go to a folder the gates keep ignored.
mkdirSync('rendered', { recursive: true });
const [base, mapId, riversFile] = process.argv.slice(2);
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
const row = page.locator(`li.row[data-picker-id="italy"]`);
await row.waitFor({ timeout: 15000 });
await row.locator('select').selectOption(mapId);
const opened = await page
	.waitForURL(new RegExp(mapId + '(?!.*quiz)'), { timeout: 4000 })
	.then(() => true)
	.catch(() => false);
if (!opened) {
	await row.locator('button.name').click();
	await page.waitForURL(new RegExp(mapId), { timeout: 20000 });
}
await page.waitForTimeout(1500);
await page.getByRole('link', { name: 'Overview', exact: true }).first().click();
await page.waitForTimeout(3000);
const state = () =>
	page.evaluate(() => {
		const labels = [...document.querySelectorAll('.maplibregl-popup')].filter((el) => {
			const r = el.getBoundingClientRect();
			return r.width > 0 && r.height > 0;
		});
		return {
			url: location.href,
			labels: labels.map((el) => {
				const r = el.getBoundingClientRect();
				const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
				return {
					text: el.textContent.trim(),
					x: Math.round(r.left + r.width / 2),
					y: Math.round(r.top + r.height / 2),
					pointerEvents: getComputedStyle(el).pointerEvents,
					onTop: at ? at.tagName + '.' + String(at.className).split(' ')[0] : null
				};
			}),
			fact:
				document
					.querySelector('[data-testid="fact-card"]')
					?.textContent.replace(/\s+/g, ' ')
					.trim() ?? null,
			hint:
				document
					.querySelector('.tap-hint, .hint, [role="status"]')
					?.textContent.replace(/\s+/g, ' ')
					.trim() ?? null,
			canvas: (() => {
				const r = document.querySelector('.maplibregl-canvas')?.getBoundingClientRect();
				return r ? { x: r.left, y: r.top, width: r.width, height: r.height } : null;
			})()
		};
	});
let s = await state();
console.log(
	`${mapId}: ${s.labels.length} labels on the map; first: ${s.labels
		.slice(0, 4)
		.map((l) => `${l.text}@${l.x},${l.y} (${l.pointerEvents}, on top ${l.onTop})`)
		.join(' | ')}`
);
// 1. A tap on the first label.
const label = s.labels[0];
await page.mouse.click(label.x, label.y);
await page.waitForTimeout(900);
let after = await state();
console.log(
	`tap on the label "${label.text}": fact card = ${after.fact ? JSON.stringify(after.fact) : 'none'}; label still shown: ${after.labels.some((l) => l.text === label.text)}`
);
if (after.fact) {
	await page.keyboard.press('Escape');
	await page
		.locator('.fact-close')
		.first()
		.click()
		.catch(() => {});
	await page.waitForTimeout(400);
}
// 2. A tap on the same label again (it may have been hidden by the first tap).
await page.mouse.click(label.x, label.y);
await page.waitForTimeout(900);
after = await state();
console.log(
	`second tap on the same spot: fact card = ${after.fact ? JSON.stringify(after.fact) : 'none'}; label shown: ${after.labels.some((l) => l.text === label.text)}`
);
await page.screenshot({ path: `rendered/overview-${mapId}.png` });

// 3. For rivers: a tap on a course away from its label.
if (riversFile !== '-') {
	const data = JSON.parse(readFileSync(riversFile, 'utf8'));
	const rad = Math.PI / 180;
	const mercY = (lat) => Math.log(Math.tan(Math.PI / 4 + (lat * rad) / 2));
	const rivers = data.rivers.features.map(({ geometry, properties }) => {
		let longest = -1;
		let anchor = geometry.coordinates[0][0];
		const vertices = [];
		for (const course of geometry.coordinates) {
			let length = 0;
			course.forEach(([lon, lat], i) => {
				if (i) length += Math.hypot(lon - course[i - 1][0], lat - course[i - 1][1]);
				vertices.push([lon * rad, mercY(lat)]);
			});
			if (length > longest && course.length) {
				anchor = course[Math.floor(course.length / 2)];
				longest = length;
			}
		}
		return { name: properties.name, x: anchor[0] * rad, y: mercY(anchor[1]), vertices };
	});
	// The fit from label positions (labels sit on the anchors in Overview).
	const pts = rivers
		.map((r) => ({ ...r, s: after.labels.find((l) => l.text === r.name) }))
		.filter((r) => r.s);
	if (pts.length >= 2) {
		const a = [
			[0, 0, 0],
			[0, 0, 0],
			[0, 0, 0]
		];
		const b = [0, 0, 0];
		const add = (row, v) => {
			for (let i = 0; i < 3; i++) {
				b[i] += row[i] * v;
				for (let j = 0; j < 3; j++) a[i][j] += row[i] * row[j];
			}
		};
		for (const p of pts) {
			add([p.x, 1, 0], p.s.x);
			add([-p.y, 0, 1], p.s.y);
		}
		const det = (m) =>
			m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) -
			m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) +
			m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
		const D = det(a);
		const rep = (k) => a.map((row, i) => row.map((v, j) => (j === k ? b[i] : v)));
		const k = [det(rep(0)) / D, det(rep(1)) / D, det(rep(2)) / D];
		const residual = Math.max(
			...pts.map((p) => Math.hypot(k[0] * p.x + k[1] - p.s.x, -k[0] * p.y + k[2] - p.s.y))
		);
		console.log(
			`fit from labels: scale ${k[0].toFixed(1)}, largest miss ${residual.toFixed(1)} px`
		);
		// A point of the river's course farthest from every label.
		const target = rivers[5] ?? rivers[0];
		let best = null;
		for (const [x, y] of target.vertices) {
			const px = k[0] * x + k[1];
			const py = -k[0] * y + k[2];
			if (py < 120 || py > 700) continue;
			const clearance = Math.min(...after.labels.map((l) => Math.hypot(l.x - px, l.y - py)));
			if (!best || clearance > best.clearance) best = { x: px, y: py, clearance };
		}
		if (best) {
			await page.mouse.click(best.x, best.y);
			await page.waitForTimeout(900);
			const third = await state();
			console.log(
				`tap on the course of ${target.name} at ${Math.round(best.x)},${Math.round(best.y)} (${Math.round(best.clearance)} px from the nearest label): fact card = ${third.fact ? JSON.stringify(third.fact) : 'none'}; its label shown: ${third.labels.some((l) => l.text === target.name)}`
			);
		}
	}
}
await browser.close();
