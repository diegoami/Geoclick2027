<script lang="ts">
	import { page } from '$app/state';
	import { browser } from '$app/environment';
	import { afterNavigate } from '$app/navigation';
	import { provideActivityHost, type ActivityMode } from '$lib/activityHost';
	import { setRouteLanguage } from '$lib/i18n.svelte';
	import { LANGUAGE_METADATA, type Language } from '$lib/i18n/languages';
	import { tForLanguage } from '$lib/i18n/messages';
	import type QuizView from '$lib/QuizView.svelte';
	import PublicHead from './PublicHead.svelte';
	import { publicCopy } from './copy';
	import type { MapPageData } from './pageData';
	import { activityMode, activityModes, activityUrl, cataloguePath, routeForMap } from './registry';

	let { data }: { data: MapPageData } = $props();
	const loaders = {
		quiz: () => import('$lib/QuizView.svelte'),
		learn: () => import('$lib/MapView.svelte'),
		overview: () => import('$lib/OverviewView.svelte'),
		tour: () => import('$lib/TourView.svelte')
	};
	const modeKeys = {
		quiz: 'nav.quiz',
		learn: 'nav.explore',
		overview: 'nav.overview',
		tour: 'nav.tour'
	} as const;
	const mode = $derived(browser ? activityMode(page.url.searchParams.get('mode')) : 'quiz');
	const copy = $derived(publicCopy[data.language]);
	let loaded = $state<{ mode: ActivityMode; language: Language; View: typeof QuizView }>();
	let loadError = $state(false);
	let client = $state(false);
	let languagesOpen = $state(false);
	let similarOpen = $state(false);
	const View = $derived(
		loaded?.mode === mode && loaded.language === data.language ? loaded.View : undefined
	);

	provideActivityHost({
		href: (id, mode) => {
			const path = routeForMap(id, data.language)?.path;
			return path ? activityUrl(path, mode) : cataloguePath(data.language);
		}
	});

	afterNavigate(() => {
		languagesOpen = false;
		similarOpen = false;
	});

	$effect(() => {
		const requested = mode;
		const language = data.language;
		let cancelled = false;
		client = true;
		loadError = false;
		setRouteLanguage(language);
		void loaders[requested]()
			.then((module) => {
				if (!cancelled) loaded = { mode: requested, language, View: module.default };
			})
			.catch(() => {
				if (!cancelled) loadError = true;
			});
		return () => {
			cancelled = true;
		};
	});
</script>

<PublicHead {data} />

