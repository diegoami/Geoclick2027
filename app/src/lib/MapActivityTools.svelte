<script lang="ts">
	import AppearanceButton from './AppearanceButton.svelte';
	import TerrainButton from './TerrainButton.svelte';
	import SoundButton from './SoundButton.svelte';
	import { isRiverMap } from './riverMaps';

	let { mapId, quiz }: { mapId: string; quiz: boolean } = $props();
</script>

{#if !isRiverMap(mapId)}<TerrainButton />{/if}
{#if quiz}<SoundButton />{/if}
<AppearanceButton />
