# How it is built, tested and deployed

The long version of «Tech stack», «Tests» and «Deploy» in the [README](../README.md), for whoever changes the code. The features: [features.md](features.md). The rules for agents: [CLAUDE.md](../CLAUDE.md).

## The three pages

`/en/` is a page of its own, a file: `public/en/index.html`, the whole page in English — the `<head>` (title, description, canonical, `og:url`, image, `og:locale`, the description of the JSON-LD block) and the body. Link previews read the `og:` tags without running the page, and a reader without JavaScript reads the HTML as it arrives, so the English is in the file itself (since 1.8.0; until then a Pages Function rewrote the `<head>` of `public/index.html` on every request and the body stayed Russian until the script ran).

`public/index.html`, the Russian page, is the only one written by hand: `node scripts/locale-pages.mjs --write` builds the English one from it before deploy, and the built page is committed. The tool is the family's (`scripts/locale-pages.mjs`, a copy pinned in `ds.json`) and writes the head and the language switch of the bar; `scripts/locales.mjs` gives it the card, the description and the body — every word the markup marks (`data-i18n`, `data-i18n-label`, `data-i18n-placeholder`) in the words of `public/locales/en.json`, the dictionary the page's own script uses for a switch in place, so a word has one home. `--check` in CI fails when the committed page is not what the tool gives today, or when a marked word is missing from the dictionary.

`/uz/` (`public/uz/index.html`) is built the same way from `public/locales/uz.json`, which is not edited by hand either: the family's `scripts/tilmoch.mjs` builds it from `public/locales/ru.json` and the translation memory `scripts/uz/locales.json`, where a correction goes, and CI runs `tilmoch.mjs --check`. Express serves the same files locally.

## Shared modules

