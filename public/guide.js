import { t } from './i18n.js';
import {
  ACCOUNTS, ATTACKS, CARDS, KEY_QUIZ, OUTCOMES, PUSHES, RECOVERY, SHELF, STEPS,
  base32Decode, cardScore, groverBits, harvestRisk, keyVerdict, leakOutcome, recoveryVerdict,
  secondsLeft, stoppedCount, totp
} from './lib/guide.js';

// The «Protection» tab: six steps, each with a small exercise. The logic is public/lib/guide.js;
// this file only draws it. Nothing here is sent anywhere or stored: a step marked done stays done
// until the page is closed. Every text this file writes comes through t(), and is drawn again when
// the language changes.

const $ = (id) => document.getElementById(id);

// The secret of the code demo: a well-known example secret, the same in every browser, printed
// in many tutorials. It is shown as a sample, never used for anything.
const DEMO_SECRET = base32Decode('JBSWY3DPEHPK3PXP');

const done = new Set();
let lastEntropy = null;

/** Draws the tab and wires its exercises. `showTab` switches the main tabs (app.js). */
export function initGuide({ showTab }) {
  wireSteps();
  wireReuse();
  wireAttack();
  wireTotp();
  wirePush();
  wireCards();
  wireRecovery();
  wirePasskeys();
  wireKeyQuiz();
  wireQuantum();
  wireGrover();
  $('guide-to-analyzer')?.addEventListener('click', () => {
    showTab('analyzer');
    $('password-input')?.focus();
  });
  $('guide-to-generator')?.addEventListener('click', () => showTab('generator'));
  // The analysis tells the guide the entropy of the password (the number, never the password).
  document.addEventListener('goodpass:analysis', (event) => {
    lastEntropy = event.detail?.entropyBits ?? null;
    const from = $('gr-from');
    if (from) from.hidden = !lastEntropy;
  });
  document.addEventListener('langchange', redraw);
  redraw();
}

// Everything the exercises have written, again in the current language.
const redrawers = [];
function redraw() {
  for (const draw of redrawers) draw();
}

// --- The steps and the progress ----------------------------------------------------------------

function wireSteps() {
  document.querySelectorAll('[data-guide-done]').forEach((button) => {
    button.addEventListener('click', () => {
      const step = button.dataset.guideDone;
      done.add(step);
      drawProgress();
      const next = STEPS[STEPS.indexOf(step) + 1];
      if (next) document.getElementById(`guide-${next}`)?.scrollIntoView({ block: 'start' });
    });
  });
  redrawers.push(drawProgress);
}

function drawProgress() {
  const progress = $('guide-progress');
  if (progress) progress.textContent = t('g_progress', { n: done.size });
  document.querySelectorAll('[data-guide-link]').forEach((link) => {
    link.classList.toggle('is-done', done.has(link.dataset.guideLink));
  });
  document.querySelectorAll('[data-guide-done]').forEach((button) => {
    const isDone = done.has(button.dataset.guideDone);
    button.textContent = isDone ? t('g_done_ok') : t('g_done');
    button.classList.toggle('is-done', isDone);
  });
}

// --- Step 1: one password everywhere -----------------------------------------------------------

function wireReuse() {
  let shown = false;
  const draw = () => {
    const list = $('reuse-result');
    const lesson = $('reuse-lesson');
    if (!list || !lesson || !shown) return;
    const same = new Set([...document.querySelectorAll('[data-reuse]:checked')].map((box) => box.dataset.reuse));
    const outcome = leakOutcome(same);
    list.replaceChildren(
      ...ACCOUNTS.map((account) => {
        const li = document.createElement('li');
        const state = outcome[account];
        li.className = `guide-result-${state === 'safe' ? 'good' : 'bad'}`;
        li.textContent = t(`g_reuse_${state.replace('-', '_')}`, { acc: t(`g_acc_${account}`) });
        return li;
      })
    );
    lesson.textContent = same.has('mail')
      ? t('g_reuse_lesson_mail')
      : same.size
        ? t('g_reuse_lesson_some')
        : t('g_reuse_lesson_none');
    lesson.hidden = false;
  };
  $('reuse-run')?.addEventListener('click', () => {
    shown = true;
    draw();
  });
  document.querySelectorAll('[data-reuse]').forEach((box) => box.addEventListener('change', draw));
  redrawers.push(draw);
}

