// Run against an installed Geoclick debug APK on a disposable Android emulator.
// ANDROID_SERIAL selects the emulator. GEOCLICK_ANDROID_SCREENSHOTS is optional.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const adbPath = process.env.GEOCLICK_ANDROID_ADB ?? 'adb';
const serial = process.env.ANDROID_SERIAL;
assert.match(serial ?? '', /^emulator-\d+$/, 'Use a disposable emulator through ANDROID_SERIAL');
const packageName = 'com.geoclick.mobile';
const activity = `${packageName}/.MainActivity`;
const origin = 'https://localhost';
const mapId = 'asia-capitals';
const bare = `/map/${mapId}`;
const quiz = `${bare}/quiz`;
const overview = `${bare}/overview`;
const settings = '.settings-panel summary';
const choice = '[data-testid="choice"]';
const screenshotDir = process.env.GEOCLICK_ANDROID_SCREENSHOTS;

function adb(...args) {
	return execFileSync(adbPath, ['-s', serial, ...args], {
		encoding: 'utf8',
		timeout: 30_000
	}).trim();
}

async function until(description, check, timeout = 60_000) {
	const end = Date.now() + timeout;
	let latestError;
	while (Date.now() < end) {
		try {
			const result = await check();
			if (result) return result;
		} catch (error) {
			latestError = error;
		}
		await sleep(650);
	}
	throw new Error(`Timed out waiting for ${description}`, { cause: latestError });
}

async function openSocket(url) {
	const ws = new WebSocket(url);
	try {
		await new Promise((resolve, reject) => {
			const timer = setTimeout(
				() => reject(new Error('WebView WebSocket connection timed out')),
				10_000
			);
			ws.addEventListener(
				'open',
				() => {
					clearTimeout(timer);
					resolve();
				},
				{ once: true }
			);
			ws.addEventListener(
				'error',
				() => {
					clearTimeout(timer);
					reject(new Error('Could not open the WebView WebSocket'));
				},
				{ once: true }
			);
		});
	} catch (error) {
		ws.close();
		throw error;
	}

	const pending = new Map();
	const requests = new Set();
	const appErrors = [];
	function recordError(message) {
		appErrors.push(String(message).split('\n')[0].slice(0, 300));
		if (appErrors.length > 10) appErrors.shift();
	}
	let nextId = 0;
	ws.addEventListener('message', ({ data }) => {
		const message = JSON.parse(data);
		if (message.method === 'Network.requestWillBeSent') requests.add(message.params.request.url);
		if (message.method === 'Runtime.exceptionThrown') {
			const details = message.params.exceptionDetails;
			recordError(details.exception?.description ?? details.text);
		}
		if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') {
			recordError(message.params.args.map((arg) => arg.value ?? arg.description ?? '').join(' '));
		}
		const handle = pending.get(message.id);
		if (!handle) return;
		pending.delete(message.id);
		clearTimeout(handle.timer);
		if (message.error) handle.reject(new Error(message.error.message));
		else handle.resolve(message.result);
	});
	ws.addEventListener('close', () => {
		for (const { timer, reject } of pending.values()) {
			clearTimeout(timer);
			reject(new Error('WebView WebSocket closed'));
		}
		pending.clear();
	});

	const send = (method, params = {}) =>
		new Promise((resolve, reject) => {
			if (ws.readyState !== WebSocket.OPEN)
				return reject(new Error('WebView WebSocket is not open'));
			const id = ++nextId;
			const timer = setTimeout(() => {
				pending.delete(id);
				reject(new Error(`WebView did not respond to ${method}`));
			}, 15_000);
			pending.set(id, { resolve, reject, timer });
			ws.send(JSON.stringify({ id, method, params }));
		});
	return { send, requests, appErrors, close: () => ws.close() };
}

