export const LANGS = ['ru', 'en', 'uz'];
let currentLang = 'ru';
// The dictionary of the current language, public/locales/<lang>.json; empty until it has come.
let strings = {};
// The words the page was served with, by key: what t() answers for a key the dictionary lacks —
// above all while there is no dictionary at all (the request failed). The markup is a whole page
// in its language, so a reader keeps reading it; a key is never shown where a word stood.
let written = {};

/**
 * The interface language is the language of the address, the rule of every
 * morgunov.tech page: /en/ and everything under it is English, /uz/ and
 * everything under it Uzbek (Latin), anything else Russian. This script asks
 * nothing else. Which of the three a reader who opened «/» lands on is decided
 * before it runs, by the family's lang-init.js in the <head>: a reader who came
 * from a page of this site stays, anyone else gets the browser's language; a
 * link to /en/ or /uz/ opens in its language for everyone. No language is stored.
 */
export function languageOfAddress(path) {
  const match = typeof path === 'string' && /^\/(en|uz)(\/|$)/.exec(path);
  return match ? match[1] : 'ru';
}

// The three pages: «/», «/en/», «/uz/».
const PAGE = /^\/((en|uz)\/?)?$/;

/**
 * The address after a switch to `lang`: /, /en/ and /uz/ follow the language,
 * so a copied link opens with the preview in the language on screen. Any other
 * path is not one of the three pages (null): there the menu's link is followed.
 */
export function pathForLang(path, lang) {
  if (typeof path !== 'string' || !PAGE.test(path)) return null;
  const next = lang === 'en' || lang === 'uz' ? `/${lang}/` : '/';
  return next === path ? null : next;
}

/**
 * 1.7.0 stored the language picked in the menu under «lang-preference» for a
 * day. Nothing writes the key now, and lang-init.js still reads it (for the
 * site that does remember), so what is left of it is removed at start: a
 * reader would be held on a language the menu can no longer change.
 */
export function forgetStoredLanguage(scope = globalThis) {
  try {
    scope.localStorage.removeItem('lang-preference');
  } catch {
    // No storage, or one that refuses: there is nothing to remove.
  }
}

/** /, /en/ and /uz/ switch in place; on any other address (404) a language is a link to its page. */
/**
 * A link whose target depends on the language — the family's «say thanks or report a bug» page
 * is /thanks in Russian and /en/thanks in English: `data-i18n-href` names the key of its address.
 */
export function applyHrefs(root, translate) {
  root.querySelectorAll('[data-i18n-href]').forEach((el) => {
    el.setAttribute('href', translate(el.dataset.i18nHref));
  });
}

export function switchesInPlace(path) {
  return typeof path === 'string' && PAGE.test(path);
}

/**
 * The footer's year follows the visitor's clock, so 1 January needs no
 * release. The year written in the HTML is what a browser without scripts
 * shows, and the floor: a clock set to the past never turns it back.
 */
export function footerYear(text, year) {
  if (!Number.isInteger(year)) return text;
  return text.replace(/\b20\d\d\b/, (written) => String(Math.max(Number(written), year)));
}

// The line is the family footer's first span: "morgunov.tech / good pass · 2026 · " and the build mark.
function setFooterYear() {
  const node = document.querySelector('.v4-foot > span')?.firstChild;
  if (node?.nodeType === Node.TEXT_NODE) node.nodeValue = footerYear(node.nodeValue, new Date().getFullYear());
}

export async function initI18n() {
  // Before the locale is fetched: the year does not wait for the network.
  setFooterYear();
  forgetStoredLanguage();

  currentLang = languageOfAddress(location.pathname);
  written = wordsOfPage();

  const loaded = await loadLocale(currentLang);
  if (loaded) strings = loaded;
  else retryLater(currentLang);
  applyAll();

  // The language menu is the family chrome's (chrome.js opens and closes it).
  // Its items are links to /, /en/ and /uz/. On those three pages the switch happens in
  // place instead of loading again (what was typed stays), and the address
  // follows; anywhere else the link is followed, and the referrer it carries
  // is what keeps the reader on «/» (lang-init.js). The choice is stored
  // nowhere: the address is all that keeps it.
  document.querySelectorAll('#lang-menu [data-lang]').forEach((item) => {
    item.addEventListener('click', async (event) => {
      if (!switchesInPlace(location.pathname)) return;
      if (item === following) {
        following = null;
        return; // The click below: the browser follows the link.
      }
      event.preventDefault();
      const lang = item.dataset.lang;
      if (!LANGS.includes(lang) || lang === currentLang) return;
      const ticket = ++switching;
      const loaded = await loadLocale(lang);
      if (ticket !== switching) return; // Another language was picked meanwhile.
      if (!loaded) {
        // No dictionary, no switch in place: the page of that language is a file with its words
        // in it, and the menu's item is a link to it. The reader's click is given back to the
        // link — the browser follows it as it does on any other address.
        following = item;
        item.click();
        return;
      }
      strings = loaded;
      currentLang = lang;
      const next = pathForLang(location.pathname, currentLang);
      if (next) history.replaceState(null, '', next + location.search + location.hash);
      applyAll();
      // Modules that render text themselves (analysis, history) redraw.
      document.dispatchEvent(new CustomEvent('langchange', { detail: { lang: currentLang } }));
    });
  });
}

