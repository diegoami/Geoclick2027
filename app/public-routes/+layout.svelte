<script lang="ts">
	import '../src/app.css';
	import '../src/appearance.css';
	import AppearanceSettings from '$lib/AppearanceSettings.svelte';
	import { onMount } from 'svelte';
	import { afterNavigate, goto } from '$app/navigation';
	import { initializeBrowserAccount, accountRevision } from '$lib/account.svelte';
	import { setRouteLanguage } from '$lib/i18n.svelte';
	import { LANGUAGE_METADATA } from '$lib/i18n/languages';
	import { languageForPath, legacyTarget } from '$lib/public/registry';
	import favicon from '$lib/assets/favicon.svg';

	let { children } = $props();

	onMount(() => {
		void initializeBrowserAccount();
		const restoreHash = () => {
			if (location.hash.startsWith('#/map/')) {
				const destination = legacyTarget(location.pathname, location.hash) ?? '/404';
				void goto(destination, { replaceState: true });
			} else if (location.pathname.replace(/\/$/, '') === '/Geoclick2027') {
				void goto('/', { replaceState: true });
			}
		};
		restoreHash();
		window.addEventListener('hashchange', restoreHash);
		return () => window.removeEventListener('hashchange', restoreHash);
	});
	afterNavigate(({ to }) => {
		if (to) {
			const language = languageForPath(to.url.pathname);
			setRouteLanguage(language);
			document.documentElement.lang = LANGUAGE_METADATA[language].locale;
		}
	});
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

{#key accountRevision()}{@render children()}{/key}
<AppearanceSettings />

<style>
	:global(body) {
		--public-paper: var(--gc-page, #f3efe4);
		--public-surface: var(--gc-surface);
		--public-ink: var(--gc-text);
		--public-muted: var(--gc-muted);
		--public-rule: var(--gc-border);
		--public-band: #16352f;
		--public-band-ink: #fffaf0;
		--public-band-rule: #769788;
		--public-focus: #f1c986;
		--public-display: Georgia, 'Times New Roman', serif;
		margin: 0;
		font-family: system-ui, sans-serif;
		color: var(--public-ink);
		background: var(--public-paper);
	}
	:global(html[data-scheme]:not([data-scheme='classic']) body) {
		--public-band: var(--gc-surface);
		--public-band-ink: var(--gc-text);
		--public-band-rule: var(--gc-border);
		--public-focus: var(--gc-accent);
	}
	:global(body a) {
		color: var(--public-ink);
	}
</style>
