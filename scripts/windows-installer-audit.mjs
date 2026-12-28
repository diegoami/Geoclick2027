// Inspect the Tauri 2.11 x64 Windows release asset table without executing it.
// Run against an extracted app.exe or a release-equivalent Tauri executable.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { brotliDecompressSync } from 'node:zlib';

const anchorPath = '/maps/italy-regions/map.json';
const rowBytes = 32;

function readAssets(image) {
	const pe = image.readUInt32LE(0x3c);
	const coffHeader = pe + 4;
	const optionalHeader = coffHeader + 20;
	if (
		image.toString('ascii', 0, 2) !== 'MZ' ||
		image.readUInt32LE(pe) !== 0x4550 ||
		image.readUInt16LE(coffHeader) !== 0x8664 ||
		image.readUInt16LE(optionalHeader) !== 0x20b
	)
		throw new Error('Expected an x64 PE32+ executable.');

	const sectionCount = image.readUInt16LE(coffHeader + 2);
	const base = image.readBigUInt64LE(optionalHeader + 24);
	const sectionStart = optionalHeader + image.readUInt16LE(coffHeader + 16);
	const sections = new Map();
	for (let i = 0; i < sectionCount; i++) {
		const offset = sectionStart + i * 40;
		const name = image.toString('ascii', offset, offset + 8).replace(/\0+$/, '');
		sections.set(name, {
			address: image.readUInt32LE(offset + 12),
			bytes: image.readUInt32LE(offset + 16),
			start: image.readUInt32LE(offset + 20)
		});
	}
	const readOnly = sections.get('.rdata');
	if (!readOnly) throw new Error('Expected a .rdata section.');
	const end = readOnly.start + readOnly.bytes;
	const bias = base + BigInt(readOnly.address - readOnly.start);

	function entryAt(offset) {
		if (offset < readOnly.start || offset + rowBytes > end) return;
		const keyStart = Number(image.readBigUInt64LE(offset) - bias);
		const keySize = Number(image.readBigUInt64LE(offset + 8));
		const start = Number(image.readBigUInt64LE(offset + 16) - bias);
		const compressed = Number(image.readBigUInt64LE(offset + 24));
		if (
			keyStart < readOnly.start ||
			keySize < 2 ||
			keySize > 512 ||
			keyStart + keySize > end ||
			start < readOnly.start ||
			compressed < 1 ||
			start + compressed > end
		)
			return;
		const path = image.toString('utf8', keyStart, keyStart + keySize);
		if (!/^\/[A-Za-z0-9._/-]+$/.test(path) || path.split('/').includes('..')) return;
		return { path, start, compressed };
	}

	const keyOffset = image.indexOf(anchorPath, readOnly.start);
	if (keyOffset < 0 || keyOffset >= end) throw new Error('Missing Tauri asset table anchor.');
	const keyReference = Buffer.alloc(16);
	keyReference.writeBigUInt64LE(bias + BigInt(keyOffset));
	keyReference.writeBigUInt64LE(BigInt(anchorPath.length), 8);
	const anchor = image.indexOf(keyReference, readOnly.start);
	if (entryAt(anchor)?.path !== anchorPath) throw new Error('Unrecognized Tauri asset entry.');

	let offset = anchor;
	while (entryAt(offset - rowBytes)) offset -= rowBytes;
	const assets = [];
	const paths = new Set();
	for (let entry; (entry = entryAt(offset)); offset += rowBytes) {
		if (paths.has(entry.path)) throw new Error(`Duplicate embedded path ${entry.path}`);
		paths.add(entry.path);
		assets.push(entry);
	}
	for (const expected of ['/index.html', '/maps/world-picker/picker.json', '/styles/base.json']) {
		if (!paths.has(expected)) throw new Error(`Incomplete Tauri asset table: missing ${expected}`);
	}
	return {
		assets,
		peSections: Object.fromEntries([...sections].map(([name, section]) => [name, section.bytes]))
	};
}

function classify(path) {
	if (path.startsWith('/rivers/')) return 'River data (includes river facts)';
	if (/\.(woff2?|ttf|otf|ico|svg)$/.test(path)) return 'Fonts and web icons';
	if (path.startsWith('/styles/') || path.endsWith('.pmtiles')) return 'PMTiles and shared styles';
	if (/\/(facts|tour)\.json$/.test(path)) return 'Facts and tours';
	if (path.startsWith('/maps/')) return 'Map and picker metadata';
	if (path.startsWith('/_app/') || /^\/[^/]+\.html$/.test(path)) return 'Bundled UI and entry HTML';
	return 'Other frontend resources';
}

function mapAssetId(path) {
	const standard = /^\/maps\/([^/]+)\//.exec(path);
	if (standard && standard[1] !== 'world-picker') return standard[1];
	const river = /^\/rivers\/([^/]+)\.json$/.exec(path);
	if (river) return `${river[1]}-rivers`;
}