async function connect() {
	const pid = await until('Geoclick native process', () => {
		const [candidate] = adb('shell', 'pidof', packageName).split(/\s+/u);
		return /^\d+$/.test(candidate) && candidate;
	});
	const port = adb('forward', 'tcp:0', `localabstract:webview_devtools_remote_${pid}`);
	assert.match(port, /^\d+$/, 'ADB must allocate a local DevTools port');
	let socket;
	const close = () => {
		socket?.close();
		try {
			adb('forward', '--remove', `tcp:${port}`);
		} catch (error) {
			console.warn(`Could not remove ADB forwarding for port ${port}`, error.message);
		}
	};
	try {
		const target = await until('Android WebView DevTools', async () => {
			const response = await fetch(`http://127.0.0.1:${port}/json`, {
				signal: AbortSignal.timeout(2500)
			});
			if (!response.ok) return;
			return (await response.json()).find(
				(page) => page.url?.startsWith(`${origin}/`) && page.webSocketDebuggerUrl
			);
		});
		const url = new URL(target.webSocketDebuggerUrl);
		url.hostname = '127.0.0.1';
		url.port = port;
		socket = await openSocket(url.href);
		await Promise.all([socket.send('Network.enable'), socket.send('Runtime.enable')]);
		const evaluate = async (expression) => {
			const response = await socket.send('Runtime.evaluate', {
				expression,
				returnByValue: true,
				awaitPromise: true
			});
			if (response.exceptionDetails) {
				throw new Error(
					response.exceptionDetails.exception?.description ?? response.exceptionDetails.text
				);
			}
			return response.result.value;
		};
		const waitFor = (description, expression) => until(description, () => evaluate(expression));
		const visible = (selector) =>
			waitFor(
				selector,
				`Boolean(document.querySelector(${JSON.stringify(selector)})?.getBoundingClientRect().width)`
			);
		const click = async (selector) => {
			await visible(selector);
			await evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
		};
		return {
			evaluate,
			waitFor,
			visible,
			click,
			requests: socket.requests,
			appErrors: socket.appErrors,
			close
		};
	} catch (error) {
		close();
		throw error;
	}
}

function launch() {
	adb('shell', 'am', 'force-stop', packageName);
	const output = adb('shell', 'am', 'start', '-W', '-n', activity);
	assert.match(output, /^Status:\s*ok\b/mu, `Expected Geoclick activity to start: ${output}`);
}

async function openQuiz(page) {
	await page.waitFor('native Capacitor platform', "window.Capacitor?.getPlatform() === 'android'");
	// The native Exit button appears after the start page hydrates.
	await page.visible('.gc-bar .gc-tools > button:last-child');
	await page.click('.gc-bar .gc-toggle > button:nth-of-type(2)');
	await page.visible('#map-search');
	const mapOption = `option[value="${mapId}"]`;
	await page.visible(`select:has(${mapOption})`);
	await page.evaluate(`(() => {
		const option = document.querySelector(${JSON.stringify(mapOption)});
		const region = option.closest('[data-picker-id]').querySelector('button.name');
		const search = document.querySelector('#map-search');
		search.value = region.textContent.trim() + ' ' + option.textContent.trim();
		search.dispatchEvent(new Event('input', { bubbles: true }));
	})()`);
	await page.click(`.row:has(#maps-${mapId}) button.name`);
	await page.waitFor('selected map route', `location.pathname === ${JSON.stringify(bare)}`);
	await page.click('[data-tutorial="nav-quiz"]');
	await page.waitFor('native quiz route', `location.pathname === ${JSON.stringify(quiz)}`);
	await page.visible('[data-testid="mode-name"]');
	if (
		await page.evaluate(
			"document.querySelector('[data-testid=mode-name]').getAttribute('aria-pressed') !== 'true'"
		)
	) {
		await page.click('[data-testid="mode-name"]');
	}
	await page.visible('.nav-row');
	await page.visible('.maplibregl-canvas');
	await page.visible('.ask-marker');
	await page.visible(choice);
}

function screenshot(name) {
	if (!screenshotDir) return;
	mkdirSync(screenshotDir, { recursive: true });
	const image = execFileSync(adbPath, ['-s', serial, 'exec-out', 'screencap', '-p'], {
		timeout: 20_000,
		maxBuffer: 8 * 1024 * 1024
	});
	assert.equal(
		image.subarray(0, 8).toString('hex'),
		'89504e470d0a1a0a',
		'ADB screenshot must be a PNG'
	);
	writeFileSync(join(screenshotDir, name), image);
}

