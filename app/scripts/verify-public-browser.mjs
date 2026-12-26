import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { chromium, devices } from 'playwright';

const origin = new URL(process.env.GEOCLICK_PUBLIC_TEST_ORIGIN ?? 'http://localhost:3000').origin;
const mobile = devices['iPhone 13'];
const screenshotDir = process.env.GEOCLICK_PUBLIC_SCREENSHOTS;
const checkpoint = process.argv[2] === '--checkpoint';
assert.ok(
	process.argv.length === 2 || (checkpoint && process.argv.length === 3),
	'Usage: node app/scripts/verify-public-browser.mjs [--checkpoint]'
);
const desktopViewport = { width: 1440, height: 900 };
const maxWait = 30_000;
const mapId = 'asia-capitals';
const choiceSelector = '[data-testid="choice"]';
const scoreSelector = '[data-testid="score-panel"]';
const modes = ['quiz', 'learn', 'overview', 'tour'];
const references = [
	['en', 'en', '/asia/capitals', 'Learn Asia Capitals'],
	['de', 'de', '/de/asien/hauptstaedte', 'Hauptstädte Asiens lernen'],
	['it', 'it', '/it/asia/capitali', 'Impara le capitali dell’Asia'],
	['es', 'es', '/es/asia/capitales', 'Aprende las capitales de Asia'],
	['fr', 'fr', '/fr/asie/capitales', 'Apprendre les capitales de l’Asie'],
	['pt', 'pt-BR', '/pt/asia/capitais', 'Aprenda as capitais da Ásia'],
	['pl', 'pl', '/pl/azja/stolice', 'Poznaj stolice Azji']
];
const samples = [
	mapId,
	'asia-countries',
	'asia-cities',
	'italy-regions',
	'italy-towns-50k-north',
	'asia-rivers'
];
const englishPath = references[0][2];
const paths = new Map(references.map(([language, , path]) => [language, path]));
const tags = new Map(references.map(([language, tag]) => [language, tag]));
const astanaCountry = {
	en: 'Kazakhstan',
	de: 'Kasachstan',
	it: 'Kazakistan',
	es: 'Kazajistán',
	fr: 'Kazakhstan',
	pt: 'Cazaquistão',
	pl: 'Kazachstan'
};
const targetSelector = 'li[data-target-id]';
const mapSelector = (id) => `main[data-map-id="${id}"]`;
const modeLink = (page, mode) => page.locator(`nav a[data-mode="${mode}"]`);
async function selectLanguage(page, language) {
	const menu = page.locator('[data-language-switcher]');
	if ((await menu.getAttribute('open')) === null) await menu.locator('summary').click();
	const link = menu.locator(`a[data-language="${language}"]`);
	const expected = new URL(await link.getAttribute('href'), page.url()).href;
	await link.click();
	await page.waitForURL(expected);
}

const baseMapPath = (path, mode) => (mode === 'quiz' ? path : `${path}?mode=${mode}`);

const browser = await chromium.launch({
	executablePath: process.env.GEOCLICK_CHROMIUM_PATH,
	args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
});

function secondOrigin() {
	if (process.env.GEOCLICK_PUBLIC_TEST_SECOND_ORIGIN) {
		const second = new URL(process.env.GEOCLICK_PUBLIC_TEST_SECOND_ORIGIN).origin;
		assert.notEqual(second, origin, 'The second test server must have a different origin');
		return second;
	}
	const second = new URL(origin);
	assert.ok(
		['localhost', '127.0.0.1'].includes(second.hostname),
		'Set GEOCLICK_PUBLIC_TEST_SECOND_ORIGIN to a second origin serving this build'
	);
	second.hostname = second.hostname === 'localhost' ? '127.0.0.1' : 'localhost';
	return second.origin;
}

async function newContext(options = {}) {
	const context = await browser.newContext({ viewport: desktopViewport, ...options });
	context.setDefaultTimeout(maxWait);
	return context;
}

async function visit(page, path, base = origin) {
	const url = new URL(path, base).href;
	const response = await page.goto(url);
	assert.equal(response?.status(), 200, `Expected 200 for ${url}`);
}

