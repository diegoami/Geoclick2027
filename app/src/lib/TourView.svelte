<script lang="ts">
	import { onMount, onDestroy, untrack } from 'svelte';
	import * as maplibregl from 'maplibre-gl';
	import 'maplibre-gl/dist/maplibre-gl.css';
	import { fetchMapDefAndStyle, createMap } from './geoclickMap';
	import { longitudeNear } from '@geoclick/quiz-engine';
	import { targetFeature } from './riverMaps';
	import type { TerrainLayer } from './terrainLayer';
	import { followTerrainLanguage } from './terrainLanguage.svelte';
	import { terrainShown } from './mapPrefs.svelte';
	import { mapFitPadding } from './mapFit';
	import MapNav from './MapNav.svelte';
	import { getLanguage, t } from './i18n.svelte';
	import { targetName } from './targetName';
	import { mapDisplayName } from './mapCatalog';
	import { fetchTour, type Tour } from './tour';
	import { defaultTourSpeed } from './tourSpeed';
	import { DOT_CLEARANCE_PX, registerLabel } from './labelCollision';
	import type { MapDefinition, Target } from './mapDefinition';
	import FactCard from './FactCard.svelte';
	import ChartMapShell from './ChartMapShell.svelte';
	import { publishBottomOverlay } from './mapBottomOverlay';
	import { fetchFacts, placeFacts, type Facts, type PlaceFacts } from './facts';
	import TourControls from './TourControls.svelte';
	import { StretchedNames } from './stretchedNames';

	let { mapId }: { mapId: string } = $props();

	let container: HTMLDivElement;
	// $state so the effect below runs once the controls render with the tour.
	let controlsEl = $state<HTMLDivElement>();
	// Lifts the map's credit line above the controls (mapBottomOverlay.ts).
	$effect(() => {
		if (controlsEl) return publishBottomOverlay(controlsEl);
	});
	let map: maplibregl.Map | undefined;
	let stretched: StretchedNames | undefined;
	// Sea, rivers and named terrain (FT-33). The $effect below follows the
	// map bar's Terrain button, which only writes the preference.
	let terrain = $state<TerrainLayer | undefined>(undefined);
	let popup: maplibregl.Popup | undefined;
	let advanceTimer: ReturnType<typeof setTimeout> | undefined;

	let mapDef = $state<MapDefinition | undefined>(undefined);
	let tour = $state<Tour | undefined>(undefined);
	let error = $state<string | undefined>(undefined);
	let stepIndex = $state(0);
	let playing = $state(true);
	let mapReady = false;
	let finished = $state(false);
	let speed = $state(1);

	const BASE_FLIGHT_MS = 1200;
	// Air around the place a stop is looking at, on top of whatever the view
	// furniture already takes (mapFitPadding adds its own margin).
	const STOP_MARGIN_PX = 40;
	// Above every other label: the tour is showing this one name on purpose.
	const TOUR_NAME_PRIORITY = 1000;
	// A point target's bbox is degenerate (see mapDefinition.ts) - fitting
	// to it would zoom to the map's max zoom with no sense of "looking at
	// one city". flyTo to a fixed zoom instead. Tuned against italy-towns-
	// 100k's actual Trento, not guessed and left: zoom 10 left a marker
	// floating alone with nothing else visible (there's no base map layer,
	// so "context" only ever comes from other targets/lakes being in
	// frame) - zoom 7 keeps several neighboring cities and a nearby lake
	// shape in view, giving an actual sense of place. See MAPS.md's
	// "Point-target implementation" section.
	const POINT_TOUR_ZOOM = 7;

	// The fact box (FT-35), following the tour a step at a time. This is what
	// `TourStep.narration` was declared for in iteration 6 and never filled:
	// the narration is the place's own fact, so there is nothing to author.
	let facts = $state<Facts>({});
	// Picked once per step rather than derived from currentTarget: choosing a
	// name-fact advances that place's rotation (FT-36), and a $derived would
	// advance it again on every unrelated re-render.
	let tourFacts = $state<PlaceFacts>({});

	let currentTarget = $derived.by((): Target | undefined => {
		if (!mapDef || !tour) return undefined;
		const step = tour.steps[stepIndex];
		return step ? mapDef.targets.find((t) => t.id === step.targetId) : undefined;
	});

	function clearHighlight(name: string | undefined) {
		if (!map || !name) return;
		map.setFeatureState(targetFeature(mapId, name), { highlighted: false });
	}

	function showStep(index: number) {
		if (!mapReady) {
			stepIndex = index;
			return;
		}
		if (!map || !mapDef || !tour) return;
		const step = tour.steps[index];
		if (!step) return;
		const target = mapDef.targets.find((t) => t.id === step.targetId);
		if (!target) return;

		const previousTargetId = currentTarget?.id;
		clearHighlight(currentTarget?.name);
		stepIndex = index;
		if (previousTargetId && previousTargetId !== target.id) stretched?.delete(previousTargetId);
		finished = false;
		// A new stop is a new encounter with the place, so its name-fact moves
		// on: a second run of the tour tells you something different.
		tourFacts = placeFacts(mapId, target.id, facts[target.id]);

		map.setFeatureState(targetFeature(mapId, target.name), { highlighted: true });
		const flightDuration = Math.max(150, BASE_FLIGHT_MS / speed);
		// Frame the stop in the space the map bar and the controls leave, not
		// in the whole canvas (FT-25) - otherwise a northern target flies to
		// a spot half-covered by the bar.
		const padding = mapFitPadding(container, { top: STOP_MARGIN_PX, bottom: STOP_MARGIN_PX });
		if (target.type === 'city') {
			const [lng, lat] = target.centroid;
			map.flyTo({
				center: [mapDef.wrapLongitude ? longitudeNear(lng, map.getCenter().lng) : lng, lat],
				zoom: POINT_TOUR_ZOOM,
				padding,
				duration: flightDuration
			});
		} else {
			map.fitBounds(target.bbox, { padding, duration: flightDuration });
		}

		popup ??= new maplibregl.Popup({
			closeButton: false,
			closeOnClick: false,
			anchor: 'center',
			className: 'geoclick-popup'
		});
		const [lon, lat] = target.centroid;
		popup.setLngLat([lon, lat]).setText(targetName(target)).addTo(map);
		// One popup follows the tour from step to step, so the region style
		// goes on and off with the target (FT-74): a town keeps its pill.
		// After addTo, because MapLibre drops a class set before the popup
		// has its element.
		if (target.type === 'city') popup.removeClassName('geoclick-region-name');
		else popup.addClassName('geoclick-region-name');
		// The tour shows one name at a time, and that name is the whole point of
		// the step: it outranks anything else on the map, and on a towns map it
		// sits beside the dot rather than on it (FT-24).
		registerLabel(popup, {
			priority: TOUR_NAME_PRIORITY,
			beside: target.type === 'city' ? DOT_CLEARANCE_PX : undefined
		});
		if (target.spine && target.type !== 'city')
			stretched?.set(target.id, {
				name: targetName(target),
				spine: target.spine,
				tier: 'asked',
				popup
			});

		scheduleAdvance(step.dwellMs);
	}

	function cancelAdvance() {
		clearTimeout(advanceTimer);
		advanceTimer = undefined;
	}

	function scheduleAdvance(dwellMs: number) {
		cancelAdvance();
		if (!playing || !mapReady) return;
		advanceTimer = setTimeout(() => {
			advanceTimer = undefined;
			if (playing) advance();
		}, dwellMs / speed);
	}

	function setSpeed(newSpeed: number) {
		speed = newSpeed;
		// Restarts the current step's countdown at the new speed, rather than
		// trying to preserve exact elapsed progress - simple, and the only
		// visible effect is the timing (no re-flying or re-popup).
		if (tour) {
			const step = tour.steps[stepIndex];
			if (step) scheduleAdvance(step.dwellMs);
		}
	}

	function advance() {
		if (!tour) return;
		if (stepIndex + 1 >= tour.steps.length) {
			if (!playing) return;
			cancelAdvance();
			finished = true;
			playing = false;
			return;
		}
		showStep(stepIndex + 1);
	}

	function back() {
		if (stepIndex > 0) showStep(stepIndex - 1);
	}

	function togglePlay() {
		if (finished) {
			playing = true;
			showStep(0);
			return;
		}
		playing = !playing;
		if (playing) showStep(stepIndex);
		else cancelAdvance();
	}

	// Show or hide the Terrain layer as the preference changes (FT-33). An
	// $effect rather than a call from the button: the button has no idea
	// which map is open, and the preference is $state, so this is the
	// ordinary Svelte way to follow it.
	$effect(() => {
		const shown = terrainShown();
		terrain?.setVisible(shown).catch((e) => {
			// A missing or unreadable terrain.pmtiles must never break the map
			// the player came for.
			console.error('Could not show the terrain layer:', e);
		});
	});

	// A language switch has to reach the terrain names too (FT-53); the
	// helper reads getLanguage() so the subscription exists even on a map's
	// first open, when the labels are drawn after an await.
	followTerrainLanguage(() => terrain);
	onMount(() => {
		let cancelled = false;

		(async () => {
			const [{ mapDef: loadedMapDef, style }, loadedTour] = await Promise.all([
				fetchMapDefAndStyle(mapId),
				fetchTour(mapId)
			]);
			if (cancelled) return;
			mapDef = loadedMapDef;
			tour = loadedTour;
			fetchFacts(mapId).then((loaded) => {
				if (!cancelled) facts = loaded;
			});
			// Big maps start faster so the tour fits ~3 minutes (GC-033); the speed
			// menu below still overrides it.
			speed = defaultTourSpeed(loadedTour.steps);

			({ map, terrain } = createMap(container, loadedMapDef, style));
			if (loadedMapDef.targets.some((target) => target.spine && target.type !== 'city'))
				stretched = new StretchedNames(map);
			map.once('load', () => {
				if (cancelled) return;
				mapReady = true;
				if (!finished) showStep(stepIndex);
			});
		})().catch((e) => {
			error = e instanceof Error ? e.message : String(e);
		});

		return () => {
			cancelled = true;
		};
	});

	// A new language renames the step's name on the map (#71).
	$effect(() => {
		const language = getLanguage();
		untrack(() => {
			if (popup && currentTarget) {
				const shown = targetName(currentTarget, language);
				popup.setText(shown);
				if (currentTarget.spine && currentTarget.type !== 'city')
					stretched?.set(currentTarget.id, {
						name: shown,
						spine: currentTarget.spine,
						tier: 'asked',
						popup
					});
			}
		});
	});

	onDestroy(() => {
		cancelAdvance();
		popup?.remove();
		stretched?.destroy();
		map?.remove();
	});
