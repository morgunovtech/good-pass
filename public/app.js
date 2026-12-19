import { initGenerator, loadWords, loadedWords } from './generator.js';
import { analyzePassword, inlineLevel } from './lib/passwordAnalyzer.js';
import { breachRecommendation, generateRecommendations, MAX_RECOMMENDATIONS, nistVerdict } from './lib/recommendations.js';
import { initHistory, addToHistory, toggleHistory } from './history.js';
import { initShortcuts } from './shortcuts.js';
import { initTrainer } from './trainer.js';
import { initExport } from './export.js';
import { initI18n, getLang, getLocale, known, t } from './i18n.js';
import { initGuide } from './guide.js';
import { hashOfTab, tabOfHash } from './lib/tabs.js';

// DOM refs.
const input = document.getElementById('password-input');
const strengthLabel = document.getElementById('strength-label');
const toggleButton = document.getElementById('toggle-visibility');
const meterFill = document.querySelector('.meter-fill');
const scoreEl = document.getElementById('score');
const timeEl = document.getElementById('time');
const entropyEl = document.getElementById('entropy');
const strengthsList = document.getElementById('strengths');
const weaknessesList = document.getElementById('weaknesses');
const analysisSection = document.querySelector('.analysis');
const copyButton = document.getElementById('copy-password');
const inlineBar = document.getElementById('inline-bar');
const breachAsk = document.getElementById('breach-ask');
const breachAskLabel = document.getElementById('breach-ask-label');
const breachButton = document.getElementById('breach-check');
const breachBadge = document.getElementById('breach-badge');
const nistBadge = document.getElementById('nist-badge');
const recsContainer = document.getElementById('recommendations');
const recsList = document.getElementById('recommendations-list');

// The analysis waits for a pause in the typing; the timer is set while one is waiting.
let debounceTimer;
// Bumped on every change of the field: an answer about what stood there before is dropped.
let fieldTicket = 0;
// The password the page shows the analysis of, with that analysis: { password, result }.
let analysed = null;
// The breach check of the password in the field. Nothing is asked until the visitor presses the
// button: 'ask' (the button), then 'checking', then 'found' (with the count), 'safe' or
// 'unavailable' (the button again). Any change of the field brings 'ask' back.
let breach = { state: 'ask', count: null };

// The meter level of each score code the analysis returns (the code is the same in
// every language, the label is not).
const SCORE_LEVEL = { very_weak: 1, weak: 1, medium: 2, strong: 3, excellent: 4 };

// --- Init all modules ---
// Strings first: every module below renders through t().
await initI18n();
initGenerator();
initHistory();
initShortcuts();
initTrainer();
initExport();
// The large word list for the advice examples; until it arrives the examples
// use the dictionary's few words.
void loadWords();

// The visitor switched the language: redraw what the page wrote itself and
// analyse again, so the analysis comes out in the new language.
document.addEventListener('langchange', () => {
  updateToggle(input.type !== 'password');
  void loadWords(); // The advice examples take words of the new language.
  const password = input.value;
  if (!password) {
    resetResults();
    return;
  }
  // The same password in another language: the breach answer it has, if any, stays and is only
  // worded again — a language switch asks the server nothing.
  analyseField();
});

// The form is never sent: pressing Enter in the field would otherwise load the
// page again with the form's fields in the address. (The field has no name
// either, so even a page without this script puts nothing in the address.)
// Enter says the password is typed: the history takes it.
input.form?.addEventListener('submit', (event) => {
  event.preventDefault();
  remember();
});

// So does leaving the field — but not for «Show», which hands the focus straight back.
input.addEventListener('blur', (event) => {
  if (event.relatedTarget && event.relatedTarget === toggleButton) return;
  remember();
});

