# Changelog

What changed for the person reading or running the code. Dates are merge dates. 1.2.0 is the first SemVer version: before it the version strings in `package.json` and `src/log.js` were calendar dates that matched no commit, so the two earlier entries are reconstructed from the history. English notes for each version also go to [Releases](https://github.com/morgunovtech/good-pass/releases).

## 1.14.0 — 2026-12-29

Opening the page now contacts no host but its own: the styles and fonts, which loaded from the author's other site, are files of this one. The page looks and works as before.

- **The design system's four stylesheets and the IBM Plex fonts are copies here** (`public/ds/v1/`, `public/fonts/`, pinned in `ds.json`), as the scripts of the bar and the menus already were. They used to load from s.morgunov.tech, so that site's server saw the IP and the browser of everyone who opened the page, and an outage there left the page without its look.
- **The CSP names no other host** (`src/headers.js`, `public/_headers`): `font-src 'self'; style-src 'self'`.
- **Offline the styles come from the service worker's cache** (`goodpass-v32`); the browser keeps each font it has loaded for a year (`public/_headers`), and a face it has not loaded yet gives way to the system font, as before.
- `test/pages.test.js` checks that no stylesheet and no CSP names another host and that every font is a pinned copy; a font with other bytes must take a new name.
- README (both languages), `llms.txt` and `docs/` say so. The version is 1.14.0 in `package.json`, `package-lock.json`, `src/log.js` and the footers.

## 1.13.2 — 2026-12-27

The API answers in production with the headers the local server always sent. The page looks and works as before.

- **The gap.** Cloudflare Pages applies `public/_headers` to static files only, so what a Function builds — every answer of `/api/v1/analyze` and `/api/v1/breach-check`, errors included — went out with `X-Build` and nothing else: no `X-Robots-Tag: noindex`, no `X-Content-Type-Options`, no `Cache-Control`.
- **Every answer under `/api/`** now carries `X-Robots-Tag: noindex`, `X-Content-Type-Options: nosniff`, `X-Frame-Options`, `Referrer-Policy`, the CSP, `Strict-Transport-Security` and `Cache-Control: no-store` (`functions/_middleware.js`): an answer, an error, the 405 or the 404 of a path with no Function. The redirect of a `GET` on good-pass.pages.dev is as it was, `noindex` and cached for an hour.
- **One source:** `src/headers.js` has the values, and the middleware and `src/server.js` both take them from there. The local server sets them before it reads a body, so its 400, 413 and 415 carry them too, sends `no-store` on `/api/`, and answers a path it does not have with `404.html`, as Pages does: Express's own 404 replaced the CSP.
- `test/pages.test.js` compares the headers of both servers on nine requests, and `public/_headers` with `src/headers.js`.
- **CI:** the steps of `visual.yml` moved to `morgunovtech/ci` (v0.6.0), called pinned to a commit; the check is named `shots / shots`.
- The version is 1.13.2 in `package.json`, `package-lock.json`, `src/log.js` and the footers; the service worker's cache is `goodpass-v31`.

## 1.13.1 — 2026-12-26

Two numbers on the page say what they are, in Russian, English and Uzbek.

- **The breach answer counts occurrences, not breaches.** «Found in 1,234 breaches!» gave the number Have I Been Pwned returns — how many times the password occurs in the leaked data — as a number of breaches. It is «Found in breaches! Times seen: 1,234» now.
- **2^80 is about a septillion** (1.2 × 10^24), not a quintillion: the answer about entropy in the FAQ was a million times too small.
- `test/i18n.test.js` checks both: the answer never puts the count before the word «breaches», and the FAQ's number is computed from 2^80. The service worker's cache is `goodpass-v30`.

## 1.13.0 — 2026-12-19

Nothing about a password leaves the page until the visitor asks, and the page keeps its words when a dictionary does not come.

- **The breach check is a button of its own.** Typing, leaving the field, the generator and an advice put into the field fire no request; the button sends the first five characters of the SHA-1 once, for the password as it stands at the click, and an answer about a password typed over since is dropped. A service that does not answer keeps the button.
- **The NIST tag says «compliant» only after the breach check has answered «not found».** What needs no one's answer — the length — still fails at once; `null` is never read as «not breached» (`nistVerdict` in `lib/recommendations.js`).
- **The strength estimate:** the two cases of Cyrillic are counted apart (33 each, as for Latin), punctuation is 32 characters (the space is counted by itself), and a keyboard walk («йцукен», «asdfg») halves the entropy as «qwerty» does, once. The bar under the field reads letters and digits of any alphabet (`inlineLevel`).
- **A dictionary that does not come** (no network, an error page) leaves the words the page was served with, never a key; the request is made again three times, further apart. A language switch without the dictionary follows the language's link instead.
- **The history** takes a password on Enter, on leaving the field (not to «Show»), on the breach button and from the generator — never while the visitor types, and one line per password. The history button says whether its panel is open, and the focus goes in and comes back.
- **The trainer** is a dialog with a name, the page behind it is inert, and closing it leaves nothing of the password in the page.
- **The cache of breach answers** on the server keeps at most `CACHE_MAX` answers for a day and never keeps an answer HIBP did not give. Both servers read the Content-Type the same way; a body that is not UTF-8 gets 415 in plain words; `_headers` and the Express server send the same security headers (tested).
- The service worker's cache is `goodpass-v29`; the CI job has read-only permissions.

## 1.12.2 — 2026-12-15

Corrections before the page is shown outside: the NIST badge agrees with what the page says about NIST, the Uzbek page has no wrong words, and a phone shows the password field and the tabs whole.

- **The NIST badge asks for 15 characters**, not 8. SP 800-63B-4 asks for 15 when the password is the only protection and 8 only with a second sign-in step, which the page cannot see; the FAQ and the Protection tab said 15 while the badge turned green at 8. The check is `nistReasons` in `lib/recommendations.js` now, tested in `test/recommendations.test.js`; `app.js` only shows it. The reason under it says so in all three languages.
- **The footer says «the full password never leaves your browser»** (and the same in Russian and Uzbek): the breach check sends the first five characters of its hash, which the page explains next to it.
- **Step 6, the quantum exercise**, no longer calls 60 bits «strong»: acceptable today, with little margin; 100 bits or more for main passwords.
- **Uzbek corrections** in the translation memory (`scripts/uz/locales.json`): faq_a9 says about 80 bits and 13 characters, as the Uzbek list gives; SIM swap is moving the number to a new SIM card, not restoring a SIM; «asqotadi», «Sayt serveri», «bu telefon», «Bu sizmisiz?»; the analyzer tab is named «Analizator» where the guide points to it; the six step labels have one pattern («4‑bosqich / 6 · …»); «rainbow tables» is one term; «» quotes throughout.
- **A phone:** the hint in the password field is the example alone («Гроза-Моря#2045», «Storm-Ocean#2045», «Dovul-Suv#2045»), set in 16 px up to 420 px, so it shows whole; the field keeps its text clear of the «Show» button, whose Uzbek word is longer; the three tabs and the history button stay on one row (`styles.css`).
- **A source link:** FIDO Alliance moved its FIDO2 page to `/passkeys/`; the hardware-keys step links there.
- The version is 1.12.2 in `package.json`, `package-lock.json`, `src/log.js` and the footers; the service worker cache is `goodpass-v28`.

## 1.12.1 — 2026-12-15

A release now reaches a returning visitor at once. Until now a browser that had opened an earlier version could run the new page with old modules for up to 24 days: after 1.12.0, `/uz/` came up in Russian on the analyzer, with modules from before the Uzbek page.

- **The cause.** Pages sends every file with `max-age=0`, but the morgunov.tech zone's Browser Cache TTL (24 days) raises a shorter `max-age` on every file Cloudflare caches, so `/app.js`, `/lib/*`, `styles.css`, the dictionaries and the word lists went out with `public, max-age=2073600, must-revalidate`; the pages, which Cloudflare does not cache, kept `max-age=0`. The service worker then made it last: its install filled the new cache with a plain `addAll()`, which takes the browser's HTTP-cached copies, so the new cache held the new pages and the old modules.
- **Scripts, the stylesheet, the dictionaries and the word lists** (`*.js`, `*.css`, `*.json`, `*.txt`) go out with `Cache-Control: private, no-cache` (`public/_headers`): the browser's HTTP cache keeps them and asks before each use, an unchanged file costs a 304. A page the service worker controls still takes them from the worker's cache, which changes with its name. The zone leaves `private` as it is, as it already left `no-store` on the probe file.
- **The service worker's install asks the network**, `cache: 'reload'` on every file, never the HTTP cache; its cache is `goodpass-v27`. A browser with the old cache gets the new worker on its next visit (the browser checks `sw.js` past its HTTP cache), and from the visit after that every file is the current one.
- The version is 1.12.1 in `package.json`, `package-lock.json`, `src/log.js` and the footers.
- **Tests** (`test/sw.test.js`, which now runs the worker under its own file name, so coverage counts it): the install asks for every file with `cache: 'reload'`, the activation drops every other cache; every `.js`, `.css`, `.json` and `.txt` under `public/` gets `private, no-cache` from `_headers`, matched the way Pages matches its rules, and the pages and the probe file keep their own.

## 1.12.0 — 2026-12-15

The Uzbek page gets its own share card and a large word list, and the empty band above the generator is gone.

- **The share card of `/uz/` is Uzbek:** `public/og-image-uz.png`, a render of the family template's card `goodpass-uz` («Parol mustahkamligini tekshirish»), named by `og:image` in `scripts/locales.mjs`; `og:image:alt` is the page's `meta_title`, the words on the card. `public/og-image.png` and `public/og-image-en.png` are rendered again from the current template (the committed ones were older renders).
- **A large Uzbek word list:** `public/words/uz.txt`, 7,776 words, 12.9 bits a word where the five themes together gave 8.6. The words of 3–9 Latin letters found in the most articles of the Uzbek Wikipedia dump `uzwiki-20261201` (CC BY-SA 4.0, so the list is too; its first line names the source), without oʻ/gʻ or apostrophes, names, months, Russian and international loanwords, fragments, unpleasant words and the two the analyzer reads as common passwords. The default list of `/uz/` is this one; offline before the first visit `/uz/` falls back to its own themes, never to the Russian list (`generator.js`). The FAQ answers on passphrases name it in all three languages; the Uzbek ones are Tilmoch's translation again, where 1.10.0 had corrected them by hand for the themes.
- **A language switch while the first passphrase is on its way** (waiting for its list) makes it again in the new language; before, the late result could show Uzbek words on the English page.
- **The Uzbek food theme has no Russian drinks:** Mors, Kisel and Sbiten are now Sharbat, Chalop and Shinni.
- **No empty band above the generator.** The analysis section stayed in the layout while it was hidden (only transparent), so about 390 px of empty space — 600 on a phone — stood between the tabs and the generator. It is out of the layout until a password is analysed and fades in from there (`styles.css`).
- **The generator tab has an address:** `#generator`, as the Protection tab has `#guide`; the analyzer is the page without one. The skip link (`#main`) no longer switches tabs. The logic is `public/lib/tabs.js`, tested in `test/tabs.test.js`; the pictures of `scripts/shots.mjs` take `/#generator` at 1280 and 375 and `/uz/#generator` at 375.
- The version is 1.12.0 in `package.json`, `package-lock.json`, `src/log.js` and the footers; the service worker cache is `goodpass-v26` and caches `lib/tabs.js`, `words/uz.txt` and `lib/i18n/uz.js`, which 1.10.0 left out.
- **Tests:** the Uzbek card (the address, the alt, a 1200×630 PNG), the Uzbek list (7,776 words, no word twice, lowercase Latin, the license line, no word the analyzer flags when capitalised with any digit after it), no Russian drinks in the themes, the tab addresses.

## 1.11.0 — 2026-12-15

A third tab, «Защита» / Protection: how to protect an account, from a password to post-quantum encryption, in six steps — each with why it matters, what to do right now, what it costs, sources, and a small exercise. Links to a step: `#guide`, `#guide-twofa`, `#guide-recovery`, `#guide-passkeys`, `#guide-keys`, `#guide-quantum`.

- **The six steps:** a password (long, unique, a manager), the second sign-in step (SMS, an authenticator app, push, backup codes), recovery and phishing, passkeys, hardware keys (who needs them), quantum computers (what is at risk and what is not, what is already done: FIPS 203/204/205, hybrid key exchange in Chrome, iMessage PQ3, Signal, NIST IR 8547). Facts are checked against the primary source and linked under each step.
- **An exercise in every step**, all in the browser, nothing sent or stored: a forum leak shows which reused accounts fall (and that mail opens the rest); «you are the attacker», a table of four attacks against five kinds of second step; a live authenticator demo — two screens computing the same RFC 6238 code from a public sample secret, with the internet «off»; a push-bombing storm; «spot the fake», eight messages and pages; «could you get your account back?», six questions with a verdict and the fixes; password vs passkey on the real site and on a fake, and what a stolen server database holds; «do you need a key?», four questions; Mosca's «harvest now, decrypt later» timeline; Grover against the entropy of your password, which the analyzer passes as a number (never the password). A map at the top counts the steps marked done until the page is closed.
- **The way in:** under the analysis («the password is only the first step»), and from the FAQ answers on 2FA, passkeys and quantum computers.
- **NIST SP 800-63B-4** (final, 2025) in the texts: 15 characters when a password is the only protection, 8 with a second step; the FAQ answer and the «good password» card say so.
- The logic is `public/lib/guide.js` (tested in `test/guide.test.js`: the RFC 6238 vectors, the leak, the table, the verdicts, Mosca, Grover, every key in ru/en/uz with the same placeholders); the drawing is `public/guide.js`, tested in `test/guide-ui.test.js` against a small stand-in for the page: every exercise clicked through, the codes paused while the tab is hidden, the entropy taken from the analyzer and kept within the slider. The texts are in the three dictionaries; Uzbek is Tilmoch's, through `scripts/uz/locales.json`.
- The version is 1.11.0 in `package.json`, `package-lock.json`, `src/log.js` and the footers; the service worker cache is `goodpass-v25` and caches the two new modules.

## 1.10.0 — 2026-12-15

Good Pass speaks Uzbek (Latin): https://good-pass.morgunov.tech/uz/ — the owner's decision of 2026-12-15 (about-me-page#171): the educational services of the family get Uzbek for readers in Uzbekistan, the hub stays Russian and English.

- **The page in Uzbek, without JavaScript too.** `public/uz/index.html` is built like `/en/`: the family's `scripts/locale-pages.mjs` writes it from `public/index.html` and the words of `public/locales/uz.json`. The language menu of every page (the 404 one too) offers O‘zbekcha; `hreflang` lists ru, en, uz and x-default; the JSON-LD block names the three languages; `public/_routes.json` runs the middleware on `/uz` as on `/en`, so the technical host redirects it and the `X-Build` header comes with it.
- **The translation is a machine's, and the page says so.** Under the description, on `/uz/` only, a line says that Tilmoch (tahrirchi.uz, model `sayqalchi`) translated the page from Russian — the same words as on s.morgunov.tech/uz/privacy. Nobody who speaks Uzbek has read it yet.
- **`public/locales/uz.json` is built, never written by hand.** The family's new `scripts/tilmoch.mjs` (a copy of https://s.morgunov.tech/kit/v1/tilmoch.mjs, pinned in `ds.json`) builds it from `ru.json` and a translation memory, `scripts/uz/locales.json`: Russian string → Uzbek. A correction goes into the memory and survives every rebuild; a changed Russian string is the only thing sent again. CI runs `node scripts/tilmoch.mjs --check` (offline). Five strings were corrected by hand: «Kak rabotayet brutfors?» (a transliteration, not a translation), the order of the 404 sentence, the space separator, the quotes and the ellipses.
- **The analysis and the API answer in Uzbek** with `"lang": "uz"` (`public/lib/i18n/uz.js`, Tilmoch's translation of `ru.js`; the page analyses in the browser with the same texts): the score, the crack time (an Uzbek noun keeps its form after a number: 5 yil), strengths, weaknesses, recommendations, errors. An `Accept-Language` that starts with `uz` picks it for the errors raised before the body is read.
- **The generator in Uzbek:** the five themes of 80 words each (`public/wordlists.js`), Tilmoch's translation of the Russian lists with the words that came back as two words, twice, or as a common pattern (Mustang) replaced by hand. They use the keyboard apostrophe (`Cho'qqi`): a passphrase is typed. The memory picture is a place, «X, yonida Y» — Uzbek puts the verb last, so a verb cannot be glued between two words. There is no large Uzbek list: the default list of `/uz/` is the five themes together (400 words, 8.6 bits a word), never the Russian one (`generator.js`, `LARGE_LISTS`).
- **What 1.9.0 added is Uzbek too:** the advice on this very password (`tips`, the word «marta» for «times»), the generator's new options and the three new questions of the FAQ. The FAQ on `/uz/` names the Uzbek themes (400 words, 8.6 bits a word) where the Russian one names the large lists — a correction in the memory, not in the built file.
- Texts use ‘ (U+2018) in o‘ and g‘ and ’ (U+2019) for the glottal stop, as on s.morgunov.tech; `test/i18n.test.js` refuses ʻ ʼ and a backtick.
- The version is 1.10.0 in `package.json`, `package-lock.json`, `src/log.js` and the footer of the pages; the service worker cache is `goodpass-v24` and caches `/uz/` and `locales/uz.json`. The share card of `/uz/` is the English one until an Uzbek render exists.
- **Tests:** the built `/uz/` (head, body words, the menu, the note shown there and hidden on `/` and `/en/`, Express and `/uz` → `/uz/`), `uz.json` equals the build from the memory, key parity of the three dictionaries and of the API texts, no Cyrillic in Uzbek, the word lists.

## 1.9.0 — 2026-12-15

The generator catches up with Proton Pass's and goes past it, and the check result says what to change in this very password (issue #52; the feature-by-feature table is in the issue). The page no longer sends the password anywhere: the analysis runs in the browser.

- **The password stays in the browser.** The analyzer, the advice and their texts moved from `src/` to `public/lib/` (`passwordAnalyzer.js`, `recommendations.js`, `i18n/`), and the page imports them: typing a password makes no request but the breach check's 5-character SHA-1 prefix. `src/api.js` imports the same files, so `POST /api/v1/analyze` answers exactly as the page computes; it stays for scripts and the TofsDevOps check. The analysis now works offline too. The footer says «The password never leaves your browser».
- **Advice on this password.** Up to three, the most precise first. Each names the weak piece it found and shows the password with just that piece replaced: a common word (also under letter swaps — «P@ssw0rd» is «password»), a keyboard walk, a run of digits, a year or a date, the whole password being one repeated chunk, one character many times. Then what it lacks: the «Word2024!» shape (digits moved inside), length up to 12 (with a word), a capital inside, digits inside, a symbol inside. A password found in breaches gets «change it everywhere» first, with a four-word passphrase as the example. Example words come from the large lists and are never repeated in one example; the random parts come from `crypto`, not `Math.random`. A gain the formula cannot see (moving digits) shows no «+0». Each advice now carries a `code` in the API too.
- **Generator: Proton's features, and more.** Random passwords: length 8–64 (default 20), the groups you pick, each picked group guaranteed, no character twice in a row, look-alikes `i I l L o O 0 1 |` left out by default (a switch puts them back). Passphrases: 3–10 words (default 5); separators hyphen, space, dot, underscore and now comma, a random digit, or a random digit-or-symbol; capitals; a digit after each word. Every change of a setting generates anew. The result is shown large, digits and symbols in colour, with a copy button and the **exact** entropy of the settings (the count of possible outputs: inclusion–exclusion over the groups, no-repeat counting; for phrases words·log2(list) plus digits and random separators) and the time to brute-force it. Randomness is `crypto.getRandomValues` with rejection sampling (`public/lib/generate.js`), so no value is likelier than another.
- **Large word lists.** The default phrase list is `public/words/en.txt`, the EFF large wordlist (CC BY 3.0 US: 7,776 words less 4 hyphenated and 45 that the analyzer would flag — 7,727, 12.92 bits a word), or `public/words/ru.txt`, our own 3,237 Russian words (MIT, 11.66 bits). Both are loaded when first needed and cached by the service worker. The five themed lists stay as options; the 80-word «default» theme is gone.
- **FAQ:** when a phrase beats a password, how this generator works, what quantum computers change.
- **Tests:** `test/generate.test.js` (rejection sampling, groups, repeats, look-alikes, exact entropy, separators, word counts, Russian capitals, `findFragments`), a new `test/recommendations.test.js` (every piece named and replaced, no repeated words, English with no Cyrillic, the breach advice), and the large lists in `test/i18n.test.js` (no word, capitalised and with any digit, trips the analyzer).
- The version is 1.9.0 in `package.json`, `package-lock.json`, `src/log.js` and the footers; the service worker cache is `goodpass-v23` and lists the new modules and word lists.

Not done: a Russian list as large as the English one (3,237 words give 11.7 bits a word against 12.9; a five-word phrase is 58 bits against 65); no Uzbek list yet — an Uzbek page would use the Russian one.

## 1.8.1 — 2026-12-15

The footer has the family's «say thanks or report a bug» link, as every page of morgunov.tech now does.

- **One place to thank or report a problem.** Right after the version in the footer: «Сказать спасибо или сообщить об ошибке» → https://s.morgunov.tech/thanks on the Russian page and the 404, «Say thanks or report a bug» → https://s.morgunov.tech/en/thanks on `/en/`. Switching the language in place moves the words and the address: `public/i18n.js` sets the `href` of a link marked `data-i18n-href`, and `scripts/locales.mjs` writes the same into the built `/en/` page.
- **The family layer at about-me-page v4.23.0** through `ds-sync --write`: the chrome contract that requires the link (`chrome-check.mjs`) and the kit tools that no longer skip their work when run through a symlinked path.
- The service worker's cache is `goodpass-v22`, so a returning visitor gets the new footer.

## 1.8.0 — 2026-12-09

`/en/` is a page of its own now — a file written in English before the site is deployed, the way the pages of s.morgunov.tech are. Until this release it was the Russian page with its `<head>` rewritten by a Pages Function on every request, and the body stayed Russian until the page's script had run. The site is still hidden from search engines (`noindex` in the header and on both pages); what the page checks and what it sends do not change.

- **The whole page in English, without JavaScript too.** `public/en/index.html` carries the English `<html lang>`, title, description, canonical address, Open Graph tags and JSON-LD description — as before — and now the body as well: the heading, the labels, the buttons, the placeholders and every `aria-label` the markup marks. A reader whose script is blocked or slow, an AI assistant and a link preview get English at an English address. The only Russian left on it is the author's name and «Русский» in the language menu.
- **Built before deploy, from one page and one dictionary.** `public/index.html` (Russian) is the only page written by hand. `node scripts/locale-pages.mjs --write` builds the English one from it: the tool is the family kit's (about-me-page v4.22.0) and writes the head and the language switch of the bar; `scripts/locales.mjs` gives it the card and the description and puts into every element marked `data-i18n`, `data-i18n-label` or `data-i18n-placeholder` the word of `public/locales/en.json` — the dictionary the page's script already uses for a switch in place. The built page is committed; nothing is built on Cloudflare.
- **CI holds the page to its source.** `node scripts/locale-pages.mjs --check` and `test/pages.test.js` fail when the committed page is not what the tool builds today, when a rule no longer finds its place in `public/index.html`, or when the page marks a word the English dictionary does not have. `ds-sync`, `ds-lint` and `chrome-check` read the built page like the first one.
- **The show-password button names itself in English from the start:** it carries `data-i18n-label="aria_show_password"`, so its `aria-label` is in the page's language before the script runs.
- **Removed:** the Function `functions/en/`, `functions/_lib/en.js`, the kit's `functions/_lib/locale-page.js` with its line in `ds.json`, and the `/en` route of `src/server.js` — Express serves the same file, and moves `/en` to `/en/` with its query like Cloudflare Pages does (a 308 there instead of the Function's 301).
- The version is 1.8.0 in `package.json`, `package-lock.json`, `src/log.js` and the footer of the pages; the service worker cache is `goodpass-v21`, so returning visitors get the new `/en/`.

## 1.7.1 — 2026-12-09

The page stores no language. 1.7.0 had started to keep the language picked in the menu in `localStorage` the same day; the owner decided the services of the family remember the theme and nothing else. A reader with an English browser who opens `/` is still met in English.

- **Nothing is written.** The family's `chrome.js` (s.morgunov.tech v4.21.1) no longer stores the language of a clicked link. The browser keeps one key for the page again: `theme-preference`.
- **The language of `/` without storage.** `lang-init.js` leaves a reader who came to `/` from a page of this site where they are — they followed a link to `/`, so `/` is their choice — and moves anyone else to the browser's first language the page has. The switch in the bar still happens in place on `/` and `/en/`; «Русский» on the 404 page, or opened in a new tab, is a link whose referrer keeps `/` Russian.
- **`Referrer-Policy` is `same-origin`**, not `no-referrer` (`public/_headers`, `src/server.js`): the rule above reads the referrer the site's own pages send to themselves. Another site still gets no referrer from the page.
- **The price.** The pick holds while the visit lasts. `/` opened anew — a bookmark, a typed address, a reload of a visit that began at `/en/` from outside — follows the browser again.
- **What 1.7.0 stored is removed.** At start the page deletes `lang-preference` (`forgetStoredLanguage` in `public/i18n.js`, under try/catch): the family's script still reads that key — for s.morgunov.tech, which does remember — and a value left behind would hold `/` on a language the menu can no longer change.
- **The layer moved** to the files of s.morgunov.tech v4.21.2: `chrome.js`, `lang-init.js`, the guide, `scripts/ds-lint.mjs` (a `;` inside `url(…)` no longer ends a rule; in «caps are never mono» `inherit` takes its place in the cascade, and `print` and `screen` never hold together), `scripts/chrome-check.mjs` (a menu's toggle is its first direct child with `aria-controls`) and `scripts/ds-sync.mjs` (v4.21.2: it trusts nothing in the manifest). The service worker cache is `goodpass-v20`.
- **Tests**: no script of the page writes a key, and the one touch of storage is that removal; `chrome.js` writes the theme only; `Referrer-Policy` is `same-origin` in both servers and no language link carries a `rel`; the stored value is removed and the theme stays.

Not checked on a device: iOS/Safari and Android/Chrome. `document.referrer` and `Referrer-Policy: same-origin` behave the same in both engines; the checks ran in Chromium.

## 1.7.0 — 2026-12-09

A reader who opens https://good-pass.morgunov.tech/ with an English browser is met in English again, and the language picked in the menu is remembered. 1.6.0 had made the address the only thing that names the language; the owner called the result — an English reader met in Russian at `/` — a regression. The address still names the language of a page: only `/` moves anyone.

- **The language of `/`.** A new script of the family, `public/ds/v1/lang-init.js`, runs in the `<head>` of the page. On `/` only, it moves the reader (`location.replace`, before the first paint, the query and the hash kept) to the language picked in the menu, else to the first language of the browser the page has — English for an English browser. A browser that lists Russian first, or neither language, stays on `/`, in Russian. `/en/` is never moved from: a link to it opens in English for everyone. Crawlers and driven browsers are not moved, so a search engine still finds the Russian page at `/`.
- **The menu remembers.** A click on a language in the bar stores it in `localStorage` under `lang-preference`, the one key of the whole morgunov.tech family (the family's `chrome.js` writes it, on the 404 page too). The browser now keeps two keys for the page: `theme-preference` and `lang-preference`. The old `good-pass-lang` stays gone and is not moved over. The switch still happens in place on `/` and `/en/`.
- **The description in the JSON-LD block of `/en/` is English.** It was the Russian one of `/` (the owner's decision: the description is in the language of the page); the block's `url` stays the one address of the service. Nothing else in the `<head>` of `/en/` changed, and its body is still the page's own script's.
- **`/en/` is served by the family's `locale-page.js`** (`functions/_lib/locale-page.js`, a copy pinned in `ds.json`) instead of this repository's `src/englishPage.js`, which is deleted. The words of the English page are in one file, `functions/_lib/en.js`, that the Pages Function and the local Express server both read.
- **The layer moved** to the files of s.morgunov.tech v4.20.0: `chrome.js`, `theme-init.js`, `scripts/ds-lint.mjs`, `scripts/chrome-check.mjs` and the guide; `ds.json` lists `lang-init.js` and `locale-page.js`. The service worker caches `lang-init.js`; its cache is `goodpass-v19`.
- **Tests**: `index.html` loads `lang-init.js` in the head after its `hreflang` lines, pinned by hash, and the 404 page does not; Express serves it; the menu's links carry `hreflang`; no script of the page stores anything, reads the browser's language or moves the reader on its own; `/en/` changes twelve lines of the head and nothing else.

## 1.6.0 — 2026-12-09

The language of the page is its address, as on every morgunov.tech page, and what the page shares with the family is copied from one place instead of written here again.

- **The address names the language, and nothing else does.** `/` is Russian, `/en/` English. The page no longer stores a language choice (`good-pass-lang` is not read and not written) and no longer reads the browser's language, so a link opens in the same language for everyone who follows it. Until now `/` opened in the saved language, or in English for an English browser. Switching in the bar still happens in place and moves the address; on the 404 page a language is a link to its page, and an address under `/en/` that does not exist is answered in English.
- **The theme script is the family's** (`public/ds/v1/theme-init.js`). The key the page used before 1.5.0 (`good-pass-theme`) is no longer moved to `theme-preference`: a theme chosen back then and never since is `auto` again.
- **`X-Build`.** The pages answer with the commit they were built from (seven digits), the mark `land` compares with the merged commit; until now production was told apart by the version in the footer only.
- **The breach check gives up after eight seconds.** The request to HIBP had no deadline; a hung upstream now answers "unavailable" like any other failure.
- **One layer for the family** (`ds.json`): the chrome's scripts, `functions/_lib/edge.js` (the technical host's redirect, `X-Build`, the upstream deadline) and three checks — `scripts/ds-sync.mjs --check`, `scripts/ds-lint.mjs`, `scripts/chrome-check.mjs`, all in CI — are copies of the files of https://s.morgunov.tech pinned by hash; a weekly workflow opens a PR when the origin changes. `public/chrome.js` and `public/theme-init.js` moved to `public/ds/v1/` and are loaded by hash.
- **Tests**: `serviceVersion` in `src/log.js` is compared with `package.json`; the service worker cache is `goodpass-v18`.

## 1.5.6 — 2026-12-09

A copy of good-pass deployed from this repository keeps its own `pages.dev` address: 1.5.5 redirected the pages of every single-label `*.pages.dev` host to good-pass.morgunov.tech, not only the project's own.

- **`functions/_middleware.js`** matches `good-pass.pages.dev` exactly instead of any `<name>.pages.dev`. The project's own technical host, preview hosts and the API behave as in 1.5.5.
- **Tests**: `my-copy.pages.dev/` is not redirected.

## 1.5.5 — 2026-12-08

The project's technical Pages address sends its pages to the site, as s.morgunov.tech and fprint.morgunov.tech do for theirs. The page, the analyzer, the generator, the texts and the API do not change.

- **good-pass.pages.dev redirects.** A new middleware, `functions/_middleware.js`, answers a `GET` or `HEAD` of `/` or `/en/` on the project's own `pages.dev` host with a 301 to the same path and query on https://good-pass.morgunov.tech (`X-Robots-Tag: noindex`, `Cache-Control: public, max-age=3600`). Until now the host answered 200 with the whole page and only `noindex` kept it out of search; noindex drops a URL from an index only when a crawler comes back, and points nowhere, while a 301 moves the entry to the published address on the next visit.
- **What stays.** A `POST` to the API on good-pass.pages.dev is answered there as before (the README's note that a WAF rule would not cover it still holds). Preview hosts (`<hash>.good-pass.pages.dev`) are not redirected and stay reachable for checking a branch. good-pass.morgunov.tech and gpass.morgunov.tech (the Cloudflare rule's 308) are untouched.
- **`public/_routes.json`** is new: Functions run on `/`, `/en`, `/en/*`, `/api/*` and `/sitemap.xml` only. Without it Cloudflare would route every path to Functions as soon as a root middleware exists, and each script, stylesheet and image would wake one. Static files on good-pass.pages.dev therefore keep the `noindex` of `public/_headers` and are not redirected.
- **Tests** (`test/pages.test.js`): the redirect and its headers, previews, the site's own host and a `POST` left alone, the middleware redirecting before any page is served, and `_routes.json` covering both pages and the address of every file in `functions/` but no static file.
- The version is 1.5.5 in `package.json`, `package-lock.json`, `src/log.js` and the footer of both pages; the service worker cache is `goodpass-v17`, so returning visitors get the new build mark. README (EN/RU) describes the redirect. It goes live with the Pages deploy of `main`.

## 1.5.4 — 2026-12-04

The pin of the design-system layer's `components.css` moves to the file's current hash (about-me-page v4.16.0). The page looks the same; the analyzer, the generator, the texts and the API do not change.

- **Pin** (`public/index.html`, `public/404.html`): `components.css?v=e3070e59` → `?v=998bd07f`. A pin is a cache key, not a frozen version: the old one answers with whatever the edge stored last under it.
- **What changed in that file upstream**: both rules of `.v4-nav-group-cap` are removed (the caption of a menu group on a phone), and at 960px and below `.v4-nav-group:last-child` has no bottom line. Good Pass uses neither class, so nothing on the page is drawn differently.
- **Not changed**: the other three pins (`fonts.css?v=499be680`, `tokens.css?v=50fa198d`, `base.css?v=03b78c6e`) and `public/chrome.js` (`1730f2ec`) are current; `public/styles.css`, the scripts and the CSP are untouched.
- The service worker cache is `goodpass-v16`, which delivers the page with the new pin to returning visitors.

## 1.5.3 — 2026-12-02

Good Pass moves to the current design-system layer of morgunov.tech (about-me-page v4.15.6), and its own stylesheet keeps the family's rules: one caption style, the sizes of one scale, weight by role. The analyzer, the generator's output, the texts and the API do not change.

- **Pins** (`public/index.html`, `public/404.html`): `fonts.css`, `tokens.css`, `base.css` and `components.css` are linked at their current content hashes (`499be680`, `50fa198d`, `03b78c6e`, `e3070e59`). The old pins were several releases behind; a pin is a cache key, so they served whatever the edge had last stored under them. `public/chrome.js` is a fresh byte-for-byte copy of the layer's script (`1730f2ec`; the test pins the hash). The CSP does not change: the same origin as before.
- **One caption style** (`public/styles.css`): the labels over the password field, the generator's controls and the three figures, the breach and NIST tags and the "+N bits" tag were mono caps; they are the family caption now, sans caps 12px / 0.08em / 500. Mono stays where a password or its data is shown (the field, an example, the generated list, the history, the trainer) and is never caps. The mnemonic tip is upright: the interface has no italics.
- **Sizes and weights.** Every size is a step of the family scale, in px: the page title takes the family's `clamp(40px, 6.2vw, 56px)` (a phone: `clamp(32px, 10.6vw, 40px)`), so it is larger than before; the lead is 18px (16px on a phone); in Russian «по-настоящему» keeps together (a non-breaking hyphen, `&#8209;` in the HTML and `\u2011` in `locales/ru.json`), in English "truly strong" does (`\u00a0`), and the title's lines are balanced (`text-wrap: balance`), so it neither breaks inside a word nor leaves one word on the last line; "Generator" and "FAQ" are section titles, 24px (20px on a phone); the titles of the two lists, "Try this instead", the two cards at the end, the history and the trainer are item titles, 18px; the figures of the analysis are 24px; text read as a sentence is 16px / 1.6 (the FAQ answers, the tips and the checkbox labels were 14–15px); notes are 14px; the data line of a history row is 13px mono (it was 11.5px). Titles and figures are 600 (they were 500; the two list titles had no rule at all and fell to the browser's bold, which IBM Plex does not have), things to press stay 500. The page no longer resets the family body's size and line height. Gaps are steps of 4 · 8 · 12 · 16 · 24 · 32 · 48 · 64; a panel pads 16px on a phone (it was 24px), as a card of the family does, which also lets the title's longest word fit a 320px screen whole.
- **Buttons.** The tabs and the compact buttons inside rows are the layer's `.v4-btn--sm` (32px on screen, 44px to a finger) instead of the page's own 34px rule, which is removed: an ink outline, the ink fill under the pointer and in focus, as every button of the family. The selected tab keeps its ink fill.
- **Footer** (both pages): each «·» follows a no-break space, so a wrapped line never starts with one. The year follows the visitor's clock (`footerYear()` in `public/i18n.js`, called before the locale loads): the page is right after 1 January with no release. The `2026` in the HTML is what a browser without scripts shows and the floor, so a clock set to the past never turns it back.
- **Small layout fixes found on the way**: the password field keeps its text clear of the "Show" button; on a 320px screen the two lists of the analysis and the generator's tabs no longer run past their panel's right edge; in two columns the shorter card at the end of the page no longer spreads its rows over the taller one's height.
- **Left as it is**: the trainer's scrim keeps its own `rgba(20, 17, 13, 0.6)` — the layer has no token for a veil that stays dark in all four themes; the strength scale is this page's own, on purpose.
- **Tests**: `test/pages.test.js` checks that `styles.css` uses only the sizes of the scale and the weights 500 and 600, has no italics, no mono caps and no rounded corners, and that every button of the page is a family button; `test/i18n.test.js` checks the footer year. The footer test expects the no-break spaces.
- **Docs**: `public/llms.txt` names four themes (it said three). Not recorded when it was merged (#33): `public/probe-64k.bin`, 64 KB of random bytes served with `Cache-Control: no-store` (`public/_headers`) — the control file the TofsDevOps reachability probe downloads to see whether a response of a real size arrives whole; nothing links to it and the service worker does not cache it. README (EN/RU) says so now.
- The service worker cache is `goodpass-v15`, which delivers the new page, styles and scripts to returning visitors.

## 1.5.2 — 2026-11-25

Accessibility fixes from the SonarQube Cloud triage, released so that returning visitors get them. The analyzer, the generator's output and the API do not change.

- **The password field no longer takes focus when the page opens** (`autofocus` is removed from `public/index.html`): a screen reader starts at the top of the page instead of in the middle of it, and a phone does not raise the keyboard on arrival. Click or tab into the field to type.
- **Generator**: the labels "Length", "Word count", "Separator" and "Dictionary theme" belong to their controls (`for=`), so a screen reader names each slider and list, and a click on the label focuses its control.
- **Trainer**: the input has an accessible name, the same translated text as its placeholder (`aria-label`, switched with the language).
- These three reached `main` earlier today (#30) without a release; the service worker serves the page cache-first, so visitors who had been here before kept the old `index.html`. The cache is now `goodpass-v14`, which delivers them.
- Internals: the two fire-and-forget calls in `public/app.js` are marked `void`, `Number.parseInt` in `src/breachCheck.js`; CI installs with `npm ci --ignore-scripts` and every action in the workflows is pinned to a commit SHA with the version in a comment (Dependabot keeps updating them).

## 1.5.1 — 2026-11-25

The footer is the family's, to the letter, and the menus take the layer's v1.5.0 look. Nothing else changes.

- **Footer** (`public/index.html`, `public/404.html`): name · year · the build mark, then the privacy line. The build mark is the version, `v1.5.1`, a link to `CHANGELOG.md` in this repository on GitHub: the rule of the family ("Build mark" in `ds/v1/USAGE.md`, about-me-page v1.5.0). It replaces the "Open source" link, which led to the same repository; the 404 page had neither. `test/pages.test.js` checks the footer of both pages and that `package.json` names the top entry of this file, so the number in the footer cannot lag behind a release.
- **From the layer**: `components.css` at its new hash and a fresh copy of `chrome.js` (the test pins its hash). In the menus the selected item is a round mark before its name instead of orange text in an orange frame, and a menu button clicked with the mouse no longer gets the keyboard focus ring (it stays for the keyboard).
- The string `footer_opensource` is gone; the service worker cache is `goodpass-v13`.

## 1.5.0 — 2026-11-25

Good Pass wears the family chrome of morgunov.tech: a bar with the service mark, the language and theme menus where the other services have them, the family footer. The analyzer, the generator and the API do not change.

- **Why.** The page took colours and type from the design system and had no header at all: the theme was a button in the footer that cycled "Auto / Light / Dark" as a word, the language a button next to it. A visitor coming from s.morgunov.tech or Found You had to look for both. The design-system guide now calls the chrome required for a family service (`ds/v1/USAGE.md` in about-me-page, "Service chrome", v1.4.0).
- **The bar** (`public/index.html`, `public/404.html`): `MORGUNOV.TECH / GOOD PASS` on the left (the name alone on a phone), the language menu (`RU ⌄`, items are links to `/` and `/en/`, switched in place), then the theme icon at the very edge with four themes in the family's order: light, dark, auto, high contrast. High contrast is new here; the strength scale uses its dark values on it. `components.css` is linked next to `fonts`, `tokens` and `base`; the files move to the hashes of about-me-page v1.3.0 and v1.4.0, so captions are 12px (they were 11px and 10px).
- **The script.** `public/chrome.js` runs the menus and the theme: a byte-for-byte copy of `https://s.morgunov.tech/ds/v1/chrome.js`, kept on this origin because the CSP allows scripts from here only (the CSP does not change). `public/theme-init.js`, a plain script in the `<head>`, sets the theme before first paint, which the page did not do before, and moves the choice saved under `good-pass-theme` to the family key `theme-preference`. `public/theme.js` is gone.
- **Footer and button.** The footer is the family's: name · year · "Open source" on the left, "The password is not logged or stored" on the right; the advice sentence moved to the end of the page. "Generate" in the generator is the family's `.v4-btn`. The tabs and the compact buttons inside rows stay the page's own: the family has no small button yet.
- **Phones.** In 1.4.4 the page was wider than a phone screen (407px of content in a 375px window, so it scrolled sideways): a grid column is as wide as its widest child. The layout and the password form now use `minmax(0, 1fr)` and the field shrinks with the screen; no element leaves the window at 320px and 375px.
- **Link previews.** `og-image.png` (Russian, for `/`) and `og-image-en.png` (English, for `/en/`) are renders of the family's share-card template instead of this repo's own `tools/og-card.html`, which is removed; README says where a card is changed.
- **Strings.** `skip_nav` leads to the page content and says so; `chrome_change_language`, `chrome_change_theme`, `theme_high_contrast`, `footer_privacy` are new; `aria_lang` and `theme_aria` are gone. The service worker cache is `goodpass-v12` with `theme-init.js` and `chrome.js` in place of `theme.js`.
- **Tests.** `test/pages.test.js` checks the parts of the chrome on both pages, the order of the themes and of the stylesheets, the hash of the script copy, that `styles.css` keeps no header or footer of its own, and the move of the old theme key.

Checked in a browser as well: every element of the bar and the footer computes the same styles as a page built from the guide's markup (20 elements × 3 widths × 3 themes, 0 differences); the page's own elements differ from 1.4.4 only where intended (captions, the primary button, the phone layout).

## 1.4.4 — 2026-11-25

The deleted sitemap stops coming back from Cloudflare's cache. Nothing else changes.

- `functions/sitemap.xml.js` answers `/sitemap.xml` with a 404, `Cache-Control: no-store` and `X-Robots-Tag: noindex`. After 1.4.3 removed the file, Cloudflare Pages kept serving the old copy from its asset cache for the week the old `_headers` rule allowed (`s-maxage=604800`); a zone purge does not reach that layer, a Function does — it runs before the static assets. `test/pages.test.js` checks the Function's answer and headers. Delete the Function together with the rest of 1.4.3 when the sitemap comes back.

## 1.4.3 — 2026-11-25

The owner hides the site from search engines while it is not ready: https://good-pass.morgunov.tech stays up for people who have the link, but is not indexed, and is off every showcase. Reversible: each piece below is one line to drop. The analyzer, the API and what leaves the browser do not change.

- `public/_headers` sends `X-Robots-Tag: noindex` on every path, not only on `/404.html` and the technical pages.dev host as before; those two rules stay, so lifting the site-wide one later leaves them in place (Cloudflare joins repeated values with a comma, which this header allows). `src/server.js` sends the same header locally; `test/pages.test.js` checks the `/*` block and the server on `/`, `/en/`, `/404.html`, `robots.txt`, `llms.txt` and `/healthz`.
- `index.html` carries `<meta name="robots" content="noindex">`. `/en/` inherits it: `src/englishPage.js` rewrites other tags, and the Pages Function passes the static headers through; the tests check both.
- `robots.txt` keeps every crawler allowed, since a crawler has to fetch a page to see its `noindex` (a `Disallow` would hide that and keep stale results), drops the `Sitemap:` line and gives the Content Signals `search=no, ai-input=yes, ai-train=yes` (https://contentsignals.org): the AI uses the owner allowed on 2026-11-24 stand, only search is withdrawn.
- `sitemap.xml` is removed: a sitemap of `noindex` pages would only ask search engines to index them, and Search Console reports such a sitemap as an error. The test that expected it now expects no `Sitemap:` line and a 404 for `/sitemap.xml`.
- Service worker cache `goodpass-v11`, so returning visitors get the page with the meta tag.
- README (EN/RU): the status line says the site is not indexed on purpose; the search-engine paragraph, the tests and the deploy notes follow; the Yandex Webmaster, Search Console and Bing registrations stay listed under «outside the repo», and the owner may remove the properties later. `package-lock.json` names the version too (it had stayed at 1.4.1).

## 1.4.2 — 2026-11-24

Docs-only patch: the README says what the page does, not more. The page, the API and what leaves the browser do not change.

- History never lived in local storage: the page keeps the last ten checks in memory and loses them on reload. README (EN/RU) and `llms.txt` say so now; the privacy section also names s.morgunov.tech, where the stylesheets and fonts come from.
- «Works offline as a PWA» became «installable as a PWA»: the page, the generator, the trainer and the themes work offline; the analyzer and the breach check need the network.
- The keyboard shortcuts are listed (Ctrl/Cmd+G, Ctrl/Cmd+H, Esc), the Node requirement is named, the «outside the repo» list gains the search-engine registrations (Yandex Webmaster, Search Console, Bing).
- A status line in both READMEs: an early version, still taking shape — the owner keeps it off the showcase for now.
- `package.json` gets the `license` field (MIT, as `LICENSE` and the READMEs say); the stale comment in `ci.yml` about private repos is rewritten.

## 1.4.1 — 2026-11-24

`ai-train=yes`: the owner allows AI training. The page, the API and what leaves the browser do not change.

- `robots.txt` gives the Content Signals `search=yes, ai-input=yes, ai-train=yes` (https://contentsignals.org): besides search results and AI answers, the site may be used to train AI models. In 1.3.3 `ai-train` was left unset until the owner decided (#22). The comment above the group says the same.
- `test/pages.test.js` expects `ai-train=yes` in every group and exactly one `Content-Signal` line per group.

## 1.4.0 — 2026-11-24

An English address for links shared on LinkedIn and elsewhere: https://good-pass.morgunov.tech/en/. The analysis, the API and what leaves the browser do not change.

**English page**
- `/en/` is the same page with English link-preview tags. LinkedIn, Telegram and other link previews read the `og:` tags without running the page, and `index.html` carries the Russian ones, so `src/englishPage.js` rewrites its `<head>`: `lang`, title, description, canonical address, `og:title`, `og:description`, `og:url`, `og:image`, `og:image:alt` and `og:locale`. The Pages Function `functions/en/index.js` serves it in production from the static page, whose `_headers` (the CSP among them) come along; `src/server.js` serves the same locally. `/en` redirects to `/en/`. The English description is the one the project uses elsewhere: "Explains password strength: entropy, crack time, a k-anonymous breach check, a generator and a memory trainer."
- On `/en/` the page starts in English whatever was saved, without changing the saved choice. Switching the language moves the address between `/` and `/en/`, so a copied link opens in the language on screen.
- `public/og-image-en.png`, the English card of `/en/` (1200×630), rendered from `tools/og-card.html?lang=en`; `/` keeps `og-image.png`, Russian and English.
- `index.html` links the two addresses with `hreflang` (`ru`, `en`, `x-default` → `/`) and gives `og:locale` and `og:image:type`; `sitemap.xml` and `llms.txt` list `/en/`.
- Service worker cache `goodpass-v10`; it caches `/en/` too.

**Tests**
- `test/pages.test.js`: the Function finds every tag it rewrites in `index.html`, leaves no Russian in the tags of `/en/`, changes nothing but the `<head>`, keeps the static headers and drops the ETag, uses the title of `locales/en.json`, redirects `/en`, answers like Express, and names a 1200×630 English PNG; `index.html` has the `hreflang` links. `test/i18n.test.js`: the language pick on `/en/` and the address after a switch.

## 1.3.3 — 2026-11-24

Search engines and AI assistants can find and cite Good Pass.

**Discoverability**
- `index.html` carries the Yandex Webmaster verification meta for good-pass.morgunov.tech (Google verifies the whole morgunov.tech domain by DNS) and a JSON-LD `WebApplication`: name, canonical URL, the README's first sentence, `SecurityApplication`, free, Russian and English, the GitHub repository, and the author as the same `Person` that s.morgunov.tech declares. The test that keeps inline scripts off the page lets this block through: it is data, which the browser never runs, so the CSP's `script-src` does not apply (#22).
- `robots.txt` gives the Content Signals `search=yes, ai-input=yes` (https://contentsignals.org): search results and AI answers may use the site. There is no `ai-train` signal either way (#22).
- `llms.txt`: what the service does, what leaves the browser and what never does, the API, the languages and the links, in plain text for AI assistants (#22).
- Service worker cache `goodpass-v9`, so returning visitors get the new page (#22).
- README: gpass.morgunov.tech redirects with a 308, not a 301 — a 308 keeps a `POST` a `POST`, path and query included, so API calls to the old address still work (#22).

## 1.3.2 — 2026-11-24

Good Pass is published at https://good-pass.morgunov.tech.

**Address**
- The canonical link, `og:url`, `og:image`, `sitemap.xml` and the `Sitemap:` line in `robots.txt` name https://good-pass.morgunov.tech instead of good-pass.pages.dev, and the link preview `og-image.png` prints it; the PNG export falls back to it when the page has no host. Service worker cache `goodpass-v8` (#21).
- good-pass.pages.dev stays up as Cloudflare's technical host of the project, but `_headers` now sends `X-Robots-Tag: noindex` there, so search engines index the published address only; `test/pages.test.js` keeps the rule. gpass.morgunov.tech redirects to good-pass.morgunov.tech with a Cloudflare rule outside the repo (#21).
- README: the published address, an API example on it, the custom domains and their DNS records in «What it creates outside the repo» (#21).

## 1.3.1 — 2026-11-24

Returning visitors get the page's styles again.

**Fixed**
- Since 1.2.0 the page lost its styles and fonts for every visitor the service worker controlled, that is everyone who came back after a first visit: the worker answered the design system's stylesheets and fonts on s.morgunov.tech with its own `fetch()`, which the worker's CSP from `_headers` (`connect-src 'self'`) blocks. The worker now leaves other origins to the browser, which loads them under the page's CSP; `test/sw.test.js` runs `sw.js` against same-origin and cross-origin requests. Service worker cache `goodpass-v7` (#20).

## 1.3.0 — 2026-11-24

The analysis speaks English: the API answers in the visitor's language, the generator works again and has English word lists, and the language picker keeps a saved Russian.

**Fixed**
- The language picker ignored a saved choice: `localStorage.getItem(…) || navigator.language?.startsWith('en') ? 'en' : 'ru'` reads as `(… || …) ? 'en' : 'ru'`, so any saved value, Russian included, gave English. The pick is now a tested function: the saved choice, else English for an English browser, else Russian (#19).
- The generator did nothing since 1.1.0: `generator.js` looked for `#generator-panel` while the page has `#panel-generator`, so no button, tab or slider of the generator was wired up, and «Сгенерировать» under the password field was dead too. A test now checks that every id the scripts look up exists on the page (#19).
- Express answered a body over 5 kB and malformed JSON with `500`; it now gives `413` and `400` like the Pages Functions, and the test that compares the two covers both cases (#19).

**Languages**
- `POST /api/v1/analyze` and `/api/v1/breach-check` take `"lang": "ru"` or `"en"`; the score, crack time, strengths, weaknesses, recommendations and error messages come back in it. Without `lang` the answer is Russian, word for word as in 1.2.0, so older clients keep working; errors raised before the body is read follow `Accept-Language`. The texts are one dictionary per language in `src/i18n/` (#19).
- The answer gains `score` (`empty`, `very_weak` … `excellent`) and `weaknessCodes`, the same in every language: the page colours the meter and decides the NIST badge by them instead of matching Russian words (#19).
- The page sends its language and asks again when the visitor switches. Everything it writes itself is in `public/locales/` too: the status line, badges and tooltips, history, trainer, theme button, PNG export, ARIA labels and the tab title (#19).
- English passphrase word lists: the same six themes, 80 words each, none of which the analyzer takes for a common pattern, even with the digit the generator appends (#19).
- The 404 page has the same language switch (#19).

**Page**
- `<link rel="canonical">`, `og:url`, a 1200×630 `og:image` in the design-system colours (`tools/og-card.html`), `twitter:card` `summary_large_image`, a `sitemap.xml` with its line in `robots.txt` (#19).
- The web-app manifest is called «Good Pass» with an English description instead of a Russian-only name (#19).
- Service worker cache `goodpass-v6`, so returning visitors get the new scripts (#19).

**Project**
- Express 5.3 and express-rate-limit 8.7 (Dependabot); Express serves local runs and tests only (#17).
- Log lines carry the score code and the language instead of the Russian score label (#19).

## 1.2.0 — 2026-11-03

The API works in production, the interface is on the morgunov.tech design system, the repo is public with CI.

**Fixed**
- `POST /api/v1/analyze` and `/api/v1/breach-check` answered 405 on good-pass.pages.dev — Pages serves `public/` only, so the main feature showed «Не удалось получить ответ». The API now runs as Cloudflare Pages Functions (`functions/api/v1/`); the request handling they share with the local Express server lives in `src/api.js`, and the functions read the body the way `express.json()` does (JSON only, 5 kB limit) (#12).
- The strength meter filled a fifth of the bar at most: `width: 20%` next to `inset: 0` (#11).
- The PNG export's watermark named goodpass.app, which is not the project's domain; it now shows the page's own host (#13).

**Interface**
- Fonts, tokens and base styles come from the [morgunov.tech design system v1](https://s.morgunov.tech) at its canonical origin; `styles.css` follows its rules (no radius, shadows or gradients, IBM Plex Sans / Mono, mono micro-labels), the strength scale is the only colour set of Good Pass (#11). The PNG export draws in the same tokens and strength colours (#13).
- Pages sends the security headers that Express set only locally (`public/_headers`), with a Content-Security-Policy equal to the server's — the eight inline `style="display:none"` and the inline service-worker registration that it would block moved into attributes and `sw-register.js`; `404.html` and `robots.txt`, where unknown paths and `/robots.txt` used to return the home page with 200 (#10, #12).

**Project**
- CI on every pull request: `npm test`, `npm audit --omit=dev --audit-level=high`, gitleaks over the whole history; Dependabot (one grouped npm PR a week, Actions monthly) with auto-merge of minor and patch bumps once CI is green; `main` is protected with the checks required (#10, #13, #15).
- `test/pages.test.js`: the Functions answer exactly like Express, only the 5-character hash prefix reaches HIBP, `_headers` carries the server's CSP and the HTML has nothing inline that it blocks (#12).
- English README with a Russian twin, MIT licence, the repo is public (#14).
- Express 4.22.3 with qs 6.16.2 closes four Dependabot advisories; Express serves local runs and tests only (#16).

## 1.1.0 — 2026-03-27

A security and UX audit of the analyzer, then the feature expansion: generator, breach check, trainer, PWA, two interface languages.

**Analysis**
- Analyzer rewrite: entropy penalties for repetitive and dictionary passwords, a pattern dictionary grown from 14 to 120+ entries, Russian keyboard rows (ЙЦУКЕН, ФЫВА, ЯЧСМ), l33t-speak detection (`p@$$w0rd`), a separate Cyrillic charset, correct length for emoji; passwords are capped at 128 characters (cbae102).
- Recommendations: up to three concrete changes to the password with an example and the entropy each one adds, applied with a «try this» button (046fab7).
- Breach check through Have I Been Pwned with k-anonymity: SHA-1 in the browser, only the first 5 hex characters reach the server and HIBP, the suffixes are compared in the browser; the server caches range responses in memory for 24 hours. A NIST SP 800-63B badge (046fab7).

**New**
- Generator: random passwords (8–64 characters, charset toggles, `crypto.getRandomValues`) or passphrases from six themed Russian word lists (480+ words) with a separator, capitalisation and digits; five at once; a mnemonic tip for a passphrase (046fab7).
- Memory trainer (five seconds to memorise, then type it back), history of the last ten checks, PNG export of the result, an FAQ of eight questions, keyboard shortcuts (Ctrl+G, Ctrl+H, Esc), light / dark / auto theme (046fab7).
- Interface strings in Russian and English (`public/locales/`), a PWA with a service worker and a manifest (046fab7).

**Server**
- Rate limit of 60 requests a minute on the API, Content-Security-Policy, HSTS in production, gzip, static caching, `/api/v1/` with a 307 redirect from the legacy `/api/analyze`, try/catch around the handlers, `PORT` validation (cbae102). `POST /api/v1/breach-check`, the HIBP proxy (046fab7).
- Tests with `node:test`: 89, from 5 — analyzer, recommendations, breach check and the HTTP API (cbae102, 046fab7).

## 1.0.0 — 2025-10-07

The first version: an educational page that explains a password's strength.

- Analyzer (`src/passwordAnalyzer.js`): entropy in bits, estimated crack time, a score from very weak to excellent, strengths and weaknesses of the password.
- Express server (`src/server.js`) with the page in `public/`, `GET /healthz` and `POST /api/analyze`; the first tests (c2e4d7d, d1e4075, b5440bf, #1).
