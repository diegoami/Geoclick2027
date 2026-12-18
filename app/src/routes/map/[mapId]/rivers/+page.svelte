<script lang="ts">
	import { page } from '$app/state';
	import RiversView from '$lib/RiversView.svelte';
</script>

{#key page.params.mapId}
	<RiversView mapId={page.params.mapId as string} />
{/key}
