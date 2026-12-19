import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

// public/i18n.js when its dictionary does not come. The page is a file with its words in it
// (public/index.html in Russian, the built /en/ and /uz/ in theirs), so a failed request for
// /locales/<lang>.json must leave those words alone. Until 1.13.0 it wrote the key of every
// marked element over its text: «hero_lead», «btn_show»… across the whole page.

class El {
  constructor(props = {}) {
    Object.assign(this, { textContent: '', dataset: {}, hidden: false }, props);
    this.attributes = { ...props.attributes };
    this.listeners = {};
  }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  getAttribute(name) { return this.attributes[name] ?? null; }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  // A click as the browser makes it: the listeners run, and unless one of them prevented the
  // default the link is followed.
  click() {
    const event = { type: 'click', defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
    const ran = (this.listeners.click || []).map((fn) => fn(event));
    if (!event.defaultPrevented) this.followed = (this.followed ?? 0) + 1;
    return Promise.all(ran);
  }
}

globalThis.Node = { TEXT_NODE: 3 };

// Real time, whatever a test does to the timers: waits for what the module awaits (a file read).
const realSetTimeout = globalThis.setTimeout;
const moment = (ms = 5) => new Promise((resolve) => realSetTimeout(resolve, ms));
async function until(condition) {
  for (let i = 0; i < 400 && !condition(); i++) await moment();
  await moment();
}

let page;
let dispatched;
let answer; // How the network answers a request for a dictionary: (lang) => Response, or it throws.
let asked;

const dictionary = async (lang) => new Response(await readFile(new URL(`../public/locales/${lang}.json`, import.meta.url)));
const failures = {
  'the request fails (no network)': () => { throw new TypeError('Failed to fetch'); },
  'the server answers 500': () => new Response('{"error":"down"}', { status: 500, headers: { 'Content-Type': 'application/json' } }),
  'an error page comes with 404': () => new Response('<!doctype html><title>404</title>', { status: 404 }),
  'something that is not JSON comes with 200': () => new Response('<!doctype html><title>Sign in to the Wi-Fi</title>'),
  'null comes with 200': () => new Response('null')
};

function buildPage(path = '/') {
  const el = {
    lead: new El({ textContent: 'Сделаем пароль стойким', dataset: { i18n: 'page_title' } }),
    check: new El({ textContent: 'Проверить', dataset: { i18n: 'breach_check' } }),
    field: new El({ placeholder: 'Введите пароль по памяти', dataset: { i18nPlaceholder: 'trainer_placeholder' } }),
    close: new El({ textContent: '\u00d7', dataset: { i18nLabel: 'aria_close' }, attributes: { 'aria-label': 'Закрыть' } }),
    thanks: new El({ textContent: 'Сказать спасибо', dataset: { i18n: 'footer_thanks', i18nHref: 'footer_thanks_href' }, attributes: { href: 'https://s.morgunov.tech/thanks' } }),
    code: new El({ textContent: 'RU' }),
    toggle: new El({ attributes: { 'aria-label': 'RU — сменить язык' } }),
    note: new El({ hidden: true }),
    ru: new El({ dataset: { lang: 'ru' } }),
    en: new El({ dataset: { lang: 'en' } }),
    uz: new El({ dataset: { lang: 'uz' } })
  };
  const sets = {
    '[data-i18n]': [el.lead, el.check, el.thanks],
    '[data-i18n-placeholder]': [el.field],
    '[data-i18n-label]': [el.close],
    '[data-i18n-href]': [el.thanks],
    '#lang-menu [data-lang]': [el.ru, el.en, el.uz]
  };
  const ids = { 'lang-code': el.code, 'lang-toggle': el.toggle, 'machine-note': el.note };
  dispatched = [];
  globalThis.document = {
    documentElement: { lang: 'ru' },
    getElementById: (id) => ids[id] ?? null,
    querySelector: () => null,
    querySelectorAll: (selector) => {
      assert.ok(selector in sets, `selector not supported: ${selector}`);
      return sets[selector];
    },
    dispatchEvent: (event) => { dispatched.push(event.type); return true; }
  };
  globalThis.location = { pathname: path, search: '?a=1', hash: '#generator' };
  globalThis.history = { replaceState: (_s, _t, address) => { location.replaced = address; location.pathname = new URL(address, 'http://x').pathname; } };
  asked = [];
  globalThis.fetch = async (url) => {
    const lang = /^\/locales\/(\w+)\.json$/.exec(url)?.[1];
    assert.ok(lang, `a request the module should not make: ${url}`);
    asked.push(lang);
    return answer(lang);
  };
  return el;
}

// A module keeps its dictionary: every case gets a fresh copy.
let copy = 0;
const freshModule = () => import(`../public/i18n.js?copy=${++copy}`);
const words = (el) => ({
  lead: el.lead.textContent,
  check: el.check.textContent,
  placeholder: el.field.placeholder,
  close: el.close.getAttribute('aria-label'),
  thanks: el.thanks.getAttribute('href'),
  toggle: el.toggle.getAttribute('aria-label')
});
const RUSSIAN = {
  lead: 'Сделаем пароль стойким',
  check: 'Проверить',
  placeholder: 'Введите пароль по памяти',
  close: 'Закрыть',
  thanks: 'https://s.morgunov.tech/thanks',
  toggle: 'RU — сменить язык'
};

beforeEach(() => {
  page = buildPage();
  answer = dictionary;
});

describe('the dictionary did not come (public/i18n.js)', () => {
  for (const [what, failing] of Object.entries(failures)) {
    it(`${what}: the page keeps the words it was served with`, async () => {
      answer = failing;
      const { initI18n, t, known, getLang } = await freshModule();
      await initI18n();
      assert.deepEqual(asked, ['ru']);
      assert.deepEqual(words(page), RUSSIAN, 'no key written where a word stood');
      // What a script writes itself comes from the same words.
      assert.equal(t('breach_check'), 'Проверить');
      assert.equal(t('trainer_placeholder'), 'Введите пароль по памяти');
      assert.equal(t('aria_close'), 'Закрыть');
      assert.equal(known('breach_check'), true);
      assert.equal(known('export_breach'), false, 'a word the markup does not hold');
      assert.equal(t('export_breach'), 'export_breach');
      // The rest of the start still happens: the language of the address is the page's.
      assert.equal(getLang(), 'ru');
      assert.equal(document.documentElement.lang, 'ru');
      assert.equal(page.code.textContent, 'RU');
      assert.equal(page.ru.getAttribute('aria-checked'), 'true');
      assert.equal(page.note.hidden, true);
    });
  }

  it('the built /en/ page keeps its English the same way', async () => {
    page = buildPage('/en/');
    page.check.textContent = 'Check';
    page.close.setAttribute('aria-label', 'Close');
    answer = failures['the server answers 500'];
    const { initI18n, t, getLang } = await freshModule();
    await initI18n();
    assert.deepEqual(asked, ['en']);
    assert.equal(getLang(), 'en');
    assert.equal(page.check.textContent, 'Check');
    assert.equal(t('breach_check'), 'Check');
    assert.equal(t('aria_close'), 'Close');
    assert.equal(document.documentElement.lang, 'en');
  });

  it('asks again later, and words the page once the dictionary is there', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    let down = true;
    answer = (lang) => (down ? failures['the server answers 500']() : dictionary(lang));
    const { initI18n, t: translate } = await freshModule();
    await initI18n();
    assert.deepEqual(asked, ['ru']);

    t.mock.timers.tick(1999);
    assert.deepEqual(asked, ['ru'], 'not before two seconds');
    t.mock.timers.tick(1);
    await until(() => asked.length === 2);
    assert.deepEqual(asked, ['ru', 'ru'], 'the second request, still failing');
    assert.deepEqual(words(page), RUSSIAN);
    assert.deepEqual(dispatched, []);

    down = false;
    t.mock.timers.tick(6000);
    await until(() => dispatched.length > 0);
    assert.deepEqual(asked, ['ru', 'ru', 'ru']);
    assert.deepEqual(dispatched, ['langchange'], 'the scripts draw their own words again');
    assert.equal(translate('export_breach', { value: 'x' }), 'Утечки: x');
    assert.equal(page.toggle.getAttribute('aria-label'), 'RU — сменить язык');

    t.mock.timers.tick(60_000);
    await moment(30);
    assert.deepEqual(asked, ['ru', 'ru', 'ru'], 'and no more requests after that');
  });

  it('gives up after three more tries', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    answer = failures['the request fails (no network)'];
    const { initI18n } = await freshModule();
    await initI18n();
    for (const wait of [2000, 6000, 15000, 60_000, 600_000]) {
      t.mock.timers.tick(wait);
      await moment(10);
    }
    assert.equal(asked.length, 4, 'the first request and three more');
    assert.deepEqual(words(page), RUSSIAN);
  });
});

