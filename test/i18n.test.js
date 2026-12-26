import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';

import { languageOfAddress, pathForLang, switchesInPlace, footerYear, forgetStoredLanguage, applyHrefs } from '../public/i18n.js';
import { WORDLISTS, MNEMONIC_ACTIONS } from '../public/wordlists.js';
import ruApi from '../public/lib/i18n/ru.js';
import enApi from '../public/lib/i18n/en.js';
import uzApi from '../public/lib/i18n/uz.js';
import { resolveLang, langFromAcceptLanguage } from '../public/lib/i18n/index.js';
import { analyzePassword, formatDuration } from '../public/lib/passwordAnalyzer.js';
import { generateRecommendations } from '../public/lib/recommendations.js';
import { capitalize, parseWordList } from '../public/lib/generate.js';

const CYRILLIC = /[а-яё]/i;
const publicFile = (name) => readFile(new URL(`../public/${name}`, import.meta.url), 'utf8');
const locales = {
  ru: JSON.parse(await publicFile('locales/ru.json')),
  en: JSON.parse(await publicFile('locales/en.json')),
  uz: JSON.parse(await publicFile('locales/uz.json'))
};
// Uzbek (Latin) as on s.morgunov.tech/uz/privacy: o‘ g‘ with U+2018, the glottal stop with U+2019.
// U+02BB and U+02BC are the letters Unicode means, but IBM Plex draws them wide, and a page whose
// apostrophes come in two shapes reads as two hands; a straight ' is for words typed into a password.
const UZBEK_MARKS = /[\u02bb\u02bc`]/;

// Every string inside a nested dictionary, with its path.
function leaves(value, path = '') {
  if (typeof value === 'string') return [[path, value]];
  if (Array.isArray(value)) return value.flatMap((v, i) => leaves(v, `${path}[${i}]`));
  if (value && typeof value === 'object') {
    return Object.entries(value).flatMap(([k, v]) => leaves(v, path ? `${path}.${k}` : k));
  }
  return [];
}

// 1.7.0 stored the menu's pick for a day; nothing writes the key now, and the layer's lang-init.js
// would still obey what is left of it.
describe('the language 1.7.0 stored is removed (public/i18n.js)', () => {
  it('removes lang-preference and leaves the theme', () => {
    const kept = new Map([['lang-preference', 'en'], ['theme-preference', 'dark']]);
    forgetStoredLanguage({ localStorage: { removeItem: (key) => kept.delete(key) } });
    assert.deepEqual([...kept], [['theme-preference', 'dark']]);
  });

  it('a browser without storage, or one that refuses, breaks nothing', () => {
    assert.doesNotThrow(() => forgetStoredLanguage({}));
    assert.doesNotThrow(() => forgetStoredLanguage({ get localStorage() { throw new Error('SecurityError'); } }));
    assert.doesNotThrow(() => forgetStoredLanguage({ localStorage: { removeItem() { throw new Error('refused'); } } }));
  });
});

describe('the footer year (public/i18n.js)', () => {
  const line = 'morgunov.tech / good pass\u00a0· 2026\u00a0· ';

  it('follows the clock forward and never goes back', () => {
    assert.equal(footerYear(line, 2026), line);
    assert.equal(footerYear(line, 2027), 'morgunov.tech / good pass\u00a0· 2027\u00a0· ');
    assert.equal(footerYear(line, 2019), line, 'a clock set to the past keeps the written year');
    assert.equal(footerYear(line, NaN), line);
    assert.equal(footerYear('no year here', 2027), 'no year here');
  });

  it('finds the year the pages are written with', async () => {
    // The text before the build mark: what setFooterYear() hands to footerYear().
    for (const page of ['index.html', '404.html']) {
      const html = await publicFile(page);
      const text = /<footer class="v4-foot">\s*<span>([^<]*)</.exec(html)[1].replaceAll('&nbsp;', '\u00a0');
      assert.match(text, /\b20\d\d\b/, page);
      assert.notEqual(footerYear(text, 2999), text, page);
      assert.ok(footerYear(text, 2999).includes('2999'), page);
    }
  });
});

describe('the page title keeps its words together', () => {
  const NB_HYPHEN = '\u2011';
  const NBSP = '\u00a0';

  it('«по-настоящему» and "truly strong" do not break', () => {
    assert.ok(locales.ru.page_title.includes(`по${NB_HYPHEN}настоящему`));
    assert.ok(locales.en.page_title.includes(`truly${NBSP}strong`));
  });

  it('the static h1 is the Russian string, the hyphen written as an entity', async () => {
    const h1 = /<h1 id="page-title" data-i18n="page_title">([^<]*)<\/h1>/.exec(await publicFile('index.html'))[1];
    assert.ok(h1.includes('по&#8209;настоящему'));
    assert.equal(h1.replaceAll('&#8209;', NB_HYPHEN), locales.ru.page_title);
  });

  it('no source file holds an invisible character raw', async () => {
    // In the source they are escapes or entities, never the characters themselves:
    // a raw no-break space or non-breaking hyphen looks like an ordinary one in a diff.
    for (const name of ['index.html', '404.html', 'locales/ru.json', 'locales/en.json', 'locales/uz.json', 'i18n.js', 'app.js', 'styles.css']) {
      assert.doesNotMatch(await publicFile(name), /[\u00a0\u2011\u2060]/, name);
    }
  });
});

describe('interface language (public/i18n.js)', () => {
  it('the address names the language: /en/ English, /uz/ Uzbek, under each the same, anything else Russian', () => {
    for (const path of ['/en/', '/en', '/en/nope', '/en/a/b']) assert.equal(languageOfAddress(path), 'en', path);
    for (const path of ['/uz/', '/uz', '/uz/nope']) assert.equal(languageOfAddress(path), 'uz', path);
    for (const path of ['/', '/index.html', '/english/', '/enx', '/uzb/', '/ru/', '', undefined, null]) assert.equal(languageOfAddress(path), 'ru', String(path));
  });

  // Which address a reader who opened «/» lands on — the browser's language, unless they came from
  // a page of this site — is the family's lang-init.js (test/pages.test.js). This file reads the
  // address; it reads no stored language and writes none (it only removes what 1.7.0 left).
  it('i18n.js asks the address only: the browser\'s language is the layer\'s, and no language is stored', async () => {
    const source = await publicFile('i18n.js');
    for (const gone of ['localStorage.getItem', 'localStorage.setItem', 'navigator.language', 'good-pass-lang']) assert.ok(!source.includes(gone), gone);
  });

  it('the three pages switch in place; elsewhere a language is a link', () => {
    for (const path of ['/', '/en/', '/en', '/uz/', '/uz']) assert.equal(switchesInPlace(path), true, path);
    for (const path of ['/nope', '/en/nope', '/uz/nope', '/404.html', undefined]) assert.equal(switchesInPlace(path), false, String(path));
  });

  it('a switch moves the address between /, /en/ and /uz/ only', () => {
    assert.equal(pathForLang('/en/', 'ru'), '/');
    assert.equal(pathForLang('/', 'en'), '/en/');
    assert.equal(pathForLang('/', 'uz'), '/uz/');
    assert.equal(pathForLang('/uz/', 'en'), '/en/');
    assert.equal(pathForLang('/uz/', 'uz'), null);
    assert.equal(pathForLang('/en/', 'en'), null);
    assert.equal(pathForLang('/', 'ru'), null);
    assert.equal(pathForLang('/index.html', 'en'), null);
  });
});

describe('interface strings (public/locales/)', () => {
  it('ru, en and uz have the same keys', () => {
    assert.deepEqual(Object.keys(locales.en).sort(), Object.keys(locales.ru).sort());
    assert.deepEqual(Object.keys(locales.uz), Object.keys(locales.ru), 'uz.json is built from ru.json, in its order');
  });

  it('the Uzbek strings have no Cyrillic and one kind of apostrophe', () => {
    for (const [key, value] of Object.entries(locales.uz)) {
      assert.doesNotMatch(value, CYRILLIC, key);
      assert.doesNotMatch(value, UZBEK_MARKS, key);
    }
  });

  it('the machine-translation note: a sentence in each language, shown on /uz/ only', async () => {
    for (const lang of ['ru', 'en', 'uz']) assert.match(locales[lang].machine_note, /Tilmoch/, lang);
    const source = await publicFile('i18n.js');
    assert.match(source, /note\.hidden = currentLang !== 'uz'/);
    assert.match(await publicFile('index.html'), /<p class="machine-note" id="machine-note" data-i18n="machine_note" hidden>/);
  });

  it('the English strings have no Cyrillic', () => {
    for (const [key, value] of Object.entries(locales.en)) {
      assert.doesNotMatch(value, CYRILLIC, key);
    }
  });

  it('every key the pages and scripts use exists', async () => {
    const used = new Set();
    for (const file of await readdir(new URL('../public/', import.meta.url))) {
      const text = file.endsWith('.js') || file.endsWith('.html') ? await publicFile(file) : '';
      for (const [, key] of text.matchAll(/\bt\('([a-z0-9_]+)'/g)) used.add(key);
      for (const [, key] of text.matchAll(/data-i18n(?:-placeholder|-label)?="([^"]+)"/g)) used.add(key);
    }
    // Keys built at run time: history labels by score code.
    for (const code of Object.keys(ruApi.score)) used.add(`score_${code}`);

    assert.ok(used.size > 100);
    for (const key of used) {
      for (const lang of ['ru', 'en', 'uz']) assert.ok(key in locales[lang], `${lang}.json has no "${key}"`);
    }
  });

  // The number is HIBP's: how many times the password occurs in the leaked data, not in how many
  // breaches. Until 1.13.1 the badge said «Found in 1,234 breaches».
  it('the breach answer never calls its number a number of breaches', () => {
    const says = Object.fromEntries(Object.entries(locales).map(([lang, d]) => [lang, d.breach_found.replace('{count}', '1234')]));
    assert.match(says.ru, /Сколько раз: 1234$/);
    assert.match(says.en, /Times seen: 1234$/);
    assert.match(says.uz, /Necha marta: 1234$/);
    for (const [lang, text] of Object.entries(says)) {
      assert.doesNotMatch(text, /1234\s+(утеч|breach|ta\s)/i, lang);
    }
  });

  it('the FAQ names 2^80 by its size: 24 zeros, a septillion', async () => {
    assert.equal(Math.floor(Math.log10(2 ** 80)), 24);
    const pages = { ru: 'index.html', en: 'en/index.html', uz: 'uz/index.html' };
    for (const [lang, name] of Object.entries({ ru: 'септиллион', en: 'septillion', uz: 'septillion' })) {
      assert.match(locales[lang].faq_a1, new RegExp(`2\\^80.*${name}.*24`), lang);
      assert.ok((await publicFile(pages[lang])).includes(locales[lang].faq_a1), pages[lang]);
    }
  });

  it('the history shows the same score labels as the API', () => {
    for (const [lang, api] of [['ru', ruApi], ['en', enApi], ['uz', uzApi]]) {
      for (const [code, label] of Object.entries(api.score)) {
        assert.equal(locales[lang][`score_${code}`], label, `${lang} score_${code}`);
      }
    }
  });
});

describe('API texts (public/lib/i18n/)', () => {
  it('en has exactly the keys of ru', () => {
    const paths = (dict) => leaves(dict).map(([path]) => path.replace(/\[\d+\]$/, '[]'));
    const ruPaths = new Set(paths(ruApi));
    // Russian plurals have a third form ("few"); English has two.
    const enPaths = new Set(paths(enApi));
    for (const path of ruPaths) {
      if (path.endsWith('.few')) continue;
      assert.ok(enPaths.has(path), `en.js has no ${path}`);
    }
    for (const path of enPaths) assert.ok(ruPaths.has(path), `ru.js has no ${path}`);
  });

  it('the English texts have no Cyrillic', () => {
    for (const [path, value] of leaves(enApi)) assert.doesNotMatch(value, CYRILLIC, path);
  });

  it('uz has exactly the keys of en, no Cyrillic and one kind of apostrophe', () => {
    const paths = (dict) => leaves(dict).map(([path]) => path);
    assert.deepEqual(paths(uzApi), paths(enApi));
    for (const [path, value] of leaves(uzApi)) {
      assert.doesNotMatch(value, CYRILLIC, path);
      assert.doesNotMatch(value, UZBEK_MARKS, path);
    }
    assert.equal(resolveLang('uz'), 'uz');
    assert.equal(resolveLang('uz-Latn-UZ'), 'uz');
    assert.equal(langFromAcceptLanguage('uz-UZ,uz;q=0.9,ru;q=0.8'), 'uz');
  });

  it('analyzes in Uzbek with no Cyrillic left; a noun after a number keeps its form', () => {
    for (const password of ['a', 'password', 'qwerty123', 'birthday1990!A', 'weekly-check-Storm#2045', 'X$k9Lm!2qW@7nRtP']) {
      const analysis = analyzePassword(password, 'uz');
      const recommendations = generateRecommendations(password, analysis, 'uz');
      assert.doesNotMatch(JSON.stringify({ analysis, recommendations }), CYRILLIC, password);
    }
    assert.equal(formatDuration(65, 'uz'), '1 daqiqa va 5 soniya');
    assert.equal(formatDuration(2 * 86_400 + 3_600, 'uz'), '2 kun va 1 soat');
  });

  it('resolves the asked language, Russian by default', () => {
    assert.equal(resolveLang('en'), 'en');
    assert.equal(resolveLang('EN-gb'), 'en');
    assert.equal(resolveLang('ru'), 'ru');
    assert.equal(resolveLang(undefined), 'ru');
    assert.equal(resolveLang('de'), 'ru');
    assert.equal(resolveLang(42), 'ru');
    assert.equal(resolveLang('constructor'), 'ru');
  });

  it('reads the first language of Accept-Language', () => {
    assert.equal(langFromAcceptLanguage('en-US,en;q=0.9,ru;q=0.8'), 'en');
    assert.equal(langFromAcceptLanguage('ru-RU,ru;q=0.9,en;q=0.8'), 'ru');
    assert.equal(langFromAcceptLanguage('de-DE,en;q=0.5'), 'ru');
    assert.equal(langFromAcceptLanguage(null), 'ru');
  });

  it('analyzes in English with no Cyrillic left', () => {
    for (const password of ['a', 'aaaa', 'password', 'p@$$w0rd', 'qwerty123', 'hello12345', 'birthday1990!A',
      '123456789!@#', 'OnlyLetters!', 'abcdefgh', 'weekly-check-Storm#2045', 'X$k9Lm!2qW@7nRtP', '🔐SecurePass1!']) {
      const analysis = analyzePassword(password, 'en');
      const recommendations = generateRecommendations(password, analysis, 'en');
      assert.doesNotMatch(JSON.stringify({ analysis, recommendations }), CYRILLIC, password);
    }
  });

  it('keeps the score and the weakness codes the same in both languages', () => {
    const ru = analyzePassword('password', 'ru');
    const en = analyzePassword('password', 'en');
    assert.equal(ru.score, en.score);
    assert.deepEqual(ru.weaknessCodes, en.weaknessCodes);
    assert.ok(en.weaknessCodes.includes('common_pattern'));
    assert.equal(en.weaknesses.length, ru.weaknesses.length);
  });

  it('formats the crack time in English', () => {
    assert.equal(formatDuration(0.5, 'en'), 'Instantly');
    assert.equal(formatDuration(65, 'en'), '1 minute and 5 seconds');
    assert.equal(formatDuration(2 * 86_400 + 3_600, 'en'), '2 days and 1 hour');
    assert.equal(formatDuration(1_000 * 31_536_000, 'en'), '1,000 years');
    assert.equal(formatDuration(Infinity, 'en'), 'Practically impossible to brute-force');
  });
});

describe('passphrase word lists (public/wordlists.js)', () => {
  const themes = Object.keys(WORDLISTS.ru);

  it('every language has the same five themes, each in the theme picker after the large list', async () => {
    assert.deepEqual(Object.keys(WORDLISTS.en), themes);
    assert.deepEqual(Object.keys(WORDLISTS.uz), themes);
    assert.equal(themes.length, 5);
    const html = await publicFile('index.html');
    assert.match(html, /<select id="gen-theme">\s*<option value="default"/);
    for (const theme of themes) assert.match(html, new RegExp(`<option value="${theme}"`));
    assert.deepEqual(Object.keys(MNEMONIC_ACTIONS).sort(), ['en', 'ru', 'uz']);
  });

  it('each theme has 80 different words', () => {
    for (const lang of ['ru', 'en', 'uz']) {
      for (const theme of themes) {
        assert.equal(new Set(WORDLISTS[lang][theme]).size, 80, `${lang}.${theme}`);
      }
    }
  });

  it('English words are plain Latin and none trips the analyzer', () => {
    // The generator appends a digit to a word; l33t decoding turns some digits
    // into letters (eagle5 → eagles), so every digit is checked.
    for (const word of Object.values(WORDLISTS.en).flat()) {
      assert.match(word, /^[A-Z][a-z]+$/);
      for (const suffix of ['', ...'0123456789']) {
        const { weaknessCodes } = analyzePassword(word + suffix);
        for (const code of ['common_pattern', 'keyboard', 'sequence']) {
          assert.ok(!weaknessCodes.includes(code), `${word}${suffix}: ${code}`);
        }
      }
    }
  });

  it('Uzbek words are Latin with the keyboard apostrophe, one word each, and none trips the analyzer', () => {
    for (const word of Object.values(WORDLISTS.uz).flat()) {
      assert.match(word, /^[A-Z][a-z']+$/);
      for (const suffix of ['', ...'0123456789']) {
        const { weaknessCodes } = analyzePassword(word + suffix);
        for (const code of ['common_pattern', 'keyboard', 'sequence']) {
          assert.ok(!weaknessCodes.includes(code), `${word}${suffix}: ${code}`);
        }
      }
    }
  });
});

describe('applyHrefs', () => {
  it('points every [data-i18n-href] link at the address of its key in the current language', () => {
    const link = { dataset: { i18nHref: 'footer_thanks_href' }, attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } };
    const root = { querySelectorAll: (sel) => (sel === '[data-i18n-href]' ? [link] : []) };
    applyHrefs(root, (key) => locales.en[key]);
    assert.equal(link.attrs.href, 'https://s.morgunov.tech/en/thanks');
    applyHrefs(root, (key) => locales.ru[key]);
    assert.equal(link.attrs.href, 'https://s.morgunov.tech/thanks');
  });
});

// The large lists the generator uses by default and the advice takes its
// example words from: public/words/<lang>.txt, one word a line, a # line first
// with its source and licence.
describe('large word lists (public/words/)', () => {
  const lists = {};
  const load = async (lang) => (lists[lang] ??= parseWordList(await publicFile(`words/${lang}.txt`)));

  it('the English list is the EFF large list less a few words, the Russian one has over 3,200, the Uzbek one 7,776', async () => {
    const en = await load('en');
    const ru = await load('ru');
    const uz = await load('uz');
    assert.ok(en.length > 7700 && en.length <= 7776, `en: ${en.length}`);
    assert.ok(ru.length > 3200, `ru: ${ru.length}`);
    assert.equal(uz.length, 7776); // 6^5: five dice pick a word, 12.9 bits each
    for (const [lang, list] of Object.entries({ en, ru, uz })) assert.equal(new Set(list).size, list.length, `${lang}: no word twice`);
    assert.match(await publicFile('words/en.txt'), /^# .*EFF.*CC BY 3\.0/);
    assert.match(await publicFile('words/uz.txt'), /^# .*Uzbek Wikipedia.*CC BY-SA 4\.0/);
  });

  it('English and Uzbek words are lowercase Latin, Russian ones lowercase Cyrillic', async () => {
    for (const word of await load('en')) assert.match(word, /^[a-z]{3,9}$/, word);
    for (const word of await load('ru')) assert.match(word, /^[а-яё]{3,10}$/, word);
    // No oʻ/gʻ or apostrophes: a word types the same on any keyboard.
    for (const word of await load('uz')) assert.match(word, /^[a-z]{3,9}$/, word);
  });

  it('the Uzbek themes have no Russian drinks left', () => {
    const food = WORDLISTS.uz.food;
    for (const word of ['Mors', 'Kisel', 'Sbiten']) assert.ok(!food.includes(word), word);
  });

  it('no word, capitalised and with any digit after it, trips the analyzer', async () => {
    // A passphrase of random words should not be told it is a dictionary
    // password because one of its words is: those words are filtered out.
    const locales = { en: 'en-US', ru: 'ru-RU', uz: 'uz-UZ' };
    for (const lang of ['en', 'ru', 'uz']) {
      for (const word of await load(lang)) {
        const shown = capitalize(word, locales[lang]);
        for (const suffix of ['', ...'0123456789']) {
          const { weaknessCodes } = analyzePassword(shown + suffix);
          for (const code of ['common_pattern', 'keyboard', 'sequence']) {
            assert.ok(!weaknessCodes.includes(code), `${lang} ${shown}${suffix}: ${code}`);
          }
        }
      }
    }
  });
});
