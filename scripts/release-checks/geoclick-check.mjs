// A release check, used for v1.4.0 and v1.4.1: see docs/RELEASES.md, "Before the tag".
// Run from the repository root.
// --version and --build say what the badge must read (default: the v1.4.0 candidate, 1.4.0 and
// 34aa268). With --url a browser is started on that base; with --cdp the running desktop app is
// attached to (base http://tauri.localhost/). The river positions come from aligning the bundled
// geometry with the blue courses in a screenshot, so a tap lands on the course asked for.
// Drives one Geoclick shell through Italy — Rivers in both directions, a
// miss with its fact card, and the card in EN, DE and IT.
//   node geoclick-check.mjs --rivers=<italy.json> --out=<dir> [--cdp=http://127.0.0.1:9333 | --url=http://host:port/base/]
// With --url, Playwright's Chromium is launched; with --cdp, the running app is attached to.
//
// Where a river is on screen is found from the map itself: the blue courses in
// a screenshot are aligned with the bundled geometry (one scale, two offsets),
// so a tap lands on the course the name belongs to.
import { chromium } from 'playwright';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import path from 'node:path';

const args = Object.fromEntries(
	process.argv.slice(2).map((a) => [a.replace(/^--/, '').split('=')[0], a.split('=')[1] ?? true])
);
const out = args.out;
mkdirSync(out, { recursive: true });
const summary = { pass: 0, fail: 0, lines: [] };
const say = (ok, text) => {
	summary[ok ? 'pass' : 'fail']++;
	summary.lines.push(`${ok ? 'PASS' : 'FAIL'}  ${text}`);
	console.log(`${ok ? 'PASS' : 'FAIL'}  ${text}`);
};
const note = (text) => {
	summary.lines.push(`      ${text}`);
	console.log(`      ${text}`);
};

// The rivers of the bundled file: every vertex of every course, and the point
// the quiz marks a river by (the middle vertex of its longest course, as
// riverTarget computes it), in Web Mercator coordinates.
const data = JSON.parse(readFileSync(args.rivers, 'utf8'));
const mercY = (lat) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
const rivers = data.rivers.features.map(({ geometry, properties }) => {
	let longest = -1;
	let anchor = geometry.coordinates[0][0];
	const vertices = [];
	for (const course of geometry.coordinates) {
		let length = 0;
		course.forEach(([lon, lat], i) => {
			if (i) length += Math.hypot(lon - course[i - 1][0], lat - course[i - 1][1]);
			vertices.push([(lon * Math.PI) / 180, mercY(lat)]);
		});
		if (length > longest && course.length) {
			anchor = course[Math.floor(course.length / 2)];
			longest = length;
		}
	}
	return {
		name: properties.name,
		de: properties.de ?? properties.name,
		it: properties.it ?? properties.name,
		x: (anchor[0] * Math.PI) / 180,
		y: mercY(anchor[1]),
		vertices
	};
});

// --- the map on screen ---
// Mercator -> screen is x = a*x + bx, y = -a*y + by (north is up).
const project = (k, x, y) => ({ x: k[0] * x + k[1], y: -k[0] * y + k[2] });
function fit(points) {
	const a = [
		[0, 0, 0],
		[0, 0, 0],
		[0, 0, 0]
	];
	const b = [0, 0, 0];
	const add = (row, value) => {
		for (let i = 0; i < 3; i++) {
			b[i] += row[i] * value;
			for (let j = 0; j < 3; j++) a[i][j] += row[i] * row[j];
		}
	};
	for (const p of points) {
		add([p.x, 1, 0], p.sx);
		add([-p.y, 0, 1], p.sy);
	}
	const det = (m) =>
		m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) -
		m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) +
		m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
	const d = det(a);
	const swap = (k) => a.map((row, i) => row.map((v, j) => (j === k ? b[i] : v)));
	return [det(swap(0)) / d, det(swap(1)) / d, det(swap(2)) / d];
}

