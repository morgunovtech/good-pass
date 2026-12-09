# CLAUDE.md — good-pass

Rules for Claude Code sessions in this repository; `~/CLAUDE.md` rules apply too. What the service does, its API, tests and what it creates outside the repo: `README.md`. History: `CHANGELOG.md`.

## Stack and commands

- Node + Express locally (`src/server.js`, development and tests only), Cloudflare Pages in production: static `public/`, the API in `functions/api/v1/` (same logic as `src/api.js`), `/en/` in `functions/en/`, `functions/_middleware.js`. No database, no API keys.
- `npm install`, `npm start` (http://localhost:3000), `npm test` (built-in `node:test`, must stay green; `test/pages.test.js` also checks the production setup: `public/_headers`, CSP, noindex).
- The family layer: `public/ds/v1/*`, `functions/_lib/edge.js`, `scripts/ds-sync.mjs`, `scripts/ds-lint.mjs`, `scripts/chrome-check.mjs` and `scripts/ds/USAGE.md` are copies from https://s.morgunov.tech pinned in `ds.json` — never edit them here (`node scripts/ds-sync.mjs --write` fetches them and moves the `?v=` pins; a change is a PR in `about-me-page`).
- The language is the address (`/` Russian, `/en/` English): no stored language, no `navigator.language`. The theme is `theme-preference`.
- CI (`.github/workflows/ci.yml`): `ds-sync --check`, `ds-lint`, `chrome-check`, tests, `npm audit --omit=dev --audit-level=high`, gitleaks, SonarQube Cloud. Required checks: `test · audit` and `secrets`.

## Decisions that must stay

- **Hidden from the showcase and from search, by the owner's decision.** `X-Robots-Tag: noindex` on every path (`public/_headers`, `src/server.js`), `<meta name="robots" content="noindex">` in `public/index.html`, `search=no` in `public/robots.txt`, no sitemap. No row in `~/morgunovtech/projects.json`, no card on morgunov.tech, no pin. Do not undo any of it unless the owner says so; the way back is in `README.md` («Tech stack»).
- `public/probe-64k.bin` is the control file of the TofsDevOps reachability probe: 64 KB of random bytes, `Cache-Control: no-store`, linked from nowhere. Do not delete, resize or cache it.
- The CSP in `public/_headers` equals the one in `src/server.js`.

## Release

- The version lives in four places that must match: `package.json`, `serviceVersion` in `src/log.js` and the build mark `vX.Y.Z` in the footers of `public/index.html` and `public/404.html`; the top entry of `CHANGELOG.md` is the same number (`test/pages.test.js` checks the footers and `src/log.js`). A fix is a patch, a feature a minor; a PR of docs, formatting or tooling carries no version.
- Change the page, CSS or JS — bump the service worker cache name in `public/sw.js`, or returning visitors keep the old files.
- Every version gets an annotated tag `vX.Y.Z` on the squash commit and a GitHub Release with English notes. The tail of a release (PR, merge after green CI, tag, Release, production check) is one command, `land` (`land --help`).
- A new thing outside the repo (check, hook, DNS record, token) goes to the «What it creates outside the repo» list in `README.md` and `README.ru.md`.