// --- Main tabs ---
// The analyzer, the generator and the guide. The analysis under the first two belongs to them; the
// guide has the page to itself. #guide and #guide-<step> in the address open the guide, so a link
// to a step can be shared (the anchors of the guide's map, the FAQ and the analysis use it too).
function showTab(tab) {
  document.querySelectorAll('[data-main-tab]').forEach((b) => {
    b.classList.toggle('active', b.dataset.mainTab === tab);
    b.setAttribute('aria-pressed', String(b.dataset.mainTab === tab));
  });
  document.getElementById('panel-analyzer').hidden = tab !== 'analyzer';
  document.getElementById('panel-generator').hidden = tab !== 'generator';
  document.getElementById('panel-guide').hidden = tab !== 'guide';
  if (analysisSection) analysisSection.hidden = tab === 'guide';
  document.dispatchEvent(new CustomEvent('goodpass:tab', { detail: { tab } }));
}

// A tab chosen on the page (its button, or a button of the guide): the address follows, so a
// reload or a shared link opens what is on screen (public/lib/tabs.js says which fragment).
function openTab(tab) {
  showTab(tab);
  const hash = hashOfTab(tab, location.hash);
  if (hash !== null) history.replaceState(null, '', location.pathname + location.search + hash);
}

document.querySelectorAll('[data-main-tab]').forEach((btn) => {
  btn.addEventListener('click', () => openTab(btn.dataset.mainTab));
});

// The address chosen outside the page (a link, Back and Forward): #generator opens the generator,
// an anchor of the guide the guide; going back past them to a plain address returns to the
// analyzer. Another anchor (the skip link's #main) leaves the tab as it is.
function followHash() {
  const hash = location.hash;
  const tab = tabOfHash(hash);
  if (tab === null) return;
  if (document.getElementById(`panel-${tab}`).hidden) showTab(tab);
  if (tab === 'guide' && hash !== '#guide') document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' });
}
window.addEventListener('hashchange', followHash);

initGuide({ showTab: openTab });
followHash();

// --- History sidebar toggle (outer button) ---
document.getElementById('btn-toggle-history-outer')?.addEventListener('click', toggleHistory);

// --- Toggle password visibility ---
toggleButton?.addEventListener('click', () => {
  const isHidden = input.type === 'password';
  input.type = isHidden ? 'text' : 'password';
  updateToggle(isHidden);
  input.focus();
});

function updateToggle(visible) {
  if (!toggleButton) return;
  toggleButton.setAttribute('aria-pressed', String(visible));
  toggleButton.textContent = visible ? t('btn_hide') : t('btn_show');
  toggleButton.setAttribute('aria-label', visible ? t('aria_hide_password') : t('aria_show_password'));
}

// --- Copy ---
copyButton?.addEventListener('click', async () => {
  const password = input.value;
  if (!password) return;
  try {
    await navigator.clipboard.writeText(password);
    const orig = copyButton.textContent;
    copyButton.textContent = t('btn_copied');
    setTimeout(() => { copyButton.textContent = orig; }, 1500);
  } catch { /* noop */ }
});

// --- Generate from analyzer panel ---
document.getElementById('generate-password')?.addEventListener('click', () => {
  // Delegate to generator panel's generate button.
  document.getElementById('btn-generate')?.click();
});

// --- Input handler ---
input.addEventListener('input', (event) => {
  const password = input.value;
  // Typed by the visitor, or put into the field by the page itself (the generator, an advice,
  // the history): the page's own events are not trusted ones.
  const placed = !event.isTrusted;
  strengthLabel.textContent = password ? t('status_analyzing') : t('status_empty');

  if (copyButton) copyButton.hidden = !password;

  fieldTicket++;
  clearTimeout(debounceTimer);
  debounceTimer = undefined;

  if (!password) {
    resetResults();
    return;
  }

  // Another password: what was said about the previous one — its analysis, its breach answer,
  // its NIST tag — is not about this one. The breach slot is the button again.
  analysed = null;
  breach = { state: 'ask', count: null };
  drawBreach();
  drawNist();

  if (analysisSection) analysisSection.classList.add('visible');
  showSkeleton();
  updateInlineBar(password);

  debounceTimer = setTimeout(() => {
    analyseField();
    // A password the page put there is whole, not the beginning of one: the history takes it.
    if (placed) remember();
  }, 250);
});

