<script lang="ts">
	// Authored EN/DE/IT manuals are rendered at build time and bundled offline.
	import { asset } from '$lib/appPaths';
	import { getLanguage, t } from '$lib/i18n.svelte';
	import PageBar from '$lib/PageBar.svelte';
	import { dispatch } from '$lib/tutorial.svelte';

	let manualLanguage = $derived.by(() => {
		const language = getLanguage();
		return language === 'de' || language === 'it' ? language : 'en';
	});

	let html = $state('');
	let failed = $state(false);

	$effect(() => {
		const language = manualLanguage;
		const controller = new AbortController();
		html = '';
		failed = false;
		void (async () => {
			try {
				const manualUrl = asset(`/manual/${language}.html`);
				const res = await fetch(manualUrl, { signal: controller.signal });
				if (!res.ok) throw new Error(String(res.status));
				const text = await res.text();
				// Portable fragments use paths relative to their own manual file.
				// Resolve them before embedding the fragment in the app's entry page.
				const manualDocument = new DOMParser().parseFromString(text, 'text/html');
				const baseUrl = res.url || new URL(manualUrl, document.baseURI).href;
				for (const image of manualDocument.querySelectorAll('img[src]')) {
					const source = image.getAttribute('src');
					if (source) image.setAttribute('src', new URL(source, baseUrl).href);
				}
				if (!controller.signal.aborted) html = manualDocument.body.innerHTML;
			} catch {
				if (!controller.signal.aborted) failed = true;
			}
		})();
		return () => controller.abort();
	});
</script>

<svelte:head><title>{t('about.manual')} · Geoclick</title></svelte:head>

<PageBar title={t('about.manual')} />

<main>
	<button class="start-tutorial" type="button" onclick={() => dispatch({ type: 'start' })}>
		{t('home.nudge.start')}
	</button>
	{#if failed}
		<p class="note">{t('manual.loadFailed')}</p>
	{:else}
		<article class="manual" lang={manualLanguage}>
			<!-- eslint-disable-next-line svelte/no-at-html-tags -- our own manual, rendered at build time -->
			{@html html}
		</article>
	{/if}
</main>

<style>
	:global(body) {
		min-height: 100vh;
		background: linear-gradient(160deg, #e3f0e6 0%, #dce6f2 45%, #f7ecd9 100%) fixed;
	}
	main {
		max-width: 46rem;
		margin: 1.5rem auto 4rem;
		padding: 0 1rem;
		font-family: system-ui, sans-serif;
		color: var(--gc-text, #1c2b22);
		line-height: 1.55;
	}
	.start-tutorial {
		display: inline-flex;
		align-items: center;
		min-height: 44px;
		margin-bottom: 0.75rem;
		padding: 0.4rem 1rem;
		border: 1px solid var(--gc-accent, #b5691f);
		border-radius: 0.5rem;
		background: var(--gc-accent-soft, #fbf4ec);
		color: var(--gc-text, #1c2b22);
		font: inherit;
		font-weight: 700;
		cursor: pointer;
	}
	.start-tutorial:hover,
	.start-tutorial:focus-visible {
		outline: 2px solid var(--gc-accent, #b5691f);
		outline-offset: 2px;
	}
	.manual {
		overflow-wrap: anywhere;
	}
	.manual :global(pre) {
		max-width: 100%;
		overflow-x: auto;
	}
	.note {
		background: var(--gc-surface, #fff);
		border-radius: 0.5rem;
		padding: 0.6rem 0.9rem;
		font-size: 0.9rem;
	}
	.manual :global(h1),
	.manual :global(h2),
	.manual :global(h3) {
		font-family: Georgia, 'Times New Roman', serif;
		line-height: 1.25;
		scroll-margin-top: 4.5rem;
	}
	.manual :global(h1) {
		font-size: 1.8rem;
	}
	.manual :global(h2) {
		margin-top: 2.2rem;
		font-size: 1.4rem;
	}
	.manual :global(h3) {
		font-size: 1.1rem;
	}
	.manual :global(a) {
		overflow-wrap: anywhere;
		color: var(--gc-accent, #b5691f);
		text-underline-offset: 2px;
	}
	.manual :global(img) {
		display: block;
		max-width: 100%;
		height: auto;
		margin: 0.8rem auto;
		border-radius: 0.5rem;
		box-shadow: 0 1px 6px rgba(0, 0, 0, 0.2);
	}
	.manual :global(table) {
		display: block;
		overflow-x: auto;
		border-collapse: collapse;
		font-size: 0.9rem;
	}
	.manual :global(th),
	.manual :global(td) {
		border: 1px solid var(--gc-border, #c9d3cc);
		padding: 0.3rem 0.55rem;
		text-align: left;
		vertical-align: top;
	}
	.manual :global(code) {
		font-family: ui-monospace, monospace;
		font-size: 0.9em;
		background: var(--gc-surface, rgba(255, 255, 255, 0.7));
		padding: 0 0.2em;
		border-radius: 0.2em;
	}
	.manual :global(blockquote) {
		margin: 1rem 0;
		padding: 0.1rem 1rem;
		border-left: 4px solid var(--gc-accent, #b5691f);
		background: var(--gc-surface, rgba(255, 255, 255, 0.6));
	}
</style>
