# Geoclick 1.15 Windows distribution proposal

The current full installer supports offline map play on Windows with WebView2 installed. Keep it available. If smaller installers are worth supporting, prototype the World sampler as an additional download with Italy Regions, Europe Countries, Asia Capitals and Asia Rivers. It covers the tutorial and gives learners four map families to try offline. The Tutorial starter is smaller, but its single map gives a more limited first experience. Approve a pack implementation separately after completing the Windows measurements. [Release scope and W1–W4](https://github.com/diegoami/Geoclick2027/issues/443)

## W1 · What is in the current Windows release

The published Windows x64 v1.4.4 assets are from baseline commit `c3fda42334801cd5ff60940d1883215dd7e403e2` (the peeled tag and release provenance agree). Both installer SHA-256 digests matched GitHub's published metadata. The Windows build uses Tauri's release command and embeds the existing frontend from `app/build`. Linux x86-64 archive inspection used 7-Zip 25.01, Node 24.22.3 and XZ Utils 5.8.1. A separate hosted Windows run installed and opened the NSIS release. [Release artifacts](https://github.com/diegoami/Geoclick2027/releases/tag/v1.4.4) · [Build configuration](../desktop/src-tauri/tauri.conf.json) · [Packaging command](../scripts/package-release.mjs)

| Published artifact or payload                 | Measured bytes |
| --------------------------------------------- | -------------: |
| NSIS setup download                           |    107,324,242 |
| NSIS solid LZMA stream as reported by 7-Zip   |    107,260,750 |
| NSIS bytes outside the solid stream           |         63,492 |
| NSIS helper payloads before compression       |        105,854 |
| MSI download                                  |    108,105,728 |
| MSI embedded MSZip cabinet                    |    107,678,367 |
| MSI bytes outside the cabinet                 |        427,361 |
| Main executable extracted from each installer |    117,497,344 |

The extracted NSIS and MSI executables have the same size and differ at two bytes identifying the bundle type. The audit decodes Tauri's embedded Brotli payloads and deduplicates by their ranges in the executable. Decoded byte counts represent resources that would be served to the WebView. Embedded byte counts are the actual contributions to the uncompressed executable. The NSIS solid stream and MSI cabinet compress the complete executable, so archive bytes cannot be assigned uniquely to individual embedded files. The controlled rebuild procedure below measures marginal outer compression. [Audit script](../scripts/windows-installer-audit.mjs) · [Tauri asset encoder](https://github.com/tauri-apps/tauri/blob/tauri-v2.11.3/crates/tauri-codegen/src/embedded_assets.rs)

| Embedded resources                                                                  |     Paths |   Decoded bytes |  Embedded bytes |
| ----------------------------------------------------------------------------------- | --------: | --------------: | --------------: |
| PMTiles and shared styles                                                           |       476 |     101,554,687 |      95,000,571 |
| Facts and tours                                                                     |       474 |       9,983,163 |       3,113,827 |
| Map and picker metadata                                                             |       239 |       3,277,773 |         571,121 |
| Bundled UI and entry HTML                                                           |        67 |       2,339,149 |         600,888 |
| River data, including river facts                                                   |        52 |       4,868,550 |       1,692,556 |
| Other frontend resources including manual images                                    |        39 |       1,744,267 |       1,361,983 |
| Standalone web fonts and icon files                                                 |         0 |               0 |               0 |
| **Total embedded frontend**                                                         | **1,347** | **123,767,589** | **102,340,946** |
| Executable remainder, including native code, runtime bindings, resources and tables |           |                 |  **15,156,398** |
| **Sum**                                                                             |           |                 | **117,497,344** |

The remainder includes 10,882,560 bytes in the PE code section and 26,112 bytes in the PE resource section, which contains native icons and other resources. SVG markup inside UI chunks counts with UI. Windows and WebView2 runtime files and the uninstaller, shortcuts, registry entries and file allocation overhead are outside this executable measurement. NSIS helper payloads are installer resources and do not belong in the application's footprint. The Linux native-frontend rebuild reproduced all map, river and style resources byte for byte. It differed from the published executable's frontend at 33 UI paths, so the category measurements use the released executable directly.

### Clean native NSIS installation

The published NSIS installer was installed silently in a fresh hosted Windows Server 2022 x64 job (OS 10.0.20348, image 20261213.394.1, Intel Xeon Platinum 8573C, Node 24.22.3). The installed executable had the same SHA-256 and length as the NSIS-extracted payload. The application install directory measured **117,587,217 logical bytes** before the first launch, consisting of `app.exe` (117,497,344 bytes) and `uninstall.exe` (89,873 bytes). The preinstalled WebView2 application directory was 763,736,636 bytes before and after setup. App configuration started empty and grew to 77,824 bytes after the launches. Separate WebView2 profiles occupied 5,482,624 to 12,686,481 bytes after use. This accounting excludes registry entries, shortcuts and filesystem allocation overhead. [Hosted Windows baseline job](https://github.com/diegoami/Geoclick2027/actions/runs/51881376441/job/160401265731)

## W2 · Full offline and starter options

The baseline embeds 237 standard map packages and 52 river packages, plus shared resources and the non-playable World Picker. Each proposed starter keeps the picker, shared style, manuals, UI and installed maps' facts, tours and terrain. Downloadable packs each use the existing map ID. The extra map choice in the table provides a concrete first-download example in each starter.

| Distribution              | Maps usable from first launch offline                       | Installer download bytes | App directory bytes | Example first extra map and Brotli body bytes |
| ------------------------- | ----------------------------------------------------------- | -----------------------: | ------------------: | --------------------------------------------- |
| Full offline, measured    | All 289                                                     |              107,324,242 |         117,587,217 | Already included                              |
| Tutorial starter, modeled | Italy Regions                                               |                6,827,104 |          18,033,921 | Asia Capitals, 3,393,912                      |
| World sampler, modeled    | Italy Regions, Europe Countries, Asia Capitals, Asia Rivers |               12,133,805 |          23,292,686 | Asia Cities, 3,117,904                        |

The executable estimates subtract measured unique Brotli spans. The model retains the measured 89,873-byte uninstaller in each app directory. The NSIS estimates subtract the modeled marginal change in raw LZMA compression when those specific spans are zeroed, using the published setup length as the starting point. The reconstructed baseline LZMA stream for the executable alone is 107,178,425 bytes compared with the setup's 107,260,750-byte stream including the helper files. Alignment, compression order, PE layout, compiled catalogue changes, new pack code and pack envelopes can move the totals. A signed archive manifest, signature and pack framing add transfer bytes. [Model implementation](../scripts/windows-installer-audit.mjs)

| Estimate                                                     | Tutorial starter | World sampler |
| ------------------------------------------------------------ | ---------------: | ------------: |
| Initial setup savings, bytes                                 |      100,497,138 |    95,190,437 |
| Initial setup savings, percent                               |            93.6% |         88.7% |
| Deferred downloadable Brotli bodies, bytes                   |       99,553,296 |    94,294,531 |
| Eventual app + all packs on disk, bytes before pack metadata |      117,587,217 |   117,587,217 |
| Setup + example extra map, transfer per 1,000 players        |        10.221 GB |     15.252 GB |
| Setup + all packs, transfer per 1,000 players                |       106.380 GB |    106.428 GB |

The storage estimates assume downloaded bodies remain compressed at rest. The full installer alone transfers 107.324 GB per 1,000 players. At an illustrative USD 0.09/GB, setup plus the example extra map costs about USD 0.92 or USD 1.37 per 1,000 players, versus USD 9.66 for the full installer. Separate any CDN request, storage and minimum charges. For 100,000 installs, multiply by 100. At 1,000 World sampler players all adding the rest of the catalogue, budget about 285,000 pack requests before manifest checks, retries or updates. Retaining two complete pack generations for rollback takes about 200 MB at the origin before other artifacts. Cache reuse and pack popularity determine actual traffic.

### Map pack contract

- **Offline first use.** Present installed maps immediately. Show the full catalogue with a clear install state for other maps. Keep the Italy Regions tutorial and first-quiz link playable without a network or account. With WebView2 missing, the current Windows setup may need the system runtime first. Record that base prerequisite separately and test a preinstalled runtime in the clean offline case.
- **Downloads.** Show the expected transfer and disk bytes before downloading. Stream to a temporary file on the same volume. Display bytes received, total bytes and cancellation. Save resumable state only when the server supports ranges and a matching stable identifier. Handle offline, timeout, HTTP failure and insufficient disk space with a status and retry. Cancellation clears temporary bytes by default. Keep a working pack if any update fails.
- **Integrity and compatibility.** Use HTTPS and a versioned signed manifest from the release channel, verified with a trusted package key and established libraries. Specify compatible app versions, map ID, stable target IDs, file paths, lengths and digests. Check the exact archive length and digest and validate decoded sizes and expected entries before activation. Reject unsafe paths, altered content and incompatible packs. Publish pack files by immutable version. Switch the active version atomically after validation and retain the prior compatible version for rollback. A failed or interrupted update leaves the current map usable.
- **Cache.** Display bytes, version, status and last use. Enable optional-pack removal and redownload. Keep bundled starter maps available. Set a visible soft cache limit and let the player choose what to remove. Protect a currently open map and clean abandoned temporary files on restart. Use an app-local cache directory with a distinct version namespace.
- **Learning progress.** Preserve target IDs and the existing SQLite database. Delete only pack files during removal and reinstall. The SQL plugin places relative SQLite databases under the application configuration directory. Keep cache resets and catalogue updates independent of that directory. Verify after learning a target, finishing a round, removing the pack, restarting offline, reconnecting and reinstalling. The card state, summary and records must match their saved values. Also test a second map, a pack rollback and interruption while a game is open. [Progress repository](../app/src/lib/sqliteProgressRepository.ts) · [SQL plugin storage](https://github.com/tauri-apps/plugins-workspace/blob/v2/plugins/sql/src/wrapper.rs)

## W3 · Visual focus and lazy loading

The four prototypes use identical map and authored resource sets. B moves Manual and About into a native `details` disclosure in the start bar and keeps their normal links. C defers the account-dialog component until requested. Account initialization remains in the root layout and the C and D builds still ship the deferred dialog chunk. D combines B and C. These prototypes are outside the shipped app.

The Linux proxy ran headless Chromium 156 at 1280 × 800 with software WebGL. Each variant loaded the production frontend over loopback HTTP in five fresh browser contexts. Timing is navigation to the first visible picker marker, including observed readiness. Page checks covered the world picker, switching to List, and the two overflow links in B and D. C and D's dialog code was deferred in the trace. Opening it against a configured Windows account was outside this browser check. The Linux proxy omits Windows process startup and sends PMTiles over HTTP byte ranges. Tauri loads tile archives whole.

| Variant                                | Frontend build bytes | Shipped JS/CSS bytes | Startup JS/CSS requests | Startup JS/CSS decoded bytes | Picker median (range), ms |
| -------------------------------------- | -------------------: | -------------------: | ----------------------: | ---------------------------: | ------------------------: |
| A · Current interface and loading      |          123,767,589 |            2,253,343 |                      29 |                    2,104,001 |       1,990 (1,742–3,171) |
| B · Focused interface                  |          123,768,031 |            2,253,679 |                      29 |                    2,104,337 |       1,690 (1,384–3,132) |
| C · Current interface with lazy dialog |          123,768,972 |            2,254,873 |                      30 |                    2,099,608 |       1,852 (1,387–5,367) |
| D · Focused interface with lazy dialog |          123,769,414 |            2,255,209 |                      30 |                    2,099,944 |       4,202 (3,453–6,603) |

B added 442 bytes to the frontend. C deferred 4,393 decoded JS/CSS bytes at startup (0.21%), added one startup request and shipped 1,530 extra JS/CSS bytes. The browser runs occurred in variant order on a shared host with varying load, so the timing variation cannot establish a change in startup latency. [Startup audit script](../scripts/release-checks/windows-startup-audit.mjs)

The published Windows installer also reached the interactive world picker in an actual WebView2 process on the hosted Windows VM. With three fresh WebView2 profiles on that VM, process launch to the observed picker marker took 7,817, 2,177 and 2,290 ms (median 2,290 ms). The observed JS/CSS response bodies ranged from 1,593,977 to 2,107,222 bytes across 29–30 requests. The browser reported Edge 131 in its user agent and used software WebGL flags. These times include CDP attachment and selector polling. Switching to List passed. The first scripted direct quiz entry timed out waiting for the quiz mode control. [Hosted Windows baseline job](https://github.com/diegoami/Geoclick2027/actions/runs/51881376441/job/160401265731)

A follow-up on the published installer selected **List → Italy → Quiz** using the app's rendered controls and answered a question. WebView request routing allowed the local Tauri asset and IPC protocols, and the quiz made zero external WebView requests. The native SQLite database recorded a `sardegna` card with one clean answer. A fresh WebView2 process reached the picker again and the card fields were unchanged after restart. This is a guest-play check on the released v1.4.4 binary in a hosted Windows VM. [Hosted Windows guest and persistence job](https://github.com/diegoami/Geoclick2027/actions/runs/51882182834/job/160403874366)

### Catalogue candidate guest check

The separate candidate job built a release-equivalent NSIS from a clean checkout of catalogue commit `47126396206260fba43bfac009bf1e1f8fef6458`. The setup was 107,517,431 bytes and its clean install directory was 117,923,601 bytes. On native WebView2, **List → Italy → Quiz** opened the standalone quiz and a correct answer saved a `calabria` card in SQLite. The app came back to the picker after a new process and WebView2 profile, and the saved card matched field for field. The WebView guard allowed the local Tauri protocols and observed zero external requests. The check used hosted Windows Server 2022 x64 with software WebGL. [Exact catalogue candidate Windows job](https://github.com/diegoami/Geoclick2027/actions/runs/51882969301/job/160406437824)

### Native A–D comparison

The four prototypes were built with Tauri's release NSIS command on the same hosted Windows Server 2022 x64 VM (image 20261213.394.1, AMD EPYC 9V74, Rust 1.100.1 MSVC, Node 24.22.3). The map set and build settings were identical. The verification revision was `b6441c0613e3e8e732c74694a95546dc6c3350af`, based on v1.4.4 with the Windows harness and a browser test fixture change. Each setup ran in the VM and each variant was launched with five fresh WebView2 profiles. List switching passed in all four, and the extra disclosure in B and D exposed the Manual and About links. [Native A–D build, install and startup job](https://github.com/diegoami/Geoclick2027/actions/runs/51881376441/job/160402518729)

| Variant                                |  NSIS bytes | App directory bytes | Median startup JS/CSS requests | Median decoded JS/CSS bytes | Launch-to-picker median (range), ms |
| -------------------------------------- | ----------: | ------------------: | -----------------------------: | --------------------------: | ----------------------------------: |
| A · Current interface and loading      | 107,286,300 |         117,698,321 |                             28 |                   1,574,962 |                1,828 (1,739–15,660) |
| B · Focused interface                  | 107,342,642 |         117,698,321 |                             28 |                   1,575,303 |                 1,566 (1,535–1,743) |
| C · Current interface with lazy dialog | 107,321,870 |         117,698,321 |                             29 |                   1,570,569 |                 1,802 (1,545–1,969) |
| D · Focused interface with lazy dialog | 107,356,131 |         117,698,321 |                             29 |                   1,570,910 |                 1,863 (1,580–2,029) |

B, C and D increased the setup download by 56,342, 35,570 and 69,831 bytes respectively. Each installed directory contained a 117,608,448-byte executable and an 89,873-byte uninstaller. C deferred 4,393 decoded JS/CSS bytes, or 0.28% of A's median, while adding one request. A's first launch took 15,660 ms. The next four took 1,739–1,857 ms. Because A ran first and the VM was reused across variants, the medians describe this run. A separate randomized sequence with controlled system cache state would be needed to compare launch latency. Guest-mode UI checks did not exercise the account dialog against a configured Windows account.

## Windows reproduction

Use an x64 Windows snapshot with the supported Visual Studio C++ Build Tools, MSVC Rust toolchain, Node/npm and current WebView2. Record Windows build, WebView2, CPU/GPU, disk, Node, Rust, Tauri CLI, NSIS, WiX, Git SHA, available disk and any signing flags before measuring. Start every variant from the same commit, take the measurements on the same machine and retain installer hashes.

### Archive and payload verification

The shipped artifact analysis runs on Windows or Linux, without invoking setup. With the release assets and 7-Zip installed, run the following in PowerShell at the repo root.

```powershell
New-Item -ItemType Directory -Force rendered/windows-audit | Out-Null
$audit = Resolve-Path rendered/windows-audit
$release = 'https://github.com/diegoami/Geoclick2027/releases/download/v1.4.4'
$setup = Join-Path $audit 'Geoclick-1.4.4-windows-x64-setup.exe'
$msi = Join-Path $audit 'Geoclick-1.4.4-windows-x64.msi'
Invoke-WebRequest "$release/Geoclick-1.4.4-windows-x64-setup.exe" -OutFile $setup
Invoke-WebRequest "$release/Geoclick-1.4.4-windows-x64.msi" -OutFile $msi
Get-FileHash $setup,$msi -Algorithm SHA256
(Invoke-WebRequest "$release/SHA256SUMS.txt").Content
$sevenZip = Join-Path $env:ProgramFiles '7-Zip/7z.exe'
& $sevenZip l -slt $setup
& $sevenZip x -y "-o$audit/nsis" $setup app.exe
& $sevenZip l -slt $msi
& $sevenZip x -y "-o$audit/msi" $msi Path
node scripts/windows-installer-audit.mjs "$audit/nsis/app.exe"
node scripts/windows-installer-audit.mjs "$audit/msi/Path"
# Optional with XZ Utils on PATH. The estimate takes several minutes.
node scripts/windows-installer-audit.mjs "$audit/nsis/app.exe" - --model-nsis
```

### Release-equivalent build and installed measurements

```powershell
git rev-parse HEAD
node --version
npm --version
rustc -Vv
npm ci
npm run tauri --workspace=desktop -- info
npm run build --workspace=desktop
$bundle = 'desktop/src-tauri/target/release/bundle'
Get-ChildItem "$bundle/nsis","$bundle/msi" -File | Select-Object Name,Length
Get-ChildItem "$bundle/nsis","$bundle/msi" -File | Get-FileHash
node scripts/windows-installer-audit.mjs desktop/src-tauri/target/release/app.exe app/build
```

Install on separate copies of the clean VM with the default WebView2 bootstrap policy. Record the install destination from setup. After launch and exit, use `Get-ChildItem $installDir -Recurse -File -Force | Measure-Object Length -Sum` for logical file bytes. Record a separate allocation or VM disk delta if needed. Record the app's config, WebView2 cache, and shared runtime directory changes in separate rows. Capture the difference with and without a preinstalled WebView2 runtime on connected snapshots, then test offline with WebView2 present. Open Italy Regions, answer a question and finish a round before recording progress and cache sizes.

For marginal outer-compression measurements, copy the frontend build to a disposable staging directory. In one variant per row, omit that row's files from the staged frontend and leave the other files identical. For executable baseline use an empty frontend containing only the minimal entry HTML. For resource variants preserve unrelated files and include facts and tours with river payloads wherever they are embedded. Use Tauri's `--config` JSON override to point `build.frontendDist` at each staged directory and set `build.beforeBuildCommand` to an empty string, keeping the original app identifier, signing, installer settings and toolchain. Pass the config path to `npm run build --workspace=desktop -- --config src-tauri/tauri.audit.conf.json` with that override under `desktop/src-tauri/`. Keep a complete staging copy for the baseline build. Record the NSIS, MSI and executable sizes before the next build overwrites them. Treat each reduction as a marginal result and report interaction or rounding differences if they change the sum. Run these incomplete builds strictly as size experiments. [Tauri build prerequisites](../ONBOARDING.md)

### Startup protocol

For a Windows comparison, build A–D using the prototype edits above, then install and measure each from the same snapshot with the identical map set. Use a fresh WebView2 user-data folder per first-start run. Track the launch-to-picker-marker duration, the navigation-relative timestamp, and local response decoded bytes through map readiness. Run at least ten unique profiles per variant and report each range and median. Repeat with a warmed profile to cover repeated starts. Exercise map/list switching, the focused disclosure, the first account dialog open and re-open where available, and one offline quiz. Log the first deferred-open latency separately.

For B and D, wrap the existing `/manual` and `/about` links in `<details class="audit-more"><summary>More</summary><div>…</div></details>` in [StartBar.svelte](../app/src/lib/StartBar.svelte). Set `.audit-more { position: relative; }` and `.audit-more div { position: absolute; z-index: 20; background: var(--gc-surface, white); right: 0; display: flex; padding: 4px; }`. For C and D, drop the static `AccountDialog` import in [the root layout](../app/src/routes/+layout.svelte) and change its existing render block to the following.

```svelte
{#if page.route.id === '/' && accountOpen()}
	{#await import('$lib/AccountDialog.svelte') then { default: AccountDialog }}
		<AccountDialog />
	{/await}
{/if}
```

For the equivalent HTTP probe, build with `npm run build --workspace=app`, then serve `app/build` with the existing byte-range server. Run the audit in another terminal. Use Playwright's installed Chromium or set `GEOCLICK_AUDIT_CHROMIUM` to an equivalent executable.

```sh
node scripts/release-checks/serve-range.mjs "$PWD/app/build" 5338 "$PWD/rendered/windows-audit/requests.log"
node scripts/release-checks/windows-startup-audit.mjs --http http://127.0.0.1:5338 5
```

Use the existing WebView2 profiling procedure to expose a local CDP port and open the installed executable. Set `$installDir` to the destination shown by setup and run the following from the repository root.

```powershell
$installedApp = Join-Path $installDir 'app.exe'
$env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = '--remote-debugging-port=9333'
$env:WEBVIEW2_USER_DATA_FOLDER = "$PWD/rendered/windows-audit/webview-profile-01"
$env:GEOCLICK_AUDIT_LAUNCH_TIME = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
Start-Process $installedApp
node scripts/release-checks/windows-startup-audit.mjs --cdp http://127.0.0.1:9333
```

The audit waits for the continent marker created by the map's load callback. CDP attachment and Playwright's selector polling add overhead to the observed launch timing. Keep the same workflow and observer for every variant. Record WebView2's resource sizes as absent if the custom protocol does not expose them. In that case, also measure requested URLs using WebView2 DevTools Network and look up their decoded lengths by path in the corresponding frontend. Browser HTTP timings and the local protocol have different resource transfer behavior. [WebView2 launch guidance](../ONBOARDING.md)

## W4 · Decision and follow-up

The exact executable measurements put 95.0 MB in PMTiles and shared styles. A pack pilot addresses most of the initial download burden. The World sampler trades roughly 5.3 MB of initial download against three extra offline maps compared with the Tutorial starter. Keep the full installer as the complete offline option and make the sampler separately selectable after a pilot. Interface simplification can be evaluated on usability, and deferred code can be evaluated on latency separately.

1. Measure the marginal outer installer compression by asset family with controlled Windows builds. Use a randomized sequence if launch latency influences a decision about the UI.
2. Obtain owner approval for the sampler map list and the pack lifecycle. Make the full offline installer available throughout the pilot.
3. Implement a versioned, signed manifest and pack reader. Preserve existing route, map and target IDs, and keep SQLite out of pack directories.
4. Prove the offline and interrupted-state cases in a disposable Windows VM, including progression through cached, deleted and reinstalled packs. Measure setup bytes and startup latency on the resulting builds, then decide whether to distribute the pilot.

W1 archive, payload and clean NSIS installation measurements and the W2 models are reproducible here. Marginal outer-compression measurements by asset family and physical Windows device checks remain open. The recommendation is a proposal for a follow-up decision.