// The password is analysed here, in the browser, and the analysis sends nothing: not while the
// visitor types, not for a password the generator put into the field, not after a language
// switch. The one request about a password is the breach check, and only its button makes it.
function analyseField() {
  clearTimeout(debounceTimer);
  debounceTimer = undefined;
  const password = input.value;
  if (!password) return null;
  const ticket = fieldTicket;
  try {
    const lang = getLang();
    const result = analyzePassword(password, lang);
    analysed = { password, result };
    // The guide's Grover exercise offers the entropy of the password: the number goes, never the password.
    document.dispatchEvent(new CustomEvent('goodpass:analysis', { detail: { entropyBits: result.entropyBits } }));
    renderResult(password, result);
    renderRecommendations(adviceFor(password, result));
    drawBreach();
    drawNist();

    // Until the large word list is here the examples use the themed words;
    // once it arrives they are redone.
    if (!loadedWords(lang)) {
      void loadWords(lang).then((list) => {
        if (list && ticket === fieldTicket) renderRecommendations(adviceFor(password, result));
      });
    }
    return analysed;
  } catch {
    strengthLabel.textContent = t('status_error');
    hideSkeleton();
    return null;
  }
}

// The history takes a typed password when the visitor is done with it: Enter, leaving the field,
// or the breach button — never on a pause in the typing, which filled the ten lines with the
// growing beginnings of one password. A password the page itself put into the field (the
// generator, an advice, the history) is whole and gets there at once.
function remember() {
  const done = debounceTimer === undefined ? analysed : analyseField();
  if (!done) return;
  addToHistory({ password: done.password, score: done.result.score, entropyBits: done.result.entropyBits });
}

// The advice for this analysis, with «change it everywhere» first when the
// breach check found the password.
function adviceFor(password, analysis) {
  const lang = getLang();
  const words = loadedWords(lang);
  const advice = generateRecommendations(password, analysis, lang, { words });
  if (breach.count > 0) advice.unshift(breachRecommendation(analysis, breach.count, lang, { words }));
  return advice.slice(0, MAX_RECOMMENDATIONS);
}

function renderResult(password, result) {
  hideSkeleton();
  meterFill.dataset.strength = String(SCORE_LEVEL[result.score] ?? 0);

  strengthLabel.textContent = password ? t('status_password', { score: result.scoreLabel }) : t('status_empty');
  scoreEl.textContent = result.scoreLabel ?? '\u2014';
  timeEl.textContent = result.estimatedTime ?? '\u2014';
  updateTimeTooltip(result.estimatedSeconds);
  entropyEl.textContent = result.entropyBits ? t('bits', { bits: result.entropyBits }) : '\u2014';

  renderList(strengthsList, result.strengths, t('list_strengths_empty'));
  renderList(weaknessesList, result.weaknesses, t('list_weaknesses_empty'));
}

function renderRecommendations(recs) {
  if (!recsContainer || !recsList) return;
  if (!recs || recs.length === 0) {
    recsContainer.hidden = true;
    return;
  }

  recsList.replaceChildren();
  recs.forEach((rec) => {
    const card = document.createElement('div');
    card.className = 'recommendation-card';

    const tip = document.createElement('p');
    tip.className = 'rec-tip';
    tip.textContent = rec.tip;

    const example = document.createElement('p');
    example.className = 'rec-example';
    example.textContent = rec.example;

    // The gain is how much the formula sees; moving digits inside, say, it
    // does not see, and a "+0" there would only confuse.
    const gain = document.createElement('span');
    gain.className = 'rec-gain';
    gain.textContent = rec.entropyGain > 0 ? t('rec_entropy_gain', { bits: rec.entropyGain }) : '';
    gain.hidden = !(rec.entropyGain > 0);

    const useBtn = document.createElement('button');
    useBtn.className = 'v4-btn v4-btn--sm btn-action';
    useBtn.textContent = t('rec_try');
    useBtn.addEventListener('click', () => {
      input.value = rec.example;
      input.type = 'text';
      updateToggle(true);
      input.dispatchEvent(new Event('input'));
    });

    card.append(tip, example, gain, useBtn);
    recsList.appendChild(card);
  });
  recsContainer.hidden = false;
}

