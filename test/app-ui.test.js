import { describe, it, before, beforeEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

// public/app.js — the whole page script with every module it starts — run against a stand-in for
// the page built from public/index.html itself: the elements of the real markup, each with what
// the scripts read and write. The network is a stub that serves the dictionaries and the word
// lists from public/ and counts every request to /api/: the tests see what leaves the page.

// --- The stand-in ---

const VOID = new Set(['meta', 'link', 'input', 'br', 'img', 'hr', 'source', 'path', 'rect', 'circle']);
const REFLECTED = { id: 'id', className: 'class', title: 'title', placeholder: 'placeholder', name: 'name', href: 'href', min: 'min', max: 'max' };

class Text {
  constructor(value) { this.nodeType = 3; this.nodeValue = value; this.parentNode = null; }
  get textContent() { return this.nodeValue; }
}

class El {
  constructor(tag, attrs = {}) {
    this.nodeType = 1;
    this.tagName = tag.toUpperCase();
    this.attrs = { ...attrs };
    this.childNodes = [];
    this.parentNode = null;
    this.listeners = {};
    this.style = {};
    this.value = attrs.value ?? '';
    this.type = attrs.type ?? (tag === 'input' ? 'text' : '');
    this.checked = 'checked' in attrs;
    this.disabled = 'disabled' in attrs;
    this.inert = false;
    const el = this;
    this.dataset = new Proxy({}, {
      get: (_, key) => (typeof key === 'string' ? el.attrs[`data-${key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`] : undefined),
      set: (_, key, value) => { el.attrs[`data-${key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`] = String(value); return true; },
      deleteProperty: (_, key) => { delete el.attrs[`data-${key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`]; return true; }
    });
    this.classList = {
      contains: (name) => el.classNames().includes(name),
      add: (...names) => { el.attrs.class = [...new Set([...el.classNames(), ...names])].join(' '); },
      remove: (...names) => { el.attrs.class = el.classNames().filter((n) => !names.includes(n)).join(' '); },
      toggle: (name, force = !el.classNames().includes(name)) => { el.classList[force ? 'add' : 'remove'](name); return force; }
    };
  }
  classNames() { return (this.attrs.class ?? '').split(/\s+/).filter(Boolean); }
  get hidden() { return 'hidden' in this.attrs; }
  set hidden(on) { if (on) this.attrs.hidden = ''; else delete this.attrs.hidden; }
  get children() { return this.childNodes.filter((n) => n.nodeType === 1); }
  get firstChild() { return this.childNodes[0] ?? null; }
  get textContent() { return this.childNodes.map((n) => n.textContent).join(''); }
  set textContent(text) { this.replaceChildren(...(text === '' ? [] : [new Text(String(text))])); }
  get form() { return this.closest('form'); }
  setAttribute(name, value) { this.attrs[name] = String(value); }
  getAttribute(name) { return this.attrs[name] ?? null; }
  removeAttribute(name) { delete this.attrs[name]; }
  hasAttribute(name) { return name in this.attrs; }
  append(...nodes) {
    for (const node of nodes) {
      const child = typeof node === 'string' ? new Text(node) : node;
      child.parentNode?.removeChild?.(child);
      child.parentNode = this;
      this.childNodes.push(child);
    }
  }
  appendChild(node) { this.append(node); return node; }
  removeChild(node) { this.childNodes = this.childNodes.filter((n) => n !== node); node.parentNode = null; }
  remove() { this.parentNode?.removeChild(this); }
  replaceChildren(...nodes) {
    for (const child of this.childNodes) child.parentNode = null;
    this.childNodes = [];
    this.append(...nodes);
  }
  contains(node) {
    for (let n = node; n; n = n.parentNode) if (n === this) return true;
    return false;
  }
  closest(selector) {
    for (let n = this; n?.nodeType === 1; n = n.parentNode) if (matchesCompound(n, selector)) return n;
    return null;
  }
  descendants() {
    const found = [];
    for (const child of this.children) found.push(child, ...child.descendants());
    return found;
  }
  querySelectorAll(selector) { return this.descendants().filter((el) => matches(el, selector, this)); }
  querySelector(selector) { return this.querySelectorAll(selector)[0] ?? null; }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  // An event the page's own script sends (new Event('input')) is not a trusted one; what the
  // visitor does is sent by the tests through act(), which says so.
  dispatchEvent(event) {
    for (const fn of this.listeners[event.type] || []) fn(event);
    return true;
  }
  act(type, props = {}) {
    const event = { type, target: this, isTrusted: true, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, ...props };
    this.dispatchEvent(event);
    return event;
  }
  click() { return this.act('click', { isTrusted: false }); }
  focus() {
    const from = document.activeElement;
    if (from === this) return;
    document.activeElement = this;
    from?.act?.('blur', { relatedTarget: this });
  }
  blur() {
    if (document.activeElement !== this) return;
    document.activeElement = document.body;
    this.act('blur', { relatedTarget: null });
  }
  select() {}
  scrollIntoView() {}
}
for (const [prop, attr] of Object.entries(REFLECTED)) {
  Object.defineProperty(El.prototype, prop, {
    get() { return this.attrs[attr] ?? ''; },
    set(value) { this.attrs[attr] = String(value); }
  });
}

// One compound: tag, #id, .class, [attr], [attr="value"], :checked — in any number.
function matchesCompound(el, compound) {
  const parts = compound.match(/^[\w-]+|#[\w-]+|\.[\w-]+|\[[\w-]+(?:="[^"]*")?\]|:checked/g);
  if (!parts || parts.join('') !== compound) throw new Error(`selector not supported: ${compound}`);
  return parts.every((part) => {
    if (part === ':checked') return el.checked === true;
    if (part.startsWith('#')) return el.attrs.id === part.slice(1);
    if (part.startsWith('.')) return el.classNames().includes(part.slice(1));
    if (part.startsWith('[')) {
      const [, name, value] = /^\[([\w-]+)(?:="([^"]*)")?\]$/.exec(part);
      return name in el.attrs && (value === undefined || el.attrs[name] === value);
    }
    return el.tagName === part.toUpperCase();
  });
}

// Compounds joined by a space (any ancestor) or «>» (the parent).
function matches(el, selector, root) {
  const tokens = selector.trim().split(/\s*(>)\s*|\s+/).filter((token) => token !== undefined && token !== '');
  const step = (node, at) => {
    if (!matchesCompound(node, tokens[at])) return false;
    if (at === 0) return true;
    const child = tokens[at - 1] === '>';
    const next = child ? at - 2 : at - 1;
    if (child) return node.parentNode?.nodeType === 1 && step(node.parentNode, next);
    for (let n = node.parentNode; n?.nodeType === 1 && n !== root?.parentNode; n = n.parentNode) if (step(n, next)) return true;
    return false;
  };
  return step(el, tokens.length - 1);
}

const ENTITIES = { '&nbsp;': '\u00a0', '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&times;': '\u00d7', '&laquo;': '\u00ab', '&raquo;': '\u00bb', '&mdash;': '\u2014' };
const decode = (text) => text
  .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(Number.parseInt(hex, 16)))
  .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
  .replace(/&\w+;/g, (entity) => ENTITIES[entity] ?? entity);

// The markup as a tree: tags with their attributes and the text between them. Comments go, and
// so does what scripts and styles hold; nothing here needs more of HTML than the page uses.
function parse(html) {
  const root = new El('html');
  const stack = [root];
  const source = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<!doctype[^>]*>/i, '');
  const token = /<(\/)?([a-zA-Z][\w-]*)((?:\s+[\w:-]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/)?>|([^<]+)/g;
  let found;
  while ((found = token.exec(source))) {
    const [, closing, name, rawAttrs, selfClosing, text] = found;
    const top = stack.at(-1);
    if (text !== undefined) {
      if (text.trim()) top.append(new Text(decode(text)));
      continue;
    }
    const tag = name.toLowerCase();
    if (closing) {
      const at = stack.findLastIndex((el) => el.tagName === tag.toUpperCase());
      if (at > 0) stack.length = at;
      continue;
    }
    if (tag === 'html') {
      for (const [, key, , a, b, c] of rawAttrs.matchAll(/([\w:-]+)(\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) root.attrs[key] = decode(a ?? b ?? c ?? '');
      continue;
    }
    const attrs = {};
    for (const [, key, , a, b, c] of rawAttrs.matchAll(/([\w:-]+)(\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) attrs[key] = decode(a ?? b ?? c ?? '');
    const el = new El(tag, attrs);
    top.append(el);
    if (tag === 'script' || tag === 'style') {
      token.lastIndex = source.indexOf(`</${tag}>`, token.lastIndex);
      continue;
    }
    if (!VOID.has(tag) && !selfClosing) stack.push(el);
  }
  return root;
}

const root = parse(await readFile(new URL('../public/index.html', import.meta.url), 'utf8'));
const documentListeners = {};
globalThis.document = {
  documentElement: root,
  body: root.querySelector('body'),
  activeElement: null,
  getElementById: (id) => root.querySelector(`#${id}`),
  querySelector: (selector) => root.querySelector(selector),
  querySelectorAll: (selector) => root.querySelectorAll(selector),
  createElement: (tag) => new El(tag),
  addEventListener: (type, fn) => (documentListeners[type] ||= []).push(fn),
  dispatchEvent: (event) => { for (const fn of documentListeners[event.type] || []) fn(event); return true; }
};
document.activeElement = document.body;
Object.defineProperty(root, 'lang', { get() { return this.attrs.lang; }, set(value) { this.attrs.lang = value; } });
globalThis.Node = { TEXT_NODE: 3 };
globalThis.location = { pathname: '/', search: '', hash: '', host: 'localhost:3000' };
globalThis.history = { replaceState: (_state, _title, address) => { location.pathname = new URL(address, 'http://localhost').pathname; } };
globalThis.window = { addEventListener() {} };
// The guide's code demo ticks every second: not here.
globalThis.setInterval = () => 0;

// --- The network ---

const requests = []; // Every request of the page, as { url, init }.
let reading = 0; // Dictionaries and word lists being read from the disk right now.
const apiCalls = () => requests.filter((r) => r.url.startsWith('/api/'));
// How /api/v1/breach-check answers the next request: a function of the request's body.
let answerBreach;
const sha1 = (text) => createHash('sha1').update(text).digest('hex').toUpperCase();
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const notFound = () => json({ suffixes: [{ suffix: '0'.repeat(35), count: 3 }] });
const foundAs = (password, count) => () => json({ suffixes: [{ suffix: sha1(password).slice(5), count }] });

globalThis.fetch = async (url, init) => {
  requests.push({ url: String(url), init });
  if (String(url).startsWith('/api/v1/breach-check')) return answerBreach(JSON.parse(init.body));
  if (/^\/(locales|words)\/\w+\.(json|txt)$/.test(url)) {
    reading++;
    try {
      return new Response(await readFile(new URL(`../public${url}`, import.meta.url)));
    } finally {
      reading--;
    }
  }
  throw new Error(`a request the page should not make: ${url}`);
};

// --- The page ---

const $ = (id) => document.getElementById(id);
// The page's timers are the test's to move: the analysis waits 250 ms for a pause in the typing,
// and pause() is that pause. What the page awaits (a dictionary, the breach answer) is real work
// of a few promises and a file read: settle() gives it real time.
const realSetTimeout = globalThis.setTimeout;
mock.timers.enable({ apis: ['setTimeout'] });
const moment = () => new Promise((resolve) => realSetTimeout(resolve, 10));
async function settle() {
  await moment();
  for (let i = 0; i < 500 && reading > 0; i++) await moment();
  await moment();
}
const pause = async () => {
  mock.timers.tick(300);
  await settle();
};

let field;
/** The visitor types: one trusted «input» per key, then a pause long enough for the analysis. */
async function type(text, { from = '' } = {}) {
  if (document.activeElement !== field) field.focus();
  for (let i = from.length + 1; i <= text.length; i++) {
    field.value = text.slice(0, i);
    field.act('input');
  }
  await pause();
}
/** Types every beginning of the password with a pause after each: what a slow typist does. */
async function typeSlowly(text) {
  if (document.activeElement !== field) field.focus();
  for (let i = 1; i <= text.length; i++) {
    field.value = text.slice(0, i);
    field.act('input');
    await pause();
  }
}
/** A click the page answers after some work of its own (the generator, the language menu). */
async function press(el) {
  el.act('click');
  await settle();
  await pause();
}
async function clearField() {
  field.value = '';
  field.act('input');
  await settle();
}
const historyLines = () => $('history-list').children.filter((li) => li.classList.contains('history-item')).length;
const slot = () => ({
  button: !$('breach-ask').hidden,
  answer: $('breach-badge').hidden ? null : $('breach-badge').textContent,
  nist: $('nist-badge').hidden ? null : $('nist-badge').textContent
});

const GOOD = 'correct horse battery staple'; // Long enough for NIST, nothing the analysis objects to.
let ru;
let en;

before(async () => {
  ru = JSON.parse(await readFile(new URL('../public/locales/ru.json', import.meta.url), 'utf8'));
  en = JSON.parse(await readFile(new URL('../public/locales/en.json', import.meta.url), 'utf8'));
  await import('../public/app.js');
  field = $('password-input');
  await settle(); // The word list the page asks for at start.
});

beforeEach(async () => {
  answerBreach = notFound;
  await clearField();
  $('btn-clear-history').click();
  // No result in the generator: with one, a language switch makes it again and puts the new
  // password into the field (generator.js) — another password, so another breach slot.
  delete $('gen-result').dataset.password;
  document.activeElement = document.body;
  requests.length = 0;
});

describe('the page starts (public/app.js on public/index.html)', () => {
  it('with the breach slot empty: no button, no answer, no NIST tag', () => {
    assert.deepEqual(slot(), { button: false, answer: null, nist: null });
    assert.equal(apiCalls().length, 0);
  });

  it('with the words of the dictionary on the button', async () => {
    await type('abc');
    assert.equal($('breach-check').textContent, 'Проверить');
    assert.equal($('breach-check').getAttribute('aria-label'), 'Утечки: Проверить', 'the name says what is checked');
    assert.equal($('breach-ask-label').textContent, 'Утечки:');
    assert.equal($('breach-check').getAttribute('type'), 'button', 'never the form\'s submit button');
    assert.equal($('breach-check').title, ru.breach_trust);
  });
});

// The prefix of one password says little; the prefixes of «p», «pa», «pas»… taken together give
// the password away letter by letter. So nothing is asked while the visitor types.
describe('nothing about the password leaves the page until the visitor asks', () => {
  it('typing fires no request, whatever the pauses', async () => {
    await typeSlowly('Tr0ub4dor&3x');
    assert.deepEqual(requests, [], 'not one request of any kind');
    assert.notEqual($('entropy').textContent, '\u2014', 'the analysis is there');
    assert.deepEqual({ button: slot().button, answer: slot().answer }, { button: true, answer: null });
  });

  it('leaving the field, Enter and «Show» fire none', async () => {
    await type(GOOD);
    $('toggle-visibility').act('click');
    field.form.act('submit');
    field.blur();
    await pause();
    assert.equal(apiCalls().length, 0);
    assert.equal(slot().button, true);
  });

  it('a generated password fires none, and waits for the button like a typed one', async () => {
    for (let i = 0; i < 3; i++) {
      await press($('btn-generate'));
    }
    assert.ok([...field.value].length >= 12, 'the generator put its password into the field');
    assert.equal(apiCalls().length, 0);
    assert.deepEqual({ button: slot().button, answer: slot().answer }, { button: true, answer: null });
  });

  it('an advice put into the field fires none', async () => {
    await type('password1');
    const use = $('recommendations-list').querySelector('button');
    assert.ok(use, 'a weak password gets advice');
    await press(use);
    assert.notEqual(field.value, 'password1');
    assert.equal(apiCalls().length, 0);
  });
});

describe('the breach button', () => {
  it('fires exactly one request: five characters of the SHA-1 and the language, nothing else', async () => {
    await type(GOOD);
    $('breach-check').act('click');
    await settle();
    assert.equal(apiCalls().length, 1);
    const [{ url, init }] = apiCalls();
    assert.equal(url, '/api/v1/breach-check');
    assert.equal(init.method, 'POST');
    assert.deepEqual(JSON.parse(init.body), { hashPrefix: sha1(GOOD).slice(0, 5), lang: 'ru' });
    assert.ok(!init.body.includes(GOOD));
    assert.deepEqual(slot(), { button: false, answer: ru.breach_safe, nist: ru.nist_compliant });
  });

  it('asks about the password as it stands at the click, typed a moment ago or not', async () => {
    field.focus();
    field.value = GOOD;
    field.act('input'); // No pause: the analysis has not run yet.
    $('breach-check').act('click');
    await settle();
    assert.deepEqual(apiCalls().map((r) => JSON.parse(r.init.body).hashPrefix), [sha1(GOOD).slice(0, 5)]);
    assert.equal(slot().answer, ru.breach_safe);
  });

  it('does not ask twice while the answer is on its way', async () => {
    let release;
    answerBreach = () => new Promise((resolve) => { release = () => resolve(notFound()); });
    await type(GOOD);
    $('breach-check').act('click');
    await settle();
    assert.deepEqual({ button: slot().button, answer: slot().answer }, { button: true, answer: ru.breach_checking });
    assert.equal($('breach-check').getAttribute('aria-disabled'), 'true');
    $('breach-check').act('click');
    $('breach-check').act('click');
    await settle();
    assert.equal(apiCalls().length, 1);
    release();
    await settle();
    assert.equal(slot().answer, ru.breach_safe);
  });

  it('names a found password, puts «change it» first and says NIST is not met', async () => {
    await type(GOOD);
    answerBreach = foundAs(GOOD, 1234);
    $('breach-check').act('click');
    await settle();
    assert.equal(slot().answer, ru.breach_found.replace('{count}', (1234).toLocaleString('ru-RU')));
    assert.equal(slot().button, false);
    assert.equal(slot().nist, ru.nist_noncompliant);
    assert.equal($('nist-badge').title, ru.nist_reason_breached);
    assert.equal($('recommendations').hidden, false);
    assert.equal(apiCalls().length, 1);
  });

  it('editing the field brings the button back and takes the answer away, with no request', async () => {
    await type(GOOD);
    $('breach-check').act('click');
    await settle();
    assert.equal(slot().answer, ru.breach_safe);
    await type(`${GOOD}!`, { from: GOOD });
    assert.deepEqual(slot(), { button: true, answer: null, nist: null });
    assert.equal(apiCalls().length, 1, 'the one of the click');
  });

  it('drops an answer about a password the visitor has typed over', async () => {
    let release;
    answerBreach = () => new Promise((resolve) => { release = () => resolve(foundAs(GOOD, 5)()); });
    await type(GOOD);
    $('breach-check').act('click');
    await settle();
    await type(`${GOOD}?`, { from: GOOD });
    release();
    await settle();
    assert.deepEqual(slot(), { button: true, answer: null, nist: null });
  });

  it('keeps the button when the service did not answer, and never reads that as «not found»', async () => {
    await type(GOOD);
    for (const failing of [
      () => json({ error: 'unavailable', suffixes: [] }),
      () => { throw new TypeError('Failed to fetch'); },
      () => new Response('<html>502</html>', { status: 502 })
    ]) {
      answerBreach = failing;
      $('breach-check').act('click');
      await settle();
      assert.deepEqual(slot(), { button: true, answer: ru.breach_unavailable, nist: null });
    }
    // The button is there to try again.
    answerBreach = notFound;
    $('breach-check').act('click');
    await settle();
    assert.deepEqual(slot(), { button: false, answer: ru.breach_safe, nist: ru.nist_compliant });
    assert.equal(apiCalls().length, 4);
  });

  it('moves the focus to the answer when the button goes from under it', async () => {
    await type(GOOD);
    $('breach-check').focus();
    $('breach-check').act('click');
    await settle();
    assert.equal(document.activeElement, $('breach-badge'));
    assert.equal($('breach-badge').getAttribute('role'), 'status');
  });
});

describe('the NIST tag', () => {
  it('says «not compliant» at once when the length alone fails — that needs no one\'s answer', async () => {
    await type('Tr0ub4dor&3');
    assert.equal(slot().nist, ru.nist_noncompliant);
    assert.equal($('nist-badge').title, ru.nist_reason_length);
    assert.equal(apiCalls().length, 0);
  });

  it('says nothing about a long password until the breach check has answered', async () => {
    await type(GOOD);
    assert.equal(slot().nist, null, 'no «compliant» without the comparison the standard asks for');
    $('breach-check').act('click');
    await settle();
    assert.equal(slot().nist, ru.nist_compliant);
  });

  it('is gone the moment the field changes, before the next analysis', async () => {
    await type(GOOD);
    $('breach-check').act('click');
    await settle();
    field.value = `${GOOD}1`;
    field.act('input');
    assert.equal(slot().nist, null);
    await pause();
    assert.equal(slot().nist, null);
  });
});

describe('a language switch', () => {
  it('words the answer again and asks the server nothing', async () => {
    await type(GOOD);
    answerBreach = foundAs(GOOD, 7);
    $('breach-check').act('click');
    await settle();
    requests.length = 0;

    await press(document.querySelector('#lang-menu [data-lang="en"]'));
    assert.equal(document.documentElement.lang, 'en');
    assert.deepEqual(requests.map((r) => r.url).filter((url) => url.startsWith('/api/')), []);
    assert.deepEqual(slot(), { button: false, answer: en.breach_found.replace('{count}', '7'), nist: en.nist_noncompliant });

    await type(`${GOOD}.`, { from: GOOD });
    assert.equal($('breach-check').textContent, 'Check');
    assert.equal($('breach-check').getAttribute('aria-label'), 'Breaches: Check');

    await press(document.querySelector('#lang-menu [data-lang="ru"]'));
    assert.equal(document.documentElement.lang, 'ru');
    assert.equal($('breach-check').textContent, 'Проверить');
    assert.equal(apiCalls().length, 0);
  });

  it('asks nothing when the generator makes its password again in the new language', async () => {
    await press($('btn-generate'));
    const first = field.value;
    await press(document.querySelector('#lang-menu [data-lang="en"]'));
    assert.notEqual(field.value, first, 'a new password of the generator');
    assert.equal(apiCalls().length, 0);
    assert.deepEqual({ button: slot().button, answer: slot().answer }, { button: true, answer: null });
    await press(document.querySelector('#lang-menu [data-lang="ru"]'));
    assert.equal(apiCalls().length, 0);
  });
});

// The history is the page's memory of what was checked. It took a line on every pause in the
// typing: ten lines of the growing beginnings of one password.
describe('the history', () => {
  it('takes nothing while the visitor types, pauses included', async () => {
    await typeSlowly('Tr0ub4dor');
    assert.equal(historyLines(), 0);
  });

  it('takes the password on Enter, once', async () => {
    await type(GOOD);
    const event = field.form.act('submit');
    assert.equal(event.defaultPrevented, true, 'the form is never sent');
    assert.equal(historyLines(), 1);
    field.form.act('submit');
    field.blur();
    assert.equal(historyLines(), 1, 'the same password is not written twice in a row');
  });

  it('takes it when the field loses the focus — but not to «Show», which hands the focus back', async () => {
    await type(GOOD);
    $('toggle-visibility').focus();
    assert.equal(historyLines(), 0);
    field.focus();
    $('breach-check').focus();
    assert.equal(historyLines(), 1);
  });

  it('takes it on the breach button, analysed or not yet', async () => {
    field.focus();
    field.value = GOOD;
    field.act('input');
    $('breach-check').act('click');
    await settle();
    assert.equal(historyLines(), 1);
  });

  it('takes a password the page itself put into the field — the generator\'s — at once', async () => {
    await press($('btn-generate'));
    await press($('btn-generate'));
    assert.equal(historyLines(), 2);
  });

  it('holds whole passwords only: one line for one typed password, however it was typed', async () => {
    await typeSlowly('battery');
    await type('battery staple 42', { from: 'battery' });
    field.blur();
    assert.equal(historyLines(), 1);
  });
});

// Closed, the history panel and the trainer are off the screen but were still in the tab order
// and read by a screen reader: seven invisible stops for the Tab key. styles.css hides them now
// (test/pages.test.js reads that rule); the scripts move the focus with them.
describe('the panels that open over the page', () => {
  const sidebar = () => $('history-sidebar');
  const modal = () => $('trainer-modal');
  const esc = () => document.dispatchEvent({ type: 'keydown', key: 'Escape', preventDefault() {} });

  it('the history button says whether its panel is open; the focus goes in and comes back', () => {
    const opener = $('btn-toggle-history-outer');
    assert.equal(opener.getAttribute('aria-expanded'), 'false');
    assert.equal(opener.getAttribute('aria-controls'), 'history-sidebar');
    opener.focus();
    opener.act('click');
    assert.equal(sidebar().classList.contains('open'), true);
    assert.equal(opener.getAttribute('aria-expanded'), 'true');
    assert.equal(document.activeElement, $('btn-toggle-history'), 'into the panel');

    $('btn-toggle-history').act('click');
    assert.equal(sidebar().classList.contains('open'), false);
    assert.equal(opener.getAttribute('aria-expanded'), 'false');
    assert.equal(document.activeElement, opener, 'back to the button that opened it');

    opener.act('click');
    opener.act('click');
    assert.equal(sidebar().classList.contains('open'), false, 'the same button closes it');
  });

  it('closing the history does not take the focus from elsewhere', async () => {
    $('btn-toggle-history-outer').act('click');
    field.focus();
    esc();
    assert.equal(sidebar().classList.contains('open'), false);
    assert.equal(document.activeElement, field);
  });

  it('the trainer is a dialog with a name, and the page behind it is inert while it is open', async () => {
    const dialog = modal().querySelector('.modal-content');
    assert.equal(dialog.getAttribute('role'), 'dialog');
    assert.equal(dialog.getAttribute('aria-modal'), 'true');
    assert.equal(dialog.getAttribute('aria-labelledby'), 'trainer-title');
    assert.equal($('trainer-title').tagName, 'H2');

    $('btn-train').act('click');
    assert.equal(modal().classList.contains('open'), false, 'no password, no trainer');

    await type(GOOD);
    $('btn-train').focus();
    $('btn-train').act('click');
    assert.equal(modal().classList.contains('open'), true);
    assert.equal(document.activeElement, $('trainer-close'), 'the focus is inside the dialog');
    const behind = document.body.children.filter((el) => el !== modal() && el.tagName !== 'SCRIPT');
    assert.ok(behind.length >= 3 && behind.includes(sidebar()));
    assert.ok(behind.every((el) => el.inert === true), 'the rest of the page takes no focus');
    assert.equal(modal().inert, false);
    assert.equal($('trainer-display').textContent, GOOD);

    $('trainer-close').act('click');
    assert.equal(modal().classList.contains('open'), false);
    assert.ok(behind.every((el) => el.inert === false));
    assert.equal(document.activeElement, $('btn-train'), 'the focus is back where it was');
  });

  it('a closed trainer keeps nothing of the password, and its timer is stopped', async () => {
    await type(GOOD);
    $('btn-train').act('click');
    mock.timers.tick(5000); // The five seconds the password is shown for.
    assert.equal($('trainer-display').hidden, true);
    $('trainer-input').value = GOOD.slice(0, 7);
    $('trainer-input').act('input');
    assert.equal($('trainer-chars').children.length, [...GOOD].length);

    esc();
    assert.equal(modal().classList.contains('open'), false);
    assert.equal($('trainer-display').textContent, '', 'the password is not left in the closed dialog');
    assert.equal($('trainer-input').value, '');
    assert.equal($('trainer-chars').children.length, 0);
    assert.equal($('trainer-result').textContent, '');

    // Opened again within the five seconds of a start that was closed: the old timer would have
    // hidden the password early.
    $('btn-train').act('click');
    mock.timers.tick(3000);
    esc();
    $('btn-train').act('click');
    mock.timers.tick(3000);
    assert.equal($('trainer-display').hidden, false, 'three seconds into the second start, still shown');
    assert.equal($('trainer-display').textContent, GOOD);
    mock.timers.tick(2000);
    assert.equal($('trainer-display').hidden, true);
    esc();
  });
});
