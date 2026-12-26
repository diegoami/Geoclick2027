import { SUPPORTED_LANGUAGES } from '$lib/i18n/languages';
import { indexable, publicOrigin, publicRoutes } from '$lib/public/content.server';
import { cataloguePath } from '$lib/public/registry';

export const prerender = true;

export function GET() {
	const origin = publicOrigin();
	const paths = indexable
		? [...SUPPORTED_LANGUAGES.map(cataloguePath), ...publicRoutes.map(({ path }) => path)].sort()
		: [];
	const urls = paths.map((path) => `  <url><loc>${origin + path}</loc></url>`).join('\n');
	return new Response(
		`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
		{
			headers: { 'Content-Type': 'application/xml; charset=utf-8' }
		}
	);
}
