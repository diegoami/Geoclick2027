// A release check, used for v1.4.0 and v1.4.1: see docs/RELEASES.md, "Before the tag".
// Run from the repository root.
// Reads a screenshot of Italy - Rivers (any size) and prints, for every river, its anchor, a
// point of its course farthest from every other course, and how it is drawn (blue, asked,
// right, shown). TAP_REGION=x0,y0,x1,y1 narrows where a tap may land (default 30,440,770,1500,
// the phone's open map).
//   node scripts/release-checks/android-rivers.mjs <screenshot.png> app/static/rivers/italy.json
// Reads one Android screenshot of Italy — Rivers in the quiz, aligns the
// bundled geometry with the blue courses and prints where every river is.
//   node android-rivers.mjs <screenshot.png> <italy.json>
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';

const [file, riversFile] = process.argv.slice(2);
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

const png = decodePng(readFileSync(file));
const { width: W, height: H, bpp, pixels } = png;
const rgb = (x, y) => {
	const i = (y * W + x) * bpp;
	return [pixels[i], pixels[i + 1], pixels[i + 2]];
};
const near = (c, t, tol) => Math.hypot(c[0] - t[0], c[1] - t[1], c[2] - t[2]) < tol;
const COLORS = {
	blue: [50, 106, 150],
	asked: [22, 65, 107],
	right: [24, 119, 70],
	shown: [169, 70, 34],
	flash: [167, 37, 33]
};
const mask = new Uint8Array(W * H);
let count = 0;
let bx0 = Infinity;
let by0 = Infinity;
let bx1 = -Infinity;
let by1 = -Infinity;
for (let y = 0; y < H; y++)
	for (let x = 0; x < W; x++)
		if (near(rgb(x, y), COLORS.blue, 30)) {
			mask[y * W + x] = 1;
			count++;
			bx0 = Math.min(bx0, x);
			by0 = Math.min(by0, y);
			bx1 = Math.max(bx1, x);
			by1 = Math.max(by1, y);
		}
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

const project = (k, x, y) => ({ x: k[0] * x + k[1], y: -k[0] * y + k[2] });
function mismatch(k, every) {
	let total = 0;
	let n = 0;
	for (const river of rivers) {
		if (state[river.name] && state[river.name] !== 'blue') continue;
		for (let v = 0; v < river.vertices.length; v += every) {
			const p = project(k, ...river.vertices[v]);
			const px = Math.round(p.x);
			const py = Math.round(p.y);
			if (px >= 0 && py >= 0 && px < W && py < H) {
				total += Math.min(15, d[py * W + px] / 3);
				n++;
			}
		}
	}
	return n ? total / n : 1e9;
}
// Which rivers are drawn in another colour (placed, shown after a miss, asked).
let state = {};
function readState() {
	state = {};
	for (const river of rivers) {
		const hits = {};
		const stride = Math.max(1, Math.floor(river.vertices.length / 80));
		for (let v = 0; v < river.vertices.length; v += stride) {
			const p = project(k, ...river.vertices[v]);
			let found = null;
			for (const [dx, dy] of [
				[0, 0],
				[1, 0],
				[-1, 0],
				[0, 1],
				[0, -1]
			]) {
				const c = rgb(Math.round(p.x) + dx, Math.round(p.y) + dy);
				for (const [label, color] of Object.entries(COLORS)) if (near(c, color, 16)) found = label;
			}
			if (found) hits[found] = (hits[found] ?? 0) + 1;
		}
		state[river.name] = Object.entries(hits).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'none';
	}
}

let lo = [Infinity, Infinity];
let hi = [-Infinity, -Infinity];
for (const river of rivers)
	for (const [x, y] of river.vertices) {
		lo[0] = Math.min(lo[0], x);
		lo[1] = Math.min(lo[1], y);
		hi[0] = Math.max(hi[0], x);
		hi[1] = Math.max(hi[1], y);
	}
const aMin = 0.45 * Math.min(W / (hi[0] - lo[0]), H / (hi[1] - lo[1]));
const aMax = 1.05 * Math.max(W / (hi[0] - lo[0]), H / (hi[1] - lo[1]));
const mx = (lo[0] + hi[0]) / 2;
const my = (lo[1] + hi[1]) / 2;
let k = null;
let bestScore = Infinity;
if (count > 150) {
	const cx = (bx0 + bx1) / 2;
	const cy = (by0 + by1) / 2;
	const reach = Math.max(bx1 - bx0, by1 - by0, 300) / 2 + 80;
	for (let a = aMin; a <= aMax; a *= 1.02) {
		const ox = cx - a * mx;
		const oy = cy + a * my;
		for (let dx = -reach; dx <= reach; dx += 20)
			for (let dy = -reach; dy <= reach; dy += 20) {
				const score = mismatch([a, ox + dx, oy + dy], 4);
				if (score < bestScore) {
					bestScore = score;
					k = [a, ox + dx, oy + dy];
				}
			}
	}
	let stepA = k[0] * 0.01;
	let stepB = 8;
	for (let round = 0; round < 300 && stepB > 0.25; round++) {
		let improved = false;
		for (const [index, s] of [
			[0, stepA],
			[1, stepB],
			[2, stepB]
		])
			for (const sign of [1, -1]) {
				const next = [...k];
				next[index] += sign * s;
				const score = mismatch(next, 1);
				if (score < bestScore) {
					bestScore = score;
					k = next;
					improved = true;
				}
			}
		if (!improved) {
			stepA *= 0.6;
			stepB *= 0.6;
		}
	}
	readState();
}
console.log(
	`screenshot ${W}x${H}; ${count} blue course pixels; alignment ${k ? `scale ${k[0].toFixed(0)}, mean ${bestScore.toFixed(2)} px` : 'not found (too few blue pixels)'}`
);
if (k) {
	// Where to tap each river: the point of its course farthest from every
	// other course (two rivers meet where one joins the other), on the open map.
	const all = rivers.map((river) => river.vertices.map(([x, y]) => project(k, x, y)));
	for (const [i, river] of rivers.entries()) {
		let tap = null;
		for (const p of all[i]) {
			if (p.y < 440 || p.y > 1500 || p.x < 30 || p.x > 770) continue;
			let clearance = Infinity;
			for (const [j, other] of all.entries()) {
				if (j === i) continue;
				for (const q of other) clearance = Math.min(clearance, Math.hypot(q.x - p.x, q.y - p.y));
			}
			if (!tap || clearance > tap.clearance) tap = { x: p.x, y: p.y, clearance };
		}
		const anchor = project(k, river.x, river.y);
		console.log(
			`${river.name.padEnd(13)} anchor ${String(Math.round(anchor.x)).padStart(4)},${String(Math.round(anchor.y)).padStart(4)}  tap ${tap ? `${Math.round(tap.x)},${Math.round(tap.y)} (${Math.round(tap.clearance)} px clear)` : 'off screen'}  ${state[river.name]}`
		);
	}
}
