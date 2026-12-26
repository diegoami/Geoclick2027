// Branch-only measurements on a disposable standard GitHub-hosted Windows runner.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { cpus, release, totalmem } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';

const kind = process.argv[2];
assert.equal(process.platform, 'win32');
assert.equal(process.arch, 'x64');
assert.equal(process.env.RUNNER_ENVIRONMENT, 'github-hosted');
assert.equal(process.env.GITHUB_REF, 'refs/heads/verify/geoclick-115-windows-native');
assert(['published', 'variants'].includes(kind));

const output = resolve('rendered/windows-native-verification');
mkdirSync(output, { recursive: true });
const userConfig = join(process.env.APPDATA, 'com.geoclick.desktop');
const webView = join(process.env['ProgramFiles(x86)'], 'Microsoft', 'EdgeWebView', 'Application');
const endpoint = 'http://127.0.0.1:9333';
const browserFlags =
	'--remote-debugging-address=127.0.0.1 --remote-debugging-port=9333 --use-angle=swiftshader --enable-unsafe-swiftshader';

function command(file, args) {
	return execFileSync(file, args, { stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8' }).trim();
}

function tree(path) {
	if (!existsSync(path)) return { bytes: 0, files: 0 };
	let bytes = 0;
	let files = 0;
	for (const entry of readdirSync(path, { withFileTypes: true })) {
		const child = join(path, entry.name);
		if (entry.isFile()) {
			bytes += statSync(child).size;
			files++;
		} else if (entry.isDirectory()) {
			const children = tree(child);
			bytes += children.bytes;
			files += children.files;
		}
	}
	return { bytes, files };
}

function sha256(file) {
	return createHash('sha256').update(readFileSync(file)).digest('hex');
}

function save(name, value) {
	writeFileSync(join(output, name + '.json'), JSON.stringify(value, null, 2) + '\n');
	const startup = value.startup?.map(({ uiResources, ...sample }) => ({
		...sample,
		uiResourceCount: uiResources?.length,
		uiDecodedBytes: uiResources?.every(({ decodedBytes }) => decodedBytes > 0)
			? uiResources.reduce((sum, { decodedBytes }) => sum + decodedBytes, 0)
			: null
	}));
	console.log(JSON.stringify({ ...value, startup }, null, 2));
}

function host() {
	return {
		commit: command('git', ['rev-parse', 'HEAD']),
		image: process.env.ImageOS,
		imageVersion: process.env.ImageVersion,
		osRelease: release(),
		cpu: cpus()[0]?.model,
		logicalProcessors: cpus().length,
		memoryBytes: totalmem(),
		node: process.version,
		session: command('powershell.exe', [
			'-NoProfile',
			'-Command',
			'(Get-Process -Id $PID).SessionId'
		]),
		userSession: process.env.SESSIONNAME,
		browserFlags
	};
}

function run(file, args, options = {}) {
	const subprocess = spawn(file, args, { stdio: 'inherit', ...options });
	return new Promise((resolve, reject) => {
		subprocess.once('error', reject);
		subprocess.once('exit', (code) => {
			if (code === 0) resolve();
			else reject(new Error(`${basename(file)} exited ${code}`));
		});
	});
}

async function connect(app) {
	const deadline = Date.now() + 20000;
	while (Date.now() < deadline) {
		if (app.exitCode !== null) throw new Error(`The app exited ${app.exitCode} during launch.`);
		try {
			const response = await fetch(endpoint + '/json/version', {
				signal: AbortSignal.timeout(700)
			});
			if (response.ok) return await chromium.connectOverCDP(endpoint, { timeout: 5000 });
		} catch {
			// Retry while the embedded browser is still starting.
		}
		await delay(125);
	}
	throw new Error('No WebView2 CDP endpoint appeared within 20 seconds.');
}

async function findTab(browser) {
	const deadline = Date.now() + 10000;
	while (Date.now() < deadline) {
		const page = browser
			.contexts()
			.flatMap((context) => context.pages())
			.find((page) => /^https?:\/\/tauri\.localhost\//.test(page.url()));
		if (page) return page;
		await delay(125);
	}
	throw new Error('WebView2 CDP is reachable but no Tauri page appeared.');
}

function italyCards() {
	const file = join(userConfig, 'geoclick.db');
	if (!existsSync(file)) return [];
	const database = new DatabaseSync(file, { readOnly: true });
	try {
		return database
			.prepare(
				'SELECT target_id, ease_factor, interval, repetitions, clean_streak, due_date, last_reviewed_at FROM card_states WHERE map_id = ? ORDER BY target_id'
			)
			.all('italy-regions');
	} finally {
		database.close();
	}
}

async function waitForCard() {
	const deadline = Date.now() + 10000;
	while (Date.now() < deadline) {
		try {
			const rows = italyCards();
			if (rows.length === 1) return rows;
		} catch {
			// Retry while the app's SQLite writer finishes the transaction.
		}
		await delay(125);
	}
	throw new Error(
		'The answer did not produce an Italy Regions card in the native SQLite database.'
	);
}

async function smoke(page, name) {
	if (name === 'B' || name === 'D') {
		await page.getByText('More', { exact: true }).click({ timeout: 5000 });
		await page.getByRole('link', { name: 'User manual' }).waitFor({ timeout: 5000 });
		await page.getByRole('link', { name: 'About' }).waitFor({ timeout: 5000 });
		await page.getByText('More', { exact: true }).click({ timeout: 5000 });
	}
	await page.getByRole('button', { name: 'List', exact: true }).click({ timeout: 7000 });
	await page.locator('#map-search').waitFor({ timeout: 7000 });
	if (name !== 'published') return;

	// Keep the Tauri app protocol available while preventing external WebView requests.
	let blockedExternalRequests = 0;
	await page.route('**/*', (route) => {
		const { hostname, protocol } = new URL(route.request().url());
		if (
			['tauri.localhost', 'ipc.localhost', 'asset.localhost'].includes(hostname) ||
			(hostname === 'localhost' && protocol === 'ipc:') ||
			protocol === 'blob:' ||
			protocol === 'data:'
		)
			return route.continue();
		blockedExternalRequests++;
		return route.abort();
	});
	await page.locator('#map-search').fill('Italy');
	await page
		.locator('[data-picker-id="italy"]')
		.getByRole('button', { name: 'Italy', exact: true })
		.click({ timeout: 12000 });
	await page.waitForURL(/\/map\/italy-regions\/?$/, { timeout: 12000 });
	await page.locator('[data-tutorial="nav-quiz"]').click({ timeout: 12000 });
	await page.waitForURL(/\/map\/italy-regions\/quiz\/?$/, { timeout: 12000 });
	await page.locator('.quiz-view canvas.maplibregl-canvas').waitFor({ timeout: 15000 });
	await page.getByTestId('mode-name').click({ timeout: 15000 });
	const choice = page.getByTestId('choice').first();
	await choice.waitFor({ timeout: 12000 });
	assert.deepEqual(italyCards(), []);
	await choice.click({ timeout: 12000 });
	await page.locator('p.tap-hint[role=status]').waitFor({ timeout: 8000 });
	return {
		savedCards: await waitForCard(),
		blockedExternalRequests,
		quizPath: new URL(page.url()).pathname
	};
}

async function start(appPath, name, sample, fullSmoke) {
	const profile = join(process.env.RUNNER_TEMP, `geoclick-profile-${name}-${sample}`);
	const launched = Date.now();
	const app = spawn(appPath, [], {
		stdio: 'ignore',
		windowsHide: false,
		env: {
			...process.env,
			WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: browserFlags,
			WEBVIEW2_USER_DATA_FOLDER: profile
		}
	});
	const spawned = new Promise((resolve, reject) => {
		app.once('spawn', resolve);
		app.once('error', reject);
	});
	let browser;
	let page;
	let observed;
	try {
		await spawned;
		browser = await connect(app);
		page = await findTab(browser);
		await page
			.locator('.picker .maplibregl-marker .picker-continent')
			.first()
			.waitFor({ state: 'visible', timeout: 18000 });
		const launchToObservedMs = Date.now() - launched;
		observed = await page.evaluate(() => ({
			isPickerVisible: true,
			readyMs: performance.now(),
			userAgent: navigator.userAgent,
			uiResources: performance
				.getEntriesByType('resource')
				.filter((entry) => /\.(m?js|css)$/.test(new URL(entry.name).pathname))
				.map((entry) => ({
					path: new URL(entry.name).pathname,
					decodedBytes: entry.decodedBodySize
				}))
		}));
		observed.launchToObservedMs = launchToObservedMs;
		if (fullSmoke) {
			observed.guestQuiz = await smoke(page, name);
			observed.smoke =
				name === 'published'
					? 'List and guest quiz with external requests blocked'
					: 'List and toolbar';
			await page
				.screenshot({ path: join(output, name + '.png'), timeout: 5000 })
				.catch(() => undefined);
		}
	} catch (error) {
		observed = { ...observed, error: error.message, pageUrl: page?.url() };
		if (page && fullSmoke) {
			await page
				.screenshot({ path: join(output, name + '-smoke-failure.png'), timeout: 5000 })
				.catch(() => undefined);
		}
	} finally {
		if (browser) await browser.close().catch(() => undefined);
		if (app.pid && app.exitCode === null) {
			await run('taskkill.exe', ['/F', '/T', '/PID', String(app.pid)], { stdio: 'ignore' }).catch(
				() => undefined
			);
		}
	}
	await delay(350);
	return { sample, ...observed, webViewProfile: tree(profile) };
}

async function measure(name, installer, samples) {
	const installDir = join(process.env.RUNNER_TEMP, `geoclick-install-${name}`);
	const webViewBefore = tree(webView);
	const configBefore = tree(userConfig);
	await run(installer, ['/S', '/D=' + installDir], { windowsVerbatimArguments: true });
	const executable = join(installDir, 'app.exe');
	assert(
		existsSync(executable),
		'The NSIS install did not place app.exe in the requested directory.'
	);
	const record = {
		name,
		host: host(),
		installerBytes: statSync(installer).size,
		installerSha256: sha256(installer),
		appExecutableBytes: statSync(executable).size,
		appExecutableSha256: sha256(executable),
		installedApplication: tree(installDir),
		installedTopLevelFiles: readdirSync(installDir, { withFileTypes: true })
			.filter((entry) => entry.isFile())
			.map((entry) => ({ name: entry.name, bytes: statSync(join(installDir, entry.name)).size })),
		webViewBefore,
		webViewAfterInstall: tree(webView),
		configBefore,
		configAfterInstall: tree(userConfig),
		startup: []
	};
	save(name + '-installed', record);
	for (let i = 1; i <= samples; i++) {
		const measurement = await start(executable, name, i, i === samples);
		record.startup.push(measurement);
		if (!measurement.isPickerVisible && i === 1) break;
	}
	const savedCards = record.startup.at(-1)?.guestQuiz?.savedCards;
	if (savedCards) {
		const restart = await start(executable, name, samples + 1, false);
		const restoredCards = italyCards();
		record.persistence = {
			pickerReadyAfterRestart: restart.isPickerVisible ?? false,
			retained: JSON.stringify(restoredCards) === JSON.stringify(savedCards),
			restoredCards
		};
	}
	record.configAfterRun = tree(userConfig);
	save(name + '-runtime', record);
	const uninstaller = join(installDir, 'uninstall.exe');
	if (existsSync(uninstaller)) await run(uninstaller, ['/S']);
}

async function published() {
	const url =
		'https://github.com/diegoami/Geoclick2027/releases/download/v1.4.4/Geoclick-1.4.4-windows-x64-setup.exe';
	const installer = join(process.env.RUNNER_TEMP, 'Geoclick-1.4.4-windows-x64-setup.exe');
	await run('curl.exe', ['--fail', '--location', '--silent', '--show-error', '-o', installer, url]);
	assert.equal(
		sha256(installer),
		'4ee83ae2ffc379d799d77fead11b88e43e5029f12659ce26c33d442ed709f9ec'
	);
	await measure('published', installer, 3);
}

function focused(source) {
	const start = source.indexOf('\t\t<a\n\t\t\tclass="gc-tool"\n\t\t\thref={resolve(\'/manual\')}');
	const end = source.indexOf('\t\t{#if isApp}', start);
	assert(start >= 0 && end > start);
	return (
		source.slice(0, start) +
		'<details class="audit-more"><summary>More</summary><div>\n' +
		source.slice(start, end) +
		'</div></details>\n' +
		source.slice(end) +
		'<style>.audit-more { position: relative; } .audit-more div { position: absolute; z-index: 20; background: var(--gc-surface, white); right: 0; display: flex; padding: 4px; }</style>\n'
	);
}

function lazy(source) {
	const importLine = "\timport AccountDialog from '$lib/AccountDialog.svelte';\n";
	const oldBlock = "{#if page.route.id === '/'}<AccountDialog />{/if}";
	assert(source.includes(importLine) && source.includes(oldBlock));
	return source
		.replace(importLine, '')
		.replace(
			oldBlock,
			"{#if page.route.id === '/' && accountOpen()}\n{#await import('$lib/AccountDialog.svelte') then { default: AccountDialog }}\n<AccountDialog />\n{/await}\n{/if}"
		);
}

async function variants() {
	const npm = join(dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js');
	const startBar = 'app/src/lib/StartBar.svelte';
	const layout = 'app/src/routes/+layout.svelte';
	const barOriginal = readFileSync(startBar, 'utf8');
	const layoutOriginal = readFileSync(layout, 'utf8');
	const barLf = barOriginal.replace(/\r\n/g, '\n');
	const layoutLf = layoutOriginal.replace(/\r\n/g, '\n');
	const installer = 'desktop/src-tauri/target/release/bundle/nsis/Geoclick_1.4.4_x64-setup.exe';
	save('toolchain', {
		host: host(),
		rust: command('rustc.exe', ['-Vv']),
		npm: command(process.execPath, [npm, '--version'])
	});
	try {
		for (const name of ['A', 'B', 'C', 'D']) {
			writeFileSync(startBar, name === 'B' || name === 'D' ? focused(barLf) : barOriginal);
			writeFileSync(layout, name === 'C' || name === 'D' ? lazy(layoutLf) : layoutOriginal);
			const buildStarted = Date.now();
			await run(process.execPath, [
				npm,
				'run',
				'build',
				'--workspace=desktop',
				'--',
				'--bundles',
				'nsis'
			]);
			save(name + '-build', {
				buildElapsedMs: Date.now() - buildStarted,
				frontend: tree('app/build')
			});
			await measure(name, resolve(installer), 5);
		}
	} finally {
		writeFileSync(startBar, barOriginal);
		writeFileSync(layout, layoutOriginal);
	}
}

if (kind === 'published') await published();
else await variants();
