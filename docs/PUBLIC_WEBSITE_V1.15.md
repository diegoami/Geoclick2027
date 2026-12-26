# Geoclick 1.15 public website runbook

## Build and serve locally

From the repository root with its supported Node.js and installed dependencies:

```sh
npm ci
npm run build:public
node app/scripts/serve-public.mjs
```

Open <http://127.0.0.1:3000/asia/capitals>. The page should show the quiz with the map and answer choices in the first viewport. Scroll below the activity for the capital–country list and selected facts. The six other reference URLs are listed in [the release plan](PLAN_V1.15.md).

The build writes the site to `app/build-public`, validates it and writes per-map translation coverage to `app/rendered/public-translation-coverage.json`. Ship the complete contents of `app/build-public` together. The standard pathname app builds to `app/build`. The portable HTML5 package builds separately with `node scripts/package-html5.mjs --draft`.

`GEOCLICK_PUBLIC_ORIGIN` defaults to `https://geoclick.net`. Set it to the owner's HTTPS origin when preparing the production artifact. The build rejects placeholder and Cloud preview origins. For example, to test generation with a second origin, build with `GEOCLICK_PUBLIC_ORIGIN=https://learn.geoclick.net npm run build:public`. No DNS record is required to build. Use `GEOCLICK_PUBLIC_CHECKPOINT=reference` for the seven Asia Capitals pages or `GEOCLICK_PUBLIC_CHECKPOINT=samples` for the representative families. Checkpoint builds carry `noindex`, block crawling in robots.txt, and have an empty sitemap. Clear the variable for the full artifact.

## Verify the artifact

```sh
node app/scripts/verify-public-static.mjs
curl -fsSI http://127.0.0.1:3000/asia/capitals
curl -fsSI http://127.0.0.1:3000/asia/capitals/
curl -fsSI http://127.0.0.1:3000/map/asia-capitals/tour
curl -fsSI -H 'Range: bytes=0-127' http://127.0.0.1:3000/maps/asia-capitals/tiles.pmtiles
curl -sSI http://127.0.0.1:3000/maps/asia-capitals/missing.pmtiles
```

Expect 200 for the canonical document, 308 for the trailing slash and legacy pathname, 206 with a 128-byte range, and 404 for the missing tile file. A missing page serves the helpful 404 document. Missing assets return 404 with a plain response. The portable fragment is resolved by the browser after the entry document loads.

To run Chromium verification with a second storage origin, use the same local server at both `localhost:3000` and `127.0.0.1:3000`. One run checks both the desktop viewport and phone emulation.

```sh
npx playwright install chromium
GEOCLICK_PUBLIC_TEST_ORIGIN=http://localhost:3000 \
GEOCLICK_PUBLIC_TEST_SECOND_ORIGIN=http://127.0.0.1:3000 \
node app/scripts/verify-public-browser.mjs
npm run gates -- --quiet
```

In Windows PowerShell, run these commands in the second terminal while the server is running:

```powershell
npx playwright install chromium
$env:GEOCLICK_PUBLIC_TEST_ORIGIN = 'http://localhost:3000'
$env:GEOCLICK_PUBLIC_TEST_SECOND_ORIGIN = 'http://127.0.0.1:3000'
node app/scripts/verify-public-browser.mjs
npm run gates -- --quiet
```

Use `GEOCLICK_CHROMIUM_PATH` to select an installed Chromium, and `GEOCLICK_PUBLIC_SCREENSHOTS` to save browser captures.

## Hosting and rollback

- Choose static hosting that serves `/asia/capitals.html` at the clean `/asia/capitals` URL with HTTP 200 and localizes the 404 response correctly. Keep the query string when normalizing slash variants. The generated legacy files supply a static redirect on hosts where HTTP redirect rules are unavailable. At the edge, serve permanent redirects for known legacy paths if supported. Read redirect destinations from the generated legacy files. Preserve fragments when redirecting the old `/Geoclick2027/` entry.
- Serve JavaScript and workers with a JavaScript MIME type, JSON as JSON, and PMTiles as range-capable binary assets over HTTPS. Exclude tile paths from HTML catch-all rules and prefer no transfer compression for PMTiles. Verify requests with a real `Range` header and inspect `Content-Range`. For the site files, use a short cache for HTML, sitemap and robots, and long immutable caching for hashed `_app/immutable` chunks. Maps and tiles use stable URLs. Purge or revalidate those assets whenever their bytes change.
- Compare the current build statistics with the target's limits. Cloudflare Pages Free allows 20,000 files with a 25 MiB maximum per asset. GitHub Pages allows up to 1 GB per published site and has a soft 100 GB monthly bandwidth limit. An HTTPS static server such as Caddy or Nginx can serve the tree directly with clean-path routing, ranges and versioned directories. Verify the actual host's redirects, cache headers, compression and range responses separately before public traffic. [Cloudflare Pages limits](https://developers.cloudflare.com/pages/platform/limits/) · [GitHub Pages limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits)
- Keep the existing portable site at <https://diegoami.github.io/Geoclick2027/> available while testing and after moving public discovery traffic. Its browser-local saved cards, summaries and records remain available on that origin in the browser profile that earned them. Opening a new hostname, changing DNS, or adding redirects does not transfer browser storage. A progress migration needs a separate design and owner decision.
- For rollback, retain the previous complete artifact and its host configuration. Make each artifact an immutable deployment revision and switch traffic to the verified revision as a unit. If the new artifact fails smoke tests, restore the previous revision, revalidate stable assets, and check canonical URLs, an old map link, and a range request again. Leave the existing main-triggered Pages workflow and old site available throughout.

The owner controls the domain, production hosting, publishing, and Search Console. Production tests are separate from the local checks above.
