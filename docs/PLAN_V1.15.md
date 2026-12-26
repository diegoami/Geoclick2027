# Geoclick 1.15 — searchable map website

The approved scope and acceptance criteria are in [issue #443](https://github.com/diegoami/Geoclick2027/issues/443). The production reference origin is `https://geoclick.net`. The current application version remains governed by the release process.

## Engineering tasks

| Task | Depends on | Acceptance evidence and status |
| --- | --- | --- |
| 01 · Asia Capitals website | — | Public build and standalone quiz reuse implemented. Chromium 1366×768 and iPhone 13 viewport accepted a first answer without scrolling. Direct HTML with JS disabled confirmed 200, canonical, H1 and 47 pairs. Standalone and portable build recheck pending. |
| 02 · Activity controls | 01 | Hosted Quiz retains direction, practice, terrain and sound via its activity controls. All-mode, completion and tutorial regression checks pending. |
| 03 · Activity history | 02 | Pending direct query mode, refresh, Back/Forward, invalid mode and rapid switching checks. |
| 04 · Locale infrastructure | 01 | In progress. Explicit language and placeholder validation. |
| 05 · ES, FR, PT-BR and PL interfaces | 04 | In progress. Each interface needs full key, placeholder and plural coverage. |
| 06 · Locale route registry | 04 | Pending full inventory and bidirectional seven-language validation. |
| 07 · Localized Asia Capitals | 05–06 | Pending seven HTML and quiz checks against the same source targets and facts. |
| 08 · Language and progress | 03, 07 | Pending URL precedence, storage continuity and history checks. |
| 09 · Representative map families | 08 | Pending Asia Countries, Asia Cities, Italy Regions, Italy Towns 50k North and Asia Rivers. |
| 10 · Names and educational facts | 09 | Pending localized name and fact coverage audit. |
| 11 · Full map catalogue generation | 10 | Pending 7 × playable count and artifact measurements. |
| 12 · Catalogue and related maps | 11 | Pending seven JS-free catalogue crawls and navigation verification. |
| 13 · Search metadata | 12 | Pending reciprocal alternates, canonical, robots and sitemap checks. |
| 14 · Legacy links and storage boundaries | 13 | Pending direct legacy and portable hashes, invalid URLs and origin isolation. |
| 15 · Host-ready artifact | 14 | Pending production-like serving, byte ranges, limits and rollback runbook. |
| 16 · Regression and handoff | 15 | Pending repository gates, public checks and standalone device coverage. |

## Windows investigation

| Task | Depends on | Acceptance evidence and status |
| --- | --- | --- |
| W1 · Current installer | — | In progress. Official Windows release artifacts available for static extraction. Clean Windows installed footprint and startup need a Windows host. |
| W2 · Full offline and starter installs | W1 | Pending starter pack estimates and offline/download/cache lifecycle. |
| W3 · Focused UI and lazy loading | W1 | Pending controlled comparison and reproducible Windows measurements. |
| W4 · Windows recommendation | W2–W3 | Pending proposal with measured and estimated values identified separately. |

## Local evaluation

```sh
npm ci
npm run build:public
node app/scripts/serve-public.mjs
```

Open <http://127.0.0.1:3000/asia/capitals>. The public build writes `app/build-public`. Set `GEOCLICK_PUBLIC_ORIGIN` before building to configure absolute search URLs.

## Owner rollout

O1–O4 in issue #443 cover the domain, production hosting and DNS, deployment, and Search Console. Same-origin browser progress follows the browser storage origin. Moving from `diegoami.github.io` to `geoclick.net` leaves the previous origin's progress on that origin.