async function mapReady(page, id, mode, language) {
	const activity = page.locator(`[data-activity="${mode}"]`);
	const selector = `${mapSelector(id)} [data-activity="${mode}"] .maplibregl-canvas`;
	try {
		await page.waitForFunction(
			({ expectedLanguage, selector }) =>
				document.documentElement.lang === expectedLanguage && document.querySelector(selector),
			{ expectedLanguage: tags.get(language), selector }
		);
	} catch (error) {
		throw new Error(`The ${language} ${id} ${mode} map did not become ready at ${page.url()}`, {
			cause: error
		});
	}
	assert.equal(await page.locator('[data-activity]').count(), 1, 'Expected one active map view');
	assert.equal(await page.locator('nav').count(), 1, 'Expected one site navigation bar');
	assert.equal(
		await page.locator('.nav-row').count(),
		0,
		'Standalone navigation leaked into website'
	);
	assert.equal(await modeLink(page, mode).getAttribute('aria-current'), 'page');
	if (mode === 'quiz') await activity.locator(choiceSelector).first().waitFor();
	if (mode === 'tour') await activity.locator('.controls-inner .progress').waitFor();
}

async function screenshot(page, name) {
	if (!screenshotDir) return;
	await mkdir(screenshotDir, { recursive: true });
	await page.screenshot({ path: join(screenshotDir, `${name}.png`) });
}

async function progress(page, id) {
	return page.evaluate((id) => {
		const key = `geoclick:progress:v1:${id}:`;
		return Object.fromEntries(
			['cards', 'lastSession', 'records'].map((part) => [
				part,
				JSON.parse(localStorage.getItem(key + part) ?? 'null')
			])
		);
	}, id);
}

async function answer(page, method, index = 0) {
	const button = page.locator(choiceSelector).nth(index);
	const marker = await page.locator('.ask-marker').elementHandle();
	try {
		if (method === 'keyboard') await page.keyboard.press(String(index + 1));
		else if (method === 'touch') await button.tap();
		else await button.click();

		// Each resolved answer removes the previous question marker. This also
		// verifies interaction when the browser denies access to saved progress.
		await page.waitForFunction((previous) => !previous.isConnected, marker);
	} finally {
		await marker.dispose();
	}
}

async function firstScreen(page, method, name) {
	await page.locator('.ask-marker').waitFor();
	const choices = await page.locator(choiceSelector).evaluateAll((buttons) =>
		buttons.map((button) => {
			const { left, top, right, bottom } = button.getBoundingClientRect();
			const tray = button.closest('.tray-slips').getBoundingClientRect();
			return (
				left >= 0 &&
				top >= Math.max(0, tray.top - 1) &&
				right <= innerWidth &&
				bottom <= Math.min(innerHeight, tray.bottom + 1)
			);
		})
	);
	assert.ok(
		choices.length > 1 && choices.every(Boolean),
		'The first question and its choices must be playable before scrolling'
	);
	await screenshot(page, name);
	await answer(page, method);
	const saved = await progress(page, mapId);
	assert.equal(saved.cards.length, 1, 'The first answer must save a real card');
	assert.ok(saved.cards[0].targetId);
}

async function directWithoutJavaScript() {
	const response = await fetch(new URL(`/maps/${mapId}/map.json`, origin));
	assert.equal(response.status, 200);
	const source = await response.json();
	assert.equal(source.id, mapId);
	const ids = source.targets.map((target) => target.id).sort();
	assert.ok(ids.length > 0);
	const context = await newContext({ javaScriptEnabled: false });
	try {
		const page = await context.newPage();
		for (const [language, tag, path, heading] of references) {
			await visit(page, path);
			assert.equal(await page.locator('html').getAttribute('lang'), tag);
			assert.equal(await page.locator('h1').innerText(), heading);
			assert.deepEqual(
				await page
					.locator(targetSelector)
					.evaluateAll((targets) => targets.map((target) => target.dataset.targetId).sort()),
				ids,
				`Initial ${language} HTML differs from the playable target IDs`
			);
			const astana = await page.locator(`${targetSelector}[data-target-id="astana"]`).innerText();
			assert.match(astana, /Astana/u);
			assert.ok(
				astana.includes(astanaCountry[language]),
				`Wrong Astana country label in ${language}`
			);
			const canonical = new URL(await page.locator('link[rel="canonical"]').getAttribute('href'));
			assert.equal(canonical.pathname, path);
			assert.equal(await modeLink(page, 'tour').getAttribute('href'), `${path}?mode=tour`);
			const reloaded = await page.reload();
			assert.equal(reloaded?.status(), 200);
			assert.equal(await page.locator(targetSelector).count(), ids.length);
		}
	} finally {
		await context.close();
	}
	console.log(
		`Seven direct pages and reloads with JS disabled; ${ids.length} source-matched targets per page`
	);
	return ids.length;
}

