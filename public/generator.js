import { WORDLISTS, MNEMONIC_ACTIONS } from './wordlists.js';
import { getLang, getLocale, t } from './i18n.js';
import {
  DEFAULTS, LIMITS, charKind, generatePassphrase, generateRandom, parseWordList,
  passphraseEntropy, pick, randomEntropy, redoOnLanguageChange
} from './lib/generate.js';
import { BEYOND_SECONDS, estimateBruteForceSeconds, formatDuration } from './lib/passwordAnalyzer.js';

// The generator tab: the controls, the result and its exact entropy. The
// logic is public/lib/generate.js; a generated password also goes into the
// analyzer's field, so the analysis below the tabs reads it like a typed one.

let currentMode = 'random';
const settings = {
  random: { ...DEFAULTS.random },
  passphrase: { ...DEFAULTS.passphrase }
};

// The large word lists of public/words/, one per language, fetched once.
const largeLists = new Map();

const pendingLists = new Map();

/**
 * The large passphrase list of a language: public/words/<lang>.txt, or the
 * Russian one for a language with neither a list nor themes of its own. Null
 * while it cannot be had (offline before the first visit): the generator then
 * uses the themes together.
 */
export function loadWords(lang = getLang()) {
  if (largeLists.has(lang)) return Promise.resolve(largeLists.get(lang));
  // One fetch per language however many callers ask at once.
  if (!pendingLists.has(lang)) {
    pendingLists.set(lang, fetchWords(lang).finally(() => pendingLists.delete(lang)));
  }
  return pendingLists.get(lang);
}

// Every page language (ru, en, uz) has a large list in public/words/ and themes
// of its own. Without its list a language with themes takes them together, never
// the Russian list: a passphrase in the page's own language.
async function fetchWords(lang) {
  for (const code of WORDLISTS[lang] ? [lang] : [lang, 'ru']) {
    try {
      const res = await fetch(`/words/${code}.txt`);
      if (!res.ok) continue;
      const list = parseWordList(await res.text());
      if (list.length) {
        largeLists.set(code, list);
        largeLists.set(lang, list); // A language without its own list uses Russian.
        return list;
      }
    } catch {
      // Try the next language, then fall back to the themes.
    }
  }
  return null;
}

/** The large list if it is already loaded (for the advice examples), else null. */
export function loadedWords(lang = getLang()) {
  return largeLists.get(lang) ?? null;
}

function themeLists(lang) {
  return WORDLISTS[lang] ?? WORDLISTS.ru;
}

async function currentList() {
  const theme = settings.passphrase.theme;
  if (theme !== 'default') return themeLists(getLang())[theme] ?? (await loadWords());
  // Without the large list, every theme together (400 different words in each language).
  return (await loadWords()) ?? [...new Set(Object.values(themeLists(getLang())).flat())];
}

export function initGenerator() {
  const panel = document.getElementById('panel-generator');
  if (!panel) return;

  // Tab switching.
  document.querySelectorAll('[data-gen-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      currentMode = btn.dataset.genTab;
      document.querySelectorAll('[data-gen-tab]').forEach((b) => b.classList.toggle('active', b === btn));
      document.getElementById('gen-random').hidden = currentMode !== 'random';
      document.getElementById('gen-passphrase').hidden = currentMode !== 'passphrase';
      void regenerate();
    });
  });

  bindRange('gen-length', 'gen-length-value', LIMITS.length, (v) => { settings.random.length = v; });
  bindRange('gen-words', 'gen-words-value', LIMITS.words, (v) => { settings.passphrase.words = v; });

  const toggles = {
    'gen-upper': ['random', 'upper'],
    'gen-lower': ['random', 'lower'],
    'gen-digits': ['random', 'digits'],
    'gen-symbols': ['random', 'symbols'],
    'gen-lookalikes': ['random', 'noLookalikes'],
    'gen-capitalize': ['passphrase', 'capitalize'],
    'gen-numbers': ['passphrase', 'numbers']
  };
  for (const [id, [mode, key]] of Object.entries(toggles)) {
    const el = document.getElementById(id);
    if (!el) continue;
    el.checked = settings[mode][key];
    el.addEventListener('change', () => {
      settings[mode][key] = el.checked;
      void regenerate();
    });
  }

  for (const [id, key] of [['gen-separator', 'separator'], ['gen-theme', 'theme']]) {
    const el = document.getElementById(id);
    if (!el) continue;
    el.value = settings.passphrase[key];
    el.addEventListener('change', () => {
      settings.passphrase[key] = el.value;
      void regenerate();
    });
  }

  document.getElementById('btn-generate')?.addEventListener('click', () => void regenerate());
  document.getElementById('btn-regenerate')?.addEventListener('click', () => void regenerate());
  document.getElementById('btn-batch')?.addEventListener('click', () => void generateBatch());

  const copy = document.getElementById('gen-copy');
  copy?.addEventListener('click', () => {
    const text = document.getElementById('gen-result')?.dataset.password;
    if (text) void copyWithFeedback(copy, text);
  });

  // Words and texts of the result follow the language, and so does a result still
  // on its way (the first passphrase waits for its list to arrive).
  document.addEventListener('langchange', () => {
    const shown = Boolean(document.getElementById('gen-result')?.dataset.password);
    if (redoOnLanguageChange(shown, generation, shownGeneration)) void regenerate();
  });
}

