import { cataloguePage } from '$lib/public/content.server';

export const load = () => ({ document: cataloguePage('en') });