describe('the dictionary came', () => {
  it('the words are the dictionary\'s', async () => {
    const ru = JSON.parse(await readFile(new URL('../public/locales/ru.json', import.meta.url), 'utf8'));
    page.check.textContent = 'old word';
    const { initI18n, t, known } = await freshModule();
    await initI18n();
    assert.equal(page.check.textContent, ru.breach_check);
    assert.equal(page.lead.textContent, ru.page_title);
    assert.equal(page.field.placeholder, ru.trainer_placeholder);
    assert.equal(page.thanks.getAttribute('href'), ru.footer_thanks_href);
    assert.equal(known('export_breach'), true);
    assert.equal(t('no_such_key'), 'no_such_key');
  });
});

// On /, /en/ and /uz/ the menu switches the language in place. Without the dictionary of the
// language picked there is nothing to switch to — but its page is a file, and the item is a
// link to it: the click is given back to the browser.
describe('a switch of the language whose dictionary does not come', () => {
  for (const [what, failing] of Object.entries(failures)) {
    it(`${what}: the link is followed, the page stays as it was`, async () => {
      const { initI18n, getLang, t } = await freshModule();
      await initI18n();
      const russian = words(page);
      answer = (lang) => (lang === 'en' ? failing() : dictionary(lang));

      await page.en.click();
      assert.deepEqual(asked, ['ru', 'en']);
      assert.equal(page.en.followed, 1, 'the browser follows the link to /en/, once');
      assert.equal(getLang(), 'ru');
      assert.equal(location.replaced, undefined, 'the address is the browser\'s to change');
      assert.equal(document.documentElement.lang, 'ru');
      assert.deepEqual(words(page), russian, 'not a word changed');
      assert.equal(t('breach_check'), 'Проверить');
      assert.deepEqual(dispatched, []);
    });
  }

  it('the next click on the same item tries in place again', async () => {
    const { initI18n, getLang } = await freshModule();
    await initI18n();
    let down = true;
    answer = (lang) => (lang === 'en' && down ? failures['the server answers 500']() : dictionary(lang));
    await page.en.click();
    assert.equal(page.en.followed, 1);
    down = false;
    await page.en.click();
    assert.equal(page.en.followed, 1, 'not followed this time');
    assert.equal(getLang(), 'en');
  });

  it('with the dictionary the switch happens in place, and the address follows', async () => {
    const en = JSON.parse(await readFile(new URL('../public/locales/en.json', import.meta.url), 'utf8'));
    const { initI18n, getLang } = await freshModule();
    await initI18n();
    await page.en.click();
    assert.equal(page.en.followed, undefined, 'no page load');
    assert.equal(getLang(), 'en');
    assert.equal(location.replaced, '/en/?a=1#generator');
    assert.equal(page.check.textContent, en.breach_check);
    assert.equal(page.toggle.getAttribute('aria-label'), `EN — ${en.chrome_change_language}`);
    assert.deepEqual(dispatched, ['langchange']);
  });

  it('the dictionary of an earlier pick that arrives late is dropped', async () => {
    const { initI18n, getLang } = await freshModule();
    await initI18n();
    let releaseEn;
    answer = (lang) => (lang === 'en' ? new Promise((resolve) => { releaseEn = async () => resolve(await dictionary('en')); }) : dictionary(lang));
    const first = page.en.click();
    await until(() => asked.includes('en'));
    await page.uz.click();
    assert.equal(getLang(), 'uz');
    await releaseEn();
    await first;
    assert.equal(getLang(), 'uz', 'the later pick stands');
    assert.equal(location.pathname, '/uz/');
  });
});
