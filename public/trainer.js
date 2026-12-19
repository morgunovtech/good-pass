import { t } from './i18n.js';

let targetPassword = '';
// The five seconds the password is shown for; cleared when the trainer closes, so a second
// start is not cut short by the timer of the first.
let hideTimer;
// What had the focus when the trainer opened: it gets the focus back.
let opener = null;

// The trainer is a dialog over the page: while it is open the rest of the page takes no focus
// and is not read (inert); closed, the dialog itself is out of both (visibility in styles.css).
function setPageInert(modal, on) {
  for (const el of document.body?.children ?? []) {
    if (el !== modal && el.tagName !== 'SCRIPT') el.inert = on;
  }
}

export function initTrainer() {
  document.getElementById('btn-train')?.addEventListener('click', startTraining);
  document.getElementById('trainer-close')?.addEventListener('click', closeTrainer);
  document.getElementById('trainer-reveal')?.addEventListener('click', revealAnswer);
  document.getElementById('trainer-input')?.addEventListener('input', checkInput);
}

function startTraining() {
  const input = document.getElementById('password-input');
  targetPassword = input?.value || '';
  if (!targetPassword) return;

  const modal = document.getElementById('trainer-modal');
  if (!modal) return;

  const display = document.getElementById('trainer-display');
  const trainerInput = document.getElementById('trainer-input');
  const result = document.getElementById('trainer-result');
  const chars = document.getElementById('trainer-chars');

  display.textContent = targetPassword;
  display.hidden = false;
  trainerInput.value = '';
  trainerInput.disabled = true;
  result.textContent = '';
  chars.replaceChildren();
  if (!modal.classList.contains('open')) opener = document.activeElement;
  modal.classList.add('open');
  setPageInert(modal, true);
  document.getElementById('trainer-close')?.focus();

  // Show password for 5 seconds, then hide.
  clearTimeout(hideTimer);
  hideTimer = setTimeout(() => {
    display.hidden = true;
    trainerInput.disabled = false;
    trainerInput.focus();
    result.textContent = t('trainer_type');
  }, 5000);
}

function checkInput() {
  const trainerInput = document.getElementById('trainer-input');
  const chars = document.getElementById('trainer-chars');
  const result = document.getElementById('trainer-result');
  if (!trainerInput || !chars) return;

  const typed = trainerInput.value;
  const target = [...targetPassword];
  const typedArr = [...typed];

  chars.replaceChildren();
  let correct = 0;

  for (let i = 0; i < Math.max(target.length, typedArr.length); i++) {
    const span = document.createElement('span');
    if (i < typedArr.length) {
      span.textContent = typedArr[i];
      if (i < target.length && typedArr[i] === target[i]) {
        span.className = 'char-correct';
        correct++;
      } else {
        span.className = 'char-wrong';
      }
    } else {
      span.textContent = '_';
      span.className = 'char-missing';
    }
    chars.appendChild(span);
  }

  if (typedArr.length >= target.length) {
    const pct = Math.round((correct / target.length) * 100);
    if (pct === 100) {
      result.textContent = t('trainer_perfect');
    } else {
      result.textContent = t('trainer_score', { pct });
    }
  }
}

function revealAnswer() {
  const display = document.getElementById('trainer-display');
  if (display) {
    display.textContent = targetPassword;
    display.hidden = false;
  }
}

/** Closes the trainer (its button, Esc) and leaves nothing of the password behind. */
export function closeTrainer() {
  const modal = document.getElementById('trainer-modal');
  if (!modal?.classList.contains('open')) return;
  clearTimeout(hideTimer);
  modal.classList.remove('open');
  targetPassword = '';
  const display = document.getElementById('trainer-display');
  if (display) display.textContent = '';
  const trainerInput = document.getElementById('trainer-input');
  if (trainerInput) trainerInput.value = '';
  document.getElementById('trainer-chars')?.replaceChildren();
  const result = document.getElementById('trainer-result');
  if (result) result.textContent = '';
  setPageInert(modal, false);
  opener?.focus?.();
  opener = null;
}
