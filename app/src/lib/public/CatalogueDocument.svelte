<script lang="ts">
	import { tForLanguage } from '$lib/i18n/messages';
	import { LANGUAGE_METADATA } from '$lib/i18n/languages';
	import PublicHead from './PublicHead.svelte';
	import { publicCopy } from './copy';
	import type { CataloguePageData } from './pageData';

	let { data }: { data: CataloguePageData } = $props();
	const copy = $derived(publicCopy[data.language]);
	let search = $state('');
	let showDetails = $state(true);
	const normalize = (text: string) =>
		text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase(data.language);
	const groups = $derived.by(() => {
		const query = normalize(search.trim());
		if (!query && showDetails) return data.groups;
		return data.groups
			.map((group) => ({
				...group,
				maps: group.maps.filter(
					(map) => (showDetails || !map.advanced) && normalize(map.label).includes(query)
				)
			}))
			.filter((group) => group.maps.length);
	});
</script>

<PublicHead {data} />

<main class="catalogue">
	<header>
		<strong>Geoclick</strong>
		<h1>{copy.catalogueTitle}</h1>
		<nav aria-label={copy.languages}>
			{#each data.alternates as { language, path } (language)}
				<a
					href={path}
					data-language={language}
					lang={LANGUAGE_METADATA[language].locale}
					aria-current={language === data.language ? 'page' : undefined}
					>{LANGUAGE_METADATA[language].nativeName}</a
				>
			{/each}
		</nav>
	</header>
	<label>
		{copy.findMap}
		<input type="search" bind:value={search} />
	</label>
	<label class="details-toggle">
		<input type="checkbox" bind:checked={showDetails} />
		{tForLanguage('nav.detailedMaps', data.language)}
	</label>
	{#if groups.length === 0}<p role="status">{copy.noResults}</p>{/if}
	<div class="groups">
		{#each groups as group (group.name)}
			<section>
				<h2>{group.name}</h2>
				<ul>
					{#each group.maps as map (map.id)}
						<li><a data-map-link={map.id} href={map.path}>{map.label}</a></li>
					{/each}
				</ul>
			</section>
		{/each}
	</div>
</main>

<style>
	.catalogue {
		max-width: 76rem;
		margin: auto;
		padding: 1.25rem clamp(1rem, 3vw, 2rem);
	}
	header {
		margin-bottom: 1.25rem;
	}
	header strong {
		letter-spacing: 0.1em;
	}
	nav {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem 1rem;
	}
	label {
		display: grid;
		max-width: 27rem;
		gap: 0.35rem;
	}
	input {
		padding: 0.55rem 0.75rem;
		font: inherit;
	}
	.details-toggle {
		display: flex;
		align-items: center;
		margin-top: 0.6rem;
	}
	.groups {
		margin-top: 1.5rem;
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr));
		gap: 1rem;
	}
	section {
		padding: 0.7rem 0.9rem;
		border: 1px solid var(--gc-border, #cdd9cd);
		border-radius: 0.65rem;
		background: var(--gc-surface, white);
	}
	h2 {
		font-size: 1.15rem;
		margin: 0;
	}
	ul {
		margin-block: 0.5rem 0;
		padding-inline-start: 1.3rem;
	}
	li {
		margin-block: 0.25rem;
	}
</style>
