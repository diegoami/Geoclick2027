# Geoclick

**[Play Geoclick in your browser](https://diegoami.github.io/Geoclick2027/)**

No install or account is required. Guest progress is saved in this browser.

[Watch the Geoclick playlist on LynxSupercluster](https://www.youtube.com/playlist?list=PLNl_MybP55PE).

**Try it: [Can you place Tuscany?](https://diegoami.github.io/Geoclick2027/#/map/italy-regions/quiz)**
Click or tap a name and then its region, or drag the name there. New here?
Press **?** and then **Start** for the three-minute tutorial; **About → User
manual** opens the illustrated player guide.

![A player drags Midtjylland onto its region in Denmark](docs/manual/quiz-dragging.jpg)

A geography-learning game: pick a map, take a guided tour, then quiz
yourself by placing each name where it belongs. The better you
know a map, the fewer names it offers you at a time — so a map you have
learned keeps being worth playing. 243 maps across 87 countries (and the six continents), in
eight interface languages, including Ukrainian. Portfolio project — see
[ARCHITECTURE.md](ARCHITECTURE.md) for the full pitch.

Created by Diego Amicabile.

**Windows or Android app:** installers are on the public
[releases page](https://github.com/diegoami/Geoclick2027/releases/latest)
in this source repository. How they're built and published:
[docs/RELEASES.md](docs/RELEASES.md).

**Player manual:** choose [English](docs/USER_MANUAL.md),
[Deutsch](docs/USER_MANUAL.de.md) or [Italiano](docs/USER_MANUAL.it.md).

**Support and feedback:** report problems on the
[Issues page](https://github.com/diegoami/Geoclick2027/issues), including the
version/build, map, mode, browser/device and reproduction steps when possible.
The public Pages game is guest-only: progress belongs to that browser and site.
Another browser has a separate copy, and clearing site data erases it. External
font services can be used, so offline browser play is not promised.

## Reuse and permissions

The rights holders reserve all rights to their original code and content. For permission requests and map-data attributions, see the [reuse notice](LICENSE).

## Download

Get the version marked **Latest** from [Releases](https://github.com/diegoami/Geoclick2027/releases/latest).

| Platform | File |
| --- | --- |
| Windows 10/11 | `Geoclick-X.Y.Z-windows-x64-setup.exe` (recommended), or `-windows-x64.msi` |
| Android 7+ | `Geoclick-X.Y.Z-android.apk` |
| Portable browser (from 1.0.0) | `Geoclick-X.Y.Z-html5.zip` |

Windows installers are unsigned. If SmartScreen appears, choose **More info → Run anyway**.
On Android, download the APK, allow your browser/file manager to **install unknown apps**,
and open it to install. Install a new version over the old one to keep local progress.
Very old Android builds used a different signing key; see [the signing-key history](docs/RELEASES.md)
before uninstalling, which clears progress.

The portable browser ZIP contains `index.html` and can be uploaded as an HTML5
game or extracted and served over HTTP with byte-range support. Use a 1280 × 800
frame; opening the file directly is not supported.

Each release includes SHA256SUMS.txt. Compare its entry with
certutil -hashfile <file> SHA256 on Windows or sha256sum <file> elsewhere.
Alpha and beta releases are for testing; the Latest link selects a stable release.
The apps do not update automatically. Historical v0.7.0 Windows checksum entries
are stale; its migrated release notes give verified hashes while preserving the
original files.

## Quick start (browser)

```bash
git clone git@github.com:diegoami/Geoclick2027.git
cd Geoclick2027
npm install
npm run setup-hooks              # once per clone: pre-push runs the quality gates
npx playwright install chromium  # once per machine: component tests run in it
npm run dev
```

Open the URL Vite prints (typically `http://localhost:5187`).

`npm run setup-hooks` points git at the committed `.githooks/`, whose
`pre-push` runs the four quality gates (`check`, `test`, `lint`, `build`)
and rejects the push if one fails. Run them by hand with `npm run gates`
(add `-- --quiet` for PASS/FAIL lines only);
skip the hook for a single push with `git push --no-verify`.

## Quick start (desktop app)

Needs Rust (via [rustup](https://rustup.rs)) and a C++ toolchain
installed first — see [ONBOARDING.md](ONBOARDING.md#running-the-desktop-build-iteration-7)
for platform-specific setup (Windows needs VS Build Tools' C++ workload;
Linux needs webkit2gtk + friends). Once those are in place:

```bash
npm install               # from the repo root, once
npm run dev --workspace=app    # terminal 1: starts the dev server
```

```bash
cd desktop
npm run dev                # terminal 2: opens the app in a native window
```

To build an actual installer instead of running in dev mode:

```bash
cd desktop
npm run build
```

Installers land under `desktop/src-tauri/target/release/bundle/`
(`.msi`/`.exe` on Windows, `.deb`/`.rpm`/`.AppImage` on Linux).

## Quick start (Android)

Needs [Android Studio](https://developer.android.com/studio) (bundles the
JDK Gradle needs) with an emulator (AVD) set up, or a real device with USB
debugging enabled. Once that's in place:

```bash
npm install                    # from the repo root, once
npm run build --workspace=app  # builds app/build, the web assets the app wraps
cd mobile
npm run sync                   # copies app/build + native plugins into android/
npm run open                   # opens the project in Android Studio
```

From Android Studio, press Run to build and launch on the selected
emulator/device. There's no `dev`-mode live-reload script yet (unlike
desktop) — re-run `npm run sync` after any app change and re-launch from
Android Studio to see it.

## More docs

- [docs/USER_MANUAL.md](docs/USER_MANUAL.md) — the player's manual, with screenshots
- [ARCHITECTURE.md](ARCHITECTURE.md) — system design and stack choices
- [ROADMAP.md](ROADMAP.md) — what's built, what's next
- [ONBOARDING.md](ONBOARDING.md) — day-to-day workflow, repo layout, gotchas
- [DECISIONS.md](DECISIONS.md) — the *why* behind product/design choices
- [MAPS.md](MAPS.md) — how demo maps are built

## GitHub Pages

[Play Geoclick on GitHub Pages](https://diegoami.github.io/Geoclick2027/).
The Actions workflow builds the existing portable HTML5 export from `main` and
publishes only its static files. Hash navigation keeps map, tour and quiz URLs
working under `/Geoclick2027/`, including on reload. PMTiles are served from the
same site using HTTP byte ranges. The normal Netlify build is unchanged.

In Settings → Pages, select **GitHub Actions** before the first deployment.
The workflow runs on pushes to `main` and can also be started manually. It does
not create a version tag or publish installers.

This deployment needs no account backend. Progress is stored in this browser
and is separate from Netlify or an installed app; it is not automatically
transferred between them. Firebase account configuration is not included in
the Pages workflow. External font glyph services can still be used, so this
is not an offline-hosting promise.

To build the same site locally from a clean commit:

```sh
npm ci
node scripts/package-html5.mjs --allow-untagged
```

Extract the generated `dist-release/v<version>/Geoclick-<version>-html5.zip`
and serve it over HTTP with byte-range support, as for the portable release.