The analysis, the advice and the generator are plain modules in `public/lib/` (`passwordAnalyzer.js`, `recommendations.js`, `generate.js`, the texts one dictionary per language in `i18n/`): the page imports them in the browser and `src/api.js` imports the same files, so the API and the page cannot disagree. The passphrase lists and their licences: [features.md](features.md#word-lists-and-licences).

## The probe file

`public/probe-64k.bin` is a 64 KB file of random bytes served with `Cache-Control: no-store` (`public/_headers`). It is the control file the [TofsDevOps](https://github.com/morgunovtech/Tofs_DevOps_bot) reachability probe downloads to measure whether a response of a real size arrives whole, and how fast: some providers cut a connection after the first 16 KB, and the HTML of the page is about that size when compressed. Nothing links to the file, the service worker does not cache it and no visitor loads it.

## What the tests cover

- **The logic:** the analyzer; the advice (each weak piece named and replaced, English with no Cyrillic); the generator (uniform `randomInt`, every group present, no repeats, look-alikes left out, the exact entropy formulas, every separator) and the large word lists (no word trips the analyzer); the breach-check parsing; the HTTP API through Express.
- **The production setup** (`test/pages.test.js`):
  - the Pages Functions answer exactly like Express, only the 5-character prefix reaches HIBP, and HIBP being down comes back as `200` with an `error`;
  - an answer under `/api/` carries the same headers in production (`functions/_middleware.js`) and from Express, the refusals of a body and a path with no Function included; both take them from `src/headers.js`;
  - `public/_headers` sends the same security headers as `src/headers.js`, and `noindex` on every path (the Express server too) and on the pages.dev host;
  - the pages of good-pass.pages.dev redirect to the site (previews, the site itself and a `POST` stay where they are), and `public/_routes.json` runs Functions on the three pages and on the address of every Function, not on static files;
  - the HTML has nothing inline that the CSP would block (the JSON-LD block is data, which the browser does not run);
  - `robots.txt` gives every group the content signals and names no sitemap, which is not served either, `index.html` and `/en/` carry the `noindex` meta, `llms.txt` is served as text, the JSON-LD parses and names the canonical address;
  - `public/en/index.html` is what the tool builds today, has the English head and the English description in its JSON-LD block, changes nothing else in the head, has every marked word of the body from the English dictionary and no Russian but the author's name and «Русский» in the language menu, is served by Express as the same file, and points at a 1200×630 English PNG; no Function rewrites a page;
  - `index.html` loads the family's `lang-init.js` after its `hreflang` lines, Express serves it, and no script of the page stores anything, reads the browser's language or moves the reader on its own.
- **The languages:** `test/i18n.test.js` — the page's language pick (`/en/` included), the same keys in every dictionary, no Cyrillic left in English, the word lists; `test/i18n-load.test.js` — a dictionary that does not come.
- **The page:** `test/app-ui.test.js` runs `public/app.js` on the page: nothing about the password leaves it before the breach button, the NIST tag, a language switch, the history, the panels over the page; `test/sw.test.js` — the service worker and its cache; `test/guide.test.js`, `test/guide-ui.test.js` and `test/tabs.test.js` — the Protection tab and the tab addresses.

## Service worker and caching

The service worker caches the static files under one name (`goodpass-v32` in `public/sw.js`, filled from the network with `cache: 'reload'`, not from the browser's HTTP cache); bump it whenever the page, CSS or JS change, or returning visitors keep the old files.

Scripts, the stylesheet, the dictionaries and the word lists go out with `Cache-Control: private, no-cache` (`public/_headers`, since 1.12.1): the browser's HTTP cache keeps them but asks the server before each use. That is what the worker's install and a page without a worker get; a page the worker controls takes the files from the worker's cache without asking anyone, so the cache name still has to move with every release. A plain `max-age=0` is not enough on this domain, because the morgunov.tech zone's Browser Cache TTL raises it to 24 days and leaves only `private` and `no-store` alone.

Past bumps: 1.4.3 bumped it for the `noindex` meta tag in `index.html`, which returning visitors would otherwise not get, 1.5.0 for the family chrome, 1.7.0 for `lang-init.js`, 1.7.1 for the scripts that store no language, 1.8.0 for the English page that became a file, 1.8.1 for the footer link, 1.9.0 for the analysis in the browser and the word lists, 1.10.0 for the Uzbek page, 1.11.0 for the Protection tab, 1.12.0 for the Uzbek word list and the tab addresses, 1.12.1 for the install that skips the HTTP cache, 1.12.2 for the corrections before the page is shown outside, 1.13.0 for the breach check on its own button, 1.13.1 for the words of the breach answer, 1.13.2 for the version in the footer alone.

## The layer shared with other morgunov.tech services

The bar, the language and theme menus, the buttons and the footer are shared by the morgunov.tech services: the markup is the "Service chrome" section of `ds/v1/USAGE.md` in [about-me-page](https://github.com/morgunovtech/about-me-page), the styles are the design system's `components.css`. `public/index.html` and `public/404.html` link the layer's four stylesheets, copies in `public/ds/v1/` with their fonts in `public/fonts/`, by content hash (`?v=`); `public/styles.css` keeps to the same guide's type scale and rules.

What the page shares with the family is copied from the author's site and pinned by hash in `ds.json` (since 1.6.0), not written here a second time:

- `public/ds/v1/chrome.js` (the menus and the theme), `public/ds/v1/theme-init.js` (the theme before first paint, from `theme-preference`) and `public/ds/v1/lang-init.js` (the language of `/`: the browser's, unless the reader came from a page of this site — which is why `Referrer-Policy` is `same-origin`, not `no-referrer`) are kept on this origin because the CSP allows scripts from here only; the theme is the one key the page stores;
- `functions/_lib/edge.js` is the server helpers: the technical host's redirect, the `X-Build` header — the commit a deployment was built from — and the eight-second limit on the request to HIBP;
- `scripts/locale-pages.mjs` builds the English and Uzbek pages, `scripts/tilmoch.mjs` the Uzbek dictionary;
- `scripts/ds-sync.mjs`, `scripts/ds-lint.mjs` and `scripts/chrome-check.mjs` are the checks, `scripts/ds/USAGE.md` the contract.

Do not edit a copy: `node scripts/ds-sync.mjs --write` fetches the files and moves the `?v=` pins in the pages, the built one too, and in `public/sw.js`. `--check`, `ds-lint` (the design system's rules over `styles.css` and the pages) and `chrome-check` (the bar and the footer against the contract, the build mark against `CHANGELOG.md`) run in CI, and `.github/workflows/ds-sync.yml` opens a PR once a week when the origin has changed.

## Pictures of the pages

`scripts/shots.mjs` is the layer's too: it serves `public/` the way Pages does and takes a full-page picture of every page the `shots` key of `ds.json` lists — `/`, `/en/`, `/uz/`, the Protection and generator tabs by their addresses (`/#guide`, `/#generator`, `/uz/#generator`) and the 404 page, sixteen pictures; two runs give the same bytes, so a picture changes only when the page does. `.github/workflows/visual.yml` (its steps are in [morgunovtech/ci](https://github.com/morgunovtech/ci), called pinned to a commit) takes them on every pull request and keeps them seven days as the run's artifact; the side-by-side comparison with `main` on the pull request (Argos) is off until its project exists — the workflow's header says what turns it on.

## Link previews

The link previews, 1200×630 PNGs, are renders of the family's share-card template (the morgunov.tech design system, `templates/share-card`, cards `goodpass-ru`, `goodpass-en` and `goodpass-uz`; the rules are its `guidelines/IMAGERY.md`): `public/og-image.png`, Russian, for `/`, `public/og-image-en.png`, English, for `/en/`, and `public/og-image-uz.png`, Uzbek, for `/uz/`. A card's text is changed in the template's `cards.js`; a card drawn in this repo would drift from the other morgunov.tech links again.
