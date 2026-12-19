import { getLocale, t } from './i18n.js';

const MAX_ITEMS = 10;
let history = [];

export function initHistory() {
  document.getElementById('btn-clear-history')?.addEventListener('click', clearHistory);
  document.getElementById('btn-toggle-history')?.addEventListener('click', closeHistory);
  document.addEventListener('langchange', render);
  render();
}

export function addToHistory(entry) {
  // The password of the newest line again (Enter, then leaving the field): one line, not two.
  if (history[0]?.password === entry.password) return;
  // The score is kept as its code and the time as a Date, so the list
  // redraws in the other language when the visitor switches.
  history.unshift({
    password: entry.password,
    score: entry.score,
    entropyBits: entry.entropyBits,
    time: new Date()
  });

  if (history.length > MAX_ITEMS) history.pop();
  render();
}

function clearHistory() {
  history = [];
  render();
}

// The panel slides in from the right. Closed, it is out of the tab order and of what a screen
// reader reads (visibility in styles.css), so the focus moves with it: into the panel when it
// opens, back to the button that opened it when it closes with the focus inside.
function setOpen(open) {
  const sidebar = document.getElementById('history-sidebar');
  if (!sidebar) return;
  const opener = document.getElementById('btn-toggle-history-outer');
  const wasOpen = sidebar.classList.contains('open');
  if (open === wasOpen) return;
  const focusInside = sidebar.contains(document.activeElement);
  sidebar.classList.toggle('open', open);
  opener?.setAttribute('aria-expanded', String(open));
  if (open) document.getElementById('btn-toggle-history')?.focus();
  else if (focusInside) opener?.focus();
}

/** The history button of the tab row: opens the panel, or closes it. */
export function toggleHistory() {
  setOpen(!document.getElementById('history-sidebar')?.classList.contains('open'));
}

/** The panel's own close button, and Esc. */
export function closeHistory() {
  setOpen(false);
}

function render() {
  const list = document.getElementById('history-list');
  if (!list) return;
  list.replaceChildren();

  if (history.length === 0) {
    const li = document.createElement('li');
    li.className = 'history-empty';
    li.textContent = t('history_empty');
    list.appendChild(li);
    return;
  }

  history.forEach((entry, i) => {
    const li = document.createElement('li');
    li.className = 'history-item';

    const info = document.createElement('div');
    info.className = 'history-info';

    const masked = maskPassword(entry.password);
    const pwSpan = document.createElement('span');
    pwSpan.className = 'history-pw';
    pwSpan.textContent = masked;

    const meta = document.createElement('span');
    meta.className = 'history-meta';
    const time = entry.time.toLocaleTimeString(getLocale(), { hour: '2-digit', minute: '2-digit' });
    meta.textContent = `${t(`score_${entry.score}`)} | ${t('bits', { bits: entry.entropyBits })} | ${time}`;

    info.append(pwSpan, meta);

    const btn = document.createElement('button');
    btn.className = 'v4-btn v4-btn--sm btn-action';
    btn.textContent = t('history_check');
    btn.addEventListener('click', () => {
      const input = document.getElementById('password-input');
      if (input) {
        input.value = entry.password;
        input.dispatchEvent(new Event('input'));
      }
    });

    li.append(info, btn);
    list.appendChild(li);
  });
}

function maskPassword(pw) {
  if (pw.length <= 4) return '*'.repeat(pw.length);
  return pw.slice(0, 2) + '*'.repeat(Math.min(pw.length - 4, 8)) + pw.slice(-2);
}
