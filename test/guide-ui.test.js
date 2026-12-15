import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { ACCOUNTS, CARDS, DEFENCES, PUSHES, RECOVERY, STEPS } from '../public/lib/guide.js';

// public/guide.js run against a small stand-in for the page: the elements it looks up, each with
// what the script reads and writes. No dictionary is loaded, so t() gives back the key: the test
// sees which text each exercise chose.

class El {
  constructor(tag, props = {}) {
    Object.assign(this, { tagName: tag.toUpperCase(), hidden: false, textContent: '', className: '', dataset: {}, children: [] }, props);
    this.listeners = {};
    this.attributes = {};
    const classes = new Set();
    this.classList = {
      toggle: (name, force = !classes.has(name)) => (force ? classes.add(name) : classes.delete(name), force),
      contains: (name) => classes.has(name)
    };
  }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  fire(type) { for (const fn of this.listeners[type] || []) fn({ type, target: this }); }
  click() { this.fire('click'); }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  getAttribute(name) { return this.attributes[name]; }
  replaceChildren(...nodes) { this.children = nodes; }
  append(...nodes) { this.children.push(...nodes); }
  scrollIntoView() { this.scrolled = true; }
  focus() { document.activeElement = this; }
}

const byId = new Map();
const all = [];
const listeners = {};
function add(tag, props) {
  const el = new El(tag, props);
  all.push(el);
  if (props?.id) byId.set(props.id, el);
  return el;
}

