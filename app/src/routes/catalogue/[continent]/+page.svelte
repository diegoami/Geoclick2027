<script lang="ts">
	import MapCatalogue from '$lib/MapCatalogue.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

{#key data.continent}
	<MapCatalogue continent={data.continent} />
{/key}