async function initialPlay() {
	const context = await newContext();
	const page = await context.newPage();
	const responses = [];
	const start = performance.now();
	page.on('response', (response) => responses.push(response));
	try {
		await visit(page, englishPath);
		await mapReady(page, mapId, 'quiz', 'en');
		await firstScreen(page, 'keyboard', 'asia-capitals-desktop');
		assert.ok(
			responses.some(
				(response) => /\.pmtiles(?:\?|$)/u.test(response.url()) && response.status() === 206
			),
			'Interactive map must load a successful PMTiles byte range'
		);
		const local = responses.filter((response) => new URL(response.url()).origin === origin);
		const bytes = await Promise.all(
			local.map(async (response) => (await response.request().sizes()).responseBodySize)
		);
		console.log(
			`Desktop cold quiz: ${local.length} same-origin responses, ${bytes.reduce((total, size) => total + size, 0)} body bytes through first answer, ${Math.round(performance.now() - start)} ms including browser interaction`
		);
		const settings = page.locator('[data-activity="quiz"] .settings-panel');
		await settings.locator('summary').press('Enter');
		const terrain = settings.locator('[data-tutorial="terrain-toggle"]');
		const wasShown = await terrain.getAttribute('aria-pressed');
		await terrain.click();
		assert.notEqual(await terrain.getAttribute('aria-pressed'), wasShown);
		await settings.locator('summary').press('Enter');
		await page.locator('.maplibregl-ctrl-zoom-in').click();
		await page.getByTestId('mode-place').click();
		await page.locator('[data-activity="quiz"] .tray button.slip:not(.choice)').first().waitFor();
		await page.getByTestId('mode-name').click();
		await page.locator('.ask-marker').waitFor();
		await page.locator(choiceSelector).first().waitFor();
		console.log('Keyboard settings, terrain toggle, zoom and both quiz directions passed');
	} finally {
		await context.close();
	}
	const phone = await newContext(mobile);
	try {
		const page = await phone.newPage();
		await visit(page, englishPath);
		await mapReady(page, mapId, 'quiz', 'en');
		await firstScreen(page, 'touch', 'asia-capitals-phone');
		await page.locator(targetSelector).last().scrollIntoViewIfNeeded();
		assert.ok(await page.evaluate(() => window.scrollY > 0), 'The study list should scroll');
		await page.evaluate(() => window.scrollTo(0, 0));
		await page.setViewportSize({ width: 430, height: 760 });
		await page.locator('.ask-marker').waitFor();
		assert.equal(
			await page
				.locator(choiceSelector)
				.first()
				.evaluate((choice) => {
					const { top, bottom } = choice.getBoundingClientRect();
					return top >= 0 && bottom <= innerHeight;
				}),
			true
		);
	} finally {
		await phone.close();
	}
	console.log(
		'First answer saved using desktop keyboard and emulated phone touch; phone scrolling and resize passed'
	);
}

async function verifyCompactAppearance() {
	const phone = await newContext({ ...mobile, viewport: { width: 320, height: 640 } });
	try {
		await phone.addInitScript(() => {
			localStorage.setItem(
				'geoclick:appearance:v1',
				JSON.stringify({ scale: 115, scheme: 'contrast' })
			);
		});
		const page = await phone.newPage();
		await visit(page, paths.get('pl'));
		await mapReady(page, mapId, 'quiz', 'pl');
		assert.equal(await page.locator('html').getAttribute('data-scheme'), 'contrast');
		assert.equal(await page.locator('html').getAttribute('data-text-size'), 'large');
		assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
		await firstScreen(page, 'touch', 'asia-capitals-phone-pl-contrast');
	} finally {
		await phone.close();
	}
	console.log('Compact Polish phone passed with high contrast and enlarged text');
}