// --- Breach check via HIBP k-anonymity ---
// On the button only, once for the password as it stands: the first five characters of its SHA-1
// go to /api/v1/breach-check, the answer is compared here. The page used to ask on every pause in
// the typing; the prefixes of «p», «pa», «pas»… taken together give the password away, which one
// prefix never does.
breachButton?.addEventListener('click', () => void checkBreach());

async function checkBreach() {
  if (breach.state === 'checking') return;
  remember(); // Analyses first what was typed a moment ago.
  const current = analysed;
  if (!current) return;
  const ticket = fieldTicket;
  breach = { state: 'checking', count: null };
  drawBreach();

  let answer;
  try {
    const encoder = new TextEncoder();
    const data = encoder.encode(current.password);
    const hashBuffer = await crypto.subtle.digest('SHA-1', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    const hashHex = hashArray.map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();

    const prefix = hashHex.slice(0, 5);
    const suffix = hashHex.slice(5);

    const res = await fetch('/api/v1/breach-check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ hashPrefix: prefix, lang: getLang() })
    });

    const result = await res.json();
    if (result.error && (!result.suffixes || result.suffixes.length === 0)) {
      answer = { state: 'unavailable', count: null };
    } else {
      const match = result.suffixes.find((s) => s.suffix === suffix);
      answer = match ? { state: 'found', count: match.count } : { state: 'safe', count: 0 };
    }
  } catch {
    answer = { state: 'unavailable', count: null };
  }

  if (ticket !== fieldTicket) return; // The visitor typed on meanwhile.
  const hadFocus = document.activeElement === breachButton;
  breach = answer;
  drawBreach();
  drawNist();
  // The button is gone with its answer: the focus goes to the answer, not nowhere.
  if (hadFocus && breachAsk?.hidden) breachBadge?.focus();
  // A leaked password needs replacing whatever its shape: that advice comes first.
  if (breach.state === 'found') renderRecommendations(adviceFor(current.password, current.result));
}

// The breach slot in the words of the current language: the button while nothing was asked (and
// again when the check could not be made), the answer once there is one.
function drawBreach() {
  if (!breachBadge) return;
  const typed = Boolean(input.value);
  const asking = breach.state === 'ask' || breach.state === 'checking' || breach.state === 'unavailable';
  if (breachAsk) breachAsk.hidden = !(typed && asking);
  // «Утечки: Проверить» — the button's name says what is checked, and the caption before it
  // shows that to the eye. Both are words of the dictionary: without one (it did not load) the
  // button keeps the word the page was served with.
  const named = known('export_breach');
  if (breachButton) {
    const check = t('breach_check');
    breachButton.textContent = check;
    if (named) breachButton.setAttribute('aria-label', t('export_breach', { value: check }));
    else breachButton.removeAttribute('aria-label');
    breachButton.setAttribute('aria-disabled', String(breach.state === 'checking'));
    if (known('breach_trust')) breachButton.title = t('breach_trust');
  }
  if (breachAskLabel) breachAskLabel.textContent = named ? t('export_breach', { value: '' }).trim() : '';

  const answers = {
    checking: ['badge-checking', () => t('breach_checking')],
    unavailable: ['badge-unavailable', () => t('breach_unavailable')],
    found: ['badge-breach-found', () => t('breach_found', { count: breach.count.toLocaleString(getLocale()) })],
    safe: ['badge-breach-safe', () => t('breach_safe')]
  };
  const answer = typed ? answers[breach.state] : undefined;
  if (!answer) {
    breachBadge.hidden = true;
    breachBadge.textContent = '';
    breachBadge.removeAttribute('title');
    return;
  }
  breachBadge.textContent = answer[1]();
  breachBadge.className = `badge ${answer[0]}`;
  if (breach.state === 'found' || breach.state === 'safe') breachBadge.title = t('breach_trust');
  else breachBadge.removeAttribute('title');
  breachBadge.hidden = false;
}

