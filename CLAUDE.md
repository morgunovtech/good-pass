# CLAUDE.md — good-pass

Rules for Claude Code sessions in this repository; `~/CLAUDE.md` rules apply too. What the service does, its API, tests and what it creates outside the repo: `README.md`. History: `CHANGELOG.md`.

## Stack and commands

- Node + Express locally (`src/server.js`, development and tests only), Cloudflare Pages in production: static `public/`, the API in `functions/api/v1/` (same logic as `src/api.js`), `functions/_middleware.js`; the analysis, the advice and the generator are browser modules in `public/lib/` that `src/api.js` imports too — the page analyses in the browser and never sends the password (keep it so); the two pages are files, `public/index.html` and `public/en/index.html`. No database, no API keys.
- `npm install`, `npm start` (http://localhost:3000), `npm test` (built-in `node:test`, must stay green; `test/pages.test.js` also checks the production setup: `public/_headers`, CSP, noindex).
- The family layer: `public/ds/v1/*`, `functions/_lib/edge.js`, `scripts/locale-pages.mjs`, `scripts/ds-sync.mjs`, `scripts/ds-lint.mjs`, `scripts/chrome-check.mjs`, `scripts/shots.mjs` and `scripts/ds/USAGE.md` are copies from https://s.morgunov.tech pinned in `ds.json` — never edit them here (`node scripts/ds-sync.mjs --write` fetches them and moves the `?v=` pins; a change is a PR in `about-me-page`).
- How a page looks is checked by script, not by hand in a browser: `node scripts/shots.mjs` (the family's; needs Chrome) serves `public/` the way Pages does and writes eight full-page pictures to `.shots/` — `/`, `/en/` and the 404 page, the list is the `shots` key of `ds.json`. `.github/workflows/visual.yml` takes them on every PR and keeps them as the run's artifact; it is not a required check.
- The address names the language of a page (`/` Russian, `/en/` English). Only `/` moves a reader — the family's `lang-init.js`: a reader who came from a page of this site stays (`document.referrer`), anyone else gets the browser's language; `/en/` and crawlers are never moved. No language is stored: the page keeps one key, `theme-preference`; its own scripts write no key, read no browser language and redirect no one, and `forgetStoredLanguage` in `public/i18n.js` removes what 1.7.0 stored (`test/pages.test.js`). `Referrer-Policy` is `same-origin` in `public/_headers` and `src/server.js` — never `no-referrer`, the rule above reads the referrer of the site's own pages.
- `/en/` is a built file, never edited by hand: `public/en/index.html` comes from `public/index.html` and `scripts/locales.mjs` (the card, the description and the body rules; the words are `public/locales/en.json`) by the family's `scripts/locale-pages.mjs`. After any change of `public/index.html`, of an English word or of the version: `node scripts/locale-pages.mjs --write`, and commit the page; CI and `test/pages.test.js` run the check. A word of the body is marked in the markup (`data-i18n`, `data-i18n-label`, `data-i18n-placeholder`) — an unmarked one stays Russian on `/en/` for a reader without JavaScript. No Function rewrites a page.
- CI (`.github/workflows/ci.yml`): `ds-sync --check`, `ds-lint`, `chrome-check`, `locale-pages --check`, tests, `npm audit --omit=dev --audit-level=high`, gitleaks, SonarQube Cloud. Required checks: `test · audit` and `secrets`. The gitleaks step, `dependabot-automerge.yml` and `ds-sync.yml` call `morgunovtech/ci`, pinned by commit: a change to them is a PR there.

## Decisions that must stay

- **Hidden from the showcase and from search, by the owner's decision.** `X-Robots-Tag: noindex` on every path (`public/_headers`, `src/server.js`), `<meta name="robots" content="noindex">` in `public/index.html`, `search=no` in `public/robots.txt`, no sitemap. No row in `~/morgunovtech/projects.json`, no card on morgunov.tech, no pin. Do not undo any of it unless the owner says so; the way back is in `README.md` («Tech stack»).
- `public/probe-64k.bin` is the control file of the TofsDevOps reachability probe: 64 KB of random bytes, `Cache-Control: no-store`, linked from nowhere. Do not delete, resize or cache it.
- The CSP in `public/_headers` equals the one in `src/server.js`.

## Release

- The version lives in four places that must match: `package.json`, `serviceVersion` in `src/log.js` and the build mark `vX.Y.Z` in the footers of `public/index.html` and `public/404.html`; the top entry of `CHANGELOG.md` is the same number (`test/pages.test.js` checks the footers and `src/log.js`). A fix is a patch, a feature a minor; a PR of docs, formatting or tooling carries no version.
- Change the page, CSS or JS — bump the service worker cache name in `public/sw.js`, or returning visitors keep the old files.
- Every version gets an annotated tag `vX.Y.Z` on the squash commit and a GitHub Release with English notes. The tail of a release (PR, merge after green CI, tag, Release, production check) is one command, `land` (`land --help`).
- A new thing outside the repo (check, hook, DNS record, token) goes to the «What it creates outside the repo» list in `README.md` and `README.ru.md`.