async function localeAndHistory(page, id, language, path) {
	await visit(page, baseMapPath(path, 'learn'));
	await mapReady(page, id, 'learn', language);
	await modeLink(page, 'overview').click();
	await page.waitForURL(new URL(baseMapPath(path, 'overview'), origin).href);
	await mapReady(page, id, 'overview', language);
	const historyLength = await page.evaluate(() => history.length);
	await modeLink(page, 'overview').click();
	assert.equal(
		await page.evaluate(() => history.length),
		historyLength,
		'Repeated mode adds a history entry'
	);
	await modeLink(page, 'tour').click();
	await mapReady(page, id, 'tour', language);
	const tourPlay = page.locator('[data-activity="tour"] .control-button').nth(1);
	const initialLabel = await tourPlay.getAttribute('aria-label');
	await tourPlay.click();
	assert.notEqual(
		await tourPlay.getAttribute('aria-label'),
		initialLabel,
		'Tour playback control did not start'
	);
	await tourPlay.click();
	await page.goBack();
	await mapReady(page, id, 'overview', language);
	await page.goBack();
	await mapReady(page, id, 'learn', language);
	await page.goForward();
	await mapReady(page, id, 'overview', language);
	await page.goForward();
	await mapReady(page, id, 'tour', language);
	assert.equal((await page.reload())?.status(), 200);
	await mapReady(page, id, 'tour', language);
	await page.evaluate(() => {
		for (const mode of ['learn', 'overview', 'quiz']) {
			document.querySelector(`a[data-mode="${mode}"]`).click();
		}
	});
	await page.waitForURL(new URL(path, origin).href);
	await mapReady(page, id, 'quiz', language);
	await visit(page, `${path}?mode=unknown`);
	await mapReady(page, id, 'quiz', language);
}

async function cataloguePaths(page, language) {
	await visit(page, language === 'en' ? '/' : `/${language}`);
	const result = new Map();
	for (const id of samples) {
		const local = page.locator(`a[data-map-link="${id}"]`).first();
		const href = await local.getAttribute('href');
		assert.ok(href, `Missing ${language} catalogue link for ${id}`);
		const url = new URL(href, page.url());
		assert.equal(url.origin, origin);
		assert.equal(url.search, '', `Catalogue must link directly to the default quiz for ${id}`);
		result.set(id, url.pathname);
	}
	return result;
}

