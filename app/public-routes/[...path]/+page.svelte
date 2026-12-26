<script lang="ts">
	import CatalogueDocument from '$lib/public/CatalogueDocument.svelte';
	import MapDocument from '$lib/public/MapDocument.svelte';
	import type { PublicPageData } from '$lib/public/pageData';

	let { data }: { data: { document: PublicPageData } } = $props();
</script>

{#if data.document.kind === 'map'}
	<MapDocument data={data.document} />
{:else}
	<CatalogueDocument data={data.document} />
{/if}