const rows = `window.Capacitor.Plugins.CapacitorSQLite.query({
	database: 'geoclick',
	statement: 'SELECT map_id, target_id, repetitions, clean_streak, last_reviewed_at FROM card_states WHERE map_id = ? ORDER BY target_id',
	values: [${JSON.stringify(mapId)}],
	readonly: false
}).then(({ values }) => values ?? [])`;

function assertLocalRequests(page) {
	const urls = [...page.requests].map((url) => new URL(url));
	assert.ok(
		urls.some((url) => url.origin === origin && url.pathname.endsWith('.pmtiles')),
		'The WebView must request bundled tiles'
	);
	assert.deepEqual(
		urls.filter((url) => url.origin !== origin && url.origin !== 'null').map((url) => url.origin),
		[],
		'The quiz must use local WebView assets offline'
	);
}

await until(
	'Android boot completion',
	() => adb('shell', 'getprop', 'sys.boot_completed') === '1',
	420_000
);
assert.ok(
	['ro.kernel.qemu', 'ro.boot.qemu'].some((property) => adb('shell', 'getprop', property) === '1'),
	'A disposable Android emulator is required'
);
adb('shell', 'cmd', 'connectivity', 'airplane-mode', 'enable');
adb('shell', 'svc', 'wifi', 'disable');
adb('shell', 'svc', 'data', 'disable');
assert.equal(adb('shell', 'settings', 'get', 'global', 'airplane_mode_on'), '1');

let page;
try {
	launch();
	page = await connect();
	await openQuiz(page);
	console.log(
		`Android ${adb('shell', 'getprop', 'ro.build.version.release')} opened the standalone Asia Capitals quiz offline`
	);
	screenshot('android-asia-capitals.png');

	await page.click(settings);
	await page.waitFor('open activity settings', "document.querySelector('.settings-panel').open");
	await page.click(settings);
	await page.waitFor('closed activity settings', "!document.querySelector('.settings-panel').open");

	const before = await page.evaluate(rows);
	assert.ok(Array.isArray(before));
	await page.click(choice);
	await page.visible('.geoclick-solved-popup');
	const persisted = await until('saved native SQLite answer', async () => {
		const current = await page.evaluate(rows);
		return JSON.stringify(current) !== JSON.stringify(before) && current;
	});
	assert.ok(persisted.length > 0);
	assert.ok(persisted.every((row) => row.map_id === mapId && row.target_id));
	assertLocalRequests(page);
	console.log('Local bundled tiles, activity settings and a native SQLite answer passed');

	await page.click('[data-tutorial="nav-overview"]');
	await page.waitFor('overview URL', `location.pathname === ${JSON.stringify(overview)}`);
	adb('shell', 'input', 'keyevent', 'KEYCODE_BACK');
	await page.waitFor('native Back opens the map', `location.pathname === ${JSON.stringify(bare)}`);
	page.close();
	page = undefined;

	launch();
	page = await connect();
	await openQuiz(page);
	assert.deepEqual(await page.evaluate(rows), persisted);
	assertLocalRequests(page);
	console.log('Native Back and the same SQLite answer after process restart passed offline');
	screenshot('android-asia-capitals-restarted.png');
} catch (error) {
	if (page) {
		try {
			const state = await page.evaluate(`({
				pathname: location.pathname,
				navLabels: Array.from(document.querySelectorAll('.nav-row a, .gc-bar button'), (element) =>
					(element.getAttribute('aria-label') ?? element.textContent).trim().slice(0, 80)).slice(0, 12),
				title: document.title.slice(0, 150),
				excerpt: (document.body?.innerText ?? '').replace(/\\s+/gu, ' ').trim().slice(0, 450)
			})`);
			console.error(
				'Android WebView state',
				JSON.stringify({ ...state, appErrors: page.appErrors })
			);
		} catch (diagnosticsError) {
			console.warn('Could not read the Android WebView state', diagnosticsError.message);
		}
	}
	try {
		screenshot('android-failure.png');
	} catch (screenshotError) {
		console.warn('Could not capture the Android failure screen', screenshotError.message);
	}
	throw error;
} finally {
	page?.close();
}
