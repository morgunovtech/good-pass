// The English page of this service, /en/: its address, its link-preview card and its words — what
// scripts/locale-pages.mjs (the family's tool, a copy of
// https://s.morgunov.tech/kit/v1/locale-pages.mjs) builds public/en/index.html from.
// public/index.html is the Russian page, written by hand; the English one is a whole page in its
// language, built from it before deploy and committed:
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
import { readFileSync } from 'node:fs';

const strings = JSON.parse(readFileSync(new URL('../public/locales/en.json', import.meta.url), 'utf8'));

const text = (value) => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const attr = (value) => text(value).replace(/"/g, '&quot;');

// The inside of a tag, attribute by attribute: a «>» in a quoted value does not end it.
const INSIDE = `(?:[^>"']|"[^"]*"|'[^']*')`;

// A word of the dictionary; a key the page marks and the dictionary lacks stops the build.
function word(dictionary, key) {
  if (typeof dictionary[key] !== 'string') throw new Error(`public/locales/en.json has no «${key}», which public/index.html marks`);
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

// One entry per language besides Russian; the key is the language and the folder of its page.
export const pages = {
  en: {
    site: 'https://good-pass.morgunov.tech',
    locale: 'en_US',
    title: word(strings, 'meta_title'),
    description: 'Explains password strength: entropy, crack time, a k-anonymous breach check, a generator and a memory trainer.',
    image: 'og-image-en.png',
    imageAlt: 'Good Pass — password strength check',
    changeLanguage: word(strings, 'chrome_change_language'),
    rules: bodyRules(strings)
  }
};
