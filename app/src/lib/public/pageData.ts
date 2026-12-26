import type { Language } from '$lib/i18n/languages';

export interface LanguageLink {
	language: Language;
	path: string;
}

export interface PublicMapLink {
	id: string;
	label: string;
	path: string;
	advanced: boolean;
}

interface CommonPageData {
	language: Language;
	canonical: string;
	alternates: LanguageLink[];
	origin: string;
	indexable: boolean;
	title: string;
	description: string;
}

export interface CataloguePageData extends CommonPageData {
	kind: 'catalogue';
	groups: { name: string; maps: PublicMapLink[] }[];
}

export interface MapPageData extends CommonPageData {
	kind: 'map';
	id: string;
	path: string;
	heading: string;
	geography: string;
	targets: { id: string; name: string; country?: string }[];
	facts: { id: string; name: string; text: string }[];
	related: PublicMapLink[];
}

export type PublicPageData = CataloguePageData | MapPageData;
