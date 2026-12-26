import { error } from '@sveltejs/kit';
import type { EntryGenerator, PageServerLoad } from './$types';
import { isLanguage, SUPPORTED_LANGUAGES } from '$lib/i18n/languages';
import { cataloguePage, isPublished, mapPage, publicRoutes } from '$lib/public/content.server';
import { routeForPath } from '$lib/public/registry';

export const entries: EntryGenerator = () => [
	...SUPPORTED_LANGUAGES.filter((language) => language !== 'en').map((path) => ({ path })),
	...publicRoutes.map(({ path }) => ({ path: path.slice(1) }))
];

export const load: PageServerLoad = ({ params }) => {
	const path = params.path;

	if (path !== 'en' && isLanguage(path)) return { document: cataloguePage(path) };
	const route = routeForPath('/' + path);
	if (!route || !isPublished(route.id)) error(404, 'Map not found');
	return { document: mapPage(route) };
};
