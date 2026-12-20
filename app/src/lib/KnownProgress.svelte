<script lang="ts">
	// A map's standing, drawn as a bar rather than written as "{known} /
	// {total} known" (FT-65, docs/PLAN_V0.10.md). The bar fills in the three
	// strengths the Known map draws its names in (#404): solid for known,
	// lighter for nearly known, faint for seen once. It renders nothing until a
	// name has taken the first step: a bar sitting at zero is worse than no bar.
	// Until #404 it waited for a name known, so a map played once, with every
	// name seen, showed no bar at all. The counts are kept as the bar's
	// accessible name.
	import { t } from './i18n.svelte';

	let {
		known,
		nearly = 0,
		seen = 0,
		total,
		allKnown = false
	}: {
		known: number;
		nearly?: number;
		seen?: number;
		total: number;
		allKnown?: boolean;
	} = $props();

	// Defensive: the component takes arbitrary props. `loadHomeProgress` bounds
	// each count by total and total is a map's target count, so this cannot
	// fire in the shipped path - but a bad caller must not draw a fill past
	// 100% or divide by zero.
	const steps = $derived.by(() => {
		const limit = Math.max(total, 0);
		const clamp = (count: number) => Math.min(Math.max(count, 0), limit);
		const solid = clamp(known);
		const lighter = clamp(nearly);
		const faint = Math.min(clamp(seen), Math.max(limit - solid - lighter, 0));
		const share = (count: number) => (total > 0 ? `${(count / total) * 100}%` : '0%');
		return { solid, lighter, faint, shown: solid + lighter + faint, share };
	});
	const onTheWay = $derived(steps.lighter + steps.faint);
</script>

{#if steps.shown > 0}
	<span
		class="known-bar"
		class:all-known={allKnown}
		role="progressbar"
		aria-label={t('home.ladder', { known: steps.solid, onTheWay, total })}
		aria-valuenow={steps.shown}
		aria-valuemin={0}
		aria-valuemax={total}
	>
		<span class="known-bar-fill" style="left: 0%; width: {steps.share(steps.solid)}"></span>
		<span
			class="known-bar-fill lighter"
			style="left: {steps.share(steps.solid)}; width: {steps.share(steps.lighter)}"
		></span>
		<span
			class="known-bar-fill faint"
			style="left: {steps.share(steps.solid + steps.lighter)}; width: {steps.share(steps.faint)}"
		></span>
	</span>
{/if}

<style>
	.known-bar {
		position: relative;
		display: inline-block;
		width: 4.5rem;
		height: 0.4rem;
		vertical-align: middle;
		background: var(--gc-accent-soft, rgba(176, 106, 47, 0.2));
		border-radius: 999px;
		overflow: hidden;
	}
	.known-bar-fill {
		position: absolute;
		top: 0;
		height: 100%;
		background: var(--gc-accent, #b06a2f);
	}
	/* The Known map's own strengths for a name: solid, 0.72, 0.62 (app.css). */
	.known-bar-fill.lighter {
		opacity: 0.72;
	}
	.known-bar-fill.faint {
		opacity: 0.62;
	}
	/* A map with nothing left to learn reads as done, not as work to do. */
	.all-known .known-bar-fill {
		background: var(--gc-success-strong, #4a7c5c);
	}
</style>
