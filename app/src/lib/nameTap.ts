// Which place a tap on the map names (#393).
//
// On a Rivers map a name is set at the middle of its course, and the
// collision pass moves it from there when names would overlap. Only the
// course, 14 px wide, answered a tap: a tap on the name did nothing, and a
// tap beside the name opened a neighbouring river. So the name under the tap
// counts first, and only a tap on no name asks for the place drawn under it.
//
// The names keep taking no pointer input themselves (labelMagnify.ts, FT-18):
// a drag that starts on a name still moves the map. This only reads where the
// tap fell.

import { labelAt } from './labelMagnify';
import type { StretchedNames } from './stretchedNames';

/** A map event's point in page coordinates: MapLibre counts from the map container's corner. */
export function pagePoint(
	container: HTMLElement,
	point: { x: number; y: number }
): { x: number; y: number } {
	const box = container.getBoundingClientRect();
	return { x: box.left + point.x, y: box.top + point.y };
}

/**
 * The place whose name lies under a page point. `labels` are the names drawn
 * as popups, by place; `stretched` the region names drawn along their region.
 * Undefined when the point is on no name.
 */
export function namedAt(
	container: HTMLElement,
	at: { x: number; y: number },
	labels: ReadonlyMap<string, { getElement(): Element | null | undefined }>,
	stretched?: StretchedNames
): string | undefined {
	const label = labelAt(container, at.x, at.y);
	if (!label) return undefined;
	const popup = label.closest('.maplibregl-popup') ?? label;
	for (const [id, candidate] of labels) if (candidate.getElement() === popup) return id;
	return stretched?.idOf(label);
}

/**
 * The layers that answer for the place under a tap: the Rivers map's
 * invisible course, or the polygon layer and the point maps' invisible HIT
 * layer. The hover cursor is bound to them when the map is made.
 */
export const HIT_LAYERS = {
	river: ['targets-river-hit'],
	place: ['targets-fill', 'targets-hit']
};

/**
 * Those of them the map's style has. Asked for at the tap: a style's layers
 * are not in the map yet when it is made, and asking
 * `queryRenderedFeatures` for a layer the style lacks is an error.
 */
export function hitLayersOf(map: { getLayer(id: string): unknown }, river: boolean): string[] {
	return (river ? HIT_LAYERS.river : HIT_LAYERS.place).filter((id) => map.getLayer(id));
}
