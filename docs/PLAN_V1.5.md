# Geoclick 1.5 — searchable map website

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
| 10 · Names and educational facts | 09 | Three source-linked facts and localized educational prose for every map and locale. Geographic names draw on authored labels, Natural Earth and pinned Wikidata snapshots. Exact published coordinates and official subdivision codes verify names for the European towns and subdivisions listed below. Locale-specific review remains open for the source gaps tabulated below. |
| 11 · Full map catalogue generation | 10 | 237 standard and 52 river maps yielded exactly 2,023 map documents. Manifest target equality across both tested origin configurations and one shared set of playable map tiles verified. |
| 12 · Catalogue and related maps | 11 | Seven catalogue documents link every playable map per locale. Checked all rendered anchors, search filtering and the detailed-map toggle. Switching maps in Tour retained the mode. |
| 13 · Search metadata | 12 | Static validator checks unique titles and descriptions, absolute canonicals, reciprocal seven-locale alternates and English x-default, robots and exact sitemap membership. Both tested origins passed. |
| 14 · Legacy links and storage boundaries | 13 | Verified direct legacy activities, root and nested portable hashes, nested pathname aliases, trailing slash, helpful 404 and same-origin saved cards. Old origin storage stays accessible on the original site. |
| 15 · Host-ready artifact | 14 | `app/build-public` and [owner runbook](PUBLIC_WEBSITE_V1.5.md). Local server verified HTTP 200, 206, 308 and 404 handling. Measured hosting limits below. |
| 16 · Regression and handoff | 15 | Static and browser suites and the strict nested portable smoke passed. The exact catalogue candidate passed offline quiz and native progress across restart on a Windows Server VM and an accelerated Android 16 emulator. Physical-device checks remain open. |

