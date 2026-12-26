<script lang="ts">
	import { LANGUAGE_METADATA } from '$lib/i18n/languages';
	import type { PublicPageData } from './pageData';

	let { data }: { data: PublicPageData } = $props();
</script>

<svelte:head>
	<title>{data.title}</title>
	<meta name="description" content={data.description} />
	<meta property="og:type" content="website" />
	<meta property="og:title" content={data.title} />
	<meta property="og:description" content={data.description} />
	<meta property="og:url" content={data.canonical} />
	<meta name="twitter:card" content="summary" />
	{#if !data.indexable}<meta name="robots" content="noindex" />{/if}
	<link rel="canonical" href={data.canonical} />
	{#each data.alternates as alternate (alternate.language)}
		<link
			rel="alternate"
			hreflang={LANGUAGE_METADATA[alternate.language].locale}
			href={data.origin + alternate.path}
		/>
		{#if alternate.language === 'en'}
			<link rel="alternate" hreflang="x-default" href={data.origin + alternate.path} />
		{/if}
	{/each}
</svelte:head>
