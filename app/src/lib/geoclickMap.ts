// Shared map-bootstrapping logic used by both the free-explore viewer
// (MapView.svelte) and the guided tour player (TourView.svelte).

import * as maplibregl from 'maplibre-gl';
import type { StyleSpecification } from 'maplibre-gl';
import { asset } from '$lib/appPaths';
import { mapCountry } from './mapCatalog';
import {
	fetchRiverMapData,
	isRiverMap,
	makeRiverMapDefinition,
	riverMapStyle,
	targetFeature
} from './riverMaps';
import { fetchMapResource } from './mapResource';
import { enableLabelMagnify } from './labelMagnify';
import { enableLabelCollision } from './labelCollision';
import { isNativeShell } from './platform';
import { overallExtent, type MapDefinition } from './mapDefinition';
import { mapFitPadding } from './mapFit';
import { TerrainLayer } from './terrainLayer';
import { HideButtonsControl } from './hideButtonsControl.svelte';
import { tutorialMapGesture } from './tutorial.svelte';
import { ensurePmtilesProtocol, registerTilesArchive } from './pmtilesSource';
import { styleForMapFamily } from './mapFamilyStyle';
import { needsMatchedNames } from './geography/displayNames';
import { followMapControlLanguage, mapControlLocale } from './mapControlsLanguage.svelte';

export async function fetchMapDefAndStyle(
	mapId: string
): Promise<{ mapDef: MapDefinition; style: StyleSpecification }> {
	if (isRiverMap(mapId)) {
		const data = await fetchRiverMapData(mapId);
		return {
			mapDef: makeRiverMapDefinition(mapId, mapCountry(mapId) ?? mapId, data),
			style: riverMapStyle(data)
		};
	}
	// Registers the pmtiles:// protocol before any style referencing it is
	// handed to MapLibre. registerTilesArchive below calls this too, but only
	// on the native shells.
	ensurePmtilesProtocol();
	// asset() prefixes kit.paths.base (or paths.assets) - a bare "/maps/..."
	// 404s as soon as the app is served under a subpath (e.g. GitHub Pages).
	const [mapDefRes, baseStyleRes] = await Promise.all([
		fetchMapResource(mapId, 'map.json'),
		fetch(asset('/styles/base.json'))
	]);
	if (!mapDefRes.ok || !baseStyleRes.ok) {
		throw new Error(`Could not load map "${mapId}".`);
	}
	const mapDef: MapDefinition = await mapDefRes.json();
	const baseStyle = await baseStyleRes.json();
	if (needsMatchedNames(mapDef.targets)) {
		const { withMatchedNames } = await import('./geography/matchedNames');
		mapDef.targets = mapDef.targets.map(withMatchedNames);
	}

	// pmtiles needs an absolute URL; new URL() keeps it absolute while honouring
	// the base path (and stays correct if asset() ever returns a full CDN URL).
	const tilesUrl = new URL(asset(`/maps/${mapId}/tiles.pmtiles`), location.origin).href;
	if (await isNativeShell()) {
		await registerTilesArchive(tilesUrl);
	}

	const style: StyleSpecification = {
		...baseStyle,
		sources: {
			...baseStyle.sources,
			targets: {
				...baseStyle.sources.targets,
				url: `pmtiles://${tilesUrl}`
			}
		}
	};
	return { mapDef, style: styleForMapFamily(style, mapDef) };
}

/**
 * On a narrow screen MapLibre opens the credit spread across the bottom of
 * the map and folds it behind its (i) only on the first drag - over the
 * Quiz's names until then. It starts folded instead, as MapLibre leaves it
 * after that drag; the (i) still opens it (tablet play, 2026-09-24). Watched
 * rather than done on an event: MapLibre marks the credit compact only once
 * its text has come in from the sources, and no map event lines up with it.
 */
export function foldCreditOnNarrowScreens(map: maplibregl.Map, container: HTMLElement): void {
	const credit = container.querySelector<HTMLElement>('.maplibregl-ctrl-attrib');
	if (!credit) return;
	const fold = () => {
		if (!credit.classList.contains('maplibregl-compact-show')) return false;
		credit.classList.remove('maplibregl-compact-show');
		return true;
	};
	if (fold()) return;
	const observer = new MutationObserver(() => {
		if (fold()) observer.disconnect();
	});
	observer.observe(credit, { attributes: true, attributeFilter: ['class'] });
	// On a wide screen it never goes compact, and the watch ends with the map.
	map.once('remove', () => observer.disconnect());
}