async function historyAcrossMaps(page, catalogue) {
	const countries = catalogue.get('asia-countries');
	await visit(page, baseMapPath(englishPath, 'tour'));
	await mapReady(page, mapId, 'tour', 'en');
	await page.locator('[data-map-switcher] summary').click();
	await page.locator('a[data-map-switch="asia-countries"]').click();
	await page.waitForURL(new URL(baseMapPath(countries, 'tour'), origin).href);
	await mapReady(page, 'asia-countries', 'tour', 'en');
	await selectLanguage(page, 'pl');
	await mapReady(page, 'asia-countries', 'tour', 'pl');
	assert.match(new URL(page.url()).pathname, /^\/pl\//u);
	assert.equal(new URL(page.url()).search, '?mode=tour');
	await page.goBack();
	await mapReady(page, 'asia-countries', 'tour', 'en');
	await page.goBack();
	await mapReady(page, mapId, 'tour', 'en');
	await page.goForward();
	await mapReady(page, 'asia-countries', 'tour', 'en');
	await page.goForward();
	await mapReady(page, 'asia-countries', 'tour', 'pl');
	await page.reload();
	await mapReady(page, 'asia-countries', 'tour', 'pl');
}

async function verifyProgressAndLegacy(targetCount) {
	const context = await newContext({
		storageState: {
			cookies: [],
			origins: [{ origin, localStorage: [{ name: 'geoclick:language:v1', value: 'fr' }] }]
		}
	});
	try {
		const page = await context.newPage();
		await visit(page, englishPath);
		await mapReady(page, mapId, 'quiz', 'en');
		await page.locator('.ask-marker').waitFor();
		await answer(page, 'click');
		const first = await progress(page, mapId);
		assert.equal(first.cards.length, 1);
		await selectLanguage(page, 'pl');
		await page.waitForURL(new URL(paths.get('pl'), origin).href);
		await mapReady(page, mapId, 'quiz', 'pl');
		assert.deepEqual(await progress(page, mapId), first);
		await selectLanguage(page, 'pt');
		await page.waitForURL(new URL(paths.get('pt'), origin).href);
		await mapReady(page, mapId, 'quiz', 'pt');
		assert.deepEqual(await progress(page, mapId), first);
		await page.goBack();
		await mapReady(page, mapId, 'quiz', 'pl');
		await page.goForward();
		await mapReady(page, mapId, 'quiz', 'pt');
		await page.reload();
		await mapReady(page, mapId, 'quiz', 'pt');
		assert.deepEqual(
			await progress(page, mapId),
			first,
			'Reload after answering lost the saved card'
		);
		assert.match(await page.getByTestId('mode-name').innerText(), /Escolher/u);
		await page.locator('.ask-marker').waitFor();

		for (let question = 0; question < targetCount; question++) await answer(page, 'click');
		const score = page.locator(scoreSelector);
		await score.waitFor();
		const completed = await progress(page, mapId);
		assert.equal(completed.cards.length, targetCount);
		assert.equal(new Set(completed.cards.map(({ targetId }) => targetId)).size, targetCount);
		assert.equal(completed.lastSession.total, targetCount);
		const correct = completed.cards.filter((card) => card.cleanStreak > 0).length;
		assert.equal(completed.lastSession.perfect, correct);
		assert.equal(completed.lastSession.totalErrors, targetCount - correct);
		assert.ok(Number.isFinite(Date.parse(completed.lastSession.completedAt)));
		assert.equal(typeof completed.records.slipped, 'number');
		if (correct < targetCount) {
			assert.ok(completed.records.confusions.length > 0);
			const ids = new Set(completed.cards.map(({ targetId }) => targetId));
			for (const { targetId, chosenId, count } of completed.records.confusions) {
				assert.ok(ids.has(targetId) && ids.has(chosenId) && targetId !== chosenId && count > 0);
			}
		}
		await screenshot(page, 'asia-capitals-pt-completion');
		await score.locator('.next-quiz-action').filter({ hasText: 'Revisar' }).click();
		await mapReady(page, mapId, correct < targetCount ? 'learn' : 'overview', 'pt');

		if (!checkpoint) {
			for (const [legacy, mode] of [
				[`/map/${mapId}`, 'learn'],
				[`/map/${mapId}/quiz`, 'quiz'],
				[`/map/${mapId}/overview`, 'overview'],
				[`/map/${mapId}/tour`, 'tour'],
				[`/#/map/${mapId}/overview`, 'overview'],
				[`/Geoclick2027/#/map/${mapId}/tour`, 'tour'],
				[`/Geoclick2027/map/${mapId}/quiz`, 'quiz'],
				[`${englishPath}/`, 'quiz']
			]) {
				await visit(page, legacy);
				await page.waitForURL(new URL(baseMapPath(englishPath, mode), origin).href);
				await mapReady(page, mapId, mode, 'en');
				assert.deepEqual(await progress(page, mapId), completed, `Progress changed via ${legacy}`);
			}
		}

		await visit(page, englishPath);
		await page.locator('a[data-catalogue-link]').click();
		await page.waitForURL(new URL('/', origin).href);
		await page.getByRole('searchbox').fill('Asia');
		await page.locator('a[data-map-link="italy-regions"]').first().waitFor({ state: 'hidden' });
		await page.locator(`a[data-map-link="${mapId}"]`).first().click();
		await page.waitForURL(new URL(englishPath, origin).href);
		await mapReady(page, mapId, 'quiz', 'en');
		assert.deepEqual(await progress(page, mapId), completed);
		await page.reload();
		await mapReady(page, mapId, 'quiz', 'en');
		assert.deepEqual(
			await progress(page, mapId),
			completed,
			'Reload after finishing lost saved progress'
		);
		await page.locator('[data-map-switcher] summary').click();
		await page.locator('a[data-map-switch="asia-countries"]').click();
		await mapReady(page, 'asia-countries', 'quiz', 'en');
		const countryStart = await progress(page, 'asia-countries');
		assert.deepEqual(countryStart, { cards: null, lastSession: null, records: null });
		await answer(page, 'click');
		const countryProgress = await progress(page, 'asia-countries');
		assert.equal(countryProgress.cards.length, 1);
		await page.goBack();
		await mapReady(page, mapId, 'quiz', 'en');
		assert.deepEqual(await progress(page, mapId), completed);
		assert.deepEqual(await progress(page, 'asia-countries'), countryProgress);
		const recent = await page.evaluate(() =>
			JSON.parse(localStorage.getItem('geoclick:recent-maps:v1'))
		);
		assert.deepEqual(recent.slice(0, 2), [mapId, 'asia-countries']);

		const remote = secondOrigin();
		await visit(page, englishPath, remote);
		await mapReady(page, mapId, 'quiz', 'en');
		assert.deepEqual(await progress(page, mapId), {
			cards: null,
			lastSession: null,
			records: null
		});
		await answer(page, 'click');
		assert.equal((await progress(page, mapId)).cards.length, 1);
		await visit(page, englishPath);
		assert.deepEqual(await progress(page, mapId), completed);
		if (!checkpoint) {
			const missing = await page.goto(new URL('/map/unknown-geoclick-map/quiz', origin).href);
			assert.equal(missing?.status(), 404);
			assert.equal(await page.locator('[data-activity]').count(), 0);
		}
	} finally {
		await context.close();
	}
	console.log(
		'English → Polish → Portuguese, both reloads, real cards / summary / records, review action, catalogue, and origin isolation passed'
	);
	if (!checkpoint)
		console.log(
			'Legacy pathname and portable hash links retained progress; unknown map returned 404'
		);
}

async function verifyDeniedStorage() {
	const context = await newContext();
	try {
		await context.addInitScript(() => {
			const denied = () => {
				throw new DOMException('Storage denied', 'SecurityError');
			};
			Storage.prototype.getItem = denied;
			Storage.prototype.setItem = denied;
		});
		const page = await context.newPage();
		await visit(page, paths.get('pl'));
		await mapReady(page, mapId, 'quiz', 'pl');
		await page.locator('.ask-marker').waitFor();
		await answer(page, 'click');
		await selectLanguage(page, 'pt');
		await mapReady(page, mapId, 'quiz', 'pt');
		await page.locator('.ask-marker').waitFor();
		await answer(page, 'keyboard');
	} finally {
		await context.close();
	}
	console.log(
		'Direct localized entry and answers work with browser storage reads and writes denied'
	);
}

async function representatives(viewport) {
	const context = await newContext(viewport);
	try {
		const page = await context.newPage();
		const errors = [];
		page.on('pageerror', (error) => errors.push(error.message));
		const englishCatalogue = await cataloguePaths(page, 'en');
		await localeAndHistory(page, mapId, 'en', englishPath);
		await historyAcrossMaps(page, englishCatalogue);
		for (const [language] of references) {
			const catalogue = await cataloguePaths(page, language);
			const ids = viewport.hasTouch && !['en', 'pl', 'pt'].includes(language) ? [mapId] : samples;
			for (const id of ids) {
				const path = catalogue.get(id);
				await visit(page, path);
				await mapReady(page, id, 'quiz', language);
				await page.locator('.ask-marker').waitFor();
				await answer(page, viewport.hasTouch ? 'touch' : 'click');
				for (const mode of modes.slice(1)) {
					await modeLink(page, mode).click();
					await page.waitForURL(new URL(baseMapPath(path, mode), origin).href);
					await mapReady(page, id, mode, language);
				}
			}
			console.log(
				`${viewport.hasTouch ? 'Phone' : 'Desktop'} ${language}: ${ids.length} map(s), each with a quiz answer and all four modes`
			);
		}
		assert.deepEqual(
			errors,
			[],
			'Browser emitted uncaught errors while exercising representative maps'
		);
	} finally {
		await context.close();
	}
}

try {
	if (checkpoint) console.log('Running the samples checkpoint with legacy URL checks deferred');
	const count = await directWithoutJavaScript();
	await initialPlay();
	await verifyCompactAppearance();
	await verifyProgressAndLegacy(count);
	await verifyDeniedStorage();
	await representatives({ viewport: desktopViewport });
	await representatives(mobile);
} finally {
	await browser.close();
}
