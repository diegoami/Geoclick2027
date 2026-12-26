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
						· {target.country}{/if}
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
	.first-screen.interactive {
		display: flex;
		flex-direction: column;
		height: max(28rem, 100dvh);
	}
	header {
		position: relative;
		z-index: 4;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.25rem 1.25rem;
		padding: 0.5rem 1rem;
		background: var(--gc-surface, white);
		border-bottom: 1px solid var(--gc-border, #cdd9cd);
	}
	.heading {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0.25rem 0.85rem;
	}
	.heading a {
		font-size: 0.9rem;
	}
	h1 {
		font-size: clamp(1.2rem, 3.5vw, 1.75rem);
		margin: 0;
	}
	.activity {
		flex: 1 1 0;
		min-height: 17rem;
		--gc-activity-height: 100%;
	}
	.notice {
		padding: 1rem;
	}
	nav {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.125rem;
	}
	nav a,
	summary {
		display: block;
		padding: 0.35rem 0.45rem;
		border-radius: 0.25rem;
	}
	nav a[aria-current] {
		background: var(--gc-hover, #dce8df);
		font-weight: 650;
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
		background: var(--gc-surface, white);
		border: 1px solid var(--gc-border, #cdd9cd);
		border-radius: 0.5rem;
	}
	.study {
		max-width: 64rem;
		margin: auto;
		padding: 1rem;
	}
	.targets {
		columns: 3 14rem;
	}
	.targets li {
		break-inside: avoid;
		padding-block: 0.2rem;
	}
	@media (max-width: 40rem) {
		header {
			padding-inline: 0.6rem;
		}
		nav {
			position: relative;
		}
		details {
			position: static;
		}
		details ul {
			inset-inline: 0 auto;
			top: 100%;
		}
	}
</style>
