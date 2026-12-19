// Runs in the browser project (real Chromium): the name under a tap is found
// through real boxes and, for a stretched name, the hit shape the real
// StretchedNames registers (#393, #398). The view tests' fixture carries no
// spine, so this is the only place that branch runs.
import { afterEach, describe, expect, it } from 'vitest';
import '../app.css';
import { CROWDED_CLASS } from './labelMagnify';
import { namedAt, pagePoint } from './nameTap';
import { StretchedNames } from './stretchedNames';

// The container sits in from the page's corner, so a point read in container
// px but compared in page px would miss (FT-68).
function stage() {
	const container = document.createElement('div');
	container.style.cssText = 'position:relative;margin:120px 0 0 80px;width:600px;height:400px';
	container.innerHTML = '<div class="maplibregl-canvas-container"></div>';
	document.body.append(container);
	// Identity projection: a spine's [lon, lat] is its container px.
	const map = {
		getContainer: () => container,
		getCanvasContainer: () => container.firstElementChild as HTMLElement,
		getCanvas: () => container.firstElementChild as HTMLElement,
		project: ([x, y]: [number, number]) => ({ x, y }),
		on: () => map,
		off: () => map
	};
	const names = new StretchedNames(
		map as unknown as ConstructorParameters<typeof StretchedNames>[0]
	);
	// Toscana along y = 200, x 100 to 500, in container px.
	names.set('toscana', {
		name: 'Toscana',
		spine: {
			curve: [
				[100, 200],
				[300, 200],
				[500, 200]
			],
			aspect: 10
		},
		tier: 'known',
		popup: { getElement: () => undefined }
	});
	return { container, names };
}

const none = new Map<string, { getElement(): undefined }>();
const at = (container: HTMLElement, x: number, y: number, names?: StretchedNames) =>
	namedAt(container, pagePoint(container, { x, y }), none, names);

describe('the name under a tap (#393)', () => {
	afterEach(() => document.body.replaceChildren());

	it('is the stretched name where one is drawn, and nothing elsewhere', () => {
		const { container, names } = stage();
		// Where the drawn name can be hit: every fourth pixel around its spine.
		const hits: { x: number; y: number }[] = [];
		for (let y = 100; y <= 300; y += 4)
			for (let x = 40; x <= 560; x += 4) if (at(container, x, y, names)) hits.push({ x, y });
		expect(hits.length).toBeGreaterThan(20);
		// Along the whole spine, within the text's height of its line (FT-66).
		for (const { x, y } of hits) {
			expect(x).toBeGreaterThanOrEqual(100);
			expect(x).toBeLessThanOrEqual(500);
			expect(Math.abs(y - 200)).toBeLessThanOrEqual(24);
		}
		const middle = hits[Math.floor(hits.length / 2)];
		const left = Math.min(...hits.map((h) => h.x));
		const right = Math.max(...hits.map((h) => h.x));
		// On the spine's line but past the text's ends, and well off the line: no name.
		expect(at(container, left - 12, middle.y, names)).toBeUndefined();
		expect(at(container, right + 12, middle.y, names)).toBeUndefined();
		expect(at(container, 300, middle.y + 80, names)).toBeUndefined();
		expect(at(container, 300, middle.y, names)).toBe('toscana');
		names.destroy();
	});

	it('is the popup name under the tap, unless the collision pass put it away', () => {
		const { container, names } = stage();
		const label = (id: string, left: number, crowded = false) => {
			const popup = document.createElement('div');
			popup.className = `maplibregl-popup${crowded ? ` ${CROWDED_CLASS}` : ''}`;
			popup.innerHTML = `<div class="maplibregl-popup-content">${id}</div>`;
			const content = popup.firstElementChild as HTMLElement;
			Object.assign(content.style, {
				position: 'absolute',
				left: `${left}px`,
				top: '300px',
				width: '80px',
				height: '20px'
			});
			container.append(popup);
			return { getElement: () => popup };
		};
		const labels = new Map([
			['river-po', label('Po', 100)],
			['river-arno', label('Arno', 300, true)]
		]);
		const inPage = (x: number, y: number) => pagePoint(container, { x, y });
		// A name drawn as a popup, by the place it names.
		expect(namedAt(container, inPage(140, 310), labels, names)).toBe('river-po');
		// Crowded: kept in the DOM to be measured, not drawn, so it does not count.
		expect(namedAt(container, inPage(340, 310), labels, names)).toBeUndefined();
		// Between the two: the stretched name's lookup is asked, and says no there.
		expect(namedAt(container, inPage(240, 310), labels, names)).toBeUndefined();
		names.destroy();
	});

	it('answers only for the element a stretched name is drawn in', () => {
		const { container, names } = stage();
		expect(names.idOf(document.body)).toBeUndefined();
		expect(names.idOf(container)).toBeUndefined();
		names.delete('toscana');
		expect(at(container, 300, 200, names)).toBeUndefined();
		names.destroy();
	});
});
