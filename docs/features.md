# Features in detail

What each part of [Good Pass](../README.md) does, where its word lists come from and under which licences, and how the page chooses its language. How the site is built and deployed: [development.md](development.md).

## Analyzer

- **What it shows.** Entropy in bits, an estimated crack time, a score from very weak to excellent, the strengths and weaknesses of the password, and up to three pieces of advice on this very password.
- **The advice.** Each piece names the weak part it found — a common word (under letter swaps too: `P@ssw0rd` is read as `password`), a keyboard walk, a run of digits, a year or a date, a repeated chunk — or what the password lacks, and shows the password with that part changed and the entropy the change adds. For a password found by the breach check, «change it everywhere» comes first.
- **Where it runs.** In the browser (since 1.9.0); the password is not sent.
- **The estimate.** Entropy is the length times log2 of the character set, lowered for repeats, for a built-in list of 143 common words and patterns, and for keyboard walks. The crack time is 2^entropy divided by one billion guesses a second (`GUESS_RATE_PER_SECOND` in `public/lib/passwordAnalyzer.js`).
- **What it misses.** It has no large dictionary and no list of leaked passwords, so a known phrase can score high: `correct horse battery staple` gets «Excellent», although Have I Been Pwned lists it (391 times on 2026-12-25). It also sees a passphrase as single characters: for five English words with digits it usually shows more than 150 bits, while the generator's own figure for the same phrase is 81.
- **The NIST tag** says «compliant» only when the password has at least 15 characters, is not one character repeated, contains none of the 143 common patterns, and the breach check has answered «not found».

## Breach check

Tells whether the password appears in known breaches (Have I Been Pwned) without sending the password or its full hash. It runs only when its button is pressed (since 1.13.0). The number in the answer is how many times the password occurs in the leaked data, not how many sites leaked it. What is sent and kept: [Privacy](../README.md#privacy).

## Generator

- **Random passwords:** 8–64 characters from the groups you pick; every picked group is present, no character stands twice in a row, look-alikes (`i I l L o O 0 1 |`) are left out by default.
- **Passphrases:** 3–10 words from the large list of the page's language or from a themed list; a hyphen, space, dot, comma, underscore, a random digit or a random digit-or-symbol between words; capitals; a digit after each word.
- **The result:** every change of a setting makes a new one. It is shown large, digits and symbols in colour, with the entropy of the settings and the time to brute-force it at a billion guesses a second; a button gives five more.
- **The entropy** is the exact log2 of how many results the settings can give. The defaults: a random password of 20 characters has 125.5 bits; five words, each with a digit, have 81.2 bits in English and Uzbek and 74.9 in Russian.
- **The randomness** is `crypto.getRandomValues` with rejection sampling, so every word of the list is equally likely, and so is every random password that the settings allow (`public/lib/generate.js`).

## Word lists and licences

| List | Words | Bits a word | Source | Licence |
|---|---|---|---|---|
| `public/words/en.txt` | 7,727 | 12.9 | the [EFF large wordlist](https://www.eff.org/dice) less its 4 hyphenated words and 45 words the analyzer would call weak | CC BY 3.0 US, Electronic Frontier Foundation |
| `public/words/ru.txt` | 3,237 | 11.7 | everyday Russian nouns, written for this project | MIT, like the code |
| `public/words/uz.txt` (since 1.12.0) | 7,776 | 12.9 | Uzbek Wikipedia, dump [`uzwiki-20261201`](https://dumps.wikimedia.org/uzwiki/) | CC BY-SA 4.0, Wikipedia contributors |
| themes in `public/wordlists.js` | 80 in each of five themes | 6.3 | nature, space, food, animals, mythology, in each language | MIT, like the code |

The Uzbek list is the words of 3–9 Latin letters found in the most articles of the dump. The text of Wikipedia is under CC BY-SA 4.0, so the list derived from it is under CC BY-SA 4.0 too; the first line of the file says so. It has no oʻ/gʻ or apostrophes and none of the words the analyzer reads as common passwords. Names, months, Russian and international loanwords, fragments and unpleasant words were filtered out, but not completely: `aerodrom` and `agregat` are still there.

The page fetches the large list of its language when needed. If the list does not load, the generator uses the five themes together, about 400 different words.

## Memory trainer

Shows the password from the field for five seconds, then marks each character you type from memory. «Show answer» shows it again. Closing the trainer clears the password from it.

## Protection tab

`#guide` in the address. Six steps to protect an account — a password, the second sign-in step, recovery and phishing, passkeys, hardware keys, quantum computers — each with a small exercise that runs in the browser. Nothing is sent or stored; the analyzer hands the tab the password's entropy as a number and not the password.

## History, copying and the PNG

- **History.** The last ten checks stay in the memory of the open tab. A typed password gets there on Enter, on leaving the field or on the breach button; one made by the generator gets there at once. A line shows the first two and the last two characters (a password of four characters or fewer is all asterisks), and its «Check» button puts the whole password back into the field.
- **Copy** puts the password on the system clipboard. The page does not clear the clipboard.
- **The PNG** (`good-pass-report.png`, 800×500) holds the score, the crack time, the entropy, the NIST and breach answers if there are any, and up to three strengths and three weaknesses. It does not contain the password or the advice.

## Shortcuts, offline and themes

- Ctrl/Cmd+G generates a password, Ctrl/Cmd+H shows or hides it, Esc closes the trainer and the history.
- The page installs as a PWA. Once loaded, the page, the analyzer, the generator with its word lists, the trainer and the themes work offline; the breach check needs the network and says so. The design system's styles are in the service worker's cache; the browser keeps each font it has loaded for a year, and offline a face it has not loaded yet gives way to the system font.
- Light, dark, auto and high-contrast themes.

## Languages and addresses

Russian, English and Uzbek (Latin, machine-translated by Tilmoch since 1.10.0; the page says so), switched in the bar at the top of the page. The switch covers the interface (`public/locales/`), the analysis — score, crack time, strengths, weaknesses, advice, error messages (`public/lib/i18n/`) — and the generator's word lists.

- **The address names the language**, the rule of every morgunov.tech page: https://good-pass.morgunov.tech/ is Russian, https://good-pass.morgunov.tech/en/ English and https://good-pass.morgunov.tech/uz/ Uzbek. A link to `/en/` opens in English for everyone.
- **Only `/` moves a reader** (the family's `lang-init.js`, since 1.7.0). A reader who came from a page of this site stays; anyone else goes to the first language of their browser that the page has. A browser that lists Russian first, or none of the three languages, stays on the Russian page. Crawlers are not moved.
- **The switch in the bar** happens in place and moves the address between `/`, `/en/` and `/uz/`. When the dictionary of a language does not come, the switch follows the language's link instead.
- **The choice is not stored.**
