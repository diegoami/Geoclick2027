<script lang="ts">
	import { page } from '$app/state';
	import { browser } from '$app/environment';
	import type { ActivityMode } from '$lib/activityHost';
	import type QuizView from '$lib/QuizView.svelte';
	import { provideActivityHost } from '$lib/activityHost';
	import {
		activityMode,
		activityModes,
		activityUrl,
		asiaCapitalsId,
		asiaCapitalsPath
	} from '$lib/public/registry';
	import { getLanguage, setLanguage } from '$lib/i18n.svelte';

	let {
		data
	}: {
		data: {
			canonical: string;
			targets: { id: string; name: string; country: string }[];
			facts: { name: string; text: string }[];
		};
	} = $props();

	const loaders = {
		quiz: () => import('$lib/QuizView.svelte'),
		learn: () => import('$lib/MapView.svelte'),
		overview: () => import('$lib/OverviewView.svelte'),
		tour: () => import('$lib/TourView.svelte')
	};
	const modeLabels: Record<ActivityMode, string> = {
		quiz: 'Quiz',
		learn: 'Learn',
		overview: 'Overview',
		tour: 'Tour'
	};
	const mode = $derived(browser ? activityMode(page.url.searchParams.get('mode')) : 'quiz');
	let loaded = $state<{ mode: ActivityMode; View: typeof QuizView }>();
	let loadError = $state(false);
	const View = $derived(loaded?.mode === mode ? loaded.View : undefined);
	const title = 'Learn Asia Capitals';
	const description = $derived(
		`Find and name ${data.targets.length} capitals across Asia with an interactive map quiz.`
	);
	provideActivityHost({
		href: (id, mode) => (id === asiaCapitalsId ? activityUrl(asiaCapitalsPath, mode) : '/')
	});
	$effect(() => {
		const requested = mode;
		let cancelled = false;
		loadError = false;
		if (getLanguage() !== 'en') setLanguage('en');
		void loaders[requested]()
			.then((module) => {
				if (!cancelled) loaded = { mode: requested, View: module.default };
			})
			.catch(() => {
				if (!cancelled) loadError = true;
			});
		return () => {
			cancelled = true;
		};
	});
</script>

<svelte:head>
	<title>{title} · Geoclick</title>
	<meta name="description" content={description} />
	<link rel="canonical" href={data.canonical} />
</svelte:head>

<main>
	<div class="first-screen">
		<header>
			<a href="/">Geoclick maps</a>
			<h1>{title}</h1>
			<nav aria-label="Map activities">
				{#each activityModes as activity (activity)}
					<a
						href={activityUrl(asiaCapitalsPath, activity)}
						aria-current={mode === activity ? 'page' : undefined}
						data-sveltekit-noscroll>{modeLabels[activity]}</a
					>
				{/each}
			</nav>
		</header>
		{#if View}
			<div class="activity" data-activity={mode}>
				{#key mode}<View mapId={asiaCapitalsId} />{/key}
			</div>
		{:else if loadError}
			<p role="alert">Could not load this activity. Reload the page to try again.</p>
		{/if}
	</div>
	<section class="study" aria-labelledby="study-title">
		<h2 id="study-title">Capitals and countries</h2>
		<p>
			{description} Use the list to connect each capital with its country before returning to the map.
		</p>
		<ul class="targets">
			{#each data.targets as target (target.id)}
				<li><strong>{target.name}</strong> · {target.country}</li>
			{/each}
		</ul>
		<h2>Behind the names</h2>
		<ul>
			{#each data.facts as fact (fact.name)}
				<li><strong>{fact.name}.</strong> {fact.text}</li>
			{/each}
		</ul>
	</section>
</main>

<style>
	main {
		font-family: system-ui, sans-serif;
		color: var(--gc-text, #203b2e);
		background: var(--gc-page, #f7faf4);
	}
	.first-screen:has(.activity) {
		display: flex;
		flex-direction: column;
		min-height: 100dvh;
	}
	header {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		column-gap: 1.25rem;
		padding: 0.6rem 1rem;
	}
	header a {
		color: inherit;
	}
	h1 {
		font-size: clamp(1.25rem, 3.5vw, 2rem);
		margin: 0;
	}
	.activity {
		flex: 1 1 0;
		min-height: 17rem;
		--gc-activity-height: 100%;
	}
	.first-screen:has(.activity) {
		height: max(24rem, 100dvh);
	}
	nav {
		display: flex;
		flex-wrap: wrap;
		gap: 0.125rem;
	}
	nav a {
		padding: 0.4rem 0.55rem;
		border-radius: 0.25rem;
	}
	nav a[aria-current] {
		background: var(--gc-hover, #dce8df);
		font-weight: 650;
	}
	.study {
		max-width: 62rem;
		margin: 0 auto;
		padding: 1rem;
	}
	.targets {
		columns: 3 14rem;
	}
	.targets li {
		break-inside: avoid;
		padding-block: 0.2rem;
	}
</style>