The public-site Atlas redesign is tracked separately in [issue #447](https://github.com/diegoami/Geoclick2027/issues/447). It builds on the playable catalogue and keeps its existing navigation, progress, and static content.

The Atlas branch gives the public map and catalogue a shared palette and typography. On wide screens the map and answer tray share a frame with the start of the study section visible below. On phones the activity controls wrap and the answers use two columns. The scripted compact check verifies a real saved answer at 320 pixels in Polish with high contrast and 115% text size.

The clean Atlas build validated 2,023 map pages and seven catalogues in 17.4 seconds. It produced 7,666 files totaling 166,333,609 bytes. The earlier catalogue workspace carried 37 generated manual files from a standalone build. The 114,074,992-byte Atlas website ZIP passed an integrity check and has SHA-256 `2df9c670da5b219c74562d61206183b51c885b2491eea105fd017ee425efa23e`.

## Windows investigation

The independent proposal and reproduction commands are in [PR #444](https://github.com/diegoami/Geoclick2027/pull/444).

| Task | Depends on | Acceptance evidence and status |
| --- | --- | --- |
| W1 · Current installer | — | Published v1.4.4 NSIS and MSI verified and extracted. NSIS 107,324,242 bytes and extracted executable 117,497,344 bytes. PMTiles and shared styles account for 95,000,571 embedded bytes. On Windows Server 2022 x64, the clean app directory held 117,587,217 bytes, including an 89,873-byte uninstaller. The setup reused an existing WebView2 runtime. The world picker reached native readiness in a 2,290 ms median across three fresh profiles. [Windows runner evidence](https://github.com/diegoami/Geoclick2027/actions/runs/51881376441/job/160401265731) |
| W2 · Full offline and starter installs | W1 | Two modeled starter sets with initial and pack sizes, failure handling, integrity, cache and progress lifecycle. World sampler estimated at 12,133,805 bytes. |
| W3 · Focused UI and lazy loading | W1 | Built and installed all four native NSIS variants. Each occupied 117,698,321 bytes after install. Installers ranged from 107,286,300 to 107,356,131 bytes. Lazy loading deferred 4,393 decoded startup bytes and added one request. Five fresh profiles per variant yielded median launch times of 1,566–1,863 ms. Sequential samples show warm-up, which limits comparisons between variants. [A–D verification job](https://github.com/diegoami/Geoclick2027/actions/runs/51881376441/job/160402518729) |
| W4 · Windows recommendation | W2–W3 | Retain the complete offline installer and consider a separate World sampler pilot with optional map packs. The starter sizes are estimates. The A–D measurements show that the full geographic payload determines the install footprint. |

## Native and portable verification

- The strict untagged Pages-equivalent archive passed a nested Polish touch quiz with external requests blocked. The catalogue continuation also verified localized terrain labels, local tile range responses and saved progress after reload.
- The Android debug APK assembled against API 36 with Java 21 and its v2 signature verified. The packaged Asia Capitals definition and tile bytes matched the standalone build. A KVM-accelerated Android 16 emulator verified the rendered map list and Quiz flow offline on the exact catalogue candidate `4712639`. Bundled tiles rendered, native Back reached the expected route, and the same SQLite answer survived a force-stop and restart. [Android catalogue job](https://github.com/diegoami/Geoclick2027/actions/runs/51883694855/job/160408806415)
- The published Windows installer passed the guest quiz and SQLite restart check. The Windows Server 2022 x64 runner also built and silently installed the exact catalogue candidate `4712639` from a 107,517,431-byte NSIS. The app directory held 117,923,601 bytes. The rendered List, Italy Regions and Quiz controls led to an offline answer for Calabria with zero external WebView requests. The same native SQLite record survived restart. [Published Windows offline run](https://github.com/diegoami/Geoclick2027/actions/runs/51882182834) · [Windows catalogue job](https://github.com/diegoami/Geoclick2027/actions/runs/51882969301/job/160406437824)

## Coverage and artifact evidence

There are 8,744 playable target occurrences per language. The name columns count source-backed locale labels that differ from the authored name, verified unchanged names, and occurrences where the authored name remains visible pending locale review.

| Locale | UI messages | Alternate names | Verified same | Name gaps | Public facts | Authored in-app fact sentences |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| EN | 291 | 397 | 8,347 | 0 | 867 | 24,432 |
| DE | 291 | 2,330 | 5,976 | 438 | 867 | 24,432 |
| IT | 291 | 2,359 | 5,923 | 462 | 867 | 24,432 |
| ES | 291 | 2,533 | 5,726 | 485 | 867 | 0 |
| FR | 291 | 2,482 | 5,777 | 485 | 867 | 0 |
| PT-BR | 291 | 2,354 | 5,875 | 515 | 867 | 0 |
| PL | 297 | 3,315 | 4,966 | 463 | 867 | 0 |

The catalogue continuation reduced unresolved locale-name occurrences from 13,258 to 2,848, about 79%. It verifies 519 European towns, 400 German districts, 342 Dutch municipalities, 380 Polish counties, 16 Polish voivodeships and 13 French regions. Singapore planning areas, Kenya counties and Serbia’s census towns account for the largest remaining source gaps. Their authored labels remain playable.

All 289 public descriptions are localized per language. The selected public facts use the three translated Asia Capitals facts and localized statements built from existing structured facts elsewhere. The authored in-app ES/FR/PT-BR/PL sentences use the existing fallback behavior. The optional Terrain layer uses a shared Natural Earth lookup with 1,508 source keys for each of ES, FR, PT-BR and PL. Ambiguous source keys retain the archive label. Per-map counts and target IDs are generated in `app/rendered/public-translation-coverage.json`.

The final full build and its checks took 29.0 seconds in the Cloud worktree. It contained 7,703 files and 166,705,630 bytes, including 2,312 legacy redirects. The 116,257,447-byte deployment ZIP passed an archive integrity check and has SHA-256 `ce1f4eb0229adb270e63b498051e12571920b55d5a02e04eee9380a2828fe79f`. The largest asset was `maps/russia-regions/tiles.pmtiles` at 3,602,085 bytes. The English reference HTML was about 19.8 KB. A cold browser run received 42 same-origin responses and about 2.57 MB of uncompressed response bodies through the first answer. The output fits the stated file and file-size limits in the owner runbook. Local testing exercised a range-aware static server.

All four repository gates passed on catalogue candidate `4712639`, with 3,458 application tests passed and four skipped. The full Chromium run covered seven desktop locales, phone emulation across six map families, and the 47-card round with summary and progress continuity. The final French region and Polish voivodeship labels passed a separate quiz smoke on the full build.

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
is the base for [public catalogue PR #446](https://github.com/diegoami/Geoclick2027/pull/446).
The Windows proposal can be considered independently. O1–O4 in issue #443 cover the domain, production hosting and DNS, deployment, and Search Console. Same-origin browser progress follows the browser storage origin. Moving from `diegoami.github.io` to `geoclick.net` leaves the previous origin's progress on that origin. Full reload can discard an unfinished round.

```sh
npm ci
npm run build:public
node app/scripts/serve-public.mjs
```
