// Where Android's hardware back button goes (FT-14). It goes up the app's
// hierarchy, not back through history (FEATURE_PLAN.md, decision 11):
//   Learn / Quiz / Tour     ->  that map's Overview
//   Overview                ->  the map list
//   map list               ->  leave the app
// Pure, so every route is unit-tested; +layout.svelte wires it to the button.

export type BackTarget = { kind: 'map'; mapId: string } | { kind: 'home' } | { kind: 'exit' };

/**
 * @param pathname `location.pathname`, which includes the app's base path
 * @param base the app's base path (`base` from `$app/paths`), '' at the root
 */
export function parentRoute(pathname: string, base = ''): BackTarget {
	let path = base && pathname.startsWith(base) ? pathname.slice(base.length) : pathname;
	path = '/' + path.replace(/^\/+|\/+$/g, '');

	const map = /^\/map\/([^/]+)(?:\/([^/]+))?$/.exec(path);
	if (map) {
		const [, mapId, view] = map;
		if (view === 'overview') return { kind: 'home' };
		return { kind: 'map', mapId: decodeURIComponent(mapId) };
	}
	if (path === '/') return { kind: 'exit' };
	return { kind: 'home' };
}