// --- Step 2: you are the attacker ---------------------------------------------------------------

function wireAttack() {
  const draw = () => {
    const body = $('atk-body');
    if (!body) return;
    const defence = document.querySelector('input[name="defence"]:checked')?.value ?? 'none';
    body.replaceChildren(
      ...ATTACKS.map((attack) => {
        const outcome = OUTCOMES[defence][attack];
        const row = document.createElement('tr');
        const name = document.createElement('th');
        name.scope = 'row';
        name.textContent = t(`g_attack_${attack}`);
        const cell = document.createElement('td');
        const verdict = document.createElement('span');
        verdict.className = `guide-outcome guide-outcome--${outcome}`;
        verdict.textContent = t(`g_out_${outcome}`);
        const why = document.createElement('span');
        why.className = 'guide-outcome-why';
        why.textContent = t(`g_atk_${defence}_${attack}`);
        cell.append(verdict, why);
        row.append(name, cell);
        return row;
      })
    );
    const summary = $('atk-summary');
    if (summary) summary.textContent = t('g_atk_summary', { n: stoppedCount(defence) });
  };
  document.querySelectorAll('input[name="defence"]').forEach((radio) => radio.addEventListener('change', draw));
  redrawers.push(draw);
}

// --- Step 2: the one-time codes -------------------------------------------------------------------

function wireTotp() {
  const phone = $('totp-phone');
  const server = $('totp-server');
  const timer = $('totp-timer');
  const left = $('totp-left');
  const note = $('totp-note');
  const offline = $('totp-offline');
  if (!phone || !server) return;
  if (!globalThis.crypto?.subtle) {
    if (note) note.textContent = t('g_totp_unavailable');
    return;
  }
  const spaced = (code) => `${code.slice(0, 3)} ${code.slice(3)}`;
  let remaining = 30;
  const drawNote = () => {
    if (left) left.textContent = t('g_totp_left', { s: remaining });
    if (note) note.textContent = offline?.checked ? t('g_totp_offline_on') : t('g_totp_match');
  };
  const tick = async () => {
    // Only while the tab is on screen: a hidden panel needs no codes.
    if ($('panel-guide')?.hidden) return;
    const now = Date.now() / 1000;
    remaining = secondsLeft(now);
    const code = spaced(await totp(DEMO_SECRET, now));
    phone.textContent = code;
    server.textContent = code;
    if (timer) timer.value = remaining;
    drawNote();
  };
  offline?.addEventListener('change', drawNote);
  document.addEventListener('goodpass:tab', () => void tick());
  setInterval(() => void tick(), 1000);
  redrawers.push(drawNote);
}

// --- Step 2: the push storm ------------------------------------------------------------------------

function wirePush() {
  const box = $('push-box');
  const start = $('push-start');
  const result = $('push-result');
  let index = -1;
  let state = 'idle'; // idle · running · lost · won
  const draw = () => {
    if (!box || !result || !start) return;
    box.hidden = state !== 'running';
    start.textContent = state === 'idle' ? t('g_push_start') : t('g_push_again');
    start.hidden = state === 'running';
    if (state === 'running') {
      const push = PUSHES[index];
      $('push-count').textContent = t('g_push_count', { i: index + 1, n: PUSHES.length });
      $('push-where').textContent = t('g_push_where', { city: t(push.city), device: push.device });
    }
    result.textContent = state === 'lost' ? t('g_push_lost') : state === 'won' ? t('g_push_won', { n: PUSHES.length }) : '';
    result.className = `guide-lesson ${state === 'lost' ? 'guide-result-bad' : state === 'won' ? 'guide-result-good' : ''}`;
  };
  start?.addEventListener('click', () => {
    index = 0;
    state = 'running';
    draw();
    $('push-no')?.focus();
  });
  $('push-yes')?.addEventListener('click', () => {
    state = 'lost';
    draw();
    start?.focus();
  });
  $('push-no')?.addEventListener('click', () => {
    index++;
    if (index >= PUSHES.length) {
      state = 'won';
      draw();
      start?.focus();
      return;
    }
    draw();
  });
  redrawers.push(draw);
}

