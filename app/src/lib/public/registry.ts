import type { ActivityMode } from '$lib/activityHost';

export const asiaCapitalsId = 'asia-capitals';
export const asiaCapitalsPath = '/asia/capitals';

export function activityUrl(path: string, mode: ActivityMode): string {
	return mode === 'quiz' ? path : path + '?mode=' + mode;
}