export function createMap(
	container: HTMLDivElement,
	mapDef: MapDefinition,
	style: StyleSpecification
): { map: maplibregl.Map; terrain: TerrainLayer | undefined } {
	ensurePmtilesProtocol();
	container.classList.toggle('geoclick-river-map', !!mapDef.riverLines);
	const map = new maplibregl.Map({
		container,
		locale: mapControlLocale(),
		style,
		bounds: overallExtent(mapDef),
		renderWorldCopies: !isRiverMap(mapDef.id),
		// The map bar is already on screen, so the opening fit can keep the
		// whole map clear of it (FT-25).
		fitBoundsOptions: { padding: mapFitPadding(container) },
		// The map's own credit, behind the attribution control's (i). The
		// tileset carries it as well, but the pmtiles source never passes it
		// on - which did not matter while every map was public domain, and
		// does for a map from a register with an attribution licence (#39:
		// Germany's Kreise, dl-de/by-2-0).
		attributionControl: {
			// Detailed boundary licences must not spread across the learning card.
			compact: true,
			customAttribution: ['<a href="https://maplibre.org/">MapLibre</a>', mapDef.attribution]
		}
	});
	foldCreditOnNarrowScreens(map, container);
	map.addControl(new maplibregl.NavigationControl(), 'top-right');
	followMapControlLanguage(map);
	// Under the zoom buttons: hides the map bar for a clear map (tablet play).
	map.addControl(new HideButtonsControl(), 'top-right');
	// The tutorial rings the +/- buttons in its zoom-and-pan step (FT-11).
	container
		.querySelector('.maplibregl-ctrl-top-right .maplibregl-ctrl-group')
		?.setAttribute('data-tutorial', 'zoom-control');

	// Each target's adjacency-aware colour slot (GC-032) is read by base.json
	// through feature-state, so recolouring never means rebuilding tiles.
	// 'style.load' is the earliest moment setFeatureState is legal (the source
	// exists) and it comes before the first tile paints - so there is no flash of
	// the fallback colour, unlike waiting for 'load'. Other feature-state keys
	// (quizCorrect, highlighted...) are merged, not replaced, so views that set
	// those later don't disturb it.
	const applyColorIndex = () => {
		for (const target of mapDef.targets) {
			if (target.colorIndex === undefined) continue;
			map.setFeatureState(targetFeature(mapDef.id, target.name), { colorIndex: target.colorIndex });
		}
	};
	map.on('style.load', applyColorIndex);
	if (map.isStyleLoaded()) applyColorIndex();

	// The tutorial's zoom-and-pan step (FT-11) waits for the player's own
	// gesture, and a move counts once it ends. Which events carry the
	// player's input differs: the +/- buttons pass it on every move event,
	// but a wheel zoom only on MapLibre's own 'wheel' event (its moves come
	// from an easing animation), so both are watched. A drag and a touch
	// pinch or pan start with 'dragstart' / 'touchstart'. The map's opening
	// fit has none of these.
	//
	// Here rather than in one view: the step moved from the Overview to the
	// map's own screen in FT-40 and the wiring did not move with it, so the
	// tutorial stuck on step 2 with nothing to say why. tutorialMapGesture()
	// does nothing when no tutorial is running, so every view can report.
	let playerMove = false;
	const byPlayer = (e: { originalEvent?: unknown }) => {
		if (e.originalEvent) playerMove = true;
	};
	map.on('wheel', byPlayer);
	map.on('dragstart', byPlayer);
	map.on('touchstart', byPlayer);
	map.on('move', byPlayer);
	map.on('moveend', () => {
		if (playerMove) tutorialMapGesture();
		playerMove = false;
	});

	// Sea, rivers and named terrain (FT-33). The layer is built here so every
	// screen gets the same one, but WHEN it is shown is the view's business:
	// each one runs an $effect on the stored preference, so pressing Terrain
	// in the map bar updates whatever map is open. This used to be a registry
	// of live maps in this module with a refreshTerrain() the button called,
	// which broke as soon as terrainLayer.ts imported back into this file -
	// see pmtilesSource.ts for what that cycle did.
	const terrain = isRiverMap(mapDef.id)
		? undefined
		: new TerrainLayer(map, mapDef.id, mapDef.targets[0]?.type === 'city');
	map.once('remove', () => terrain?.destroy());

	// Magnify a name label under the mouse (FT-02) or on a tap (FT-03). Labels
	// take no pointer input, so drags on them move the map (FT-18).
	map.once('remove', enableLabelMagnify(container));
	// Names never overlap (FT-23): whatever names a view draws, the ones that
	// don't fit are hidden until the player zooms in far enough for them. Every
	// town's dot counts, named or not - a quiz's unsolved ones too (FT-63).
	// Popups are drawn on the world copy nearest the view (MapLibre's
	// smartWrap), so after a pan past 180 degrees the projection follows.
	const project = ([lng, lat]: [number, number]) =>
		map.project([lng + 360 * Math.round((map.getCenter().lng - lng) / 360), lat]);
	const towns = mapDef.targets.filter((t) => t.type === 'city').map((t) => t.centroid);
	map.once(
		'remove',
		enableLabelCollision(map, container, {
			project,
			dots: () => towns.map(project),
			riverCourses: mapDef.riverLines?.flatMap((river) => river.geometry.coordinates)
		})
	);

	if (import.meta.env.DEV && typeof window !== 'undefined') {
		// Debug/test aid, on the dev server only (it used to ship to every user
		// of the production build): lets a browser check, or a person in the
		// console, drive the real map of whichever view is open - e.g.
		// map.project(lngLat) for the screen position of a place.
		(window as unknown as { __map?: maplibregl.Map }).__map = map;
	}
	return { map, terrain };
}
