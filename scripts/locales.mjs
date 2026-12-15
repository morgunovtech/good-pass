// The English and Uzbek pages of this service, /en/ and /uz/: their addresses, link-preview cards
// and words — what scripts/locale-pages.mjs (the family's tool, a copy of
// https://s.morgunov.tech/kit/v1/locale-pages.mjs) builds public/en/index.html and
// public/uz/index.html from. public/index.html is the Russian page, written by hand; each of the
// others is a whole page in its language, built from it before deploy and committed:
//
//   node scripts/locale-pages.mjs --write     after a change of public/index.html or of a word
//   node scripts/locale-pages.mjs --check     CI and test/pages.test.js: the page is what this gives
//
// The tool rewrites what every service of the family has — the <head> and the language switch of
// the bar. This file gives it the rest: the body. Every word of the body the page marks itself —
// data-i18n (the text of an element), data-i18n-label (its aria-label), data-i18n-placeholder,
// data-i18n-href (the address of a link that differs by language) —
// and public/i18n.js sets them from public/locales/<lang>.json after load. The rules below put
// the same words of the same dictionary into the markup, so a reader without JavaScript gets the
// page a reader with it does, and a word has one home.
//
// public/locales/uz.json is not written by hand: scripts/tilmoch.mjs (the family's, a copy of
// https://s.morgunov.tech/kit/v1/tilmoch.mjs) builds it from ru.json and the translation memory
// scripts/uz/locales.json, so a change of ru.json is followed by `node scripts/tilmoch.mjs
// --translate`, then `--write` here.
import { readFileSync } from 'node:fs';

const dictionary = (lang) => {
  const file = `public/locales/${lang}.json`;
  return Object.assign(JSON.parse(readFileSync(new URL(`../${file}`, import.meta.url), 'utf8')), { [FILE]: file });
};
const FILE = Symbol('file');

const text = (value) => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const attr = (value) => text(value).replace(/"/g, '&quot;');

// The inside of a tag, attribute by attribute: a «>» in a quoted value does not end it.
const INSIDE = `(?:[^>"']|"[^"]*"|'[^']*')`;

// A word of the dictionary; a key the page marks and the dictionary lacks stops the build.
function word(dictionary, key) {
  if (typeof dictionary[key] !== 'string') throw new Error(`${dictionary[FILE] ?? 'the dictionary'} has no «${key}», which public/index.html marks`);
  return dictionary[key];
}

// The text of every element marked data-i18n="key". Such an element holds text only.
const elements = (dictionary) => (html) => {
  let found = false;
  const out = html.replace(
    new RegExp(`(<([a-z][a-z0-9]*)\\b${INSIDE}*?\\sdata-i18n="([^"]+)"${INSIDE}*?>)[^<]*(</\\2>)`, 'g'),
    (_, open, tag, key, close) => {
      found = true;
      return `${open}${text(word(dictionary, key))}${close}`;
    }
  );
  return found ? out : null;
};

// The attribute `name` of every tag marked `mark`="key"; a marked tag without the attribute is a
// mistake of the page, and stops the build as well.
const attributes = (dictionary, mark, name) => (html) => {
  let found = false;
  const value = new RegExp(`(\\s${name}=")[^"]*(")`);
  const out = html.replace(new RegExp(`<[a-z][a-z0-9]*\\b(?=${INSIDE}*?\\s${mark}="([^"]+)")${INSIDE}*?>`, 'g'), (tag, key) => {
    if (!value.test(tag)) throw new Error(`public/index.html: a tag marked ${mark}="${key}" has no ${name}`);
    found = true;
    return tag.replace(value, (_, open, close) => `${open}${attr(word(dictionary, key))}${close}`);
  });
  return found ? out : null;
};

/** The body in the words of `dictionary`, as rules of the tool: [what, (html) → the new html]. */
export function bodyRules(dictionary) {
  return [
    ['the words of the body (data-i18n)', elements(dictionary)],
    ['the labels (data-i18n-label)', attributes(dictionary, 'data-i18n-label', 'aria-label')],
    ['the placeholders (data-i18n-placeholder)', attributes(dictionary, 'data-i18n-placeholder', 'placeholder')],
    ['the links of the language (data-i18n-href)', attributes(dictionary, 'data-i18n-href', 'href')]
  ];
}

// The note under the description that a machine translated the page (#machine-note): hidden on
// / and /en/, shown on /uz/ — the page says so before a reader trusts a word of it, as
// s.morgunov.tech/uz/privacy does. public/i18n.js does the same after load.
const showMachineNote = (html) => {
  const out = html.replace(/(<p\b[^>]*\sid="machine-note"[^>]*?)\shidden(?=[\s>])/, '$1');
  return out === html ? null : out;
};

const en = dictionary('en');
const uz = dictionary('uz');

// One entry per language besides Russian; the key is the language and the folder of its page.
export const pages = {
  en: {
    site: 'https://good-pass.morgunov.tech',
    locale: 'en_US',
    title: word(en, 'meta_title'),
    description: 'Explains password strength: entropy, crack time, a k-anonymous breach check, a generator and a memory trainer.',
    image: 'og-image-en.png',
    imageAlt: 'Good Pass — password strength check',
    changeLanguage: word(en, 'chrome_change_language'),
    rules: bodyRules(en)
  },
  // The Uzbek card is the family template's goodpass-uz: its line1 is meta_title after the dash, so imageAlt names what it shows.
  uz: {
    site: 'https://good-pass.morgunov.tech',
    locale: 'uz_UZ',
    title: word(uz, 'meta_title'),
    description: word(uz, 'page_desc'),
    image: 'og-image-uz.png',
    imageAlt: word(uz, 'meta_title'),
    changeLanguage: word(uz, 'chrome_change_language'),
    rules: [...bodyRules(uz), ['the machine-translation note, shown', showMachineNote]]
  }
};
