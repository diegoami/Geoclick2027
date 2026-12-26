import { error, type ServerLoad } from '@sveltejs/kit';
import { asiaOverview, publicOrigin } from '$lib/public/content.server';
import { asiaCapitalsPath } from '$lib/public/registry';

export const entries = () => [{ path: asiaCapitalsPath.slice(1) }];

export const load = (({ params }) => {
	if ('/' + params.path !== asiaCapitalsPath) error(404, 'Map not found');
	return { ...asiaOverview(), canonical: publicOrigin() + asiaCapitalsPath };
}) satisfies ServerLoad;