// An 8-bit RGB or RGBA PNG without interlacing (what Playwright writes).
function decodePng(buffer) {
	let pos = 8;
	let width = 0;
	let height = 0;
	let colorType = 6;
	const idat = [];
	while (pos < buffer.length) {
		const len = buffer.readUInt32BE(pos);
		const type = buffer.toString('latin1', pos + 4, pos + 8);
		const chunk = buffer.subarray(pos + 8, pos + 8 + len);
		if (type === 'IHDR') {
			width = chunk.readUInt32BE(0);
			height = chunk.readUInt32BE(4);
			colorType = chunk[9];
			if (chunk[8] !== 8 || chunk[12] !== 0 || (colorType !== 2 && colorType !== 6))
				throw new Error('unexpected PNG format');
		} else if (type === 'IDAT') idat.push(chunk);
		else if (type === 'IEND') break;
		pos += 12 + len;
	}
	const bpp = colorType === 6 ? 4 : 3;
	const raw = inflateSync(Buffer.concat(idat));
	const stride = width * bpp;
	const pixels = Buffer.alloc(height * stride);
	for (let y = 0; y < height; y++) {
		const filter = raw[y * (stride + 1)];
		for (let x = 0; x < stride; x++) {
			const i = y * stride + x;
			const left = x >= bpp ? pixels[i - bpp] : 0;
			const up = y > 0 ? pixels[i - stride] : 0;
			const corner = x >= bpp && y > 0 ? pixels[i - stride - bpp] : 0;
			let v = raw[y * (stride + 1) + 1 + x];
			if (filter === 1) v += left;
			else if (filter === 2) v += up;
			else if (filter === 3) v += (left + up) >> 1;
			else if (filter === 4) {
				const p = left + up - corner;
				const pa = Math.abs(p - left);
				const pb = Math.abs(p - up);
				const pc = Math.abs(p - corner);
				v += pa <= pb && pa <= pc ? left : pb <= pc ? up : corner;
			}
			pixels[i] = v & 255;
		}
	}
	return { width, height, bpp, pixels };
}

const browser = args.cdp ? await chromium.connectOverCDP(args.cdp) : await chromium.launch();
const context = args.cdp
	? browser.contexts()[0]
	: await browser.newContext({ viewport: { width: 1280, height: 800 } });
