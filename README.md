# Good Pass

See why a password is weak and what exactly to change, generate stronger passwords and passphrases, and learn to protect your accounts in six short steps. Try it with made-up passwords, not with the ones you use.

**Status:** early version, not indexed by search engines on purpose · **Try it:** https://good-pass.morgunov.tech/en/ (free, nothing to install) · **License:** [MIT](LICENSE); the English and Uzbek word lists are [under Creative Commons](docs/features.md#word-lists-and-licences) · **Русская версия:** [README.ru.md](README.ru.md)

## What it does

- **Shows what is weak.** The page names the weak piece it recognises — a common word (`P@ssw0rd` is read as `password`), a keyboard walk, digits in a row, a date, a repeat — and shows the password with that piece changed.
- **Checks known leaks.** One button tells whether the password appears in the Have I Been Pwned database.
- **Makes a new one.** A random password of 8–64 characters, or a passphrase of 3–10 English, Russian or Uzbek words, with the strength of the settings in bits.
- **Helps you remember it.** The trainer shows a password for five seconds, then checks how you type it from memory.
- **Explains the rest of the protection.** Six short steps with exercises: passwords, the second sign-in step, recovery and phishing, passkeys, hardware keys, quantum computers.

There is also a history of the last ten checks, export of a result as an image, keyboard shortcuts, four themes and offline work after the first visit. The full description: [docs/features.md](docs/features.md).

## Good to know before you start

- **Typing sends nothing.** The analysis, the generator and the exercises run in your browser. The breach check runs only when you press its button and sends the first 5 characters of the password's SHA-1 hash.
- **The crack time is an estimate** for one attack model: a billion guesses a second. A real attack can be faster or slower.
- **The score judges the text.** It cannot know whether you use the password elsewhere, and it knows only 143 common words and patterns. A famous phrase can fool it: `correct horse battery staple` gets «Excellent», although it is in the leaked data. Press the breach check too.
- **For a passphrase made here, trust the generator's figure.** Five English words with digits are 81 bits; the analyzer sees only characters and usually shows more than 150 for the same phrase.
- **The password can be seen on the screen.** The generator and the advice show passwords in plain text. The history shows the first two and last two characters, and its «Check» button brings the whole password back until you clear the history or close the tab. The exported image does not contain the password.
- **The Uzbek version is a machine translation** by Tilmoch, and the page says so.

## What was checked

On 2026-12-25 a script went through the live site in Chrome, at 375 and 1280 px wide, on the Russian, English and Uzbek pages, with made-up passwords:

- no requests while typing;
- 5 characters of the hash sent on the button;
- the password is not saved;
- when the breach service is unavailable, the page says so.

Not tested: Safari and a real phone.

## Privacy

- **Analysis.** The page analyses the password in the browser (since 1.9.0) and does not send it. The only request a check makes is the breach check's, on its button (since 1.13.0).
- **Breach check.** It is k-anonymous: the browser hashes the password with SHA-1 and sends only the first 5 characters of the hash; the server asks Have I Been Pwned (`api.pwnedpasswords.com`) for every hash with that prefix, and the match happens in the browser. The server keeps each HIBP answer in memory for up to 24 hours, by prefix, the newest 100 prefixes at most (`CACHE_MAX` in `src/breachCheck.js`); a failed request to HIBP is not kept.
- **API.** The API below is the same analysis for other clients, and there the password does travel to the server. It is used for that one response and is not logged or stored: each call writes one log line with the password's length, entropy, score and language; a rejected request (not a string, empty) or a failure, its reason only.
- **History** lives only in the page's memory: it is not written to the browser's storage, it is gone when the tab is closed or reloaded, and it can be cleared before that.
- **What the browser keeps.** One setting in `localStorage`: the chosen theme (`theme-preference`). The language is not stored: `/` opens in the browser's language unless you came to it from a page of this site.
- **Other servers.** The stylesheets and fonts (the morgunov.tech design system, IBM Plex) load from https://s.morgunov.tech, the author's own site: as any server it sees your IP and browser. The page loads no analytics.

## API

Two `POST` endpoints, JSON in and out, served by the Pages Functions in production and by Express locally — the same handlers in `src/api.js`, so a test checks that both answer identically. The page itself no longer calls `/api/v1/analyze` (it runs the same code in the browser); the endpoint stays for scripts and monitoring.

```bash
curl -s -X POST -H 'content-type: application/json' \
  -d '{"password":"weekly-check-Storm#2045","lang":"en"}' \
  https://good-pass.morgunov.tech/api/v1/analyze
```

