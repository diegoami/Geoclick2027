import type { Language } from './i18n.svelte';

type AppActivity = 'overview' | 'explore' | 'quiz' | 'tour';
type WebsiteRoutes = Record<string, Partial<Record<Language, string>>>;

// Turned on only by hosted builds. Installers and ordinary portable exports
// do not request anything from the website.
const websiteUrl: string | undefined =
	import.meta.env.VITE_GEOCLICK_HTML5 === '1'
		? import.meta.env.VITE_GEOCLICK_WEBSITE_URL
		: undefined;
const website = websiteUrl ? new URL(websiteUrl) : undefined;
if (website && !website.pathname.endsWith('/')) website.pathname += '/';
let catalogue: Promise<WebsiteRoutes | undefined> | undefined;

export function websiteMapRoutes() {
	if (!website) return;
	catalogue ??= fetch(new URL('map-links.json', website))
		.then(async (response) => {
			if (!response.ok) throw new Error('Website map index unavailable');
			const { maps }: { maps: WebsiteRoutes } = await response.json();
			if (!maps || typeof maps !== 'object' || Array.isArray(maps))
				throw new Error('Invalid website map index');
			return maps;
		})
		.catch(() => {
			catalogue = undefined;
			return undefined;
		});
	return catalogue;
}

export function websiteMapHref(
	routes: WebsiteRoutes | undefined,
	id: string,
	language: Language,
	activity: AppActivity | undefined
): string | undefined {
	if (!website || !activity) return;
	const path = routes?.[id]?.[language] ?? routes?.[id]?.en;
	if (typeof path !== 'string' || !/^[a-z0-9-]+(?:\/[a-z0-9-]+)*\/?$/.test(path)) return;
	const url = new URL(path, website);
	if (activity !== 'overview')
		url.searchParams.set('mode', activity === 'explore' ? 'learn' : activity);
	return url.href;
}
