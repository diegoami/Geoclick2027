// A Rivers map and a MapLibre stand-in for the view tests (#393). Test code
// only: nothing in the app imports it.
//
// Three straight courses, in px of the map container. The Beta runs where the
// Alpha's name is drawn: the popups here draw a name 30 px above its anchor,
// as the collision pass moves names off their courses on a real map.
import { riverAt } from './riverHit';
import type { MapDefinition } from './mapDefinition';

/** How far above its anchor a name is drawn, in px. */
export const NAME_LIFT = 30;
/** Where each course lies, by name: y, and from where to where. */
const COURSES = [
	{ name: 'Alpha', y: 300, from: 60, to: 540 },
	{ name: 'Beta', y: 270, from: 200, to: 540 },
	{ name: 'Gamma', y: 520, from: 60, to: 540 }
];

const riverLines = COURSES.map(({ name, y, from, to }) => ({
	id: name,
	geometry: {
		type: 'MultiLineString' as const,
		coordinates: [
			[
				[from, y],
				[(from + to) / 2, y],
				[to, y]
			]
		]
	}
}));
const targets: MapDefinition['targets'] = riverLines.map(({ id, geometry }) => ({
	id: `river-${id.toLowerCase()}`,
	name: id,
	type: 'river',
	tier: 1,
	aliases: [],
	centroid: geometry.coordinates[0][1] as [number, number],
	bbox: [40, 240, 560, 550] as [number, number, number, number]
}));

/** The popup of the fixture: its name box is the content element, as MapLibre's is. */
class Popup {
	private readonly el = document.createElement('div');
	private at = { x: 0, y: 0 };
	constructor({ className = '' }: { className?: string }) {
		this.el.className = `maplibregl-popup ${className}`;
		const content = document.createElement('div');
		content.className = 'maplibregl-popup-content';
		Object.assign(content.style, {
			position: 'absolute',
			left: '0',
			top: '0',
			width: '80px',
			height: '20px',
			transform: 'translate(-50%, -50%)'
		});
		this.el.append(content);
		Object.assign(this.el.style, { position: 'absolute', 'pointer-events': 'none' });
	}
	setLngLat([x, y]: [number, number]) {
		this.at = { x, y: y - NAME_LIFT };
		return this;
	}
	setText(text: string) {
		this.el.firstElementChild!.textContent = text;
		return this;
	}
	addTo(map: { getContainer(): HTMLElement }) {
		this.el.style.left = `${this.at.x}px`;
		this.el.style.top = `${this.at.y}px`;
		map.getContainer().append(this.el);
		return this;
	}
	getElement() {
		return this.el;
	}
	setOffset() {
		return this;
	}
	addClassName(name: string) {
		this.el.classList.add(name);
		return this;
	}
	removeClassName(name: string) {
		this.el.classList.remove(name);
		return this;
	}
	remove() {
		this.el.remove();
		return this;
	}
}

export const riverView = {
	mapId: 'italy-rivers',
	riverLines,
	targets,
	mapDef: {
		id: 'italy-rivers',
		name: 'Fixture rivers',
		country: 'Italy',
		attribution: '',
		tiles: '',
		targets,
		tourOrder: targets.map((t) => t.id),
		bounds: [40, 240, 560, 550] as [number, number, number, number],
		riverLines
	} as MapDefinition,
	/** Whether the fixture map's style has loaded, so its layers can be asked for. */
	loaded: false,
	/** The map's own listeners, by event type. */
	handlers: {} as Record<string, ((e: { point: { x: number; y: number } }) => void)[]>,
	/** A tap on the map, at a point of the container in px. */
	click(x: number, y: number) {
		for (const fn of riverView.handlers.click ?? []) fn({ point: { x, y } });
	},
	/** MapLibre reduced to the calls the views make. A tap reaches a course within 7 px. */
	createMap(container: HTMLElement) {
		Object.assign(container.style, { position: 'relative', width: '600px', height: '600px' });
		const canvas = document.createElement('canvas');
		container.append(canvas);
		// As MapLibre: the style's layers are in the map only once it has loaded,
		// a moment after it is made.
		let loaded = false;
		riverView.loaded = false;
		queueMicrotask(() => {
			loaded = true;
			riverView.loaded = true;
		});
		const map = {
			getContainer: () => container,
			getCanvasContainer: () => container,
			getCanvas: () => canvas,
			getLayer: (id: string) => (loaded && id === 'targets-river-hit' ? {} : undefined),
			once: (type: string, fn: () => void) => {
				if (type === 'load') queueMicrotask(fn);
			},
			on: (type: string, first: unknown, second?: unknown) => {
				// As MapLibre: a listener bound to a layer (on(type, layer, listener))
				// is handed the features under the event.
				const layer = second === undefined ? undefined : (first as string);
				const listener = (second === undefined ? first : second) as (e: never) => void;
				const call = layer
					? (e: { point: { x: number; y: number } }) =>
							listener({
								...e,
								features: map.queryRenderedFeatures(e.point, { layers: [layer] })
							} as never)
					: listener;
				(riverView.handlers[type] ??= []).push(call as never);
				return map;
			},
			off: () => map,
			queryRenderedFeatures: (at: { x: number; y: number }, options?: { layers?: string[] }) => {
				if (!options?.layers?.includes('targets-river-hit')) return [];
				const id = riverAt(riverLines, at, ([x, y]) => ({ x, y }), '', 7);
				return id ? [{ id, properties: { name: id } }] : [];
			},
			project: ([x, y]: [number, number]) => ({ x, y }),
			setFeatureState() {},
			easeTo: () => map,
			fitBounds: () => map,
			remove() {}
		};
		return { map, terrain: { setVisible: async () => {}, refreshLabels: () => {} } };
	},
	Popup
};