- `POST /api/v1/analyze` with `{ "password": "…", "lang": "en" }` returns the score, entropy, estimated crack time, strengths, weaknesses and recommendations. A password over 128 characters gets `400`; a request body over 5 kB gets `413`, malformed JSON `400`, a JSON body in a charset other than UTF-8 `415`.
- `lang` is `"ru"`, `"en"` or `"uz"` and sets the language of every text in the answer, errors included. It is optional: without it, or with any other value, the answer is Russian. Errors raised before the body is read (over 5 kB, malformed JSON) follow the first language of `Accept-Language` instead. `score` (`empty`, `very_weak`, `weak`, `medium`, `strong`, `excellent`) and `weaknessCodes` are the same in every language, for code that acts on the result.
- `POST /api/v1/breach-check` with `{ "hashPrefix": "5BAA6" }` — the first 5 hex characters of the SHA-1 — returns the matching suffixes with their counts; `lang` works here too. When Have I Been Pwned is unreachable the answer is still `200`, with an empty list and an `error` field, so the page says the check is unavailable instead of failing.
- The local Express server limits the API to 60 requests a minute per IP. The Pages Functions have no rate limit: Cloudflare's rate-limiting binding is a Workers feature that Pages Functions do not support, and a WAF rate-limiting rule in the morgunov.tech zone would cover good-pass.morgunov.tech only, while good-pass.pages.dev answers the same API outside the zone.
- Express only: `GET /healthz` (`{"status":"ok"}`) and the legacy `POST /api/analyze`, a `307` redirect to `/api/v1/analyze`.

## Tech stack

