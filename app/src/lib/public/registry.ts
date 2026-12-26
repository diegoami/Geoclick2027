import type { ActivityMode } from '$lib/activityHost';

export const asiaCapitalsId = 'asia-capitals';
export const asiaCapitalsPath = '/asia/capitals';

export function activityUrl(path: string, mode: ActivityMode): string {
	return mode === 'quiz' ? path : path + '?mode=' + mode;
}

export const activityModes = ['quiz', 'learn', 'overview', 'tour'] as const;

export function activityMode(value: string | null): ActivityMode {
	return value === 'learn' || value === 'overview' || value === 'tour' ? value : 'quiz';
}
