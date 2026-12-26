import { error } from '@sveltejs/kit';
import { CONTINENT_IDS } from '$lib/catalogSections';
import type { EntryGenerator, PageLoad } from './$types';

export const entries: EntryGenerator = () => CONTINENT_IDS.map((continent) => ({ continent }));

export const load: PageLoad = ({ params }) => {
	if (!CONTINENT_IDS.includes(params.continent)) error(404, 'Continent not found');
	return { continent: params.continent };
};
