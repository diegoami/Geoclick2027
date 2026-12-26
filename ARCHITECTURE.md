# Geoclick — Architecture

Geoclick is a geography learning game: users are guided through the landmarks
of a map ("tour" mode), then quizzed on them with a spaced-repetition
workflow (Anki/Clozemaster-style). Portfolio project, not commercial.
First milestone is a local desktop POC.

## Strategy: one shared web core, three shells

Maintaining three separate native codebases isn't worth it for a solo
project. Instead: a single web app is the source of truth, packaged three
ways.

- **Browser** — runs directly.
- **Desktop** — wrapped in **Tauri** (Rust shell around the system webview —
  small binaries, fast startup, real local SQLite for free). The main window
  enables native browser-style page zoom shortcuts (`zoomHotkeysEnabled`),
  independently of text size and geographic map zoom.
- **Mobile** — wrapped in **Capacitor** (same web core in a native webview,
  plugin access to device SQLite/filesystem).

This beats Electron (bloated) and a separate React Native map stack (doubles
map-styling/interaction work for no real gain in a quiz app that isn't
scroll/perf-critical). The map viewer, tour player, and quiz engine are
written once.

**Framework: Svelte** (SvelteKit for the app shell). Lighter than React,
pairs well with a canvas/map-heavy UI.

The portable HTML5 export uses the same browser core with a separate hash-router
build (`VITE_GEOCLICK_HTML5=1`). `scripts/prepare-html5.mjs` creates disposable
routes without changing authored pages; `appPaths.ts` preserves the physical
`index.html` URL beneath nested hosting directories. `mapResource.ts` loads one
metadata bundle per map, reducing the export to 743 files for 217 maps.
`scripts/package-html5.mjs` validates the archive and records source provenance;
`release-assets.mjs` verifies its tag, coverage and checksums before publication.
PMTiles require HTTP byte-range support. Fonts may still use external glyph
services, so the portable browser ZIP does not promise offline operation.

`MapNav.svelte` owns localized map/mode document titles and detail-map
navigation. `mapControlsLanguage.svelte.ts` supplies the initial MapLibre UI
locale and follows later language changes through scoped DOM labels; its
reactive subscription and observer end when that map is removed. It does not
replace maps, alter camera state or access private MapLibre locale fields.

## Map rendering: MapLibre GL JS + PMTiles

- **MapLibre GL JS** — open-source WebGL vector-tile renderer. Gives custom
  styling, smooth camera flights, labels that fade/scale with zoom — this is
  what makes the map "gorgeous" instead of Seterra's flat SVG look.
- **PMTiles** — a single static file format for vector tiles, servable over
  plain HTTP range requests, or read straight off disk in Tauri. No tile
  server to run; ships as an app asset; works fully offline. Ideal for the
  local-install POC.