// '[data-x]', '[data-x="v"]', 'input[name="n"]', any of them with ':checked'.
function matches(el, selector) {
  const m = selector.match(/^(\w+)?\[([\w-]+)(?:="([^"]*)")?\](:checked)?$/);
  if (!m) throw new Error(`selector not supported: ${selector}`);
  const [, tag, attr, value, checked] = m;
  if (tag && el.tagName !== tag.toUpperCase()) return false;
  const actual = attr.startsWith('data-')
    ? el.dataset[attr.slice(5).replace(/-(\w)/g, (_, c) => c.toUpperCase())]
    : el[attr];
  if (actual === undefined || (value !== undefined && actual !== value)) return false;
  return !checked || el.checked === true;
}

globalThis.document = {
  getElementById: (id) => byId.get(id) ?? null,
  querySelectorAll: (selector) => all.filter((el) => matches(el, selector)),
  querySelector: (selector) => all.find((el) => matches(el, selector)) ?? null,
  createElement: (tag) => new El(tag),
  addEventListener: (type, fn) => (listeners[type] ||= []).push(fn),
  dispatchEvent: (event) => { for (const fn of listeners[event.type] || []) fn(event); }
};

function buildPage() {
  for (const id of [
    'panel-guide', 'guide-progress', 'guide-to-analyzer', 'guide-to-generator', 'password-input',
    'reuse-run', 'reuse-result', 'reuse-lesson', 'atk-body', 'atk-summary',
    'totp-phone', 'totp-server', 'totp-left', 'totp-note',
    'push-start', 'push-box', 'push-count', 'push-where', 'push-yes', 'push-no', 'push-result',
    'card-count', 'card-kind', 'card-from', 'card-text', 'card-address', 'card-real', 'card-fake', 'card-next', 'card-verdict',
    'rec-run', 'rec-verdict', 'rec-fixes', 'pk-run', 'pk-password', 'pk-passkey', 'pk-breach', 'pk-db', 'pk-db-password', 'pk-db-passkey',
    'keyq-run', 'keyq-verdict', 'q-life', 'q-machine', 'q-line', 'q-verdict', 'q-year-out', 'gr-bits-out', 'gr-out', 'gr-from'
  ]) add('div', { id });
  byId.get('reuse-lesson').hidden = true;
  byId.get('pk-db').hidden = true;
  byId.get('gr-from').hidden = true;
  add('progress', { id: 'totp-timer', value: 0 });
  add('input', { id: 'totp-offline', type: 'checkbox', checked: false });
  add('select', { id: 'q-data', value: 'chat' });
  add('input', { id: 'q-year', value: '2035' });
  add('input', { id: 'q-pq', type: 'checkbox', checked: false });
  add('input', { id: 'gr-bits', value: '60', min: '20', max: '200' });
  for (const step of STEPS) {
    add('button', { dataset: { guideDone: step } });
    add('a', { dataset: { guideLink: step } });
    add('article', { id: `guide-${step}` });
  }
  for (const account of ['mail', 'telegram', 'bank', 'shop']) add('input', { type: 'checkbox', checked: false, dataset: { reuse: account } });
  for (const value of DEFENCES) add('input', { name: 'defence', value, checked: value === 'none' });
  for (const value of ['real', 'fake']) add('input', { name: 'pk-site', value, checked: value === 'real' });
  for (const [q, answers] of Object.entries({ who: ['regular', 'public', 'admin'], stake: ['personal', 'money', 'systems'], targeted: ['no', 'yes'], carry: ['yes', 'no'] })) {
    for (const value of answers) add('input', { name: `keyq-${q}`, value, checked: false });
  }
  for (const id of RECOVERY) add('input', { type: 'checkbox', checked: false, dataset: { recovery: id } });
}

const $ = (id) => byId.get(id);
const choose = (name, value) => {
  for (const el of all.filter((e) => e.name === name)) el.checked = el.value === value;
  all.find((e) => e.name === name && e.value === value).fire('change');
};
// The tick hands its work to Web Crypto and returns nothing: let that finish.
const settle = () => new Promise((resolve) => setTimeout(resolve, 50));
const box = (selector) => document.querySelector(selector);

let tick;
let shown = null;

before(async () => {
  buildPage();
  // The code demo ticks every second: the test calls the tick itself.
  globalThis.setInterval = (fn) => { tick = fn; return 0; };
  const { initGuide } = await import('../public/guide.js');
  initGuide({ showTab: (tab) => { shown = tab; } });
});

describe('the guide on the page (public/guide.js)', () => {
  it('counts the steps marked done and moves to the next', () => {
    assert.equal($('guide-progress').textContent, 'g_progress');
    box('[data-guide-done="password"]').click();
    assert.equal(box('[data-guide-done="password"]').textContent, 'g_done_ok');
    assert.ok(box('[data-guide-link="password"]').classList.contains('is-done'));
    assert.ok($('guide-twofa').scrolled);
    box('[data-guide-done="quantum"]').click();
  });

  it('opens the analyzer and the generator', () => {
    $('guide-to-analyzer').click();
    assert.equal(shown, 'analyzer');
    assert.equal(document.activeElement, $('password-input'));
    $('guide-to-generator').click();
    assert.equal(shown, 'generator');
  });

  it('step 1: a reused mail password opens everything', () => {
    $('reuse-run').click();
    assert.equal($('reuse-lesson').textContent, 'g_reuse_lesson_none');
    assert.equal($('reuse-result').children.length, ACCOUNTS.length);
    const mail = box('[data-reuse="mail"]');
    mail.checked = true;
    mail.fire('change');
    assert.equal($('reuse-lesson').textContent, 'g_reuse_lesson_mail');
    assert.ok($('reuse-result').children.some((li) => li.textContent === 'g_reuse_via_mail'));
    mail.checked = false;
    box('[data-reuse="bank"]').checked = true;
    box('[data-reuse="bank"]').fire('change');
    assert.equal($('reuse-lesson').textContent, 'g_reuse_lesson_some');
  });

  it('step 2: the attack table follows the defence', () => {
    assert.equal($('atk-body').children.length, 4);
    choose('defence', 'key');
    const cells = $('atk-body').children.map((row) => row.children[1].children[0].textContent);
    assert.deepEqual(cells, ['g_out_stopped', 'g_out_stopped', 'g_out_stopped', 'g_out_stopped']);
    assert.equal($('atk-summary').textContent, 'g_atk_summary');
  });

  it('step 2: the phone and the server show the same code', async () => {
    tick();
    await settle();
    assert.match($('totp-phone').textContent, /^\d{3} \d{3}$/);
    assert.equal($('totp-phone').textContent, $('totp-server').textContent);
    assert.equal($('totp-note').textContent, 'g_totp_match');
    $('totp-offline').checked = true;
    $('totp-offline').fire('change');
    assert.equal($('totp-note').textContent, 'g_totp_offline_on');
    $('panel-guide').hidden = true;
    $('totp-phone').textContent = '';
    tick();
    await settle();
    assert.equal($('totp-phone').textContent, '', 'no codes while the tab is hidden');
    $('panel-guide').hidden = false;
    document.dispatchEvent(new CustomEvent('goodpass:tab', { detail: { tab: 'guide' } }));
    await settle();
    assert.match($('totp-phone').textContent, /^\d{3} \d{3}$/, 'the codes come back with the tab');
  });

  it('step 2: the push storm — «yes» loses, «no» every time wins', () => {
    $('push-start').click();
    assert.equal($('push-box').hidden, false);
    assert.equal($('push-where').textContent, 'g_push_where');
    $('push-yes').click();
    assert.equal($('push-result').textContent, 'g_push_lost');
    $('push-start').click();
    for (let i = 0; i < PUSHES.length; i++) $('push-no').click();
    assert.equal($('push-result').textContent, 'g_push_won');
    assert.equal($('push-box').hidden, true);
  });

  it('step 3: the cards, the score and a new round', () => {
    assert.equal($('card-text').textContent, 'g_card_1_text');
    for (const card of CARDS) {
      $(card.id % 2 ? 'card-fake' : 'card-real').click();
      assert.ok($('card-verdict').textContent.includes(`g_card_${card.id}_why`));
      $('card-next').click();
    }
    assert.equal($('card-verdict').textContent, 'g_card_total');
    assert.equal($('card-next').textContent, 'g_card_again');
    $('card-next').click();
    assert.equal($('card-text').textContent, 'g_card_1_text');
    assert.equal($('card-verdict').textContent, '');
  });

  it('step 3: the recovery check lists what is missing', () => {
    $('rec-run').click();
    assert.equal($('rec-verdict').textContent, 'g_rec_risk');
    assert.equal($('rec-fixes').children.length, RECOVERY.length);
    for (const id of RECOVERY.slice(0, 5)) {
      box(`[data-recovery="${id}"]`).checked = true;
      box(`[data-recovery="${id}"]`).fire('change');
    }
    assert.equal($('rec-verdict').textContent, 'g_rec_good');
    assert.deepEqual($('rec-fixes').children.map((li) => li.textContent), ['g_rec_fix_trusted']);
  });

  it('step 4: a passkey does not work on the fake; the stolen database', () => {
    choose('pk-site', 'fake');
    $('pk-run').click();
    assert.equal($('pk-password').textContent, 'g_pk_fake_password');
    assert.equal($('pk-passkey').textContent, 'g_pk_fake_passkey');
    $('pk-breach').click();
    assert.equal($('pk-db').hidden, false);
    assert.match($('pk-db-passkey').textContent, /^pub:[0-9a-f]{64}$/);
  });

  it('step 5: the key quiz waits for every answer', () => {
    $('keyq-run').click();
    assert.equal($('keyq-verdict').textContent, 'g_keyq_incomplete');
    choose('keyq-who', 'admin');
    choose('keyq-stake', 'systems');
    choose('keyq-targeted', 'yes');
    choose('keyq-carry', 'yes');
    $('keyq-run').click();
    assert.equal($('keyq-verdict').textContent, 'g_keyq_need');
  });

  it('step 6: the secret against the year of the machine', () => {
    $('q-data').value = 'medical';
    $('q-data').fire('input');
    assert.equal($('q-verdict').textContent, 'g_q_risk');
    assert.ok($('q-line').classList.contains('is-risk'));
    assert.ok(Number($('q-life').getAttribute('width')) > 0);
    $('q-data').value = 'password';
    $('q-data').fire('input');
    assert.equal($('q-verdict').textContent, 'g_q_safe');
    $('q-pq').checked = true;
    $('q-pq').fire('change');
    assert.equal($('q-verdict').textContent, 'g_q_pq_safe');
  });

  it('step 6: Grover takes the entropy from the analyzer, never the password', () => {
    $('gr-bits').fire('input');
    assert.equal($('gr-out').textContent, 'g_gr_ok');
    document.dispatchEvent(new CustomEvent('goodpass:analysis', { detail: { entropyBits: 140.4 } }));
    assert.equal($('gr-from').hidden, false);
    $('gr-from').click();
    assert.equal($('gr-bits').value, '140');
    assert.equal($('gr-out').textContent, 'g_gr_safe');
    document.dispatchEvent(new CustomEvent('goodpass:analysis', { detail: { entropyBits: 999 } }));
    $('gr-from').click();
    assert.equal($('gr-bits').value, '200', 'kept within the slider');
    document.dispatchEvent(new CustomEvent('goodpass:analysis', { detail: { entropyBits: null } }));
    assert.equal($('gr-from').hidden, true, 'no password, nothing to take');
  });

  it('draws everything again when the language changes', () => {
    $('atk-summary').textContent = '';
    document.dispatchEvent(new CustomEvent('langchange'));
    assert.equal($('atk-summary').textContent, 'g_atk_summary');
  });
});