function bindRange(sliderId, valueId, limits, set) {
  const slider = document.getElementById(sliderId);
  const value = document.getElementById(valueId);
  if (!slider) return;
  slider.min = String(limits.min);
  slider.max = String(limits.max);
  slider.addEventListener('input', () => {
    set(Number(slider.value));
    if (value) value.textContent = slider.value;
    void regenerate();
  });
}

/** One password with the current settings, and the exact entropy of the settings. */
export async function generate() {
  if (currentMode === 'random') {
    return { password: generateRandom(settings.random), bits: randomEntropy(settings.random), words: null };
  }
  const list = await currentList();
  const { text, words } = generatePassphrase(settings.passphrase, list, undefined, getLocale());
  return { password: text, bits: passphraseEntropy(settings.passphrase, list.length), words, listSize: list.length };
}

let generation = 0;
// The ticket of the result on screen; a newer ticket is a result on its way.
let shownGeneration = 0;
// A batch started before the settings changed (or before another batch) is dropped.
let batchTicket = 0;

async function regenerate() {
  const ticket = ++generation;
  batchTicket++;
  const result = await generate();
  if (ticket !== generation) return; // A newer one is on its way.
  shownGeneration = ticket;
  showResult(result);
  if (result.words) showMnemonic(result.words);
  else hideMnemonic();
  setPasswordAndAnalyze(result.password);
}

function showResult({ password, bits, listSize }) {
  const out = document.getElementById('gen-result');
  if (out) {
    out.dataset.password = password;
    out.replaceChildren(...colouredChars(password));
  }
  document.getElementById('gen-output')?.removeAttribute('hidden');

  const info = document.getElementById('gen-entropy');
  if (info) {
    const locale = getLocale();
    const seconds = estimateBruteForceSeconds(bits);
    const shownBits = Math.floor(bits).toLocaleString(locale);
    // formatDuration words a time to stand alone («Instantly»); here it ends a sentence.
    const time = formatDuration(seconds, getLang());
    let text = Number.isFinite(seconds) && seconds <= BEYOND_SECONDS
      ? t('gen_entropy', { bits: shownBits, time: time.charAt(0).toLocaleLowerCase(locale) + time.slice(1) })
      : t('gen_entropy_beyond', { bits: shownBits });
    if (listSize) {
      text += ' ' + t('gen_list_info', {
        count: listSize.toLocaleString(locale),
        bits: Math.log2(listSize).toLocaleString(locale, { maximumFractionDigits: 1 })
      });
    }
    info.textContent = text;
  }
}

// Digits and symbols in their own colour, so a 0 is never read as an O.
function colouredChars(password) {
  const spans = [];
  let run = null;
  for (const c of password) {
    const kind = charKind(c);
    if (!run || run.dataset.kind !== kind) {
      run = document.createElement('span');
      run.className = `gen-ch gen-ch--${kind}`;
      run.dataset.kind = kind;
      spans.push(run);
    }
    run.textContent += c;
  }
  return spans;
}

function showMnemonic(words) {
  const container = document.getElementById('mnemonic-tip');
  if (!container) return;
  const actions = MNEMONIC_ACTIONS[getLang()] ?? MNEMONIC_ACTIONS.ru;
  const parts = words.map((w, i) => (i === 0 ? w : `${pick(actions)} ${w}`));
  container.textContent = `${t('mnemonic_prefix')} ${parts.join(', ')}.`;
  container.hidden = false;
}

function hideMnemonic() {
  const container = document.getElementById('mnemonic-tip');
  if (container) container.hidden = true;
}

async function copyWithFeedback(button, text) {
  try {
    await navigator.clipboard.writeText(text);
    button.textContent = t('btn_copied');
    setTimeout(() => { button.textContent = t('btn_copy'); }, 1200);
  } catch {
    // The browser refused the clipboard; the password stays on screen to select.
  }
}

async function generateBatch() {
  const container = document.getElementById('batch-results');
  if (!container) return;
  const ticket = ++batchTicket;

  const items = [];
  for (let i = 0; i < 5; i++) {
    const { password } = await generate();
    const li = document.createElement('li');
    li.className = 'batch-item';

    const span = document.createElement('span');
    span.className = 'batch-password';
    span.append(...colouredChars(password));

    const btn = document.createElement('button');
    btn.className = 'v4-btn v4-btn--sm btn-action batch-copy';
    btn.textContent = t('btn_copy');
    btn.addEventListener('click', () => void copyWithFeedback(btn, password));

    const useBtn = document.createElement('button');
    useBtn.className = 'v4-btn v4-btn--sm btn-action batch-use';
    useBtn.textContent = t('btn_analyze');
    useBtn.addEventListener('click', () => setPasswordAndAnalyze(password));

    li.append(span, btn, useBtn);
    items.push(li);
  }
  if (ticket !== batchTicket) return;
  container.replaceChildren(...items);
  container.hidden = false;
}

function setPasswordAndAnalyze(password) {
  const input = document.getElementById('password-input');
  if (!input) return;
  input.value = password;
  input.type = 'text';

  const toggle = document.getElementById('toggle-visibility');
  if (toggle) {
    toggle.setAttribute('aria-pressed', 'true');
    toggle.textContent = t('btn_hide');
    toggle.setAttribute('aria-label', t('aria_hide_password'));
  }

  input.dispatchEvent(new Event('input'));
}
