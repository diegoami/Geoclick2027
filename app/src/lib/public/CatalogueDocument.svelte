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
	<header class="catalogue-header">
		<strong class="wordmark">Geoclick</strong>
		<h1>{copy.catalogueTitle}</h1>
		<nav class="languages" aria-label={copy.languages}>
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
	<label class="search">
		<span>{copy.findMap}</span>
		<input type="search" bind:value={search} />
	</label>
	<label class="details-toggle">
		<input type="checkbox" bind:checked={showDetails} />
		{tForLanguage('nav.detailedMaps', data.language)}
	</label>
	{#if groups.length === 0}<p class="empty" role="status">{copy.noResults}</p>{/if}
	<div class="groups">
		{#each groups as group (group.name)}
			<section class="group">
				<h2>{group.name}</h2>
				<ul>
					{#each group.maps as map (map.id)}
						<li>
							<a class="map-link" data-map-link={map.id} href={map.path}>
								<span>{map.label}</span>
							</a>
						</li>
					{/each}
				</ul>
			</section>
		{/each}
	</div>
</main>

<style>
	.catalogue {
		box-sizing: border-box;
		max-inline-size: 76rem;
		min-block-size: 100dvh;
		margin-inline: auto;
		padding: clamp(0.75rem, 2vw, 1.25rem) clamp(0.75rem, 3vw, 2rem) 2rem;
		background: var(--public-paper, #f3efe4);
		color: var(--public-ink, #1c2b22);
	}

	.catalogue-header {
		margin-block-end: 1.25rem;
		padding: clamp(1.1rem, 4vw, 2.75rem);
		border-radius: 0.9rem;
		background: var(--public-band, #16352f);
		color: var(--public-band-ink, #fffaf0);
	}

	.wordmark {
		font-size: 0.85rem;
		letter-spacing: 0.08em;
	}

	h1,
	h2 {
		font-family: var(--public-display, Georgia, 'Times New Roman', serif);
		font-weight: 500;
		overflow-wrap: anywhere;
	}

	h1 {
		margin: 0.35rem 0 1rem;
		font-size: clamp(2.15rem, 6vw, 4.5rem);
		line-height: 1.06;
	}

	.languages {
		display: flex;
		flex-wrap: wrap;
		gap: 0.3rem;
	}

	.languages a {
		display: inline-flex;
		box-sizing: border-box;
		align-items: center;
		min-block-size: 2.25rem;
		max-inline-size: 100%;
		padding: 0.35rem 0.7rem;
		border: 1px solid var(--public-band-rule, #769788);
		border-radius: 0.45rem;
		color: inherit;
		line-height: 1.25;
		overflow-wrap: anywhere;
		text-decoration: none;
	}

	.languages [aria-current='page'] {
		background: var(--public-paper, #f3efe4);
		color: var(--public-ink, #1c2b22);
		font-weight: 650;
	}

	.languages a:focus-visible {
		outline: 2px solid var(--public-band-ink, #fffaf0);
		outline-offset: 2px;
	}

	.search {
		display: grid;
		gap: 0.35rem;
		max-inline-size: 37rem;
		font-weight: 650;
	}

	.search input {
		box-sizing: border-box;
		inline-size: 100%;
		min-inline-size: 0;
		min-block-size: 2.75rem;
		padding: 0.55rem 0.75rem;
		border: 1px solid var(--public-muted, #4a5650);
		border-radius: 0.5rem;
		background: var(--public-surface, #fff);
		color: inherit;
		font: inherit;
		font-weight: 400;
	}

	.details-toggle {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		min-block-size: 2rem;
		margin-block-start: 0.35rem;
	}

	.details-toggle input {
		flex: none;
		inline-size: 1rem;
		block-size: 1rem;
		margin: 0;
		accent-color: var(--public-ink, #1c2b22);
	}

	.empty {
		margin-block: 1rem 0;
		color: var(--public-muted, #4a5650);
	}

	.groups {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 19rem), 1fr));
		gap: 1rem;
		margin-block-start: 1.25rem;
	}

	.group {
		min-inline-size: 0;
		padding: clamp(0.9rem, 2vw, 1.35rem);
		border: 1px solid var(--public-rule, #c9d3cc);
		border-radius: 0.75rem;
		background: var(--public-surface, #fff);
	}

	.group h2 {
		margin: 0;
		padding-block-end: 0.4rem;
		border-block-end: 1px solid var(--public-rule, #c9d3cc);
		font-size: 1.6rem;
	}

	.group ul {
		margin: 0.5rem 0 0;
		padding: 0;
		list-style: none;
	}

	.group li + li {
		border-block-start: 1px solid var(--public-rule, #c9d3cc);
	}

	.map-link {
		display: flex;
		box-sizing: border-box;
		align-items: center;
		justify-content: space-between;
		gap: 0.55rem;
		min-block-size: 2.25rem;
		padding-block: 0.42rem;
		color: inherit;
		line-height: 1.35;
		text-decoration: none;
	}

	.map-link span {
		min-inline-size: 0;
		overflow-wrap: anywhere;
	}

	.map-link::after {
		content: '';
		flex: none;
		inline-size: 0.38em;
		block-size: 0.38em;
		margin-inline-end: 0.22em;
		border: solid var(--public-muted, #4a5650);
		border-width: 1px 1px 0 0;
		rotate: 45deg;
	}

	:is(.languages a, .map-link):is(:hover, :focus-visible) {
		text-decoration: underline;
		text-underline-offset: 0.18em;
	}

	:is(.search input, .details-toggle input, .map-link):focus-visible {
		outline: 2px solid var(--public-ink, #1c2b22);
		outline-offset: 3px;
	}

	@media (max-width: 42rem) {
		h1 {
			font-size: clamp(1.85rem, 7vw, 2.4rem);
		}

		:is(.languages a, .details-toggle, .map-link) {
			min-block-size: 2.75rem;
		}
	}
</style>
