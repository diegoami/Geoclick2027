import { error } from '@sveltejs/kit';
import { asiaOverview, publicOrigin } from '$lib/public/content.server';
import { asiaCapitalsPath } from '$lib/public/registry';
import type { EntryGenerator, PageServerLoad } from './$types';

export const entries: EntryGenerator = () => [{ path: asiaCapitalsPath.slice(1) }];

export const load: PageServerLoad = ({ params }) => {
	if ('/' + params.path !== asiaCapitalsPath) error(404, 'Map not found');
	return { ...asiaOverview(), canonical: publicOrigin() + asiaCapitalsPath };
};