// The newest switch of the language menu: a dictionary that arrives after a later pick is dropped.
let switching = 0;
// The menu item whose dictionary did not come: its next click is left to the browser.
let following = null;

/** The dictionary of a language, or null when it could not be had (no network, an error page). */
async function loadLocale(lang) {
  try {
    const res = await fetch(`/locales/${lang}.json`);
    if (!res.ok) return null;
    const loaded = await res.json();
    return loaded && typeof loaded === 'object' ? loaded : null;
  } catch {
    return null;
  }
}

// The first dictionary did not come: the page stays as it was served, and the request is made
// again a few times, further and further apart. Once it answers, the words the scripts write
// (the analysis, the tags) are drawn again, as after a language switch.
const RETRY_AFTER_MS = [2000, 6000, 15000];

function retryLater(lang, attempt = 0) {
  if (attempt >= RETRY_AFTER_MS.length) return;
  const timer = setTimeout(async () => {
    if (lang !== currentLang || Object.keys(strings).length) return;
    const loaded = await loadLocale(lang);
    if (lang !== currentLang || Object.keys(strings).length) return;
    if (!loaded) {
      retryLater(lang, attempt + 1);
      return;
    }
    strings = loaded;
    applyAll();
    document.dispatchEvent(new CustomEvent('langchange', { detail: { lang: currentLang } }));
  }, RETRY_AFTER_MS[attempt]);
  timer?.unref?.(); // Under node:test a pending retry must not keep the run alive.
}

/** The words in the markup, by key: the text of [data-i18n], the placeholders and the labels. */
function wordsOfPage() {
  const words = {};
  const keep = (key, value) => {
    if (key && typeof value === 'string' && value && !(key in words)) words[key] = value;
  };
  document.querySelectorAll('[data-i18n]').forEach((el) => keep(el.dataset.i18n, el.textContent));
  document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => keep(el.dataset.i18nPlaceholder, el.placeholder));
  document.querySelectorAll('[data-i18n-label]').forEach((el) => keep(el.dataset.i18nLabel, el.getAttribute('aria-label')));
  return words;
}

export function t(key, params) {
  let str = strings[key] ?? written[key] ?? key;
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      str = str.replace(`{${k}}`, v);
    }
  }
  return str;
}

/** Whether the page has a word for the key: from the dictionary, or from its own markup. */
export function known(key) {
  return key in strings || key in written;
}

function applyAll() {
  // Without a dictionary the markup keeps the words it came with: nothing is written over them.
  if (Object.keys(strings).length) {
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.dataset.i18n;
      el.textContent = t(key);
    });
    document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
      el.placeholder = t(el.dataset.i18nPlaceholder);
    });
    document.querySelectorAll('[data-i18n-label]').forEach((el) => {
      el.setAttribute('aria-label', t(el.dataset.i18nLabel));
    });
    applyHrefs(document, t);
  }

  // The language button shows the current code, as on s.morgunov.tech; the menu
  // names the languages in their own words and marks the current one.
  const code = currentLang.toUpperCase();
  const codeEl = document.getElementById('lang-code');
  if (codeEl) codeEl.textContent = code;
  if (strings.chrome_change_language) {
    document.getElementById('lang-toggle')?.setAttribute('aria-label', `${code} — ${t('chrome_change_language')}`);
  }
  document.querySelectorAll('#lang-menu [data-lang]').forEach((item) => {
    item.setAttribute('aria-checked', String(item.dataset.lang === currentLang));
  });

  // The Uzbek words are Tilmoch's machine translation, and the page says so
  // under its lead; the line is there in every language, shown in Uzbek only.
  const note = document.getElementById('machine-note');
  if (note) note.hidden = currentLang !== 'uz';

  document.documentElement.lang = currentLang;
}

export function getLang() {
  return currentLang;
}

/** The interface language as a locale for numbers and times. */
export function getLocale() {
  return { en: 'en-US', uz: 'uz-UZ' }[currentLang] ?? 'ru-RU';
}
