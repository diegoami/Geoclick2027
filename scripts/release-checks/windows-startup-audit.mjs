// Read the first usable map and its resource timings from an installed app
// over WebView2 CDP, or from the frontend served over HTTP in headless Chromium.
import { chromium } from 'playwright';
import { setTimeout as delay } from 'node:timers/promises';

const [mode, url, repeats = '5'] = process.argv.slice(2);
const samples = mode === '--cdp' ? 1 : Number(repeats);
if (
	!['--cdp', '--http'].includes(mode) ||
	!url ||
	!Number.isInteger(samples) ||
	samples < 1 ||
	samples > 100
) {
	console.error(
		'Usage: node scripts/release-checks/windows-startup-audit.mjs --cdp URL | --http URL [repeats]'
	);
	process.exit(2);
}

async function connectToWebView() {
	const deadline = Date.now() + 30000;
	while (Date.now() < deadline) {
		try {
			const response = await fetch(new URL('/json/version', url), {
				signal: AbortSignal.timeout(1000)
			});
			if (response.ok) return chromium.connectOverCDP(url, { timeout: 10000 });
		} catch {
			// WebView2 starts its DevTools server after the app process starts.
		}
		await delay(100);
	}
	throw new Error('WebView2 CDP did not appear before the deadline.');
}

async function findWebViewPage(browser) {
	const deadline = Date.now() + 10000;
	while (Date.now() < deadline) {
		const page = browser
			.contexts()
			.flatMap((context) => context.pages())
			.find((candidate) => new URL(candidate.url()).hostname === 'tauri.localhost');
		if (page) return page;
		await delay(100);
	}
	throw new Error('CDP is up but no Tauri webview is available.');
}

async function measure(page) {
	const marker = page.locator('.picker .maplibregl-marker .picker-continent').first();
	await marker.waitFor({ state: 'visible', timeout: 30000 });
	const observed = Date.now();
	const result = await page.evaluate(() => {
		const entries = performance
			.getEntriesByType('resource')
			.filter((entry) => new URL(entry.name).origin === location.origin);
		const ui = entries.filter((entry) => /\.(m?js|css)$/.test(new URL(entry.name).pathname));
		const size = (resources) =>
			resources.length && resources.every((entry) => entry.decodedBodySize > 0)
				? resources.reduce((sum, entry) => sum + entry.decodedBodySize, 0)
				: null;
		return {
			readyMs: performance.now(),
			resources: entries.length,
			decodedBytes: size(entries),
			uiResources: ui.length,
			uiDecodedBytes: size(ui)
		};
	});
	const launched = Number(process.env.GEOCLICK_AUDIT_LAUNCH_TIME);
	if (Number.isFinite(launched) && launched > 0) result.launchToObservedMs = observed - launched;
	return result;
}

const browser =
	mode === '--cdp'
		? await connectToWebView()
		: await chromium.launch({
				executablePath: process.env.GEOCLICK_AUDIT_CHROMIUM,
				args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
			});
try {
	if (mode === '--cdp') {
		console.log(JSON.stringify(await measure(await findWebViewPage(browser)), null, 2));
	} else {
		const results = [];
		for (let i = 0; i < samples; i++) {
			const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
			try {
				const page = await context.newPage();
				await page.goto(url, { waitUntil: 'commit' });
				results.push(await measure(page));
			} finally {
				await context.close();
			}
		}
		console.log(JSON.stringify(results, null, 2));
	}
} finally {
	await browser.close();
}