function lzmaBytes(image) {
	const result = spawnSync('xz', ['--format=raw', '--lzma1=dict=8MiB,lc=3,lp=0,pb=2', '--stdout'], {
		input: image,
		maxBuffer: image.length + 1048576
	});
	if (result.error) throw result.error;
	if (result.status !== 0) throw new Error(result.stderr.toString());
	return result.stdout.length;
}

const [exePath, frontend, model] = process.argv.slice(2);
if (!exePath) {
	console.error(
		'Usage: node scripts/windows-installer-audit.mjs app.exe [frontend-directory|-] [--model-nsis]'
	);
	process.exit(2);
}
const image = readFileSync(exePath);
const { assets, peSections } = readAssets(image);
const categories = new Map();
const ranges = new Map();
const mapBytes = new Map();
const frontendDifferences = [];

for (const { path, start, compressed } of assets) {
	const bytes = brotliDecompressSync(image.subarray(start, start + compressed));
	const category = classify(path);
	const counts = categories.get(category) ?? { paths: 0, decodedBytes: 0, embeddedBytes: 0 };
	counts.paths++;
	counts.decodedBytes += bytes.length;
	categories.set(category, counts);

	const range = ranges.get(start) ?? { compressed, categories: new Set(), mapIds: new Set() };
	if (range.compressed !== compressed) throw new Error(`Overlapping embedded payload at ${path}`);
	range.categories.add(category);
	const mapId = mapAssetId(path);
	range.mapIds.add(mapId);
	ranges.set(start, range);
	if (mapId) {
		const mapRanges = mapBytes.get(mapId) ?? new Map();
		mapRanges.set(start, compressed);
		mapBytes.set(mapId, mapRanges);
	}

	if (frontend && frontend !== '-') {
		const source = join(frontend, path.slice(1));
		if (!existsSync(source) || !bytes.equals(readFileSync(source))) frontendDifferences.push(path);
	}
}

let previousEnd = 0;
let embeddedBytes = 0;
for (const [start, range] of [...ranges].sort(([a], [b]) => a - b)) {
	if (start < previousEnd) throw new Error('Embedded asset payloads overlap.');
	previousEnd = start + range.compressed;
	embeddedBytes += range.compressed;
	const counts =
		range.categories.size === 1
			? categories.get([...range.categories][0])
			: (categories.get('Payload shared across categories') ?? {
					paths: 0,
					decodedBytes: 0,
					embeddedBytes: 0
				});
	counts.embeddedBytes += range.compressed;
	if (range.categories.size > 1) categories.set('Payload shared across categories', counts);
}

const fullLzma = model === '--model-nsis' ? lzmaBytes(image) : undefined;
const starterScenarios = [
	{ name: 'Tutorial', installedMaps: ['italy-regions'], firstPack: 'asia-capitals' },
	{
		name: 'World sampler',
		installedMaps: ['italy-regions', 'europe-countries', 'asia-capitals', 'asia-rivers'],
		firstPack: 'asia-cities'
	}
];
const models = starterScenarios.map(({ name, installedMaps, firstPack }) => {
	for (const mapId of [...installedMaps, firstPack])
		if (!mapBytes.has(mapId)) throw new Error(`Missing model map ${mapId}`);
	const installed = new Set(installedMaps);
	const omit = [...ranges].filter(([, range]) =>
		[...range.mapIds].every((mapId) => mapId && !installed.has(mapId))
	);
	const removedEmbeddedBytes = omit.reduce((sum, [, range]) => sum + range.compressed, 0);
	let modeledLzmaReduction;
	if (fullLzma !== undefined) {
		const candidate = Buffer.from(image);
		for (const [start, range] of omit) candidate.fill(0, start, start + range.compressed);
		modeledLzmaReduction = fullLzma - lzmaBytes(candidate);
	}
	const payloadBytes = (mapId) =>
		[...mapBytes.get(mapId).values()].reduce((sum, bytes) => sum + bytes, 0);
	return {
		name,
		installedMaps,
		firstPack,
		firstPackBrotliBytes: payloadBytes(firstPack),
		deferredMapAssets: mapBytes.size - installed.size,
		deferredPackBrotliBytes: [...mapBytes.keys()]
			.filter((mapId) => !installed.has(mapId))
			.reduce((sum, mapId) => sum + payloadBytes(mapId), 0),
		removedEmbeddedBytes,
		modeledLzmaReduction
	};
});

console.log(
	JSON.stringify(
		{
			executableBytes: image.length,
			peSections,
			embeddedPaths: assets.length,
			uniqueEmbeddedPayloads: ranges.size,
			categories: Object.fromEntries(categories),
			embeddedBytes,
			executableResidualBytes: image.length - embeddedBytes,
			frontendDifferences: frontend && frontend !== '-' ? frontendDifferences : undefined,
			fullLzma,
			models
		},
		null,
		2
	)
);