</script>

<div class="tour-view" data-map-fit-root>
	{#if error}
		<p class="error">{t('map.loadFailed')}</p>
	{:else}
		<MapNav {mapId} mapName={mapDisplayName(mapId) ?? mapDef?.name} active="tour" />

		<!-- The step's own fact, above the controls (FT-35). No close button:
		     the tour drives it, and it changes with every step. -->
		{#if currentTarget}
			<FactCard
				name={targetName(currentTarget)}
				fact={facts[currentTarget.id]}
				origin={tourFacts.origin}
				extra={tourFacts.extra}
				bottom="calc(var(--map-bottom-overlay, 4.25rem) + 0.75rem)"
			/>
		{/if}

		{#if tour}
			<div class="controls" data-map-overlay="bottom" bind:this={controlsEl}>
				<TourControls
					{stepIndex}
					stepCount={tour.steps.length}
					{playing}
					{finished}
					{speed}
					onback={back}
					ontoggleplay={togglePlay}
					onadvance={advance}
					onsetspeed={setSpeed}
					{mapId}
				/>
			</div>
		{/if}
	{/if}
	<ChartMapShell>
		<div class="container" bind:this={container}></div>
	</ChartMapShell>
</div>

<style>
	.tour-view {
		position: relative;
		width: 100%;
		height: 100vh;
		height: var(--gc-activity-height, 100dvh);
	}
	.controls {
		position: absolute;
		bottom: 1.5rem;
		left: 50%;
		transform: translateX(-50%);
		z-index: 1;
		max-width: calc(100% - 1rem);
	}
	.error {
		position: relative;
		z-index: 2;
		padding: 1rem;
		font-family: system-ui, sans-serif;
		color: var(--gc-danger, #a33);
	}
</style>
