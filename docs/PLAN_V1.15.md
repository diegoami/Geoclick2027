# Geoclick 1.15 — searchable map website

The approved scope and acceptance criteria are in [issue #443](https://github.com/diegoami/Geoclick2027/issues/443). The production reference origin is `https://geoclick.net`. The current application version remains governed by the release process.

## Engineering tasks

| Task | Depends on | Acceptance evidence and status |
| --- | --- | --- |
| 01 · Asia Capitals website | — | Public build and standalone quiz reuse. Chromium desktop and iPhone 13 emulation accepted a first answer in the initial viewport. JS-disabled direct request and reload served HTTP 200, canonical, H1, source facts and 47 pairs. |
| 02 · Activity controls | 01 | One website navigation. Quiz direction, practice, Terrain, zoom, keyboard Settings, visit recording, review and Tour completion use existing activity behavior. Portable smoke retained standalone controls. |
| 03 · Activity history | 02 | Direct queries, reload, Back/Forward, no duplicate entries, rapid switching and invalid modes checked in Chromium. |
| 04 · Locale infrastructure | 01 | Explicit locale formatting, route precedence and missing-key/placeholder/plural validation. |
| 05 · ES, FR, PT-BR and PL interfaces | 04 | 291 messages in each supported locale and six additional Polish plural forms. Seven-locale dictionary validation and Chromium LanguageSwitcher tests passed. |
| 06 · Locale route registry | 04 | Stable locale slug tables and bidirectional lookup. Registry unit tests compare routes to the independent combined inventory and check all seven approved paths and legacy examples. |
| 07 · Localized Asia Capitals | 05–06 | Seven first-play and initial HTML checks confirmed the same 47 target IDs, localized country associations including Astana and Kazakhstan, and three sourced facts per language. |
| 08 · Language and progress | 03, 07 | Browser test completed all 47 cards with a deliberate miss. Verified cards, summary and confusion records across EN→PL→PT, reload, Back/Forward, catalogue, legacy entry, a second map, disabled storage and two local origins. |
| 09 · Representative map families | 08 | Six-map browser matrix covers Asia Capitals, Asia Countries, Asia Cities, Italy Regions, Italy Towns 50k North and Asia Rivers, with all four modes. Desktop and phone history replayed Tour → sibling map → language → Back twice → Forward twice → reload. |
| 10 · Names and educational facts | 09 | Three source-linked facts and localized educational prose for every map and locale. Geographic names draw on selected authored entries, Natural Earth, country and region codes and verified Italian town records. Locale-specific name review remains open for the source gaps tabulated below. |
| 11 · Full map catalogue generation | 10 | 237 standard and 52 river maps yielded exactly 2,023 map documents. Manifest target equality across both tested origin configurations and one shared set of playable map tiles verified. |
| 12 · Catalogue and related maps | 11 | Seven catalogue documents link every playable map per locale. Checked all rendered anchors, search filtering and the detailed-map toggle. Switching maps in Tour retained the mode. |
| 13 · Search metadata | 12 | Static validator checks unique titles and descriptions, absolute canonicals, reciprocal seven-locale alternates and English x-default, robots and exact sitemap membership. Both tested origins passed. |
| 14 · Legacy links and storage boundaries | 13 | Verified direct legacy activities, root and nested portable hashes, nested pathname aliases, trailing slash, helpful 404 and same-origin saved cards. Old origin storage stays accessible on the original site. |
| 15 · Host-ready artifact | 14 | `app/build-public` and [owner runbook](PUBLIC_WEBSITE_V1.15.md). Local server verified HTTP 200, 206, 308 and 404 handling. Measured hosting limits below. |
| 16 · Regression and handoff | 15 | Static and browser suites, nested portable draft smoke with external requests blocked, and standalone app build and Capacitor asset copy. Native Windows and Android runtime and physical phone checks remain open. |

## Windows investigation

The independent proposal and reproduction commands are in [PR #444](https://github.com/diegoami/Geoclick2027/pull/444).

| Task | Depends on | Acceptance evidence and status |
| --- | --- | --- |
| W1 · Current installer | — | Published v1.4.4 NSIS and MSI verified and extracted. NSIS 107,324,242 bytes and extracted executable 117,497,344 bytes. PMTiles and shared styles account for 95,000,571 embedded bytes. Native clean-install footprint pending. |
| W2 · Full offline and starter installs | W1 | Two modeled starter sets with initial and pack sizes, failure handling, integrity, cache and progress lifecycle. World sampler estimated at 12,133,805 bytes. |
| W3 · Focused UI and lazy loading | W1 | All four variants measured in Linux Chromium. Lazy dialog deferred 4,393 decoded bytes and added a request. Native Windows A–D and WebView2 timings pending. |
| W4 · Windows recommendation | W2–W3 | Pilot the World sampler beside the complete offline installer after native measurement and owner approval. |

## Coverage and artifact evidence

There are 8,744 playable target occurrences per language. The name columns count source-backed locale labels that differ from the authored name, verified unchanged names, and occurrences where the authored name remains visible pending locale review.

| Locale | UI messages | Alternate names | Verified same | Name gaps | Public facts | Authored in-app fact sentences |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| EN | 291 | 397 | 8,347 | 0 | 867 | 24,432 |
| DE | 291 | 2,076 | 4,690 | 1,978 | 867 | 24,432 |
| IT | 291 | 1,959 | 4,783 | 2,002 | 867 | 24,432 |
| ES | 291 | 1,934 | 4,500 | 2,310 | 867 | 0 |
| FR | 291 | 1,811 | 4,634 | 2,299 | 867 | 0 |
| PT-BR | 291 | 1,853 | 4,535 | 2,356 | 867 | 0 |
| PL | 297 | 2,651 | 3,780 | 2,313 | 867 | 0 |

All 289 public descriptions are localized per language. The selected public facts use the three translated Asia Capitals facts and localized statements built from existing structured facts elsewhere. The authored in-app ES/FR/PT-BR/PL sentences use the existing fallback behavior. Some optional Terrain basemap labels also retain source-language text. Per-map counts and target IDs are generated in `app/rendered/public-translation-coverage.json`.

The final full build and its checks took 22.4 seconds in the Cloud worktree. It contained 7,662 files and 164,582,745 bytes, including 2,312 legacy redirects. The deployment ZIP was 114,722,249 bytes and passed an archive integrity check. The largest asset was `maps/russia-regions/tiles.pmtiles` at 3,602,085 bytes. The English reference HTML was about 19.8 KB. A cold browser run received 42 same-origin responses and about 2.57 MB of uncompressed response bodies through the first answer. The output fits the stated file and file-size limits in the owner runbook. Local testing exercised a range-aware static server.

## Reference pages and rollout

| Locale | Reference path |
| --- | --- |
| English | `/asia/capitals` |
| German | `/de/asien/hauptstaedte` |
| Italian | `/it/asia/capitali` |
| Spanish | `/es/asia/capitales` |
| French | `/fr/asie/capitales` |
| Portuguese | `/pt/asia/capitais` |
| Polish | `/pl/azja/stolice` |

The [public reference PR #445](https://github.com/diegoami/Geoclick2027/pull/445)
is the base for the [public catalogue branch](https://github.com/diegoami/Geoclick2027/compare/release-115/public-reference...release-115/public-catalogue).
The Windows proposal can be considered independently. O1–O4 in issue #443 cover the domain, production hosting and DNS, deployment, and Search Console. Same-origin browser progress follows the browser storage origin. Moving from `diegoami.github.io` to `geoclick.net` leaves the previous origin's progress on that origin. Full reload can discard an unfinished round.

```sh
npm ci
npm run build:public
node app/scripts/serve-public.mjs
```
