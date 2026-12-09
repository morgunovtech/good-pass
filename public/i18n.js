export const LANGS = ['ru', 'en'];
let currentLang = 'ru';
let strings = {};

/**
 * The interface language is the language of the address, the rule of every
 * morgunov.tech page: /en/ and everything under it is English, anything else
 * Russian. This script asks nothing else. Which of the two a reader who opened
 * «/» lands on is decided before it runs, by the family's lang-init.js in the
 * <head>: the language picked in the menu (the «lang-preference» key), else
 * the browser's; a link to /en/ opens in English for everyone.
 */
export function languageOfAddress(path) {
  return typeof path === 'string' && /^\/en(\/|$)/.test(path) ? 'en' : 'ru';
}

/**
 * The address after a switch to `lang`: / and /en/ follow the language, so a
 * copied link opens with the preview in the language on screen. Any other
 * path is not one of the two pages (null): there the menu's link is followed.
 */
export function pathForLang(path, lang) {
  if (typeof path !== 'string' || !/^\/(en\/?)?$/.test(path)) return null;
  const next = lang === 'en' ? '/en/' : '/';
  return next === path ? null : next;
}

/** / and /en/ switch in place; on any other address (404) a language is a link to its page. */
export function switchesInPlace(path) {
  return typeof path === 'string' && /^\/(en\/?)?$/.test(path);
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

  currentLang = languageOfAddress(location.pathname);

  await loadLocale(currentLang);
  applyAll();

  // The language menu is the family chrome's (chrome.js opens and closes it).
  // Its items are links to / and /en/. On those two pages the switch happens in
  // place instead of loading again (what was typed stays), and the address
  // follows; anywhere else the link is followed. The choice is remembered by
  // chrome.js, which hears the same click at the document («lang-preference»):
  // the event is not stopped here, and this file keeps no key of its own.
  document.querySelectorAll('#lang-menu [data-lang]').forEach((item) => {
    item.addEventListener('click', async (event) => {
      if (!switchesInPlace(location.pathname)) return;
      event.preventDefault();
      const lang = item.dataset.lang;
      if (!LANGS.includes(lang) || lang === currentLang) return;
      currentLang = lang;
      const next = pathForLang(location.pathname, currentLang);
      if (next) history.replaceState(null, '', next + location.search + location.hash);
      await loadLocale(currentLang);
      applyAll();
      // Modules that render text themselves (analysis, history) redraw.
      document.dispatchEvent(new CustomEvent('langchange', { detail: { lang: currentLang } }));
    });
  });
}

async function loadLocale(lang) {
  try {
    const res = await fetch(`/locales/${lang}.json`);
    strings = await res.json();
  } catch {
    strings = {};
  }
}

export function t(key, params) {
  let str = strings[key] ?? key;
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      str = str.replace(`{${k}}`, v);
    }
  }
  return str;
}

function applyAll() {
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

  // The language button shows the current code, as on s.morgunov.tech; the menu
  // names the languages in their own words and marks the current one.
  const code = currentLang.toUpperCase();
  const codeEl = document.getElementById('lang-code');
  if (codeEl) codeEl.textContent = code;
  document.getElementById('lang-toggle')?.setAttribute('aria-label', `${code} — ${t('chrome_change_language')}`);
  document.querySelectorAll('#lang-menu [data-lang]').forEach((item) => {
    item.setAttribute('aria-checked', String(item.dataset.lang === currentLang));
  });

  document.documentElement.lang = currentLang;
}

export function getLang() {
  return currentLang;
}

/** The interface language as a locale for numbers and times. */
export function getLocale() {
  return currentLang === 'en' ? 'en-US' : 'ru-RU';
}
