<script lang="ts">
	import { onMount } from 'svelte';
	import type QuizView from '$lib/QuizView.svelte';
	import { provideActivityHost } from '$lib/activityHost';
	import { activityUrl, asiaCapitalsId, asiaCapitalsPath } from '$lib/public/registry';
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

	let Quiz = $state<typeof QuizView>();
	const title = 'Learn Asia Capitals';
	const description = $derived(
		`Find and name ${data.targets.length} capitals across Asia with an interactive map quiz.`
	);
	provideActivityHost({
		href: (id, mode) => (id === asiaCapitalsId ? activityUrl(asiaCapitalsPath, mode) : '/')
	});
	onMount(() => {
		if (getLanguage() !== 'en') setLanguage('en');
		void import('$lib/QuizView.svelte').then((module) => (Quiz = module.default));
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
		</header>
		{#if Quiz}
			<div class="activity"><Quiz mapId={asiaCapitalsId} /></div>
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
