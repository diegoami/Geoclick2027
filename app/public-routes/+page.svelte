<script lang="ts">
	import CatalogueDocument from '$lib/public/CatalogueDocument.svelte';
	import type { CataloguePageData } from '$lib/public/pageData';

	let { data }: { data: { document: CataloguePageData } } = $props();
</script>

<CatalogueDocument data={data.document} />