// --- Step 3: spot the fake -------------------------------------------------------------------------

function wireCards() {
  let index = 0;
  let answers = {};
  const draw = () => {
    const card = CARDS[index];
    const finished = index >= CARDS.length;
    const answered = !finished && card.id in answers;
    const verdict = $('card-verdict');
    $('card-real').hidden = finished || answered;
    $('card-fake').hidden = finished || answered;
    const next = $('card-next');
    next.hidden = !answered && !finished;
    next.textContent = finished ? t('g_card_again') : t('g_card_next');
    if (finished) {
      const score = cardScore(answers);
      for (const id of ['card-kind', 'card-from', 'card-text', 'card-address']) $(id).textContent = '';
      $('card-count').textContent = '';
      verdict.textContent = t('g_card_total', { right: score.right, total: score.total });
      verdict.className = 'guide-lesson';
      return;
    }
    $('card-count').textContent = t('g_card_count', { i: index + 1, n: CARDS.length });
    $('card-kind').textContent = t(`g_kind_${card.kind}`);
    $('card-from').textContent = card.from ? t('g_card_from', { from: card.from.startsWith('g_') ? t(card.from) : card.from }) : '';
    $('card-text').textContent = t(`g_card_${card.id}_text`);
    $('card-address').textContent = card.address ? t('g_card_address', { address: card.address }) : '';
    if (answered) {
      const right = answers[card.id] === card.fake;
      verdict.textContent = `${right ? t('g_card_right') : t('g_card_wrong')} ${t(`g_card_${card.id}_why`)}`;
      verdict.className = `guide-lesson ${right ? 'guide-result-good' : 'guide-result-bad'}`;
    } else {
      verdict.textContent = '';
      verdict.className = 'guide-lesson';
    }
  };
  const answer = (fake) => {
    answers[CARDS[index].id] = fake;
    draw();
    $('card-next')?.focus();
  };
  $('card-real')?.addEventListener('click', () => answer(false));
  $('card-fake')?.addEventListener('click', () => answer(true));
  $('card-next')?.addEventListener('click', () => {
    if (index >= CARDS.length) {
      index = 0;
      answers = {};
    } else {
      index++;
    }
    draw();
    (index < CARDS.length ? $('card-real') : $('card-next'))?.focus();
  });
  redrawers.push(draw);
}

// --- Step 3: could you get the account back? --------------------------------------------------------

function wireRecovery() {
  let shown = false;
  const draw = () => {
    if (!shown) return;
    const yes = new Set([...document.querySelectorAll('[data-recovery]:checked')].map((box) => box.dataset.recovery));
    const verdict = recoveryVerdict(yes);
    const out = $('rec-verdict');
    out.textContent = t(`g_rec_${verdict}`);
    out.className = `guide-lesson ${verdict === 'good' ? 'guide-result-good' : 'guide-result-bad'}`;
    $('rec-fixes').replaceChildren(
      ...RECOVERY.filter((id) => !yes.has(id)).map((id) => {
        const li = document.createElement('li');
        li.textContent = t(`g_rec_fix_${id}`);
        return li;
      })
    );
  };
  $('rec-run')?.addEventListener('click', () => {
    shown = true;
    draw();
  });
  document.querySelectorAll('[data-recovery]').forEach((box) => box.addEventListener('change', draw));
  redrawers.push(draw);
}

// --- Step 4: passkeys against phishing ---------------------------------------------------------------