- **Front end:** static files in `public/` — vanilla JS modules, the [morgunov.tech design system](https://s.morgunov.tech) for styles and fonts, a service worker for offline use. `public/index.html` is written by hand; the English and Uzbek pages are built from it and committed.
- **API:** Cloudflare Pages Functions in `functions/api/v1/`. Locally the same logic (`src/api.js`) is served by Express (`src/server.js`), which is for development and tests and does not run in production.
- **One code for both:** the analysis, the advice and the generator are modules in `public/lib/` that the page and the API import alike.
- **Tests:** the built-in `node:test`.

How the pages are built, what is shared with the other morgunov.tech services and what the 64 KB file `public/probe-64k.bin` is for: [docs/development.md](docs/development.md).

For search engines and AI assistants: while the service is not ready, the owner keeps it out of search results. `public/_headers` sends `X-Robots-Tag: noindex` with every static file, `functions/_middleware.js` with every answer under `/api/`, and `src/server.js` on every path locally (both take it from `src/headers.js`), `public/index.html` carries `<meta name="robots" content="noindex">`, the English and Uzbek pages, built from it, carry the same, there is no sitemap, and `public/robots.txt` gives the Content Signals `search=no, ai-input=yes, ai-train=yes` ([contentsignals.org](https://contentsignals.org): AI answers and AI training may use the site, search results may not). Crawlers stay allowed, because a crawler has to fetch a page to see its `noindex`. The page still carries a JSON-LD `WebApplication` block (author: the same `Person` as on s.morgunov.tech) and the Yandex Webmaster verification meta, and `public/llms.txt` describes the service, its privacy and the API in plain text. To be indexed again: drop the header line in `public/_headers` and in `src/headers.js`, the meta tag and `search=no`, bring back `sitemap.xml` with its `Sitemap:` line in `robots.txt`, and bump the service worker cache.

## Run locally

Node: the current LTS (`lts/*`, what CI runs); nothing else to install.

```bash
npm install
npm start                          # Express on http://localhost:3000
npm run dev                        # the same with NODE_ENV=development set explicitly (HSTS and the one-day static cache are production-only)
npx wrangler@4 pages dev public    # the production setup: Pages Functions and _headers
node scripts/shots.mjs             # how the pages look: sixteen full-page pictures in .shots/ (needs Chrome)
```

## Tests

```bash
npm test
```

The suite covers the analyzer, the advice, the generator and its word lists, the breach check, the API, the page's behaviour, the languages, the service worker and the production setup (headers, CSP, `noindex`). The list of what each file checks: [docs/development.md](docs/development.md#what-the-tests-cover).

CI runs the family's checks (`ds-sync --check`, `ds-lint`, `chrome-check`, `locale-pages --check`, `tilmoch --check`), the tests, `npm audit --omit=dev --audit-level=high` and a gitleaks secret scan on every pull request; `main` requires both jobs to pass. Dependabot opens one grouped npm PR a week with patches and minors, and it merges on its own once CI is green; a major comes in a PR of its own and waits for a human.

## Deploy

Cloudflare Pages deploys `main` to https://good-pass.morgunov.tech automatically: `public/` with the headers from `public/_headers`, and the Functions from `functions/` (the API and `_middleware.js`, which sends the pages of the technical host to the site, names the deployed commit in `X-Build` and gives the API's answers their headers, `Cache-Control: no-store` among them: Pages applies `_headers` to static files only). Nothing is built on Cloudflare, and files outside `public/`, such as `docs/`, are not served. `public/_routes.json` runs Functions on the three pages, the API and `/sitemap.xml` only.

Change the page, CSS or JS — bump the service worker's cache name in `public/sw.js`, or returning visitors keep the old files. Versions follow SemVer and are listed in [CHANGELOG.md](CHANGELOG.md); the number in `package.json` and `src/log.js` (the `version` field of every log line) matches its top entry. Caching, the shared layer, page pictures and link previews: [docs/development.md](docs/development.md#service-worker-and-caching).

## What it creates outside the repo

- A Cloudflare Pages project `good-pass`, serving `main` on the custom domains good-pass.morgunov.tech (primary) and gpass.morgunov.tech (a Cloudflare redirect rule sends it to the primary with a 308, keeping the path and the query: unlike a 301, a 308 keeps a `POST` a `POST`, so API calls to the old address still work); their DNS records are in the morgunov.tech zone. https://good-pass.pages.dev is the project's technical Cloudflare host: since 1.5.5 a `GET` or `HEAD` of a page there gets a 301 to the same path on good-pass.morgunov.tech (`functions/_middleware.js`), a `POST` to the API there is answered as before, and `public/_headers` tells search engines not to index the static files there. Preview hosts (`<hash>.good-pass.pages.dev`) are not redirected. Teardown: delete the project, the two DNS records and the redirect rule in the Cloudflare dashboard.
- On GitHub: branch protection on `main` with the required checks `test · audit` and `secrets`, «Allow auto-merge» for the Dependabot workflow, Dependabot itself.
- The weekly sync of the family layer (`.github/workflows/ds-sync.yml`) opens its PR with the default Actions token, which needs the setting «Allow GitHub Actions to create and approve pull requests», or with an optional fine-grained PAT in the Actions secret `DS_SYNC_TOKEN` (this repository, contents + pull requests: write). The secret is not set as of 2026-12-25. Teardown, if it has been added: revoke the PAT on GitHub (Settings → Developer settings) and delete the secret (`gh secret delete DS_SYNC_TOKEN -R morgunovtech/good-pass`).
- No API keys: the Have I Been Pwned range API is keyless.
- TofsDevOps monitoring (the bot in `morgunovtech/Tofs_DevOps_bot`, not part of this repo): a check of `POST https://good-pass.morgunov.tech/api/v1/analyze` (body `{"password":"tofsdevops-check"}`, expects `scoreLabel`; the page no longer calls this endpoint, so the check watches the API only) and the reachability probe that downloads `public/probe-64k.bin`; and a Cloudflare Pages deploy hook named «TofsDevOps» (branch `main`) in the `good-pass` Pages project, which the bot uses to redeploy the site from an alert. Teardown: delete the check in the bot, and delete the hook in the Pages project (Settings → Builds & deployments → Deploy hooks).
- SonarQube Cloud: the GitHub App on this repository and the project `morgunovtech_good-pass` (analysed from CI: settings in `sonar-project.properties`, a SonarQube Cloud token in the Actions secret `SONAR_TOKEN`; Automatic Analysis is off). Teardown: delete the project on sonarcloud.io, revoke the token (sonarcloud.io → My Account → Security), delete the secret (`gh secret delete SONAR_TOKEN -R morgunovtech/good-pass`) and remove the repository from the app's installation.
- Search engines: the Yandex Webmaster verification meta in `public/index.html` (remove the site in Yandex Webmaster to tear down), an address property in Google Search Console (verified through the morgunov.tech domain property) and the Bing Webmaster import of it. The registrations stay while the site is `noindex`: they show the pages leaving the index. The owner may remove the properties later; if a sitemap was submitted there, it now answers 404 and should be deleted.

---

Built by [Semyon Morgunov](https://s.morgunov.tech) with Claude Code as pair programmer.
