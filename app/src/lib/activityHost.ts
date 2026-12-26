import { getContext, setContext } from 'svelte';

export type ActivityMode = 'quiz' | 'learn' | 'overview' | 'tour';

interface ActivityHost {
	href(mapId: string, mode: ActivityMode): string;
}

const key = Symbol('activityHost');

export function provideActivityHost(host: ActivityHost) {
	setContext(key, host);
}

export function getActivityHost(): ActivityHost | undefined {
	return getContext(key);
}