// --- NIST SP 800-63B compliance ---
// «Не соответствует» as soon as a reason is known (the length needs no one's answer);
// «Соответствует» only after the breach check has answered «not found» — the standard asks for
// that comparison, so without it there is no tag at all.
function drawNist() {
  if (!nistBadge) return;
  const { verdict, reasons } = analysed
    ? nistVerdict(analysed.password, { breachCount: breach.count, weaknessCodes: analysed.result.weaknessCodes })
    : { verdict: 'unknown', reasons: [] };

  if (verdict === 'unknown') {
    nistBadge.hidden = true;
    nistBadge.textContent = '';
    nistBadge.title = '';
    return;
  }
  if (verdict === 'pass') {
    nistBadge.textContent = t('nist_compliant');
    nistBadge.className = 'badge badge-nist-ok';
    nistBadge.title = '';
  } else {
    nistBadge.textContent = t('nist_noncompliant');
    nistBadge.className = 'badge badge-nist-fail';
    nistBadge.title = reasons.map((key) => t(key)).join('; ');
  }
  nistBadge.hidden = false;
}

// --- Inline color bar under input ---
function updateInlineBar(password) {
  if (!inlineBar) return;
  const level = inlineLevel(password);

  const widths = ['10%', '25%', '50%', '75%', '100%'];
  inlineBar.style.width = widths[level];
  // --strength-0…4 live in styles.css, tuned for the light and dark themes.
  inlineBar.style.backgroundColor = `var(--strength-${level})`;
  inlineBar.style.opacity = password ? '1' : '0';
}

function updateTimeTooltip(seconds) {
  if (typeof seconds !== 'number' || Number.isNaN(seconds)) {
    timeEl.removeAttribute('title');
    return;
  }
  if (!Number.isFinite(seconds)) {
    timeEl.title = t('time_tip_beyond');
    return;
  }
  timeEl.title = seconds < 1
    ? t('time_tip_instant')
    : t('time_tip_seconds', { seconds: seconds.toLocaleString(getLocale()) });
}

function renderList(container, items, emptyState) {
  container.replaceChildren();
  if (!items || items.length === 0) {
    const li = document.createElement('li');
    li.textContent = emptyState;
    container.appendChild(li);
    return;
  }
  items.forEach((text) => {
    const li = document.createElement('li');
    li.textContent = text;
    container.appendChild(li);
  });
}

function resetResults() {
  strengthLabel.textContent = t('status_empty');
  updateToggle(false);
  if (input.type !== 'password') input.type = 'password';
  meterFill.dataset.strength = '0';
  scoreEl.textContent = '\u2014';
  timeEl.textContent = '\u2014';
  entropyEl.textContent = '\u2014';
  timeEl.removeAttribute('title');
  renderList(strengthsList, null, t('list_strengths_placeholder'));
  renderList(weaknessesList, null, t('list_weaknesses_placeholder'));
  if (analysisSection) analysisSection.classList.remove('visible');
  // No password, no entropy: the guide's Grover exercise stops offering the last one.
  document.dispatchEvent(new CustomEvent('goodpass:analysis', { detail: { entropyBits: null } }));
  if (copyButton) copyButton.hidden = true;
  analysed = null;
  breach = { state: 'ask', count: null };
  drawBreach();
  drawNist();
  if (recsContainer) recsContainer.hidden = true;
  if (inlineBar) { inlineBar.style.opacity = '0'; inlineBar.style.width = '10%'; }
}

function showSkeleton() {
  for (const el of [scoreEl, timeEl, entropyEl]) el.classList.add('skeleton');
}
function hideSkeleton() {
  for (const el of [scoreEl, timeEl, entropyEl]) el.classList.remove('skeleton');
}

resetResults();