const page = context.pages()[0] ?? (await context.newPage());
const requests = [];
page.on('request', (r) => requests.push(r.url()));
const base = (args.url ?? new URL(page.url()).origin + '/').replace(/\/?$/, '/');
const go = (route) => page.goto(base + route.replace(/^\//, ''));
const shot = async (name) => page.screenshot({ path: path.join(out, name + '.png') });

const snapshot = () =>
	page.evaluate(() => {
		const center = (el) => {
			const r = el.getBoundingClientRect();
			return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
		};
		const shown = (el) => {
			const r = el.getBoundingClientRect();
			return r.width > 0 && r.height > 0;
		};
		const text = (selector) =>
			[...document.querySelectorAll(selector)]
				.map((e) => e.textContent.replace(/\s+/g, ' ').trim())
				.filter(Boolean)
				.join(' | ');
		const marker = document.querySelector('.ask-marker');
		return {
			badge:
				document.querySelector('.version-badge')?.textContent.replace(/\s+/g, ' ').trim() ?? null,
			build: document.querySelector('.version-badge')?.getAttribute('title') ?? null,
			popups: [...document.querySelectorAll('.maplibregl-popup.geoclick-solved-popup')]
				.filter(shown)
				.map((e) => ({
					name: e.textContent.trim(),
					revealed: e.classList.contains('revealed'),
					...center(e)
				})),
			marker: marker && shown(marker) ? center(marker) : null,
			slips: [...document.querySelectorAll('button.slip:not(.choice)')].map((e) =>
				e.textContent.trim()
			),
			choices: [...document.querySelectorAll('button.slip.choice')].map((e) =>
				e.textContent
					.replace(/^\s*\d+/, '')
					.replace(/\s+/g, ' ')
					.trim()
			),
			hint: text('.tap-hint'),
			fact: text('[data-testid="fact-card"]'),
			panel: document.querySelector('.score-panel') !== null,
			toWorkOn: [...document.querySelectorAll('[data-testid="to-work-on"] button.name')].map((e) =>
				e.textContent.trim()
			),
			lang: document.documentElement.lang,
			canvas: (() => {
				const r = document.querySelector('.maplibregl-canvas')?.getBoundingClientRect();
				return r ? { x: r.left, y: r.top, width: r.width, height: r.height } : null;
			})(),
			trayTop: document.querySelector('.tray')?.getBoundingClientRect().top ?? Infinity
		};
	});

const sleep = (ms) => page.waitForTimeout(ms);
async function until(check, ms = 15000) {
	const end = Date.now() + ms;
	let s;
	while (Date.now() < end) {
		s = await snapshot();
		if (check(s)) return s;
		await sleep(150);
	}
	return s;
}
// What the round did with one answer: right, wrong (the name was shown where it
// belongs), or nothing (a tap on no course, which records nothing).
async function outcome(name, before) {
	await until((x) => !x.slips.includes(name) || x.hint !== before.hint, 6000);
	await sleep(350);
	const s = await snapshot();
	if (s.slips.includes(name)) return { state: 'none', s };
	const popup = s.popups.find((p) => p.name === name);
	if (popup) return { state: popup.revealed ? 'wrong' : 'right', s };
	return { state: /Your answer:|Deine Antwort:|Hai scelto/.test(s.hint) ? 'wrong' : 'right', s };
}
const clickNamed = async (selector, list, name) => {
	const i = list.indexOf(name);
	if (i === -1) return false;
	await page.locator(selector).nth(i).click();
	return true;
};
// Picks a name up for a tap on the map, unless a tap that hit nothing left it picked up.
const selectSlip = async (name) => {
	const i = (await snapshot()).slips.indexOf(name);
	if (i === -1) return false;
	const slip = page.locator('button.slip:not(.choice)').nth(i);
	if ((await slip.getAttribute('aria-pressed')) !== 'true') await slip.click();
	return true;
};

// --- aligning the drawn courses with the geometry ---
// The quiz's unsolved courses are drawn in #326a96. The map is screenshotted,
// those pixels are found, and the Mercator -> screen line is chosen that puts
// the most geometry on them.
let field = null;
async function readCourses() {
	const s = await snapshot();
	if (!s.canvas) return null;
	const png = decodePng(await page.screenshot({ clip: s.canvas }));
	const W = png.width;
	const H = png.height;
	const mask = new Uint8Array(W * H);
	let count = 0;
	for (let i = 0; i < W * H; i++) {
		const o = i * png.bpp;
		const r = png.pixels[o];
		const g = png.pixels[o + 1];
		const b = png.pixels[o + 2];
		if (Math.hypot(r - 50, g - 106, b - 150) < 34) {
			mask[i] = 1;
			count++;
		}
	}
	// Distance (a 3-4 chamfer, in pixels) from every pixel to the nearest course pixel.
	const d = new Float32Array(W * H).fill(1e9);
	for (let i = 0; i < W * H; i++) if (mask[i]) d[i] = 0;
	const step = (i, from, cost) => {
		if (d[from] + cost < d[i]) d[i] = d[from] + cost;
	};
	for (let y = 0; y < H; y++)
		for (let x = 0; x < W; x++) {
			const i = y * W + x;
			if (x) step(i, i - 1, 3);
			if (y) {
				step(i, i - W, 3);
				if (x) step(i, i - W - 1, 4);
				if (x < W - 1) step(i, i - W + 1, 4);
			}
		}
	for (let y = H - 1; y >= 0; y--)
		for (let x = W - 1; x >= 0; x--) {
			const i = y * W + x;
			if (x < W - 1) step(i, i + 1, 3);
			if (y < H - 1) {
				step(i, i + W, 3);
				if (x < W - 1) step(i, i + W + 1, 4);
				if (x) step(i, i + W - 1, 4);
			}
		}
	field = { d, W, H, scale: W / s.canvas.width, count };
	return field;
}
// Mean distance (screen px, capped) from the geometry of the rivers still to
// be placed to the drawn courses. The cap keeps the courses already solved,
// which are drawn in another colour, from deciding anything.
let solved = new Set();
let band = [0, Infinity];
function mismatch(k, every = 1) {
	let total = 0;
	let n = 0;
	for (const river of rivers) {
		if (solved.has(river.name)) continue;
		for (let v = 0; v < river.vertices.length; v += every) {
			const [x, y] = river.vertices[v];
			const p = project(k, x, y);
			const px = Math.round(p.x * field.scale);
			const py = Math.round(p.y * field.scale);
			if (px >= 0 && py >= 0 && px < field.W && py < field.H) {
				total += Math.min(15, field.d[py * field.W + px] / 3);
				n++;
			}
		}
	}
	return n ? total / n : 1e9;
}
async function alignCamera(start) {
	await readCourses();
	note(`${field.count} course pixels on the map; ${solved.size} rivers left out as already placed`);
	if (field.count < 200) return start;
	// The quiz frames the whole map: the scale is one that fills most of the
	// canvas. (Without that bound a tiny scale scores well: everything lands
	// on one course.)
	const c = (await snapshot()).canvas;
	const lo = [Infinity, Infinity];
	const hi = [-Infinity, -Infinity];
	for (const river of rivers)
		for (const [x, y] of river.vertices) {
			lo[0] = Math.min(lo[0], x);
			lo[1] = Math.min(lo[1], y);
			hi[0] = Math.max(hi[0], x);
			hi[1] = Math.max(hi[1], y);
		}
	band = [
		0.45 * Math.min(c.width / (hi[0] - lo[0]), c.height / (hi[1] - lo[1])),
		1.05 * Math.max(c.width / (hi[0] - lo[0]), c.height / (hi[1] - lo[1]))
	];
	let best = start ? [...start] : [1900, 950, 2100];
	best[0] = Math.min(band[1], Math.max(band[0], best[0]));
	let bestScore = mismatch(best, 2);
	if (start) {
		// Near what is known: a wider or narrower map about the same centre, shifted.
		const cx = 632;
		const cy = 392;
		for (let f = 0.85; f <= 1.1501; f += 0.025)
			for (let dx = -150; dx <= 150; dx += 15)
				for (let dy = -150; dy <= 150; dy += 15) {
					const k = [best[0] * f, cx - f * (cx - best[1]) + dx, cy - f * (cy - best[2]) + dy];
					if (k[0] < band[0] || k[0] > band[1]) continue;
					const score = mismatch(k, 2);
					if (score < bestScore) {
						bestScore = score;
						best = k;
					}
				}
	} else {
		const cx = c.x + c.width / 2;
		const cy = c.y + c.height / 2;
		const mx = (lo[0] + hi[0]) / 2;
		const my = (lo[1] + hi[1]) / 2;
		for (let a = band[0]; a <= band[1]; a *= 1.02) {
			const bx0 = cx - a * mx;
			const by0 = cy + a * my;
			for (let dx = -260; dx <= 260; dx += 20)
				for (let dy = -260; dy <= 260; dy += 20) {
					const score = mismatch([a, bx0 + dx, by0 + dy], 4);
					if (score < bestScore) {
						bestScore = score;
						best = [a, bx0 + dx, by0 + dy];
					}
				}
		}
		bestScore = mismatch(best, 2);
	}
	// Fine: one parameter at a time, smaller and smaller steps.
	let stepA = best[0] * 0.01;
	let stepB = 8;
	for (let round = 0; round < 400 && (stepB > 0.25 || stepA > best[0] * 0.0004); round++) {
		let improved = false;
		for (const [index, step] of [
			[0, stepA],
			[1, stepB],
			[2, stepB]
		])
			for (const sign of [1, -1]) {
				const k = [...best];
				k[index] += sign * step;
				if (k[0] < band[0] || k[0] > band[1]) continue;
				const score = mismatch(k);
				if (score < bestScore) {
					bestScore = score;
					best = k;
					improved = true;
				}
			}
		if (!improved) {
			stepA *= 0.6;
			stepB *= 0.6;
		}
	}
	note(
		`map aligned: scale ${best[0].toFixed(1)} px per radian, mean ${bestScore.toFixed(2)} px from the drawn courses`
	);
	if (args.overlay) {
		// For eyes only: the aligned geometry drawn over the map, once per mode.
		const s = await snapshot();
		await page.evaluate(
			({ k, rivers: list, canvas }) => {
				document.getElementById('gc-check-overlay')?.remove();
				const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
				svg.id = 'gc-check-overlay';
				svg.setAttribute(
					'style',
					`position:fixed;left:${canvas.x}px;top:${canvas.y}px;width:${canvas.width}px;height:${canvas.height}px;pointer-events:none;z-index:2147483647`
				);
				const dot = (x, y, r, fill, label) => {
					const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
					c.setAttribute('cx', x - canvas.x);
					c.setAttribute('cy', y - canvas.y);
					c.setAttribute('r', r);
					c.setAttribute('fill', fill);
					svg.append(c);
					if (label) {
						const t = document.createElementNS('http://www.w3.org/2000/svg', 'text');
						t.setAttribute('x', x - canvas.x + 8);
						t.setAttribute('y', y - canvas.y - 6);
						t.setAttribute('font-size', '12');
						t.setAttribute('fill', 'magenta');
						t.textContent = label;
						svg.append(t);
					}
					return c;
				};
				for (const river of list)
					for (const [x, y] of river.vertices) dot(k[0] * x + k[1], -k[0] * y + k[2], 1.6, 'red');
				for (const river of list)
					dot(k[0] * river.x + k[1], -k[0] * river.y + k[2], 5, 'none', river.name).setAttribute(
						'stroke',
						'magenta'
					);
				document.body.append(svg);
			},
			{ k: best, rivers, canvas: s.canvas }
		);
		await page.screenshot({ path: path.join(out, `overlay-${Date.now()}.png`) });
		await page.evaluate(() => document.getElementById('gc-check-overlay')?.remove());
	}
	return bestScore < 6 ? best : (start ?? best);
}
const position = (k, river) => project(k, river.x, river.y);
const readable = (at, s) =>
	at && at.y > 95 && at.y < s.trayTop - 16 && at.x > 30 && at.x < s.canvas.x + s.canvas.width - 30;

// The start screen, in its list view.
async function startScreen() {
	await go('');
	await sleep(1500);
	if (
		!(await page
			.locator('#map-search')
			.isVisible()
			.catch(() => false))
	) {
		await page
			.getByRole('button', { name: /^(List|Liste|Elenco)$/ })
			.first()
			.click();
		await sleep(500);
	}
}
// The way a player goes: Italy's row, Rivers chosen, the row opened, then Quiz.
async function openItalyRivers() {
	const row = page.locator('li.row[data-picker-id="italy"]');
	await row.waitFor({ timeout: 15000 });
	await row.locator('select').selectOption('italy-rivers');
	const opened = await page
		.waitForURL(/italy-rivers(?!.*quiz)/, { timeout: 4000 })
		.then(() => true)
		.catch(() => false);
	if (!opened) {
		await row.locator('button.name').click();
		await page.waitForURL(/italy-rivers(?!.*quiz)/, { timeout: 20000 });
	}
	await sleep(1800);
	await shot('02-map-known');
	const drew = await page.evaluate(() => {
		const canvas = document.querySelector('.maplibregl-canvas');
		return canvas !== null && canvas.width > 0 && canvas.height > 0;
	});
	say(drew, 'Italy — Rivers opens with a map drawn (Known view)');
	await page.getByRole('link', { name: 'Quiz', exact: true }).first().click();
	await page.waitForURL(/italy-rivers\/quiz/, { timeout: 20000 });
}
async function switchLanguage(native) {
	const details = page.locator('details.settings-panel').first();
	const toggled = (await details.count()) > 0 && !(await details.evaluate((d) => d.open));
	if (toggled) await details.locator('summary').first().click();
	await page.locator('.lang-button').first().click();
	await page.locator('.lang-option', { hasText: native }).first().click();
	await sleep(500);
	if (toggled) await details.locator('summary').first().click();
}

let home;
try {
	// --- the start screen and the way to the map ---
	await startScreen();
	home = await snapshot();
	// The check reads English names; the language it found is put back at the end.
	if (home.lang !== 'en') {
		await switchLanguage('English');
		await sleep(400);
	}
	home = await snapshot();
	await shot('01-home');
	const firstShown = await page.evaluate(() => document.querySelector('.first') !== null);
	const suggested = (await page.locator('[data-testid="suggestion"]').count()) > 0;
	note(
		`start screen: a suggestion ${suggested ? 'is' : 'is not'} shown; the "how to start" line ${firstShown ? 'is' : 'is not'} shown`
	);
	say(
		!suggested || !firstShown,
		'a player with a suggestion is not shown the first-timer line (#378)'
	);
	const options = (
		await page.locator('li.row[data-picker-id="italy"] select option').allTextContents()
	).filter((o) => !o.startsWith('─'));
	say(
		options.includes('Rivers'),
		`the start screen lists Rivers beside Italy's other map types (${options.slice(0, 4).join(', ')})`
	);
	await openItalyRivers();

	let s = await until((x) => x.slips.length > 0 && x.lang !== '' && x.canvas);
	await sleep(1500);
	s = await snapshot();
	note(`version badge: "${s.badge}" (${s.build})`);
	// --version and --build: what the badge must read (default: the v1.4.0 candidate).
	say(
		new RegExp(`^v${args.version ?? '1.4.0'} `).test(s.badge ?? '') &&
			(args.build ?? '34aa268').length > 0 &&
			(s.build ?? '').endsWith(args.build ?? '34aa268'),
		`the badge reads v${args.version ?? '1.4.0'} with build ${args.build ?? '34aa268'}`
	);
	say(
		s.slips.length >= 3,
		`the Italy — Rivers quiz deals ${s.slips.length} names (10 on a map never played): ${s.slips.join(', ')}`
	);
	await shot('03-quiz-place');

	// --- Pick the name: the marker sits over the asked river, the answer names it ---
	await page.locator('[data-testid="mode-name"]').click();
	let rightName = 0;
	let wrongName = 0;
	let blind = 0;
	let k = null;
	for (let q = 0; q < 10 && rightName < 5; q++) {
		s = await until((x) => x.marker !== null && x.choices.length > 0);
		await sleep(900);
		s = await snapshot();
		if (!s.marker || !s.choices.length) break;
		if (q >= 1) {
			solved = new Set(s.popups.map((p) => p.name));
			k = await alignCamera(k);
		}
		const at = { x: s.marker.x, y: s.marker.y + 32 };
		let pick = null;
		if (k) {
			pick = rivers
				.map((r) => ({
					name: r.name,
					d: Math.hypot(position(k, r).x - at.x, position(k, r).y - at.y)
				}))
				.sort((p, r) => p.d - r.d)[0].name;
		}
		if (!s.choices.includes(pick)) {
			pick = s.choices[0];
			blind++;
		}
		const clicked = await clickNamed('button.slip.choice', s.choices, pick);
		if (!clicked) break;
		const o = await outcome(pick, s);
		const miss = /(?:Correct answer|Richtig|Risposta corretta): (.+?)\./.exec(o.s.hint);
		if (o.state === 'wrong') wrongName++;
		else if (o.state === 'right') rightName++;
		note(`  asked ${miss ? miss[1] : pick}, picked ${pick}: ${miss ? 'wrong' : 'right'}`);
		if (!miss) await shot(`04-quiz-name-q${q + 1}`);
	}
	say(
		rightName >= 4,
		`Pick the name: ${rightName} right and ${wrongName} wrong of ${rightName + wrongName} (${blind} answered before the map could be aligned)`
	);

	// --- Find on map: a name in the tray, then a tap on its course ---
	await page.locator('[data-testid="mode-place"]').click();
	s = await until((x) => x.slips.length > 0);
	await sleep(1500);
	k = null;
	let rightPlace = 0;
	let wrongPlace = 0;
	let missForFact = null;
	for (let n = 0; n < 24 && missForFact === null; n++) {
		s = await snapshot();
		if (!s.slips.length) break;
		if (!k) {
			solved = new Set(s.popups.map((p) => p.name));
			k = await alignCamera(null);
		}
		const targets = s.slips
			.map((name) => ({
				name,
				at: position(
					k,
					rivers.find((r) => r.name === name)
				)
			}))
			.filter((t) => readable(t.at, s));
		if (!targets.length) break;
		// The miss that opens a fact card: Dora Baltea, dropped on the Po.
		const dora = targets.find((t) => t.name === 'Dora Baltea');
		const poAt = position(
			k,
			rivers.find((r) => r.name === 'Po')
		);
		const wantFact = !!dora && readable(poAt, s);
		const target = wantFact ? dora : targets[0];
		const onto = wantFact ? poAt : target.at;
		if (!(await selectSlip(target.name))) break;
		await sleep(200);
		await page.mouse.click(onto.x, onto.y);
		const o = await outcome(target.name, s);
		if (wantFact) {
			const miss =
				/(?:Your answer|Deine Antwort|Hai scelto) (.+?)\. (?:Correct answer|Richtig|Risposta corretta): (.+?)\./.exec(
					o.s.hint
				);
			missForFact =
				o.state === 'wrong' ? (miss ? miss[0] : o.s.hint) : `(the tap did not miss: ${o.state})`;
			note(`deliberate miss: ${missForFact}`);
			await shot('05-quiz-miss-read-fact');
		} else if (o.state === 'right') rightPlace++;
		else if (o.state === 'wrong') wrongPlace++;
		else {
			note(`  ${target.name}: the tap hit no course; aligning the map again`);
			solved = new Set(o.s.popups.map((p) => p.name));
			k = await alignCamera(k);
		}
	}

	// --- the fact card, in English ---
	if (missForFact) {
		const read = page
			.getByRole('button', { name: /^(Read fact|Mehr erfahren|Scopri di più)$/ })
			.first();
		await read.click();
		s = await until((x) => x.fact !== '', 8000);
		note(`fact card (EN): ${s.fact}`);
		say(
			/Dora Baltea/.test(s.fact) &&
				/Its waters reach Po/.test(s.fact) &&
				!/confluence/i.test(s.fact),
			'the Dora Baltea fact card opens from the miss and says where its waters reach, with no "confluence"'
		);
		await shot('06-fact-card-en');
		await page
			.locator('.fact-close')
			.first()
			.click()
			.catch(() => {});
		const external = requests.filter(
			(u) => !/^https?:\/\/(tauri\.localhost|ipc\.localhost|127\.0\.0\.1|localhost)/.test(u)
		);
		note(
			`requests outside the app's own origin: ${external.length}${external.length ? ' ' + external.slice(0, 3).join(', ') : ''}`
		);
		say(
			external.length === 0,
			'nothing was fetched from outside the app to draw the map and the card'
		);
	}

	// --- finish the round, then the same card in DE and IT ---
	for (let n = 0, zoomedOut = 0, nowhere = 0; n < 40; n++) {
		s = await snapshot();
		if (s.panel || !s.slips.length) break;
		const target = s.slips
			.map((name) => ({
				name,
				at: position(
					k,
					rivers.find((r) => r.name === name)
				)
			}))
			.find((t) => readable(t.at, s));
		if (!target) {
			// Every name left lies under the tray or the bar: step back once.
			if (++zoomedOut > 3) break;
			await page.locator('.maplibregl-ctrl-zoom-out').first().click();
			await sleep(1200);
			solved = new Set(s.popups.map((p) => p.name));
			k = await alignCamera(null);
			continue;
		}
		if (!(await selectSlip(target.name))) break;
		await sleep(200);
		await page.mouse.click(target.at.x, target.at.y);
		const o = await outcome(target.name, s);
		if (o.state === 'right') rightPlace++;
		else if (o.state === 'wrong') wrongPlace++;
		else if (++nowhere > 3) break;
		else {
			solved = new Set(o.s.popups.map((p) => p.name));
			k = await alignCamera(k);
		}
	}
	s = await until((x) => x.panel, 6000);
	say(
		rightPlace >= 4,
		`Find on map: ${rightPlace} placed right, ${wrongPlace} wrong, one of them on purpose`
	);
	say(s.panel, 'the round ends in the score panel');
	await shot('07-score-panel');

	const languages = [
		['en', 'English', 'Its waters reach Po'],
		['de', 'Deutsch', 'Der Fluss mündet in das Gewässer Po'],
		['it', 'Italiano', 'Le sue acque raggiungono Po']
	];
	for (const [code, native, expected] of languages) {
		let st = await snapshot();
		if (st.lang !== code) await switchLanguage(native);
		st = await snapshot();
		const river = rivers.find((r) => r.name === 'Dora Baltea');
		const shown = { en: river.name, de: river.de, it: river.it }[code];
		if (!(await clickNamed('[data-testid="to-work-on"] button.name', st.toWorkOn, shown))) {
			say(
				false,
				`${code}: the score panel does not list ${shown} among the names to work on (${st.toWorkOn.join(', ')})`
			);
			continue;
		}
		const open = await until((x) => x.fact !== '', 8000);
		note(`fact card (${code}): ${open.fact}`);
		say(
			st.lang === code &&
				open.fact.includes(expected) &&
				!/confluence|Zusammenfluss|confluenza/i.test(open.fact),
			`the fact card reads right in ${native}`
		);
		await shot(`08-fact-card-${code}`);
		await page
			.locator('.fact-close')
			.first()
			.click()
			.catch(() => {});
		await sleep(300);
	}
	if ((await snapshot()).lang !== home.lang)
		await switchLanguage({ en: 'English', de: 'Deutsch', it: 'Italiano' }[home.lang]);
	if (!args.cdp) {
		await page.reload();
		await sleep(2500);
		const back = await until((x) => x.lang !== '' && (x.slips.length > 0 || x.panel), 20000);
		say(back.slips.length > 0 || back.panel, `a reload brings the quiz page back (${page.url()})`);
	}
} catch (error) {
	say(false, `the run stopped: ${String(error).slice(0, 400)}`);
	await shot('99-stopped').catch(() => {});
} finally {
	writeFileSync(path.join(out, 'summary.txt'), summary.lines.join('\n') + '\n');
	console.log(`\n${summary.pass} passed, ${summary.fail} failed -> ${out}`);
	await browser.close().catch(() => {});
}
