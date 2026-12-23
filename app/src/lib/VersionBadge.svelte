<script lang="ts">
	import { mapNavHidden } from './mapPrefs.svelte';
	import { tutorialState } from './tutorial.svelte';

	let { onMap = false }: { onMap?: boolean } = $props();
	const hidden = $derived(onMap && mapNavHidden() && tutorialState().status === 'idle');
</script>

<!--
  Shown via +layout.svelte. On map routes it follows Hide/Show buttons (#315).
  (2026-09-13) that the release version/build be prominent in the app, not
  buried in a settings screen nobody opens. __APP_VERSION__/__BUILD_SHA__
  are injected at build time by vite.config.ts from the root package.json
  (kept in sync across all three shells by scripts/sync-version.mjs) and
  `git rev-parse --short HEAD`.
-->
<div class="version-badge" {hidden} title="Geoclick v{__APP_VERSION__}, build {__BUILD_SHA__}">
	v{__APP_VERSION__} · {__BUILD_SHA__}
</div>

<style>
	.version-badge {
		position: fixed;
		top: calc(env(safe-area-inset-top, 0px) + 2px);
		right: calc(env(safe-area-inset-right, 0px) + 0.5rem);
		max-width: calc(100vw - 1rem);
		bottom: auto;
		z-index: 20;
		font-family: ui-monospace, monospace;
		font-size: 0.7rem;
		color: var(--gc-muted, #8a8578);
		background: var(--gc-surface, rgba(255, 255, 255, 0.6));
		padding: 0.1rem 0.4rem;
		border-radius: 0.3rem;
		pointer-events: none;
		user-select: none;
	}
	/* Reserve a row above the map navigation and zoom controls at any text size. */
	:global(.maplibregl-control-container .maplibregl-ctrl-top-right) {
		top: calc(env(safe-area-inset-top, 0px) + 1.6rem);
	}
</style>
