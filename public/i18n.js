const STORAGE_KEY = 'good-pass-lang';
export const LANGS = ['ru', 'en'];
let currentLang = 'ru';
let strings = {};

/**
 * The interface language: /en/ is English whatever was saved (it is the page
 * with English link-preview tags); elsewhere the visitor's saved choice, then
 * the browser language (English if it is English), then Russian.
 */
export function pickLang(stored, browserLang, path) {
  if (isEnglishPath(path)) return 'en';
  if (LANGS.includes(stored)) return stored;
  if (typeof browserLang === 'string' && browserLang.toLowerCase().startsWith('en')) return 'en';
  return 'ru';
}

function isEnglishPath(path) {
  return typeof path === 'string' && /^\/en\/?$/.test(path);
}

/**
 * The address after a switch to `lang`: / and /en/ follow the language, so a
 * copied link opens with the preview in the language on screen. Any other
 * path stays as it is (null).
 */
export function pathForLang(path, lang) {
  if (typeof path !== 'string' || !/^\/(en\/?)?$/.test(path)) return null;
  const next = lang === 'en' ? '/en/' : '/';
  return next === path ? null : next;
}

// Storage can be off (private mode, blocked site data): the choice then lasts
// for the visit only.
function storedLang() {
  try { return localStorage.getItem(STORAGE_KEY); } catch { return null; }
}

function saveLang(lang) {
  try { localStorage.setItem(STORAGE_KEY, lang); } catch { /* noop */ }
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

  // Opening /en/ is not a choice: the saved language stays for the next visit to /.
  currentLang = pickLang(storedLang(), navigator.language, location.pathname);

  await loadLocale(currentLang);
  applyAll();

  // The language menu is the family chrome's (chrome.js opens and closes it).
  // Its items are links to / and /en/, but the page switches in place instead
  // of loading again, and the address follows.
  document.querySelectorAll('#lang-menu [data-lang]').forEach((item) => {
    item.addEventListener('click', async (event) => {
      event.preventDefault();
      const lang = item.dataset.lang;
      if (!LANGS.includes(lang) || lang === currentLang) return;
      currentLang = lang;
      saveLang(currentLang);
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
