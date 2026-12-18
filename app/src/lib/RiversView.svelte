<script lang="ts">
	import { onMount, tick } from 'svelte';
	import * as maplibregl from 'maplibre-gl';
	import 'maplibre-gl/dist/maplibre-gl.css';
	import { attemptMatch, createQuizSession, scoreSession } from '@geoclick/quiz-engine';
	import { asset } from './appPaths';
	import { getLanguage, t } from './i18n.svelte';
	import { followMapControlLanguage, mapControlLocale } from './mapControlsLanguage.svelte';
	import { mapFitPadding } from './mapFit';
	import { mapDisplayName } from './mapCatalog';
	import MapNav from './MapNav.svelte';
	import { riverAt } from './riverHit';
	import { riverMapFor, type RiverMapData } from './riverMaps';

	let { mapId }: { mapId: string } = $props();
	let container: HTMLDivElement;
	let map: maplibregl.Map | undefined;
	let data = $state.raw<RiverMapData>();
	let session = $state(createQuizSession([]));
	let targetIds = $state<string[]>([]);
	let index = $state(0);
	let answer = $state<'correct' | 'revealed'>();
	let status = $state<'loading' | 'ready' | 'error'>('loading');
	const currentId = $derived(targetIds[index]);
	const score = $derived(scoreSession(session));

	function riverName(id: string): string {
		const river = data?.rivers.features.find((feature) => feature.properties.id === id)?.properties;
		if (!river) return '';
		const language = getLanguage();
		return (language === 'en' ? river.name : river[language]) ?? river.name;
	}

	function startRound() {
		if (!data || !map) return;
		const targets = data.rivers.features.map(({ properties }) => properties);
		session = createQuizSession(targets);
		for (let i = targets.length - 1; i > 0; i--) {
			const j = Math.floor(Math.random() * (i + 1));
			[targets[i], targets[j]] = [targets[j], targets[i]];
		}
		targetIds = targets.map(({ id }) => id);
		index = 0;
		answer = undefined;
		map.removeFeatureState({ source: 'rivers' });
	}

	function submit(chosen?: string) {
		if (!map || !currentId || answer) return;
		session = attemptMatch(session, currentId, chosen);
		answer = chosen === currentId ? 'correct' : 'revealed';
		map.setFeatureState({ source: 'rivers', id: currentId }, { result: answer });
	}

	onMount(() => {
		const controller = new AbortController();
		void (async () => {
			const geography = riverMapFor(mapId);
			if (!geography) {
				status = 'error';
				return;
			}
			const response = await fetch(asset(`/rivers/${geography}.json`), {
				signal: controller.signal
			});
			if (!response.ok) throw new Error('Could not load rivers');
			const physical: RiverMapData = await response.json();
			if (controller.signal.aborted) return;
			data = physical;
			const rivers = physical.rivers.features.map(({ geometry, properties }) => ({
				geometry,
				id: properties.id
			}));
			map = new maplibregl.Map({
				container,
				bounds: physical.bounds,
				fitBoundsOptions: { padding: mapFitPadding(container) },
				locale: mapControlLocale(),
				renderWorldCopies: false,
				attributionControl: { compact: true, customAttribution: 'Natural Earth · MapLibre' },
				style: {
					version: 8,
					sources: {
						water: { type: 'geojson', data: physical.water },
						cities: { type: 'geojson', data: physical.cities },
						rivers: { type: 'geojson', data: physical.rivers, promoteId: 'id' }
					},
					layers: [
						{ id: 'land', type: 'background', paint: { 'background-color': '#f4eeda' } },
						{
							id: 'water',
							type: 'fill',
							source: 'water',
							paint: { 'fill-color': '#c5dcea' }
						},
						{
							id: 'cities',
							type: 'circle',
							source: 'cities',
							paint: { 'circle-color': '#756d61', 'circle-opacity': 0.62, 'circle-radius': 2.5 }
						},
						{
							id: 'rivers',
							type: 'line',
							source: 'rivers',
							layout: { 'line-cap': 'round', 'line-join': 'round' },
							paint: {
								'line-color': [
									'match',
									['feature-state', 'result'],
									'correct',
									'#187746',
									'revealed',
									'#a94622',
									'#326a96'
								],
								'line-width': [
									'case',
									['!=', ['coalesce', ['feature-state', 'result'], ''], ''],
									4,
									2
								]
							}
						}
					]
				}
			});
			if (import.meta.env.DEV) {
				const browser = window as Window & { __map?: maplibregl.Map };
				browser.__map = map;
				map.once('remove', () => {
					if (browser.__map === map) delete browser.__map;
				});
			}
			map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
			followMapControlLanguage(map);
			map.once('load', () => {
				startRound();
				status = 'ready';
				void tick().then(() =>
					map?.fitBounds(physical.bounds, {
						padding: mapFitPadding(container),
						duration: 0
					})
				);
			});
			map.on('click', ({ point, originalEvent }) => {
				const activeMap = map;
				if (!activeMap || status !== 'ready' || !currentId || answer) return;
				const hit = riverAt(
					rivers,
					point,
					(position) => activeMap.project(position),
					currentId,
					originalEvent instanceof MouseEvent && matchMedia('(pointer: fine)').matches ? 8 : 13
				);
				if (hit) submit(hit);
			});
		})().catch((error: unknown) => {
			if (!controller.signal.aborted) {
				console.error(error);
				status = 'error';
			}
		});
		return () => {
			controller.abort();
			map?.remove();
			map = undefined;
		};
	});
</script>

<div class="river-view">
	<div class="river-map" bind:this={container}></div>
	<div class="river-overlay">
		<MapNav {mapId} mapName={mapDisplayName(mapId)} active="rivers">
			{#snippet controls()}
				<div class="prompt" aria-live="polite">
					{#if status === 'error'}
						<p>{t('rivers.unavailable')}</p>
					{:else if status === 'loading'}
						<p>{t('nav.loading')}</p>
					{:else if currentId}
						<p>
							{t(
								answer === 'correct'
									? 'rivers.correct'
									: answer === 'revealed'
										? 'rivers.revealed'
										: 'rivers.find',
								{ name: riverName(currentId) }
							)}
							<span class="count">{index + 1}/{targetIds.length}</span>
						</p>
						{#if answer}
							<button
								type="button"
								onclick={() => {
									index += 1;
									answer = undefined;
								}}
							>
								{t('rivers.next')}
							</button>
						{:else}
							<button type="button" onclick={() => submit()}>{t('rivers.show')}</button>
						{/if}
					{:else}
						<p>{t('rivers.score', { correct: score.perfect, total: score.total })}</p>
						<button type="button" onclick={startRound}>{t('rivers.again')}</button>
					{/if}
				</div>
			{/snippet}
		</MapNav>
	</div>
</div>

<style>
	.river-view {
		position: relative;
		height: 100dvh;
	}
	.river-map {
		position: absolute;
		inset: 0;
	}
	.river-overlay {
		position: absolute;
		inset: 0 0 auto;
		z-index: 1;
		pointer-events: none;
	}
	.river-overlay :global(.nav-overlay) {
		pointer-events: auto;
	}
	.prompt {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem;
		padding: 0.375rem 0.5rem;
		background: var(--gc-surface, white);
		border-radius: 0.625rem;
	}
	.prompt p {
		margin: 0;
		font-weight: 650;
	}
	.count {
		font-variant-numeric: tabular-nums;
		margin-inline-start: 0.35rem;
	}
	.prompt button {
		min-height: 2rem;
	}
</style>