- **Source data**: tiles built from **Natural Earth** (genuinely public
  domain) via `tippecanoe`. A map of several countries (#39) reads the
  admin-0 layer as well: `build-map.ts --level=country` makes countries
  the targets, `build-points-map.ts --countries/--continent` takes towns
  from several, and the pure choices both make (what is a country, how
  small is too small, whose name field a town reads) are
  `data/scripts/multiCountry.ts`, unit-tested from `app/`. OpenStreetMap extracts are the natural next step
  for finer landmarks, but note OSM is **ODbL** (attribution + share-alike
  required) — not public domain.
- **No always-on name labels**: `data/styles/base.json` deliberately has no
  layer rendering target names on the map. Geoclick is a place-recognition
  game — labeling every region by default would give away the answer
  before the user even guesses. Names appear only on demand: a popup at
  the clicked location right now (Iteration 2), and during a guided tour's
  scripted reveal later (Iteration 3). The underlying `labels` source-layer
  (one point per target, at its centroid) still exists in the tiles for
  that on-demand use — it's just not wired into the default style.
  Since v0.4.0 (FT-13) a map *opens* on its Overview, which labels every
  target with DOM popups. That's a deliberate product call: see the map
  with names first, then test yourself. The style itself still has no label
  layer, and the progress map, Quiz and Tour reveal names only from what
  the player has earned or asked for.
  Since v0.6.0 (FT-23/FT-24) those popups never overlap:
  `labelCollision.ts`, installed by `createMap` for every view, measures
  them after each map move, puts each in the best-scoring free spot it
  has (a region's name on its middle or a line off it, a town's on one
  of eight spots beside its dot, never on it, and off other towns' dots
  wherever it can - `createMap` hands the pass the projected dots, FT-63)
  and hides
  any name with nowhere left to go, until a zoom makes room. See
  DECISIONS.md, "Names never overlap".
  Since FT-66 the Explore map draws a region's name *along* the region
  where it fits: `stretchedNames.ts` is an SVG `textPath` overlay over the
  canvas, one curve per region from the `spine` in `map.json` (three
  points of a quadratic Bezier, written by `data/scripts/mapSpines.ts`
  from the committed tiles). Where a name does not fit at the popup's own
  size, its popup - kept all along, hidden with `is-stretched` - comes
  back. Stretched names are fixed obstacles to the collision pass
  (`setLabelObstacles`) and register a hit shape with `labelMagnify.ts`,
  so hover and tap reach them. Quiz and Tour still draw popups only.
- **A second tileset per map, for the Terrain layer** (v0.8.0, FT-33).
  Beside each map's `tiles.pmtiles` sits a `terrain.pmtiles` holding the
  sea, the rivers and Natural Earth's *named* physical features — ranges,
  deserts, basins, seas — built by `data/scripts/build-terrain.ts`. It is
  on by default since v0.9.1 (FT-43; it shipped off, and the result was
  that nobody who did not press the button saw the feature) and lives
  behind the map bar's Terrain button
  (`TerrainButton.svelte` → `mapPrefs.svelte.ts` → `refreshTerrain()`),
  and `terrainLayer.ts` adds the source and its three style layers to the
  live map the first time it is asked for, so nothing is fetched until
  then. Its names are DOM popups through the same `labelCollision.ts` as
  every other name, at a negative priority so a target's own name always
  wins the space. The layers are declared in `terrainLayer.ts` rather than
  in `base.json` because MapLibre rejects a style layer whose source does
  not exist yet; `base.json`'s metadata note points at it. Why a separate
  archive rather than four more layers in the map's own: DECISIONS.md,
  "The map can show what is under it".

- **The map's own chrome** (2026-09-24, tablet play). `createMap`
  (`geoclickMap.ts`) adds, under MapLibre's zoom control,
  `HideButtonsControl` (`hideButtonsControl.svelte.ts`), which toggles
  `mapNavHidden()` in `mapPrefs.svelte.ts` (session-only) and `MapNav`
  hides while it is on. On map routes, `VersionBadge.svelte` follows the same state and tutorial visibility rule. About keeps its badge visible (#315). The Quiz's tray and the Tour's controls call
  `publishBottomOverlay` (`mapBottomOverlay.ts`) from an `$effect`; it sets
  `--map-bottom-overlay` and `--window-bottom-overlay` on the page root,
  which `app.css` reads for the map's bottom controls. The version badge sits above the map controls. `createMap` also folds the compact credit on a narrow screen.
- **Appearance** (#284). The map toolbar keeps secondary view status and preferences in a native
  `Settings` disclosure, collapsed on each map mount (opened for the Terrain tutorial step).
  Primary quiz-mode controls render above Settings through a separate snippet;
  a compact prompt above the tray tracks selection and feedback. Map-type switches preserve the activity.
  `AppearanceButton.svelte` opens the shared native dialog
  `AppearanceSettings.svelte`, mounted once in `+layout.svelte`.
  The synchronous `app.html` bootstrap applies stored appearance before paint;
  `appearanceBootstrap.test.ts` checks its literal allowlists against the
  canonical definitions. `appearance.svelte.ts` holds device preferences; `appearance.ts` validates
  the versioned localStorage record. Root percentage font sizing composes
  with browser defaults; `appearance.css` supplies semantic color roles.
  `geoclick:appearancechange` refreshes quiz tray measurements, label
  collisions and stretched-name geometry without replacing the round.
  Geographic/category palettes and terrain remain map semantics.
- **The start screen's toolbar** (FT-82, #91). `StartBar.svelte` holds
  everything that sat above the map, as icons in the owner's card games'
  style: the Map / List toggle, My maps, `LanguageSwitcher`, the Tutorial
  (`TutorialButton icon`), About and, in the apps, Exit. The bar's styles
  are global in `app.css` (`.gc-bar`, `.gc-tool`) because the pages it
  opens share them. My maps (`routes/my-maps`, Favourites then Recent as
  `MapCard.svelte`s) and About (`routes/about`) are routes with a
  `PageBar.svelte` (Back, and Escape): `backNavigation.ts` already sends
  Android Back from any such route to `/`.
- **The start screen's world map** (FT-77, #58). `WorldPicker.svelte` on
  the home page is a MapLibre map of its own, not `createMap`. Its tiles are
  `data/maps/world-picker/` (`build-picker.ts`), which has `land` and
  `countries` layers and no `map.json`. The view (the world, or a continent
  id) lives in `mapPrefs.svelte.ts` (`pickerView`, kept on the device).
  `+layout.svelte`'s back button calls `pickerGoUp()` before leaving the
  app. Beside the map is the catalog in sections (`MapSections.svelte`,
  #58 amended 2026-09-26): the six continents' own groups, then each
  continent's countries, or one continent's alone when the map is on it.
  `catalogSections.ts` groups them, reading each country's continent from
  `picker.json`, which is bundled at build time. `MapRows.svelte` is one row
  per catalog group: its name, `groupProgress` (`homeProgress.ts`) and a
  `<select>` of its maps. A tap on a country marks its row, or its
  continent's for a country with no maps (`hasMaps`, `worldPicker.ts`). The
  home page shows the picker or the list by `homeView()` (FT-78). The list
  is the same `MapSections`. The prerendered HTML is the list, and a
  running tutorial forces it.

- **A derived fact per target** (v0.8.0, FT-34). `data/scripts/build-facts.ts`
  writes `data/maps/<id>/facts.json` beside each `map.json` — structured
  fields, not prose: where a place sits in its country, whether it has a
  coast, what range it is in, its biggest town, its tallest summit, its
  neighbours, its population and what that was in 1950. The sentence is
  composed at run time by `app/src/lib/facts.ts` from the i18n dictionary,
  so the derived half is trilingual with nothing translated by hand — only
  proper nouns and numbers cross the language boundary. The geometry behind
  it (`data/scripts/factGeometry.ts`) is pure and unit-tested; the file is
  fetched lazily, and a map without one is simply a map with no fact box.

- **One fact card, four screens** (v0.8.0, FT-35). `FactCard.svelte` is
  rendered by the Overview (tap a place), Known (the click that already
  reveals the name), the Quiz (inside `markSolved`, so it cannot appear
  before an answer is resolved) and the Tour (each step, filling the
  `narration` field `tour.ts` declared in iteration 6 and never used). Each
  view decides *when*; the card only decides how it looks and how many
  clauses fit. It declares `data-map-overlay="bottom"` so `mapFit.ts`
  reserves its space, and takes no pointer events, so a quiz drag that
  crosses it still lands on the map underneath.

  **It pins the name origin and rotates the rest** (v0.9.3, FT-47):
  `placeFacts` returns hooks[0] as a fixed `origin` and rotates hooks[1..]
  as `extra`, so the etymology is on the card every visit. Rotating all of
  them, which is what it did before, hid the origin two visits in three.

  **It shows at most one derived clause** (v0.9.1,
  FT-45). The derived half used to be a composed sentence and led the card;
  it was cut to what the map does not already show - a region's biggest
  city, a town's region and rank - and moved under the name-fact. That
  removed FT-42's small-screen rotation, which existed to alternate two
  full lines, so `cardLines.ts` went with it.

- **Name-facts, authored and rotating** (v0.8.0, FT-36). `data/facts/<country>.json`
  is the only hand-written content in the project: a list of one-sentence
  facts per place, the first about where the NAME comes from.
  `build-facts.ts` projects each into every map containing that place, and
  the card shows a different one on each encounter, counting per device in
  localStorage. `mapData.test.ts` fails on a fact whose id matches no
  target - otherwise the sentence is simply never shown and nobody notices.
  **Every target on every map now has one** (v0.9.0, FT-41): 28 country
  files, 1 814 authored places, 5 448 sentences, covering all 2 235 targets
  across all 63 maps. **Three sentences each** is the floor everywhere -
  two is a flip between two things, not a rotation. The 64 maps v0.11.0
  added have almost none yet; v0.12 writes the continents and the 15 new
  countries ([PLAN_V0.12.md](docs/PLAN_V0.12.md)).

  One file per country, not per map, is what makes that affordable: Italy's
  131 entries feed five maps, and the USA's 219 feed five more. Where one
  id means two different places on two maps - `new-york` the state and the
  city, `jilin` the province and the city - the entry splits into
  `{region, city}` and `build-facts.ts` picks by the target's kind.

  Which file a target reads is `authoredResolver` (`factsHooks.ts`): the
  map's country, or a town's own `country` on a map of several countries
  (#39), or `data/facts/world.json` for a whole country on a continent's
  Countries map (FT-69). `factsFileFor` names the file, and is where the one
  country two maps spell two ways ("Czech Republic", "Czechia") is joined.

- **The Learn map is what a map opens on** (v0.9.0, FT-39), and a tap adds
  or removes a name, kept per map for the session in `mapPrefs.svelte.ts`
  (in memory since #11). `shownNames.ts` holds the whole rule - earned
  strength from the clean streak, overridden either way by a tap, a tapped
  name always drawn as Chosen - and is pure and unit-tested; `MapView.svelte` only
  draws what it is told. The back-button hierarchy follows: every
  sub-screen returns to `/map/<id>`, which returns to the map list.

## Domain model

**Target** — the thing being learned. Not just points: a river or mountain
range is a line, a country/region/lake is a polygon.

```
Target {
  id, name, aliases[], type: region|state|city|river|mountain|lake|landmark,
  geometry: Point | LineString | Polygon,
  tier, hint/image?
}
```

Hit-testing differs by type (radius for points, buffer for lines, fill for
polygons); the interaction model is otherwise the same.

**Map** — a base style + a curated set of targets + per-target
visibility/zoom rules. Stored as **JSON/GeoJSON files**, not DB rows —
portable, diffable, git-friendly, exportable/shareable.

**Tour** — an ordered, data-driven script over a subset of a map's targets:

```
TourStep { targetId, cameraBounds, dwellMs, narrationText? }
```

A generic Tour Player walks the array, driving MapLibre's `flyTo`/`easeTo`
and animating in a marker/label per step. Authoring a tour is just authoring
more JSON — same editor as maps.

**Quiz** — a drag-to-match game, not a flashcard form: every target in the
map appears as a name "slip" in a tray; drag one onto the region it names.
The region highlights while the slip is over it (neutral color — not
colored by correctness, so hovering doesn't leak the answer), sticks
(green, permanent) on a correct drop, and bounces back with a shake on a
wrong one. An earlier flashcard-style design (recognition: highlight a
point → guess the name; recall: show the name → click the location) was
the original plan but got replaced before building anything — the drag
mechanic reuses the same click/highlight infrastructure the explore and
tour views already have, just triggered by drag-hover instead of click,
and it reads as an actual *game* rather than a quiz form. Implemented as
`packages/quiz-engine` (pure session/scoring logic: `createQuizSession`,
`attemptMatch`, `isSessionComplete`, `scoreSession` — no UI or map
dependency) plus `QuizView.svelte` (the drag interaction: Pointer Events,
not HTML5 drag-and-drop, both for touch support later and so the drag can
continuously hit-test the map for the hover highlight).

An item's status is `'pending' | 'correct' | 'revealed'`, not just a
correct/incorrect boolean — after `MISSES_BEFORE_REVEAL` wrong drops on the
same slip, it auto-resolves as `'revealed'`: the name is shown and the slip
leaves the tray like a correct answer, but scored and colored differently
(excluded from `scoreSession`'s `perfect` count, a muted color on the map
rather than the real-success green) so a session can end without every
target having been genuinely solved, not stuck on one slip forever. Since
v0.6.0 that threshold is **one** miss (FT-20): a mistake ends the name's
turn and the answer is shown at once.

The two-direction flashcard idea isn't gone, just deferred — nothing about
the drag-to-match mechanic blocks adding it later as a second quiz mode.
Each target's per-attempt result feeds spaced repetition (`packages/srs`,
Iteration 6): targets missed more often get scheduled sooner. An
**SM-2-derived** scheduler, not classic SM-2: three grades (`again`/`hard`/
`good`) instead of SM-2's 0-5, `again` due the same day rather than
tomorrow, ease capped at 2.5 (`MAX_EASE_FACTOR`, recovering +0.1 per clean
review), and every interval capped at 365 days (`MAX_INTERVAL_DAYS`) —
uncapped, it overflowed `Date` by the 20th clean review (GC-010, see
DECISIONS.md). FSRS is a drop-in upgrade later since the scheduler interface
(`rate(previous, grade, today) -> CardState`) doesn't change. Since v0.6.0 (FT-26) a round is
"every target, every time" again, and the schedule it writes is not shown
anywhere: the map list says how well each map is known instead, and the
practice mode and "Up to date!" screen that due-only rounds needed are
gone (DECISIONS.md, "The scheduler keeps running, out of sight"). What the
player does see from the streaks is the difficulty ladder (FT-21) and the
progress map (FT-22). A round left half-played is kept in memory by
`quizRound.ts`, so looking a name up in the Overview and coming back does
not restart it. Iteration 6's due-queue design in ROADMAP.md is history
now, though its account of why a "hard" grade (correct, but only after a
mistake) graduates normally rather than forcing a same-day repeat still
holds.

## Storage — local-first

No backend for the POC. Progress (per-target SRS card state, last quiz
result per map) lives behind one `ProgressRepository` interface
(`app/src/lib/progressRepository.ts`) so the rest of the app never
touches platform-specific storage code. Besides the scheduler state, each
card carries an earned level, 0 to 3 (the `cleanStreak` field, FT-19): one
up for a clean placement, one down for a mistake since v1.1.0 (#256,
DECISIONS.md) — see ROADMAP.md's Iteration 5 for the concrete data shape.
Since v1.1.0 each map also has one JSON record (`MapRecords`: best time,
mix-ups, the last round's slipped count; the `map_records` table on SQLite)
and a `resetKnown` that forgets a map's levels and records. Three implementations exist behind it today,
picked automatically at runtime by `createProgressRepository()`:
`localStorage` in the plain browser; SQLite via `tauri-plugin-sql` on
desktop (Iteration 7, `desktop/src-tauri/src/lib.rs`'s `migrations()` is
the schema), picked when `isTauri()`; and SQLite via
`@capacitor-community/sqlite` on Android (Iteration 8+,
`app/src/lib/capacitorProgressRepository.ts`, same schema hand-mirrored
since Capacitor has no separate migrations file of its own), picked when
`Capacitor.isNativePlatform()`. While the tutorial runs, the chosen store
comes wrapped in its sandbox (`tutorialSandbox.svelte.ts`, FT-10):
Italy — Regions is kept in memory and thrown away afterwards, every other
map goes to the real store. Deliberately no user accounts for
this: spaced
repetition only needs somewhere to remember state across sessions on one
device, not a login. A sync backend (accounts, shared maps, cross-device
progress) is a clean later addition precisely because it's local-first
now — same shape as Anki's own architecture. First concrete trigger for
that addition: recording quiz scores per user across devices, which needs
sign-in first. The owner selected Google/Firebase first in release plan #311
and approved integration design #313. Production sync remains unimplemented.
The isolated Auth/Firestore experiment in `spikes/firebase/` (proposal #301)
exercises synthetic data only. Its `native/` subproject is a separate Tauri
system-browser OAuth/PKCE proof with no game stores or Firestore writes;
real Windows Google sign-in and browser/native UID agreement have passed in
the development shell. The optional Windows credential proof now stores its
Google renewable grant natively through `vault.rs`, with project/client/account
binding and cancellation generations in `session.rs`; its SDK session remains
in memory. Real save/restore/forget across process restarts has passed. Android
and production integration remain separate checks. Guest play remains available
without an account. The separate `spikes/firebase/android/` Capacitor project uses compatible isolated dependencies and a guarded emulator-only APK. Its release-signed API 35 check passed native Google identity, browser/Windows UID agreement, remembered fresh-token restore and sign-out/forget. Production progress integration remains pending. The READMEs distinguish automated tests from live evidence.

The account-sync foundation is `progressEvents.ts` (validated immutable
operations, causal/reset-safe projection) and `indexedDbProgressJournal.ts`
(account-bound atomic browser journal/pending uploads), plus
`guestProgressImport.ts` (explicit preview/confirmation, account-wins conflicts,
original guest preservation and retry-safe baselines), and
`accountProgressRepository.ts` (account projection/reset adapter and serialized
quiz operations). QuizView captures answer/completion operations when that
capability is present, while guest stores keep snapshot writes. Sitting IDs and
repository scopes prevent resuming another account's half-finished round. See
[the journal contract](docs/PROGRESS_JOURNAL.md). The game repository factory
defaults to its existing guest stores. `progressSync.ts` and
`firestoreProgressTransport.ts` provide bounded immutable delivery; production
rules live in `firebase/firestore.rules`. Firestore Lite has no persistent cache
or offline queue; the local journal owns durability. Local Auth/Firestore emulator
tests include the full real-IndexedDB path. The browser-only `account.svelte.ts` bridge activates `browserAccountSession.ts`
after an explicit configuration is present. `AccountButton.svelte` exposes a quiet experimental entry in the main-screen footer;
`AccountSyncStatus.svelte` shows read-only status in toolbars only for signed-in progress.
`AccountDialog.svelte` is mounted only on the main route, outside the account-remount key, and hosts localized experimental `AccountPanel.svelte` controls separately
from Appearance; `browserFirebaseAccount.ts` uses Google popups and
explicit memory/remembered persistence. Account ownership changes key the layout
so views remount with captured destinations. `sqliteProgressJournal.ts` now provides native one-row CAS durability;
`tauriProgressJournal.ts` and `capacitorProgressJournal.ts` reuse their existing
migrated guest database connections and require a host writer actor. Migration 4
adds the owner journal table without copying or clearing guest progress. Windows native
auth/lifecycle now uses `windows_account` Rust commands and
`windowsAccountGateway.ts`/`windowsFirebaseAccount.ts`, with system-browser PKCE,
protected remember/forget, guarded offline local identity and native SQLite.
Installed/live Windows verification and Android integration remain separate.
`dev:windows-account` launches an isolated app identifier/data/vault scope. Guest/offline play never requires an account.

## Repo layout

```
/app                          shared web core: map viewer, tour player,
                               quiz UI, editor
/packages/quiz-engine          pure TS, framework-agnostic, unit-testable
/packages/srs                  pure TS scheduler (SM-2-derived now, FSRS later)
/data                          map definitions + build pipeline (see below)
/desktop                       Tauri wrapper
/mobile                        Capacitor wrapper
```

### Rivers maps

The map catalogue adds Rivers entries from the generated target index.
The shared map loader builds a physical MapLibre style from bundled GeoJSON.
Known, Overview, Quiz and Tour use the same routes and target IDs as other
map types. In the Quiz, riverHit.ts projects courses into screen space and
selects the nearest line under the tap or drop. The standard fact card reads
authored notes and structured river facts from the same offline bundle.
The builder and source inputs are documented in MAPS.md.

### How built map data reaches all three shells

There is exactly one copy of the map data in the repo, and three shells
reach it through one prepared directory and one mirror. `app/static/maps`
and `app/static/styles` are **generated from `data/` at build time** by
`app/scripts/prepare-assets.mjs` (run from `predev` and `prebuild`); they
are gitignored, not committed:

```
data/maps/    <--- app/static/maps      (prepared link or copy)
data/styles/  <--- app/static/styles    (prepared link or copy)
```

`app/static/` holds only those two prepared directories plus two real
files, `_redirects` and `robots.txt`. Everything a map needs — `map.json`,
`tour.json`, `facts.json`, `tiles.pmtiles`, `terrain.pmtiles` — is served
straight out of `data/maps/<id>/` at `/maps/<id>/…`, so with the link in
place a rebuilt map is live on the dev server with no copy step, and the
app fetches the same URL in all three shells. Where the filesystem refused
a link and `prepare-assets.mjs` copied instead, a change to the source data
needs it re-run.

`vite build` copies the prepared directories into `app/build/` as real files.
Both native shells then wrap **that same directory**, unmodified:

- `desktop/src-tauri/tauri.conf.json` → `build.frontendDist:
  "../../app/build"`
- `mobile/capacitor.config.ts` → `webDir: '../app/build'`, from which
  `npx cap sync` copies into the Android assets

So `app/build` is the single artifact: the web deploy, the desktop
bundle's payload and the APK's assets are the same bytes, and there is no
mobile-only or desktop-only frontend code.

**Preparing them is the fragile part, so the build checks it.** Until
FT-58 these were committed symlinks: a tool that did not preserve them — a
zip round-trip, a Windows checkout without Developer Mode or
`core.symlinks=true` — turned each into a small text file containing a
path, and the build then shipped 15-byte "tilesets". Now
`prepare-assets.mjs` creates a true directory symlink on whatever machine
builds, or copies the data where the OS refuses one, and
`check-build-assets.mjs` runs in `postbuild` and **fails** when the assets
did not reach `app/build`. ONBOARDING.md's "Gotchas" section has the
symptoms.

## Screens and navigation

The home page (`/`) lists every map by country. Above that list come
**Favourites** (starred maps, FT-16) and **Recent** (the last 5 maps
opened, FT-15), both stored on the device by `mapPrefs.svelte.ts` and
shown together in one panel, with an "All maps" heading before the
countries (FT-17). Every
card and the map bar has a star (`FavouriteStar.svelte`). A map card opens that map's
**Overview** (`/map/<id>/overview`), where every name is shown. The map bar
(`MapNav.svelte`) then switches between that map's modes:

| Tab | Route | View |
|---|---|---|
| Overview | `/map/<id>/overview` | `OverviewView`: every name labelled |
| Progress | `/map/<id>` | `MapView`: every name you know, drawn as strongly as you know it (FT-22); clicking a region still names it |
| Quiz | `/map/<id>/quiz` | `QuizView`: place the names (drag, or tap then tap) or, in Pick the name, pick the name of the lit-up place |
| Tour | `/map/<id>/tour` | `TourView`: a guided tour |

Until v0.4.0 a map opened on Explore. FT-13 made Overview the first
screen (DECISIONS.md, "Feature programme decisions").

**The quiz's helpers (v1.1.0, #270)** are pure modules beside `QuizView`,
each unit-tested: `quizDrop.ts` (is a drop right), `touchDrag.ts` (where a
finger's drag aims, tap or drag), `difficulty.ts` (the hand), `nameIt.ts`
(Name places' choices), `confusions.ts` (mix-ups), `roundReport.ts` (what a
round changed, best times) and `feedback.ts` (sound and haptics).
`ScorePanel.svelte` shows the end of a round. The start screen's suggestion
comes from `suggestion.ts`, and `homeProgress.ts`'s `worldProgress` supplies
world totals and gold completion outlines. `WorldPicker.svelte` keeps countries with their own maps in continent colors
independent of progress; unavailable countries use neutral land fill (#296, #309).
`appearance.css` keeps all `MapView` retention labels plain, including town pills
and curved region names; quiz-answer guidance retains its separate styling (#310).

**The tutorial** (FT-11, script in `docs/TUTORIAL.md`) runs over these
same screens rather than copies of them. A Tutorial button sits on the
home page header and in the map bar. `TutorialOverlay.svelte`, mounted
once in `+layout.svelte`, draws the spotlight, the step card and the
"paused" bar. The steps and every rule for moving between them are pure
data and a pure function in `tutorialMachine.ts`; `tutorial.svelte.ts`
holds the live state and carries out what the rules ask for (navigate,
switch the progress sandbox on or off). The real elements are marked
with `data-tutorial="…"` attributes, and three views report the
player's actions through small hooks that do nothing outside the
tutorial: OverviewView (zoom or pan), MapView (a name shown on the progress map)
and QuizView (a scored drop). Its progress runs in the sandbox described
under Storage. On a first visit the home page also offers it with a "New
here?" nudge (`TutorialNudge.svelte`, FT-12), until it has been started
once or dismissed; nothing ever starts it by itself.

## Demo maps & map-creation process

First three demo maps: **Italy (regioni)**, **Germany (Bundesländer)**,
**USA (states)**. All three are administrative-level-1 subdivisions of their
country, so a single Natural Earth dataset —
`ne_10m_admin_1_states_provinces` — covers all of them consistently. That
also means the same pipeline and the same base map style serve all three.

```
/data
  /source                     raw downloaded Natural Earth files (gitignored)
  /scripts
    fetch-natural-earth.sh    downloads + caches source datasets
    build-map.ts              filter → simplify → tile → derive targets
    build-points-map.ts       the same for towns/cities (point targets)
    mapColors.ts              adjacency from the tiles → per-target colorIndex
    build-map-colors.ts       recolour committed maps (npm run build-map-colors)
  /maps
    <map-id>/map.json         Map Definition (metadata + curated targets)
    <map-id>/tiles.pmtiles
  /styles
    base.json                 shared MapLibre style
```

The scripts are committed to the repo on purpose, not run once and
discarded — reproducing or auditing any map shouldn't depend on asking
how it was made. **See [MAPS.md](MAPS.md)** for the actual process
(step by step), the exact build command behind every map currently
shipping, known snags found while building them, and what's planned
next (Italian provinces; Italian/German towns above a population
threshold — the latter genuinely blocked on a real design question, not
just an unstarted task, see that file).

## Hosting / deployment

The 1.15 public website uses the same Vite/SvelteKit application with
`app/public-routes`, a separate template and `app/build-public` output. The
registry combines authored geographic groups with stable locale slug data and
checks the combined standard and river inventory during generation. The server
load renders a catalogue or an educational document with an explicit locale.
The host mounts the existing activity after hydration and passes navigation to
the activity through Svelte context. The same progress repository keys and
target IDs are used across public URLs. Each activity variant uses a query
parameter and shares its map-language document and canonical URL.

**GitHub Pages mirror.** `.github/workflows/pages.yml` builds the existing
portable HTML5 export from `main`, validates authored content with
`package-html5.mjs --allow-untagged`, and publishes the extracted static site.
Hash routes and physical-folder-relative assets work beneath `/Geoclick2027/`
without a host-specific SPA fallback. PMTiles remain same-origin byte-range
requests. The build and deploy jobs are separate so a deployment can be retried
without rebuilding. Browser-local progress is scoped to the Pages origin;
no Firebase account configuration is supplied. This mirror leaves the normal
Netlify pathname-routed build intact.

The browser leg needs a public host. Because the app is **local-first with
no backend** (see Storage, above), the browser build ships as a fully
static site — `@sveltejs/adapter-static` instead of `adapter-auto`. Not
every route prerenders, though: `/map/[mapId]` and its `/tour`, `/quiz`,
and `/overview` routes are `ssr=false` (MapLibre needs the DOM) and not
enumerated at build time
(we don't hardcode the list of map ids into the build), so they're served
via adapter-static's SPA fallback (`200.html` — the filename Cloudflare
Pages and Netlify both recognize) instead of a prerendered file per map.
That constrains the hosting decision usefully: any static host with SPA
fallback support works, chosen on cost/convenience, not runtime
capability.

**Two adapter-static + SPA-fallback gotchas hit while actually testing the
built output** (not just a successful `vite build` — see ROADMAP.md's
Iteration 3.5 for the full story):

- Default relative asset paths (`./_app/...`) break once `200.html` is
  served for a nested URL — the browser resolves them against the
  requested path, not the site root. Fixed with `paths: { relative: false
  }` in `vite.config.ts`.
- maplibre-gl's worker file is invisible to Vite's static-asset analysis
  (its URL is built from a runtime template literal), so it never makes it
  into `vite build`'s output at all — a *different* failure from the dev-
  server worker issue in Iteration 2, hit again on the production build
  path specifically. Fixed with a `postbuild` script that copies it (and
  its own dependency, `maplibre-gl-shared.mjs`) into the build output by
  hand. Both bugs were silent: no error in `vite build`, no error in the
  browser console — tiles fetched fine, the map just never rendered.
  Caught only by serving the actual `build/` output and hard-loading a
  deep-linked route in a real browser.

**Cloudflare Pages — tried, abandoned.** Was the original recommendation
(generous free tier, git-integrated, global CDN). In practice, getting an
actual deploy working surfaced one account-side bug and three platform
behavior surprises in a row: an unresolvable "build token belongs to a
user who left your organization" error in their Git-integration product;
the dashboard silently creating the project as a **Worker**, not a classic
**Pages** project, despite every settings screen looking Pages-shaped
(`wrangler pages deploy` errors with "project does not exist" against a
project that's right there); `_redirects` being applied *before* checking
for an existing static file at all, the opposite of their own classic
Pages documentation, which broke every real asset (tiles, `map.json`)
until scoped narrowly; and murky, seemingly non-working HTTP Range-request
support on Workers static assets specifically (their own tracking issue is
closed as "completed," but our live deploy still returned the whole
40 KB `.pmtiles` file with `200` instead of a partial `206`) — a hard
blocker, since `pmtiles-js` refuses to run at all without real byte-range
serving. None of this was guessable from their docs; each was found by
actually deploying and testing the live result. Full blow-by-blow in
ROADMAP.md's Iteration 3.5. Decision: stop spending further effort on
Cloudflare specifically and evaluate the alternatives below in parallel,
each in its own branch, to see which one actually works with the least
fighting.

**Netlify — chosen.** Live at
[geoclick.netlify.app](https://geoclick.netlify.app/). The site was renamed from its
generated name (`zesty-centaur-40e7c5`) on 2026-09-19; the old address is
gone, so anything still quoting it — older release notes, the review of
2026-09-14 — points at a 404.
Confirmed to have exactly the properties Cloudflare didn't: `_redirects`
only applies to genuinely unmatched paths (existing files win), and real
HTTP Range-request support — the live deploy returns `206 Partial
Content` with a correct `Content-Range` header for `.pmtiles` requests,
which is the one thing Cloudflare could never get right. `netlify.toml`
at the repo root is the entire hosting-specific config: a build command
and a publish directory, no adapter changes, no redirect-scoping
workarounds needed. The friction that did show up was ordinary
dashboard-configuration stuff, not platform bugs: a team-wide "private by
default" visitor-access setting gating every request behind an SSO login
wall (found and fixed directly through Netlify's own MCP integration,
once the user connected it — `update-visitor-access-controls`), and the
production branch defaulting to `main` instead of `deploy/netlify` (no
`netlify.toml` on `main`, so build command/publish directory showed as
"Not set" until the branch was corrected in Site configuration → Build &
deploy).

Other candidates considered, not pursued further once Netlify worked:

- **Vercel** — prepared (`vercel.json`, `deploy/vercel` branch) but never
  connected, since Netlify already worked. Would work fine with the
  static adapter; more oriented toward Next.js but not disqualifying for
  a plain static site.
- **GitHub Pages** — prepared (`deploy/github-pages` branch: Actions
  workflow + a `BASE_PATH`-driven subpath fix, since project repos serve
  from `user.github.io/repo-name/` rather than the domain root) but never
  connected — would've required making the repo public first (GitHub
  Free doesn't serve Pages from private repos), and Netlify made that
  trade-off unnecessary. The repository is now public and the portable HTML5
  mirror described above replaces that old subpath-build approach; the trial
  branch remains historical reference.
- **Replit** (Static Deployment) — no confirmed account, not tried. Worth
  reconsidering later if the optional sync backend from Iteration 8+
  materializes (Replit could host a Node API + Postgres alongside the
  static frontend without switching platforms).
- **Public play link** — direct players to [GitHub Pages](https://diegoami.github.io/Geoclick2027/).

**Status**: deployed and verified — all three demo maps (as of Iteration 3.5;
237 maps across 81 countries are in the working tree (Natural Earth labels Czech Republic and Czechia are joined), click-to-highlight,
The v1.0 country pipeline is configured in `data/scripts/v1CountrySpecs.ts`.
Its two source importers pin licensed boundary snapshots; current-source
recipes and Angola's legal grouping reconstruction live beside the builders.
Town metadata points to its administrative map with `regionsMap`, so context
polygons and city-region facts use the same names and footprints. Neutral
contested areas remain land context. `audit-v1-country-facts.ts` checks the
44 expansion maps for complete authored EN/IT/DE hooks.

and tour mode all confirmed working against the live Netlify URL (not
just a successful build). See ROADMAP.md's Iteration 3.5 for the full
story, Cloudflare included.

### Localized manual and full authored-coverage audit (v1.0 preparation)

`docs/USER_MANUAL.md` is English; `docs/USER_MANUAL.de.md` and
`docs/USER_MANUAL.it.md` are the localized editions. `app/scripts/build-manual.mjs`
bundles all three HTML fragments and shares the existing English screenshot
files once. Each translation discloses the image language. `/manual` follows
`getLanguage()` and aborts superseded fetches so an older response cannot
replace the current language. Build/content tests enforce anchors, current
version/counts, all 22 topics, the fourteen tutorial steps and actual UI labels.

`data/scripts/audit-authored-facts.ts` derives its scope from the catalogue
index and the existing authored resolver. It deduplicates by normalized fact
filename, target ID and city/region kind; country targets resolve through
world.json. --maps narrows a working batch; --strict applies the requested
sentence floor. The separate v1 expansion audit still protects its 735 targets.


The v1.0 source adapters are in data/scripts/fetch-serbia-towns.ts (pinned
RZS census/GeoNames inputs; read-serbia-census.py uses only Python's standard
library), fetch-backlog-boundaries.ts (current Kartverket counties and detailed
Danish coastline), and prepare-known-boundary-updates.ts (the approved Dutch
merger/German split and Leipzig disambiguation). The map builders read each
snapshot's actual provider attribution through placeSourceAttribution.ts.
The strict authored audit rejects empty/unknown selectors instead of reporting
a misleading 0/0 pass; its map count reflects the actual filtered coverage.