<main data-map-id={data.id} data-target-count={data.targets.length}>
	<div class="first-screen" class:interactive={client}>
		<header>
			<div class="heading">
				<a href={cataloguePath(data.language)} data-catalogue-link>{copy.catalogue}</a>
				<h1>{data.heading}</h1>
			</div>
			<nav aria-label={copy.activities}>
				{#each activityModes as activity (activity)}
					<a
						data-mode={activity}
						href={activityUrl(data.path, activity)}
						aria-current={mode === activity ? 'page' : undefined}
						data-sveltekit-noscroll>{tForLanguage(modeKeys[activity], data.language)}</a
					>
				{/each}
				{#if data.related.length}
					<details bind:open={similarOpen} data-map-switcher>
						<summary>{data.geography}</summary>
						<ul>
							{#each data.related as map (map.id)}
								<li>
									<a data-map-switch={map.id} href={activityUrl(map.path, mode)}>{map.label}</a>
								</li>
							{/each}
						</ul>
					</details>
				{/if}
				<details bind:open={languagesOpen} data-language-switcher>
					<summary aria-label={copy.languages}>{LANGUAGE_METADATA[data.language].shortName}</summary
					>
					<ul>
						{#each data.alternates as { language, path } (language)}
							<li>
								<a
									data-language={language}
									lang={LANGUAGE_METADATA[language].locale}
									aria-current={language === data.language ? 'page' : undefined}
									href={activityUrl(path, mode)}>{LANGUAGE_METADATA[language].nativeName}</a
								>
							</li>
						{/each}
					</ul>
				</details>
			</nav>
		</header>
		{#if View}
			<div class="activity" data-activity={mode}>
				{#key `${data.id}:${data.language}:${mode}`}<View mapId={data.id} />{/key}
			</div>
		{:else if loadError}
			<p class="notice" role="alert">{copy.loadError}</p>
		{:else if client}
			<p class="notice" role="status">{copy.loading}</p>
		{/if}
	</div>
	<section class="study" aria-labelledby="study-title">
		<h2 id="study-title">{copy.places}</h2>
		<p>{data.description}</p>
		<ul class="targets">
			{#each data.targets as target (target.id)}
				<li data-target-id={target.id}>
					<strong>{target.name}</strong>{#if target.country}
						<span class="country"><span aria-hidden="true">· </span>{target.country}</span>
					{/if}
				</li>
			{/each}
		</ul>
		{#if data.facts.length}
			<h2>{copy.facts}</h2>
			<ul>
				{#each data.facts as fact (fact.id)}
					<li data-fact-target={fact.id}><strong>{fact.name}.</strong> {fact.text}</li>
				{/each}
			</ul>
		{/if}
		{#if data.related.length}
			<h2>{copy.related}</h2>
			<ul>
				{#each data.related as map (map.id)}
					<li><a data-map-link={map.id} href={activityUrl(map.path, mode)}>{map.label}</a></li>
				{/each}
			</ul>
		{/if}
	</section>
</main>

<style>
	.first-screen {
		box-sizing: border-box;
		max-width: 100rem;
		margin-inline: auto;
		padding: clamp(0.5rem, 2vw, 1.65rem);
		gap: 0.65rem;
	}
	.first-screen.interactive {
		display: flex;
		flex-direction: column;
		height: max(31rem, calc(100dvh - clamp(1.75rem, 4vw, 3.75rem)));
	}
	header {
		position: relative;
		z-index: 4;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.45rem 1.25rem;
		padding: 0.8rem clamp(0.85rem, 2.3vw, 2rem);
		border: 1px solid var(--public-band-rule);
		border-radius: 0.9rem;
		color: var(--public-band-ink);
		background: var(--public-band);
	}
	.heading {
		display: grid;
		min-width: 0;
		gap: 0.15rem;
	}
	.heading a {
		width: fit-content;
		color: inherit;
		font-size: 0.8rem;
		text-underline-offset: 0.18em;
	}
	h1 {
		margin: 0;
		font: 500 clamp(1.55rem, 4vw, 2.7rem) / 1.08 var(--public-display);
		overflow-wrap: anywhere;
	}
	.activity {
		flex: 1 1 0;
		min-width: 0;
		min-height: 17rem;
		--gc-activity-height: 100%;
		border: 1px solid var(--public-rule);
		border-radius: 0.9rem;
		overflow: clip;
		box-shadow: 0 10px 24px #172f2015;
	}
	.activity :global(.quiz-view .tray) {
		background: var(--public-paper);
	}
	.activity :global(.quiz-view .tray-slips:has(> .choice)) {
		box-sizing: border-box;
		justify-content: center;
		width: min(100%, 55rem);
		gap: 0.4rem;
		margin-inline: auto;
	}
	.activity :global(.quiz-view .tray .choice) {
		flex: 1 1 0;
		min-width: 0;
		min-height: 44px;
		text-align: start;
	}
	.notice {
		padding: 1rem;
	}
	nav {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.2rem;
	}
	nav > a,
	summary {
		box-sizing: border-box;
		display: block;
		padding: 0.55rem 0.65rem;
		border: 1px solid transparent;
		border-radius: 0.45rem;
		color: inherit;
		font-size: 0.9rem;
		line-height: 1.2;
		text-decoration: none;
	}
	nav > a[aria-current] {
		color: var(--public-ink);
		background: var(--public-paper);
		font-weight: 700;
	}
	nav > a:not([aria-current]):hover,
	summary:hover {
		border-color: var(--public-band-rule);
	}
	.heading a:focus-visible,
	nav > a:focus-visible,
	summary:focus-visible {
		outline-color: var(--public-focus);
	}
	details {
		position: relative;
	}
	summary {
		display: list-item;
		cursor: pointer;
	}
	details ul {
		position: absolute;
		z-index: 1;
		inset-inline-end: 0;
		margin: 0;
		padding: 0.25rem;
		width: max-content;
		max-width: min(16rem, 70vw);
		max-height: 50vh;
		overflow: auto;
		list-style: none;
		color: var(--public-ink);
		background: var(--public-surface);
		border: 1px solid var(--public-rule);
		border-radius: 0.5rem;
	}
	details a {
		display: block;
		padding: 0.45rem 0.55rem;
	}
	.study {
		box-sizing: border-box;
		width: min(calc(100% - 2rem), 75rem);
		margin: 0 auto 2.5rem;
		padding: clamp(1rem, 4vw, 2.75rem);
		padding-block-start: clamp(1rem, 3vw, 2rem);
		border: 1px solid var(--public-rule);
		border-radius: 0.9rem;
		background: var(--public-surface);
	}
	.study h2 {
		margin: 1.35rem 0 0.35rem;
		font: 500 clamp(1.5rem, 3.2vw, 2.3rem) / 1.15 var(--public-display);
	}
	.study h2:first-child {
		margin-top: 0;
	}
	.study p {
		max-width: 66ch;
		margin-top: 0;
		color: var(--public-muted);
		line-height: 1.6;
	}
	.targets {
		columns: 3 14rem;
		column-gap: 1.5rem;
		padding: 0;
		border-block-start: 1px solid var(--public-rule);
		list-style: none;
	}
	.targets li {
		break-inside: avoid;
		padding: 0.55rem 0.15rem;
		border-block-end: 1px solid var(--public-rule);
		line-height: 1.4;
		overflow-wrap: anywhere;
	}
	.country {
		margin-inline-start: 0.3rem;
		color: var(--public-muted);
	}
	.study > ul:not(.targets) {
		padding-inline-start: 1.2rem;
		line-height: 1.55;
	}
	.study > ul:not(.targets) li {
		margin-block: 0.45rem;
	}
	@media (max-width: 42rem) {
		.first-screen {
			gap: 0.45rem;
		}
		.first-screen.interactive {
			height: max(31rem, 100dvh);
		}
		header {
			padding: 0.6rem;
		}
		nav {
			position: relative;
			width: 100%;
			gap: 0.05rem;
		}
		nav > a,
		summary {
			min-height: 2.5rem;
			padding: 0.6rem 0.32rem;
			font-size: 0.8125rem;
		}
		details {
			position: static;
		}
		details ul {
			inset-inline: 0 auto;
			top: 100%;
		}
		.activity :global(.quiz-view .tray .choice) {
			flex-basis: calc(50% - 0.4rem);
			padding-inline: 0.45rem;
		}
		.study {
			width: calc(100% - 1rem);
		}
	}
</style>