function randomHex(bytes) {
  return [...crypto.getRandomValues(new Uint8Array(bytes))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function wirePasskeys() {
  let site = null;
  const draw = () => {
    if (!site) return;
    const password = $('pk-password');
    const passkey = $('pk-passkey');
    password.textContent = t(`g_pk_${site}_password`);
    passkey.textContent = t(`g_pk_${site}_passkey`);
    password.className = `guide-note ${site === 'fake' ? 'guide-result-bad' : 'guide-result-good'}`;
    passkey.className = 'guide-note guide-result-good';
  };
  $('pk-run')?.addEventListener('click', () => {
    site = document.querySelector('input[name="pk-site"]:checked')?.value ?? 'real';
    draw();
  });
  $('pk-breach')?.addEventListener('click', () => {
    // Made-up records: random bytes in the shape of what a server keeps.
    $('pk-db-password').textContent = `argon2id$${randomHex(16)}$${randomHex(32)}`;
    $('pk-db-passkey').textContent = `pub:${randomHex(32)}`;
    $('pk-db').hidden = false;
  });
  redrawers.push(draw);
}

// --- Step 5: do you need a key? -------------------------------------------------------------------------

function wireKeyQuiz() {
  let shown = false;
  const draw = () => {
    if (!shown) return;
    const out = $('keyq-verdict');
    let points = 0;
    for (const question of KEY_QUIZ) {
      const value = document.querySelector(`input[name="keyq-${question.id}"]:checked`)?.value;
      if (!value) {
        out.textContent = t('g_keyq_incomplete');
        return;
      }
      points += question.answers[value];
    }
    out.textContent = t(`g_keyq_${keyVerdict(points)}`);
  };
  $('keyq-run')?.addEventListener('click', () => {
    shown = true;
    draw();
  });
  redrawers.push(draw);
}

// --- Step 6: harvest now, decrypt later ------------------------------------------------------------------

function wireQuantum() {
  const data = $('q-data');
  const year = $('q-year');
  const yearOut = $('q-year-out');
  const pq = $('q-pq');
  const draw = () => {
    if (!data || !year) return;
    const now = new Date().getFullYear();
    const quantumYear = Number(year.value);
    const years = SHELF.find((item) => item.id === data.value)?.years ?? 10;
    const risk = harvestRisk({ now, years, quantumYear });
    if (yearOut) yearOut.textContent = String(quantumYear);
    // The line: from this year to 60 years ahead; the bar is how long the secret lasts, the mark
    // is the machine.
    const span = 60;
    const x = (y) => Math.max(0, Math.min(100, ((y - now) / span) * 100));
    $('q-life')?.setAttribute('width', String(x(risk.until)));
    $('q-machine')?.setAttribute('x', String(Math.min(99, x(quantumYear))));
    const atRisk = risk.atRisk && !pq?.checked;
    $('q-line')?.classList.toggle('is-risk', atRisk);
    const verdict = $('q-verdict');
    if (!verdict) return;
    verdict.textContent = pq?.checked
      ? t('g_q_pq_safe')
      : t(risk.atRisk ? 'g_q_risk' : 'g_q_safe', { until: risk.until, year: quantumYear });
    verdict.className = `guide-lesson ${atRisk ? 'guide-result-bad' : 'guide-result-good'}`;
  };
  for (const control of [data, year, pq]) control?.addEventListener('input', draw);
  pq?.addEventListener('change', draw);
  redrawers.push(draw);
}

// --- Step 6: Grover against the password ----------------------------------------------------------------

function wireGrover() {
  const bits = $('gr-bits');
  const draw = () => {
    if (!bits) return;
    const result = groverBits(Number(bits.value));
    $('gr-bits-out').textContent = String(result.before);
    const out = $('gr-out');
    out.textContent = t(`g_gr_${result.tier}`, { before: result.before, after: result.after });
    out.className = `guide-lesson ${result.tier === 'weak' ? 'guide-result-bad' : 'guide-result-good'}`;
  };
  bits?.addEventListener('input', draw);
  $('gr-from')?.addEventListener('click', () => {
    if (!lastEntropy || !bits) return;
    bits.value = String(Math.min(Number(bits.max), Math.max(Number(bits.min), Math.round(lastEntropy))));
    draw();
  });
  redrawers.push(draw);
}
