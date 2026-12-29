import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import nodePath from 'node:path';
import { fileURLToPath } from 'node:url';

import { onRequestPost as analyze } from '../functions/api/v1/analyze.js';
import { onRequestPost as breachCheck } from '../functions/api/v1/breach-check.js';
import { onRequest as sitemapFunction } from '../functions/sitemap.xml.js';
import { onRequest as middleware, technicalHostRedirect } from '../functions/_middleware.js';
import { build, checkFindings, rewrite } from '../scripts/locale-pages.mjs';
import { bodyRules, pages } from '../scripts/locales.mjs';
import { clearCache } from '../src/breachCheck.js';
import { SECURITY_HEADERS, STRICT_TRANSPORT_SECURITY } from '../src/headers.js';
import { app } from '../src/server.js';

// What Cloudflare Pages serves in production: functions/ for the API and
// public/ with the headers from public/_headers.

function post(handler, body, headers = { 'Content-Type': 'application/json' }) {
  const request = new Request('https://good-pass.morgunov.tech/api/v1/x', {
    method: 'POST',
    headers,
    body: typeof body === 'string' ? body : JSON.stringify(body)
  });
  return handler({ request });
}

// The design system's fonts by the hash of their bytes (see «styles and fonts are files of this origin»).
const FONTS = {
  'plex-mono-cyr-400.woff2': '9836f315',
  'plex-mono-cyr-500.woff2': 'caa0275b',
  'plex-mono-latin-400.woff2': 'bb87500e',
  'plex-mono-latin-500.woff2': 'd32f0e07',
  'plex-sans-cyr-400.woff2': 'e24ab12d',
  'plex-sans-cyr-400-italic.woff2': '1cff7334',
  'plex-sans-cyr-500.woff2': '36c96e59',
  'plex-sans-cyr-600.woff2': '76fa1c68',
  'plex-sans-cyr-600-italic.woff2': 'bd917e66',
  'plex-sans-latin-400.woff2': '24828974',
  'plex-sans-latin-400-italic.woff2': '7a4e432a',
  'plex-sans-latin-500.woff2': '4d42c785',
  'plex-sans-latin-600.woff2': '90d9c226',
  'plex-sans-latin-600-italic.woff2': 'e24fdbeb'
};

describe('Pages Function: POST /api/v1/analyze', () => {
  it('analyzes a valid password', async () => {
    const res = await post(analyze, { password: 'TestPassword123!' });
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type'), /application\/json/);
    const body = await res.json();
    assert.ok(body.scoreLabel);
    assert.equal(typeof body.entropyBits, 'number');
    assert.ok(Array.isArray(body.strengths));
    assert.ok(Array.isArray(body.recommendations));
  });

  it('answers like the Express server', async () => {
    const server = app.listen(0);
    try {
      await new Promise((resolve) => server.once('listening', resolve));
      const { port } = server.address();
      // Passwords without recommendations: those carry random examples.
      const bodies = [];
      for (const lang of [undefined, 'en']) {
        for (const password of ['X$k9Lm!2qW@7nRtP-ZvBc3Fg8Jh', '', 5, 'A'.repeat(200)]) {
          bodies.push(JSON.stringify({ password, lang }));
        }
      }
      // Bodies that never reach the handler: over 5 kB, malformed JSON.
      bodies.push(JSON.stringify({ password: 'a'.repeat(6000) }), '{"password":');

      for (const acceptLanguage of ['ru-RU,ru;q=0.9', 'en-US,en;q=0.9']) {
        const headers = { 'Content-Type': 'application/json', 'Accept-Language': acceptLanguage };
        for (const body of bodies) {
          const viaExpress = await fetch(`http://localhost:${port}/api/v1/analyze`, { method: 'POST', headers, body });
          const viaPages = await post(analyze, body, headers);
          assert.equal(viaPages.status, viaExpress.status, body.slice(0, 40));
          assert.deepEqual(await viaPages.json(), await viaExpress.json(), body.slice(0, 40));
        }
      }
    } finally {
      server.close();
    }
  });

  // What a request says about its body, read the same way by both: the media type exactly and in
  // any letter case, UTF-8 only, an object or an array only. Each row answered differently in
  // production and locally until 1.13.0.
  it('answers like the Express server whatever the body is said to be', async () => {
    const server = app.listen(0);
    try {
      await new Promise((resolve) => server.once('listening', resolve));
      const { port } = server.address();
      const good = '{"password":"X$k9Lm!2qW@7nRtP-ZvBc3Fg8Jh"}'; // No recommendations: those are random.
      const json = 'application/json';
      const rows = [
        // [what it shows, Content-Type, body, the status both give]
        ['the media type in capitals', 'Application/JSON', good, 200],
        ['the charset in capitals', 'application/json; charset=UTF-8', good, 200],
        ['a quoted charset', 'application/json;charset="utf-8"', good, 200],
        ['no body', json, '', 400],
        ['null', json, 'null', 400],
        ['a string', json, '"abc"', 400],
        ['a number', json, '5', 400],
        ['an array', json, '[1]', 400],
        ['another type that contains «application/json»', 'application/json-patch+json', good, 400],
        ['text/plain', 'text/plain', good, 400],
        ['no Content-Type', undefined, good, 400],
        ['a charset that is not UTF-8', 'application/json; charset=latin1', good, 415],
        ['UTF-16', 'application/json; charset=utf-16', good, 415],
        ['an unsupported charset and a broken body', 'application/json; charset=latin1', '{"password":', 415]
      ];
      for (const [handler, path, body] of [[analyze, 'analyze', good], [breachCheck, 'breach-check', '{"hashPrefix":"XYZ"}']]) {
        for (const [what, type, rowBody, status] of rows) {
          // The breach check gets its own body where the row sends the good one; XYZ is not a
          // prefix, so nothing is asked of HIBP and a body that was read answers 400.
          const sent = rowBody === good ? body : rowBody;
          const expected = path === 'breach-check' && status === 200 ? 400 : status;
          // Both languages for one endpoint are enough (the local server lets 60 requests a
          // minute through to a handler, and this file shares that minute).
          for (const acceptLanguage of path === 'analyze' ? ['ru-RU,ru;q=0.9', 'en-US,en;q=0.9'] : ['en-US,en;q=0.9']) {
            const headers = { 'Accept-Language': acceptLanguage, ...(type === undefined ? {} : { 'Content-Type': type }) };
            // A Blob has no type of its own, so no Content-Type is added to a request without one.
            const viaExpress = await fetch(`http://localhost:${port}/api/v1/${path}`, { method: 'POST', headers, body: new Blob([sent]) });
            const viaPages = await handler({ request: new Request(`https://good-pass.morgunov.tech/api/v1/${path}`, { method: 'POST', headers, body: new Blob([sent]) }) });
            assert.equal(viaExpress.status, expected, `Express, ${path}: ${what}`);
            assert.equal(viaPages.status, expected, `Pages, ${path}: ${what}`);
            assert.deepEqual(await viaPages.json(), await viaExpress.json(), `${path}: ${what}`);
          }
        }
      }
    } finally {
      server.close();
    }
  });

  it('answers 415 in plain words to a body that is not UTF-8', async () => {
    const res = await post(analyze, '{"password":"abc"}', { 'Content-Type': 'application/json; charset=windows-1251' });
    assert.equal(res.status, 415);
    assert.deepEqual(await res.json(), { error: 'Unsupported charset: the body must be UTF-8.' });
  });

  it('answers in English when asked, in Russian by default', async () => {
    const en = await (await post(analyze, { password: 'weekly-check-Storm#2045', lang: 'en' })).json();
    assert.equal(en.scoreLabel, 'Excellent');
    assert.equal(en.score, 'excellent');
    assert.doesNotMatch(JSON.stringify(en), /[а-яё]/i);

    const ru = await (await post(analyze, { password: 'weekly-check-Storm#2045' })).json();
    assert.equal(ru.scoreLabel, 'Отличный');
    assert.equal(ru.score, 'excellent');

    const error = await (await post(analyze, { password: 5, lang: 'en' })).json();
    assert.equal(error.error, 'The password must be a string.');
  });

  it('reads the language of an unreadable body from Accept-Language', async () => {
    const headers = { 'Content-Type': 'application/json', 'Accept-Language': 'en-GB,en;q=0.9' };
    const res = await post(analyze, '{"password":', headers);
    assert.equal(res.status, 400);
    assert.equal((await res.json()).error, 'Malformed JSON.');
    const ru = await post(analyze, '{"password":');
    assert.equal((await ru.json()).error, 'Некорректный JSON.');
  });

  it('returns 400 for a non-string password', async () => {
    const res = await post(analyze, { password: 12345 });
    assert.equal(res.status, 400);
    assert.ok((await res.json()).error);
  });

  it('treats a non-JSON body as empty, like express.json()', async () => {
    const res = await post(analyze, 'password=hello', { 'Content-Type': 'text/plain' });
    assert.equal(res.status, 400);
  });

  it('returns 400 for malformed JSON', async () => {
    const res = await post(analyze, '{"password":');
    assert.equal(res.status, 400);
  });

  it('returns 413 for a body over 5 kB', async () => {
    const res = await post(analyze, { password: 'a'.repeat(6000) });
    assert.equal(res.status, 413);
  });

  it('rejects a password longer than 128 characters', async () => {
    const res = await post(analyze, { password: 'A'.repeat(200) });
    assert.equal(res.status, 400);
  });
});

describe('Pages Function: POST /api/v1/breach-check', () => {
  beforeEach(() => clearCache());

  it('sends only the 5-character prefix to HIBP (k-anonymity)', async (t) => {
    const urls = [];
    t.mock.method(globalThis, 'fetch', async (url) => {
      urls.push(String(url));
      return new Response('0018A45C4D1DEF81644B54AB7F969B88D65:3\r\nFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF:0\r\n');
    });

    const res = await post(breachCheck, { hashPrefix: '5baa6' });
    assert.equal(res.status, 200);
    assert.deepEqual(urls, ['https://api.pwnedpasswords.com/range/5BAA6']);
    const body = await res.json();
    assert.deepEqual(body.suffixes[0], { suffix: '0018A45C4D1DEF81644B54AB7F969B88D65', count: 3 });
  });

  it('rejects an invalid prefix without calling HIBP', async (t) => {
    const fetchMock = t.mock.method(globalThis, 'fetch', async () => new Response(''));
    for (const hashPrefix of ['AB', 'GHIJK', '5BAA61E4', undefined]) {
      const res = await post(breachCheck, { hashPrefix });
      assert.equal(res.status, 400);
    }
    assert.equal(fetchMock.mock.callCount(), 0);
  });

  it('reports HIBP being down as unavailable, not as an error status', async (t) => {
    t.mock.method(globalThis, 'fetch', async () => new Response('', { status: 503 }));
    const res = await post(breachCheck, { hashPrefix: 'ABCDE' });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.deepEqual(body.suffixes, []);
    assert.equal(body.error, 'Проверка утечек временно недоступна.');

    const en = await (await post(breachCheck, { hashPrefix: 'ABCDE', lang: 'en' })).json();
    assert.equal(en.error, 'The breach check is temporarily unavailable.');
  });
});

// A PNG of 1200×630 in public/: the size LinkedIn, Telegram and X show in full.
async function assertPreviewPng(url) {
  const prefix = 'https://good-pass.morgunov.tech/';
  assert.ok(url.startsWith(prefix) && url.endsWith('.png'), url);
  const png = await readFile(new URL(`../public/${url.slice(prefix.length)}`, import.meta.url));
  assert.equal(png.toString('ascii', 1, 4), 'PNG', url);
  assert.equal(png.readUInt32BE(16), 1200, url);
  assert.equal(png.readUInt32BE(20), 630, url);
}

const meta = (html, key) => {
  const found = html.match(new RegExp(`<meta (?:property|name)="${key}" content="([^"]*)" />`));
  assert.ok(found, key);
  return found[1];
};

// /en/ is a file, public/en/index.html: a whole page in English, built before deploy by the
// family's scripts/locale-pages.mjs from public/index.html and scripts/locales.mjs (the words of
// public/locales/en.json). No Function rewrites a page while it is served.
describe('The English page, /en/: a built file', () => {
  let indexHtml;
  let enHtml;
  let en;
  let ru;
  const headOf = (page) => page.slice(0, page.indexOf('</head>'));
  const unescape = (value) => value.replaceAll('&lt;', '<').replaceAll('&quot;', '"').replaceAll('&amp;', '&');

  before(async () => {
    indexHtml = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
    enHtml = await readFile(new URL('../public/en/index.html', import.meta.url), 'utf8');
    en = JSON.parse(await readFile(new URL('../public/locales/en.json', import.meta.url), 'utf8'));
    ru = JSON.parse(await readFile(new URL('../public/locales/ru.json', import.meta.url), 'utf8'));
  });

  // What `node scripts/locale-pages.mjs --check` says in CI.
  it('is what the tool builds today from index.html and the English words', async () => {
    const root = fileURLToPath(new URL('..', import.meta.url));
    const { findings, pages } = await build(nodePath.join(root, 'ds.json'));
    assert.deepEqual(findings, []);
    assert.deepEqual(pages.map((page) => [page.lang, page.file, page.missing]), [['en', 'public/en/index.html', []], ['uz', 'public/uz/index.html', []]]);
    assert.deepEqual(checkFindings(root, pages), [], 'run node scripts/locale-pages.mjs --write');
    assert.equal(pages[0].html, enHtml);
    assert.match(enHtml, /^<!DOCTYPE html>\n<!-- Built from public\/index\.html by scripts\/locale-pages\.mjs: /);
    const manifest = JSON.parse(await readFile(new URL('../ds.json', import.meta.url), 'utf8'));
    assert.deepEqual(manifest.locales, { page: 'public/index.html', words: 'scripts/locales.mjs' });
    // ds-sync moves the ?v= pins of the built page with those of the first one; the lint and the
    // chrome check read it like any page.
    for (const list of [manifest.pages, manifest.lint.text, manifest.chrome.pages]) {
      for (const file of ['public/en/index.html', 'public/uz/index.html']) assert.ok(list.includes(file), file);
    }
  });

  it('no Function rewrites a page: functions/ holds the API, the sitemap answer and the middleware', async () => {
    const files = (await readdir(new URL('../functions/', import.meta.url), { recursive: true })).filter((name) => name.endsWith('.js'));
    assert.deepEqual(files.toSorted((x, y) => x.localeCompare(y)), ['_lib/edge.js', '_middleware.js', 'api/v1/analyze.js', 'api/v1/breach-check.js', 'sitemap.xml.js']);
  });

  it('has the English head, and stays out of search engines', () => {
    const head = headOf(enHtml);
    const page = pages.en;
    assert.match(head, /<html lang="en" data-theme="auto">/);
    assert.equal(meta(head, 'robots'), 'noindex', 'the built page keeps the robots meta');
    assert.match(head, /<link rel="canonical" href="https:\/\/good-pass\.morgunov\.tech\/en\/" \/>/);
    assert.match(head, /<link rel="alternate" hreflang="en" href="https:\/\/good-pass\.morgunov\.tech\/en\/" \/>/);
    assert.equal(meta(head, 'og:url'), 'https://good-pass.morgunov.tech/en/');
    assert.equal(meta(head, 'og:title'), page.title);
    assert.equal(meta(head, 'og:description'), page.description);
    assert.equal(meta(head, 'description'), page.description);
    assert.equal(meta(head, 'og:locale'), 'en_US');
    assert.match(meta(head, 'og:image'), /\/og-image-en\.png$/);
    assert.equal(meta(head, 'og:image:alt'), page.imageAlt);
    assert.equal(meta(head, 'og:locale:alternate'), 'ru_RU', 'the other language is the alternate');
    assert.match(head, new RegExp(`<title data-i18n="meta_title">${page.title}</title>`));
    // The English title is the one the page sets for itself.
    assert.equal(page.title, en.meta_title);
    const tags = head.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/, '').match(/<(meta|title)[^>]*>[^<]*/g);
    for (const tag of tags) assert.doesNotMatch(tag, /[а-яё]/i, tag);
    // The description of the JSON-LD block is in the language of the page (the owner's decision
    // of 2026-12-09); its url is the one address of the service and stays.
    const jsonLd = (html) => JSON.parse(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)[1]);
    const [built, first] = [jsonLd(head), jsonLd(indexHtml)];
    assert.equal(built.description, page.description);
    assert.equal(built.url, 'https://good-pass.morgunov.tech/');
    assert.deepEqual({ ...built, description: first.description }, first, 'nothing else in the block changes');
  });

  it('the preview card of /en/ is a 1200×630 PNG', async () => {
    await assertPreviewPng(meta(headOf(enHtml), 'og:image'));
  });

  it('changes nothing in the head but the tags of the language', () => {
    const lines = (page) => headOf(page).split('\n');
    // The built page has one line more: the note of its origin, after the doctype.
    const [was, is] = [lines(indexHtml), lines(enHtml).filter((line) => !line.startsWith('<!-- Built from '))];
    assert.equal(is.length, was.length);
    const changed = was.filter((line, i) => line !== is[i]).map((line) => line.trim());
    const named = [/^<html lang=/, /^<title /, /^<meta name="description"/, /^<link rel="canonical"/, /^<meta property="og:(title|description|url|image|image:alt|locale|locale:alternate)"/, /^"description": /];
    assert.equal(changed.length, 12, changed.join('\n'));
    for (const line of changed) assert.ok(named.some((tag) => tag.test(line)), line);
  });

  it('the body is in English: every marked word is the dictionary\'s', () => {
    const body = enHtml.slice(enHtml.indexOf('</head>'));
    let words = 0;
    for (const [, , key, text] of body.matchAll(/<([a-z][a-z0-9]*)\b[^>]*\sdata-i18n="([^"]+)"[^>]*>([^<]*)<\/\1>/g)) {
      assert.equal(unescape(text), en[key], key);
      words += 1;
    }
    // Every element the first page marks was found: none holds markup the rule would skip.
    assert.equal(words, indexHtml.slice(indexHtml.indexOf('</head>')).match(/\sdata-i18n="/g).length);
    for (const [mark, name] of [['data-i18n-label', 'aria-label'], ['data-i18n-placeholder', 'placeholder']]) {
      const tags = body.match(new RegExp(`<[^>]*\\s${mark}="[^"]+"[^>]*>`, 'g'));
      assert.ok(tags.length > 0, mark);
      for (const tag of tags) {
        const key = new RegExp(`\\s${mark}="([^"]+)"`).exec(tag)[1];
        assert.equal(unescape(new RegExp(`\\s${name}="([^"]*)"`).exec(tag)[1]), en[key], key);
      }
    }
    // The bar: the button shows and names the language, the menu marks it.
    assert.match(body, new RegExp(`id="lang-toggle" aria-label="EN — ${en.chrome_change_language}"><span id="lang-code">EN</span>`));
    assert.deepEqual([...body.matchAll(/role="menuitemradio" aria-checked="true" href="([^"]+)" hreflang="([a-z]+)"/g)].map((m) => m.slice(1)), [['/en/', 'en']]);
    // A reader without JavaScript reads no Russian there: only the author's name in the JSON-LD
    // and «Русский» in the language menu — a language named in its own words, lang="ru".
    const russian = enHtml.replace(/<!--[\s\S]*?-->/g, '').split('\n').filter((line) => /[а-яё]/i.test(line)).map((line) => line.trim());
    assert.deepEqual(russian, ['"name": "Семён Моргунов",', '<a class="v4-menu-item v4-lang-link" role="menuitemradio" aria-checked="false" href="/" hreflang="ru" lang="ru" data-lang="ru">Русский</a>'], russian.join('\n'));
  });

  it('every word the page marks is in both dictionaries; a missing one stops the build', () => {
    const keys = [...indexHtml.matchAll(/\sdata-i18n(?:-label|-placeholder|-href)?="([^"]+)"/g)].map((m) => m[1]);
    for (const key of keys) assert.ok(typeof en[key] === 'string' && typeof ru[key] === 'string', key);
    const { page_title: gone, ...rest } = en;
    assert.ok(gone);
    assert.throws(() => rewrite(indexHtml, bodyRules(rest)), /has no «page_title», which public\/index\.html marks/);
    assert.deepEqual(rewrite(indexHtml, bodyRules(en)).missing, []);
    assert.deepEqual(rewrite('<p>no marks</p>', bodyRules(en)).missing.length, 4, 'a page that lost its marks is reported, not passed');
    assert.throws(() => rewrite('<input data-i18n-placeholder="placeholder_password">', bodyRules(en)), /has no placeholder/);
  });

  it('the Express server serves the same file, and /en moves to /en/ with its query', async () => {
    const server = app.listen(0);
    try {
      await new Promise((resolve) => server.once('listening', resolve));
      const base = `http://localhost:${server.address().port}`;
      const served = await fetch(`${base}/en/`);
      assert.equal(served.status, 200);
      assert.ok(served.headers.get('content-security-policy'));
      assert.equal(served.headers.get('x-robots-tag'), 'noindex');
      assert.equal(served.headers.get('cache-control'), 'no-store', 'a page is never cached, like /');
      assert.equal(await served.text(), enHtml);
      const redirect = await fetch(`${base}/en?ref=linkedin`, { redirect: 'manual' });
      assert.equal(redirect.status, 301);
      assert.equal(redirect.headers.get('location'), '/en/?ref=linkedin');
    } finally {
      server.close();
    }
  });
});

// /uz/ is built the same way from public/locales/uz.json, which scripts/tilmoch.mjs builds from
// ru.json and the translation memory scripts/uz/locales.json (1.9.0). The page says a machine
// translated it: the note under the description is shown there and hidden on / and /en/.
describe('The Uzbek page, /uz/: a built file', () => {
  let uzHtml;
  let uz;
  const unescape = (value) => value.replaceAll('&lt;', '<').replaceAll('&quot;', '"').replaceAll('&amp;', '&');

  before(async () => {
    uzHtml = await readFile(new URL('../public/uz/index.html', import.meta.url), 'utf8');
    uz = JSON.parse(await readFile(new URL('../public/locales/uz.json', import.meta.url), 'utf8'));
  });

  it('has the Uzbek head, and stays out of search engines', () => {
    const head = uzHtml.slice(0, uzHtml.indexOf('</head>'));
    assert.match(head, /<html lang="uz" data-theme="auto">/);
    assert.equal(meta(head, 'robots'), 'noindex');
    assert.match(head, /<link rel="canonical" href="https:\/\/good-pass\.morgunov\.tech\/uz\/" \/>/);
    assert.equal(meta(head, 'og:url'), 'https://good-pass.morgunov.tech/uz/');
    assert.equal(meta(head, 'og:locale'), 'uz_UZ');
    assert.equal(meta(head, 'og:title'), uz.meta_title);
    assert.equal(meta(head, 'description'), pages.uz.description);
    assert.deepEqual([...head.matchAll(/<link rel="alternate" hreflang="([a-z-]+)"/g)].map((m) => m[1]), ['ru', 'en', 'uz', 'x-default']);
  });

  it('shows its own card, the template\'s goodpass-uz, and the alt says what the card says', async () => {
    const head = uzHtml.slice(0, uzHtml.indexOf('</head>'));
    assert.equal(meta(head, 'og:image'), 'https://good-pass.morgunov.tech/og-image-uz.png');
    // The card's line1 is the page's title after the dash: «Parol mustahkamligini tekshirish».
    assert.equal(meta(head, 'og:image:alt'), uz.meta_title);
    assert.match(uz.meta_title, /^Good Pass — parol mustahkamligini tekshirish$/);
    const png = await readFile(new URL('../public/og-image-uz.png', import.meta.url));
    assert.equal(png.subarray(1, 4).toString(), 'PNG');
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630]);
  });

  it('the body is in Uzbek, the menu marks it, and the machine-translation note is shown', () => {
    const body = uzHtml.slice(uzHtml.indexOf('</head>'));
    for (const [, , key, text] of body.matchAll(/<([a-z][a-z0-9]*)\b[^>]*\sdata-i18n="([^"]+)"[^>]*>([^<]*)<\/\1>/g)) {
      assert.equal(unescape(text), uz[key], key);
    }
    assert.match(body, new RegExp(`id="lang-toggle" aria-label="UZ — ${uz.chrome_change_language}"><span id="lang-code">UZ</span>`));
    assert.deepEqual([...body.matchAll(/role="menuitemradio" aria-checked="true" href="([^"]+)" hreflang="([a-z]+)"/g)].map((m) => m.slice(1)), [['/uz/', 'uz']]);
    assert.match(body, /<p class="machine-note" id="machine-note" data-i18n="machine_note">[^<]*Tilmoch[^<]*<\/p>/);
    const russian = uzHtml.replace(/<!--[\s\S]*?-->/g, '').split('\n').filter((line) => /[а-яё]/i.test(line)).map((line) => line.trim());
    assert.deepEqual(russian, ['"name": "Семён Моргунов",', '<a class="v4-menu-item v4-lang-link" role="menuitemradio" aria-checked="false" href="/" hreflang="ru" lang="ru" data-lang="ru">Русский</a>'], russian.join('\n'));
  });

  it('the note stays hidden on / and /en/', async () => {
    for (const file of ['index.html', 'en/index.html']) {
      const html = await readFile(new URL(`../public/${file}`, import.meta.url), 'utf8');
      assert.match(html, /<p class="machine-note" id="machine-note" data-i18n="machine_note" hidden>/, file);
    }
  });

  it('public/locales/uz.json is what scripts/tilmoch.mjs builds from ru.json and the memory', async () => {
    const manifest = JSON.parse(await readFile(new URL('../ds.json', import.meta.url), 'utf8'));
    assert.deepEqual(manifest.translate, [{ from: 'public/locales/ru.json', to: 'public/locales/uz.json', memory: 'scripts/uz/locales.json' }]);
    const { buildDictionary } = await import('../scripts/tilmoch.mjs');
    const ru = JSON.parse(await readFile(new URL('../public/locales/ru.json', import.meta.url), 'utf8'));
    const memory = JSON.parse(await readFile(new URL('../scripts/uz/locales.json', import.meta.url), 'utf8'));
    const { uz: built, missing } = buildDictionary(ru, memory);
    assert.equal(missing.size, 0, 'run node scripts/tilmoch.mjs --translate');
    assert.deepEqual(built, uz);
  });

  it('the Express server serves it, and /uz moves to /uz/ with its query', async () => {
    const server = app.listen(0);
    try {
      await new Promise((resolve) => server.once('listening', resolve));
      const base = `http://localhost:${server.address().port}`;
      const served = await fetch(`${base}/uz/`);
      assert.equal(served.status, 200);
      assert.equal(await served.text(), uzHtml);
      const redirect = await fetch(`${base}/uz?ref=t`, { redirect: 'manual' });
      assert.equal(redirect.status, 301);
      assert.equal(redirect.headers.get('location'), '/uz/?ref=t');
    } finally {
      server.close();
    }
  });
});

// Until 1.13.2 an answer of a Function went out with X-Build alone: Pages applies public/_headers
// to static files only. In production every request under /api/ passes the middleware; `next` below
// is what Pages runs after it — the Function, or the static server where there is none.
describe('The headers of the API: the same in production and locally', () => {
  const site = 'https://good-pass.morgunov.tech';
  const json = { 'Content-Type': 'application/json' };
  const notFound = () => new Response('<!DOCTYPE html>', { status: 404, headers: { 'Content-Type': 'text/html', 'Cache-Control': 'public, max-age=0' } });
  const notAllowed = () => new Response(null, { status: 405 });
  const throughPages = (path, init, answer) => {
    const request = new Request(`${site}${path}`, init);
    return middleware({ request, next: async () => answer({ request }), env: { CF_PAGES_COMMIT_SHA: '70d262f0000' } });
  };
  // The security headers and Cache-Control, without the one that is for https only.
  const compared = (res) => Object.fromEntries([...res.headers].filter(([name]) => /^(?!ratelimit).*policy|^x-(?!powered|build)|^cache-control/.test(name)));
  const expected = {
    ...Object.fromEntries(Object.entries(SECURITY_HEADERS).map(([name, value]) => [name.toLowerCase(), value])),
    'cache-control': 'no-store'
  };

  it('every answer carries them: a result, each refusal of a body, a method or a path with no Function', async () => {
    const server = app.listen(0);
    try {
      await new Promise((resolve) => server.once('listening', resolve));
      const base = `http://localhost:${server.address().port}`;
      const send = (body, headers = json) => ({ method: 'POST', headers, body });
      const rows = [
        // [what it shows, path, request, what answers behind the middleware, status in production, status locally]
        ['a result', '/api/v1/analyze', send('{"password":"abc"}'), analyze, 200, 200],
        ['a refusal by the handler', '/api/v1/analyze', send('{"password":5}'), analyze, 400, 400],
        ['malformed JSON', '/api/v1/analyze', send('{"password":'), analyze, 400, 400],
        ['a body over 5 kB', '/api/v1/analyze', send(JSON.stringify({ password: 'a'.repeat(6000) })), analyze, 413, 413],
        ['a charset that is not UTF-8', '/api/v1/analyze', send('{}', { 'Content-Type': 'application/json; charset=latin1' }), analyze, 415, 415],
        ['the breach check', '/api/v1/breach-check', send('{"hashPrefix":"XYZ"}'), breachCheck, 400, 400],
        // No Function answers these: the static server of Pages does, and Express sends its 404 page.
        ['a GET', '/api/v1/analyze', {}, notFound, 404, 404],
        ['another method', '/api/v1/analyze', { method: 'PUT' }, notAllowed, 405, 404],
        ['/api itself', '/api', {}, notFound, 404, 404]
      ];
      for (const [what, path, init, answer, status, localStatus] of rows) {
        const viaPages = await throughPages(path, init, answer);
        assert.equal(viaPages.status, status, `Pages: ${what}`);
        assert.deepEqual(compared(viaPages), expected, `Pages: ${what}`);
        assert.equal(viaPages.headers.get('strict-transport-security'), STRICT_TRANSPORT_SECURITY, what);
        assert.equal(viaPages.headers.get('x-build'), '70d262f', what);

        const viaExpress = await fetch(`${base}${path}`, init);
        assert.equal(viaExpress.status, localStatus, `Express: ${what}`);
        assert.deepEqual(compared(viaExpress), expected, `Express: ${what}`);
      }
    } finally {
      server.close();
    }
  });

  it('the body, the status and the type of an answer pass unchanged', async () => {
    const init = { method: 'POST', headers: json, body: '{"password":5}' };
    const res = await throughPages('/api/v1/analyze', init, analyze);
    const bare = await analyze({ request: new Request(`${site}/api/v1/analyze`, init) });
    assert.equal(res.status, bare.status);
    assert.equal(res.headers.get('content-type'), bare.headers.get('content-type'));
    assert.equal(await res.text(), await bare.text());
  });

  it('a page keeps what public/_headers gave it', async () => {
    for (const path of ['/', '/en/', '/apixyz']) {
      const res = await throughPages(path, {}, () => new Response('page', { headers: { 'Cache-Control': 'public, max-age=0' } }));
      assert.equal(res.headers.get('cache-control'), 'public, max-age=0', path);
      assert.equal(res.headers.get('x-robots-tag'), null, path);
    }
  });
});

describe('Pages middleware: the technical host redirects', () => {
  it('sends a page on good-pass.pages.dev to the same path on the site', () => {
    for (const [path, location] of [
      ['/', 'https://good-pass.morgunov.tech/'],
      ['/en/?ref=linkedin', 'https://good-pass.morgunov.tech/en/?ref=linkedin']
    ]) {
      const moved = technicalHostRedirect(new Request(`https://good-pass.pages.dev${path}`));
      assert.equal(moved.status, 301, path);
      assert.equal(moved.headers.get('location'), location);
      assert.equal(moved.headers.get('x-robots-tag'), 'noindex');
      assert.equal(moved.headers.get('cache-control'), 'public, max-age=3600');
    }
    assert.equal(technicalHostRedirect(new Request('https://good-pass.pages.dev/', { method: 'HEAD' })).status, 301);
  });

  it('leaves previews, the site and anything but GET and HEAD alone', () => {
    assert.equal(technicalHostRedirect(new Request('https://abc123.good-pass.pages.dev/')), null, 'previews stay');
    assert.equal(technicalHostRedirect(new Request('https://my-copy.pages.dev/')), null, 'a copy on its own pages.dev host stays');
    assert.equal(technicalHostRedirect(new Request('https://good-pass.morgunov.tech/')), null, 'the site stays');
    const apiCall = new Request('https://good-pass.pages.dev/api/v1/analyze', { method: 'POST', body: '{}' });
    assert.equal(technicalHostRedirect(apiCall), null, 'a POST to the API is answered where it was sent');
  });

  it('redirects before any page is served, and passes everything else on', async () => {
    let nextCalls = 0;
    const next = async () => {
      nextCalls += 1;
      return new Response('page');
    };
    const moved = await middleware({ request: new Request('https://good-pass.pages.dev/en/'), next });
    assert.equal(moved.status, 301);
    assert.equal(nextCalls, 0, 'the page is not rendered for a redirect');
    const served = await middleware({ request: new Request('https://good-pass.morgunov.tech/en/'), next, env: {} });
    assert.equal(await served.text(), 'page');
    assert.equal(nextCalls, 1);
    assert.equal(served.headers.get('x-build'), null, 'no commit, no header');
  });

  it('a served page names the commit it was built from (X-Build, seven digits)', async () => {
    const next = async () => new Response('page', { headers: { 'Content-Type': 'text/html' } });
    const served = await middleware({ request: new Request('https://good-pass.morgunov.tech/'), next, env: { CF_PAGES_COMMIT_SHA: 'ABC1234def0123' } });
    assert.equal(served.headers.get('x-build'), 'abc1234');
    assert.equal(served.headers.get('content-type'), 'text/html');
    assert.equal(await served.text(), 'page');
  });

  it('_routes.json sends the pages and every Function there, and no static file', async () => {
    const routes = JSON.parse(await readFile(new URL('../public/_routes.json', import.meta.url), 'utf8'));
    assert.deepEqual(routes.exclude, []);
    assert.ok(!routes.include.includes('/*'), 'static files stay off Functions');
    // A rule is a path where * stands for any rest of it.
    const rules = routes.include.map((rule) => new RegExp(`^${rule.replaceAll('.', '\\.').replaceAll('*', '.*')}$`));
    const matches = (path) => rules.some((rule) => rule.test(path));
    // The two pages (files; the middleware gives them X-Build), and the address of every Function file.
    const paths = ['/', '/en/'];
    const walk = async (dir, prefix) => {
      for (const entry of await readdir(dir, { withFileTypes: true })) {
        // functions/_lib holds modules the Functions import (the family's edge.js), not routes.
        if (entry.isDirectory() && entry.name.startsWith('_')) continue;
        if (entry.isDirectory()) await walk(new URL(`${entry.name}/`, dir), `${prefix}/${entry.name}`);
        else if (!entry.name.startsWith('_')) paths.push(`${prefix}/${entry.name.replace(/\.js$/, '')}`.replace(/\/index$/, ''));
      }
    };
    await walk(new URL('../functions/', import.meta.url), '');
    assert.ok(paths.includes('/api/v1/analyze') && paths.includes('/sitemap.xml'), paths.join(' '));
    for (const path of paths) assert.ok(matches(path), `${path} reaches Functions`);
    for (const path of ['/app.js', '/styles.css', '/locales/en.json', '/og-image.png', '/sw.js', '/probe-64k.bin', '/ds/v1/lang-init.js', '/ds/v1/chrome.js']) {
      assert.ok(!matches(path), `${path} is served without a Function`);
    }
  });
});

describe('Pages static files', () => {
  let server;
  let baseUrl;

  before(async () => {
    server = app.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    baseUrl = `http://localhost:${server.address().port}`;
  });

  after(() => server.close());

  it('_headers sends the same CSP as the Express server', async () => {
    const headers = await readFile(new URL('../public/_headers', import.meta.url), 'utf8');
    const line = headers.split('\n').find((l) => l.trim().startsWith('Content-Security-Policy:'));
    assert.ok(line, 'public/_headers has no Content-Security-Policy');
    const pagesCsp = line.trim().slice('Content-Security-Policy:'.length).trim();

    const res = await fetch(`${baseUrl}/healthz`);
    assert.equal(pagesCsp, res.headers.get('content-security-policy'));
  });

  // Every security header, not the CSP alone: what the local server sends on a page is what
  // public/_headers declares for every path — no header in one place only (until 1.13.0 the
  // local server sent a Permissions-Policy production never had). Strict-Transport-Security is
  // the one the local server keeps for NODE_ENV=production: plain http://localhost has no use for it.
  it('_headers and the Express server send the same security headers', async () => {
    const headers = await readFile(new URL('../public/_headers', import.meta.url), 'utf8');
    const block = headers.match(/^\/\*\n([\s\S]*?)\n\n/m)[1];
    const declared = Object.fromEntries(block.split('\n').map((line) => {
      const at = line.indexOf(':');
      return [line.slice(0, at).trim().toLowerCase(), line.slice(at + 1).trim()];
    }));
    const source = Object.fromEntries(Object.entries(SECURITY_HEADERS).map(([name, value]) => [name.toLowerCase(), value]));
    assert.deepEqual(declared, { ...source, 'strict-transport-security': STRICT_TRANSPORT_SECURITY });
    delete declared['strict-transport-security'];

    const security = /policy|^x-(?!powered)|^strict-transport|^cross-origin/;
    for (const path of ['/', '/en/', '/uz/', '/healthz', '/app.js', '/locales/ru.json']) {
      const res = await fetch(`${baseUrl}${path}`);
      const sent = Object.fromEntries([...res.headers].filter(([name]) => security.test(name)));
      assert.deepEqual(sent, declared, path);
    }
    assert.doesNotMatch(headers, /Permissions-Policy/i);
    for (const file of ['server.js', 'headers.js']) {
      assert.doesNotMatch(await readFile(new URL(`../src/${file}`, import.meta.url), 'utf8'), /Permissions-Policy/i, file);
    }
  });

  // The owner hides the site from search engines while it is not ready
  // (2026-11-25). The next three tests keep that state until it is lifted on
  // purpose: noindex on every path, no sitemap, search=no in the content signals.
  it('_headers and the Express server send noindex on every path', async () => {
    const headers = await readFile(new URL('../public/_headers', import.meta.url), 'utf8');
    // The /* block: from its line to the first blank line.
    const block = headers.match(/^\/\*\n([\s\S]*?)\n\n/m);
    assert.ok(block, 'public/_headers has no /* block');
    assert.match(block[1], /^ {2}X-Robots-Tag: noindex$/m);
    for (const path of ['/', '/en/', '/404.html', '/robots.txt', '/llms.txt', '/healthz']) {
      const res = await fetch(`${baseUrl}${path}`);
      assert.equal(res.headers.get('x-robots-tag'), 'noindex', path);
    }
  });

  it('_headers keeps search engines off the technical pages.dev host', async () => {
    const headers = await readFile(new URL('../public/_headers', import.meta.url), 'utf8');
    assert.match(headers, /^https:\/\/:project\.pages\.dev\/\*\n {2}X-Robots-Tag: noindex$/m);
  });

  it('robots.txt lets crawlers in, names no sitemap, and none is served', async () => {
    // A crawler has to fetch a page to see its noindex: a Disallow would hide
    // that and keep stale results. A sitemap of noindex pages would only ask
    // search engines to index them, so there is none.
    const robots = await (await fetch(`${baseUrl}/robots.txt`)).text();
    assert.match(robots, /^Allow: \/$/m);
    assert.doesNotMatch(robots, /^Disallow:/m);
    assert.doesNotMatch(robots, /^Sitemap:/m);
    assert.equal((await fetch(`${baseUrl}/sitemap.xml`)).status, 404);
    // On Pages a Function owns the address, so the old file never comes back
    // from the asset cache and the 404 is not cached either.
    const viaFunction = sitemapFunction();
    assert.equal(viaFunction.status, 404);
    assert.equal(viaFunction.headers.get('cache-control'), 'no-store');
    assert.equal(viaFunction.headers.get('x-robots-tag'), 'noindex');
  });

  it('robots.txt gives every group the same content signals', async () => {
    const robots = await (await fetch(`${baseUrl}/robots.txt`)).text();
    const groups = robots.split(/\n(?=User-agent:)/).filter((g) => g.startsWith('User-agent:'));
    assert.ok(groups.length >= 1);
    for (const group of groups) {
      assert.match(group, /^Content-Signal: search=no, ai-input=yes, ai-train=yes$/m, group.split('\n')[0]);
    }
    // One signal line per group: AI answers and AI training yes (the owner's
    // decision of 2026-11-24), search no while the site is hidden.
    assert.equal((robots.match(/^Content-Signal:/gm) || []).length, groups.length);
  });

  it('index.html and 404.html carry the noindex meta', async () => {
    for (const page of ['index.html', '404.html']) {
      const html = await readFile(new URL(`../public/${page}`, import.meta.url), 'utf8');
      assert.match(html, /<meta name="robots" content="noindex" \/>/, page);
    }
  });

  it('llms.txt is served as text and links the site, the repository and the author', async () => {
    const res = await fetch(`${baseUrl}/llms.txt`);
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type'), /^text\/plain/);
    const text = await res.text();
    assert.match(text, /^# Good Pass/);
    assert.match(text, /^> /m);
    for (const url of ['https://good-pass.morgunov.tech/', 'https://github.com/morgunovtech/good-pass', 'https://s.morgunov.tech/']) {
      assert.ok(text.includes(`(${url})`), url);
    }
  });

  it('index.html carries the Yandex verification and a valid JSON-LD WebApplication', async () => {
    const html = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
    assert.match(html, /<meta name="yandex-verification" content="a06067ed9ce010f7" \/>/);
    const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
    assert.equal(blocks.length, 1);
    const data = JSON.parse(blocks[0][1]);
    assert.equal(data['@type'], 'WebApplication');
    const canonical = html.match(/<link rel="canonical" href="([^"]+)"/)[1];
    assert.equal(data.url, canonical);
    assert.equal(data.applicationCategory, 'SecurityApplication');
    assert.equal(data.isAccessibleForFree, true);
    assert.deepEqual(data.offers, { '@type': 'Offer', price: '0', priceCurrency: 'USD' });
    assert.deepEqual(data.inLanguage, ['ru', 'en', 'uz']);
    assert.equal(data.sameAs, 'https://github.com/morgunovtech/good-pass');
    // The Person of s.morgunov.tech's own JSON-LD: the same @id joins the two.
    assert.equal(data.author['@id'], 'https://s.morgunov.tech/#person');
    assert.equal(data.author.url, 'https://s.morgunov.tech/');
  });

  it('index.html names its canonical address and a 1200×630 preview image', async () => {
    const html = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
    assert.match(html, /<link rel="canonical" href="https:\/\/good-pass\.morgunov\.tech\/" \/>/);
    assert.match(html, /<meta name="twitter:card" content="summary_large_image" \/>/);
    const image = html.match(/<meta property="og:image" content="https:\/\/good-pass\.morgunov\.tech\/([^"]+)"/);
    assert.ok(image, 'no og:image');
    const png = await readFile(new URL(`../public/${image[1]}`, import.meta.url));
    // PNG signature, then the IHDR chunk with the width and height.
    assert.equal(png.toString('ascii', 1, 4), 'PNG');
    assert.equal(png.readUInt32BE(16), 1200);
    assert.equal(png.readUInt32BE(20), 630);
    assert.match(html, /<link rel="alternate" hreflang="en" href="https:\/\/good-pass\.morgunov\.tech\/en\/" \/>/);
    assert.match(html, /<link rel="alternate" hreflang="x-default" href="https:\/\/good-pass\.morgunov\.tech\/" \/>/);
  });

  it('every element the scripts look up by id is on the page', async () => {
    // generator.js looked for #generator-panel while the page has
    // #panel-generator, so the whole generator was dead from 1.1.0 to 1.2.0.
    const html = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
    const dir = new URL('../public/', import.meta.url);
    for (const file of (await readdir(dir)).filter((f) => f.endsWith('.js') && f !== '404.js')) {
      const js = await readFile(new URL(file, dir), 'utf8');
      for (const [, id] of js.matchAll(/getElementById\('([^']+)'\)/g)) {
        assert.match(html, new RegExp(`\\sid="${id}"`), `${file}: #${id}`);
      }
    }
  });

  for (const page of ['index.html', '404.html']) {
    it(`${page} has nothing inline that the CSP blocks`, async () => {
      const html = await readFile(new URL(`../public/${page}`, import.meta.url), 'utf8');
      assert.doesNotMatch(html, /\sstyle\s*=/i, 'inline style attribute');
      assert.doesNotMatch(html, /<style[\s>]/i, '<style> element');
      // A JSON-LD block is data, not a script: the browser never runs it, so script-src
      // does not apply to it.
      assert.doesNotMatch(html, /<script(?![^>]*\ssrc=)(?![^>]*\stype="application\/ld\+json")[^>]*>/i, 'inline <script>');
      assert.doesNotMatch(html, /\son[a-z]+\s*=/i, 'inline event handler');
    });
  }

  // The family chrome of morgunov.tech (ds/v1/USAGE.md in about-me-page, "Service
  // chrome"): the bar with the service mark, the language and theme menus and the
  // footer are the guide's markup on both pages, styled by components.css.
  for (const page of ['index.html', '404.html']) {
    it(`${page} carries the family chrome`, async () => {
      const html = await readFile(new URL(`../public/${page}`, import.meta.url), 'utf8');
      for (const part of ['<body class="v4-page">', '<a href="#main" class="skip-link"', '<div class="v4-root">', '<header class="v4-bar"',
        '<a class="v4-service" href="https://s.morgunov.tech/">', '<div class="v4-dropdown v4-lang">', '<div class="v4-dropdown v4-theme">',
        '<main id="main"', '<footer class="v4-foot">']) {
        assert.ok(html.includes(part), part);
      }
      assert.deepEqual([...html.matchAll(/data-theme-value="([a-z-]+)"/g)].map((m) => m[1]), ['light', 'dark', 'auto', 'high-contrast']);
      assert.deepEqual([...html.matchAll(/class="v4-menu-item v4-lang-link"[^>]*data-lang="([a-z]+)"/g)].map((m) => m[1]), ['ru', 'en', 'uz']);
      // A language link is a plain link with its hreflang: no rel, so the page it opens gets the referrer.
      assert.deepEqual([...html.matchAll(/<a class="v4-menu-item v4-lang-link"[^>]*\shref="([^"]+)" hreflang="([a-z]+)"/g)].map((m) => [m[1], m[2]]), [['/', 'ru'], ['/en/', 'en'], ['/uz/', 'uz']]);
      assert.ok(html.indexOf('v4-dropdown v4-lang') < html.indexOf('v4-dropdown v4-theme'), 'language, then theme at the edge');
      // fonts → tokens → base → components copies on this origin, pinned by content hash.
      const sheets = [...html.matchAll(/<link rel="stylesheet" href="([^"]+)" \/>/g)].map((m) => m[1]);
      assert.deepEqual(sheets.map((href) => href.replace(/\?v=[0-9a-f]{8}$/, '')),
        ['fonts', 'tokens', 'base', 'components'].map((name) => `/ds/v1/${name}.css`).concat('/styles.css'));
      // The theme is set before the stylesheets arrive; the chrome's script is this origin's file.
      const themeInit = html.search(/<script src="\/ds\/v1\/theme-init\.js\?v=[0-9a-f]{8}"><\/script>/);
      assert.ok(themeInit > 0);
      assert.ok(themeInit < html.indexOf('rel="stylesheet"'));
      assert.match(html, /<script src="\/ds\/v1\/chrome\.js\?v=[0-9a-f]{8}" defer><\/script>/);
    });
  }

  // A page loads nothing from another host (1.14.0): the CSP names none, the styles name none, and
  // every font fonts.css asks for is a copy pinned in ds.json. _headers keeps a font for a year and
  // its address has no ?v=, so new bytes need a new name: a sync that changes a font under its name
  // fails here.
  it('styles and fonts are files of this origin', async () => {
    const read = (path) => readFile(new URL(`../public${path}`, import.meta.url));
    const { files, links } = JSON.parse(await readFile(new URL('../ds.json', import.meta.url), 'utf8'));
    assert.equal(links, undefined, 'ds.json: no file of the layer is loaded from its origin');
    assert.doesNotMatch(SECURITY_HEADERS['Content-Security-Policy'], /https?:/);
    const sheets = ['fonts', 'tokens', 'base', 'components'].map((name) => `/ds/v1/${name}.css`);
    for (const sheet of [...sheets, '/styles.css']) {
      const css = (await read(sheet)).toString().replace(/\/\*[\s\S]*?\*\//g, '');
      assert.doesNotMatch(css, /(?:https?:)?\/\/[^\s'")]+/, `${sheet} names no host`);
    }
    const fonts = [...(await read('/ds/v1/fonts.css')).toString().matchAll(/url\(\s*['"]?([^'")]+)/g)].map((m) => m[1]);
    assert.deepEqual([...fonts].sort(), Object.keys(FONTS).map((name) => `/fonts/${name}`).sort());
    for (const [name, pinned] of Object.entries(FONTS)) {
      const hash = createHash('sha1').update(await read(`/fonts/${name}`)).digest('hex').slice(0, 8);
      assert.equal(hash, pinned, `${name}: a font with other bytes takes a new name`);
      assert.equal(files[`fonts/${name}`], hash, `ds.json pins ${name}`);
    }
  });

  // The three scripts are the family's files, copies pinned in ds.json (scripts/ds-sync.mjs --check
  // in CI compares the bytes): the address a page loads one from names the hash of the copy, and
  // the service worker caches the same addresses. lang-init.js acts on «/» only, so the 404 page
  // does not load it.
  it('the chrome scripts are loaded by the hash of the copy ds.json pins', async () => {
    const { files, paths, pages } = JSON.parse(await readFile(new URL('../ds.json', import.meta.url), 'utf8'));
    const sw = await readFile(new URL('../public/sw.js', import.meta.url), 'utf8');
    for (const [name, loadedBy] of [['chrome.js', ['index.html', '404.html']], ['theme-init.js', ['index.html', '404.html']], ['lang-init.js', ['index.html']]]) {
      const bytes = await readFile(new URL(`../public/ds/v1/${name}`, import.meta.url));
      const hash = createHash('sha1').update(bytes).digest('hex').slice(0, 8);
      assert.equal(files[`ds/v1/${name}`], hash, `ds.json pins ${name}`);
      assert.equal(paths[`ds/v1/${name}`], undefined, `${name} stays at the layer's own place, where its ?v= pin is followed`);
      assert.ok(sw.includes(`'/ds/v1/${name}?v=${hash}'`), `sw.js caches ${name} at its pinned address`);
      for (const page of loadedBy) {
        assert.ok(pages.includes(`public/${page}`), `ds-sync moves the pins of ${page}`);
        assert.ok((await readFile(new URL(`../public/${page}`, import.meta.url), 'utf8')).includes(`/ds/v1/${name}?v=${hash}"`), `${page}: ${name}`);
      }
    }
  });

  // The language of «/» (ds/v1/USAGE.md, «Language»): the family's lang-init.js moves a reader
  // who opened «/» to the browser's language, unless they came from a page of this site. It reads the page's
  // own hreflang lines, so it stands after them in the <head>, and without defer or async: the
  // move happens before the first paint. The script itself is tested where it is written.
  it('index.html loads lang-init.js in the head, after the hreflang lines it reads', async () => {
    const html = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
    const head = html.slice(0, html.indexOf('</head>'));
    const tags = [...head.matchAll(/<script[^>]*\ssrc="\/ds\/v1\/lang-init\.js\?v=[0-9a-f]{8}"[^>]*><\/script>/g)];
    assert.equal(tags.length, 1);
    assert.equal(tags[0][0].replace(/\?v=[0-9a-f]{8}/, ''), '<script data-cfasync="false" src="/ds/v1/lang-init.js"></script>');
    const hreflang = [...head.matchAll(/<link rel="alternate" hreflang="([a-z-]+)"/g)];
    assert.deepEqual(hreflang.map((m) => m[1]), ['ru', 'en', 'uz', 'x-default']);
    assert.ok(hreflang.at(-1).index < tags[0].index, 'after the last hreflang line');
    assert.doesNotMatch(await readFile(new URL('../public/404.html', import.meta.url), 'utf8'), /lang-init\.js/);
  });

  it('the Express server serves the layer\'s scripts, lang-init.js among them, under the page\'s CSP', async () => {
    for (const name of ['lang-init.js', 'theme-init.js', 'chrome.js']) {
      const res = await fetch(`${baseUrl}/ds/v1/${name}?v=00000000`);
      assert.equal(res.status, 200, name);
      assert.match(res.headers.get('content-type'), /javascript/, name);
      assert.equal(await res.text(), await readFile(new URL(`../public/ds/v1/${name}`, import.meta.url), 'utf8'), name);
      // A script of the page's own origin: script-src 'self' lets it run, nothing to add.
      assert.match(res.headers.get('content-security-policy'), /script-src 'self'(;|$)/);
    }
  });

  // No language is stored (the owner, 2026-12-09): the theme is the one key the page keeps. The
  // page's own scripts write nothing to the browser, read no browser language, move no one and do
  // not stop the click: a second rule here would fight the layer's. The one touch of storage is
  // the removal of what 1.7.0 wrote, which lang-init.js would otherwise still obey.
  it('no script of the page stores a language', async () => {
    const dir = new URL('../public/', import.meta.url);
    for (const file of (await readdir(dir)).filter((f) => f.endsWith('.js'))) {
      const js = await readFile(new URL(file, dir), 'utf8');
      for (const own of ['sessionStorage', 'document.cookie', 'navigator.language', 'location.replace', 'location.assign', 'location.href =', 'stopPropagation', 'stopImmediatePropagation']) {
        assert.ok(!js.includes(own), `${file}: ${own}`);
      }
      const storage = [...js.matchAll(/localStorage\.\w+/g)].map((m) => m[0]);
      assert.deepEqual(storage, file === 'i18n.js' ? ['localStorage.removeItem'] : [], file);
    }
    const chrome = await readFile(new URL('ds/v1/chrome.js', dir), 'utf8');
    assert.doesNotMatch(chrome, /lang-preference/);
    assert.deepEqual([...chrome.matchAll(/localStorage\.setItem\(([^,]+),/g)].map((m) => m[1]), ['THEME_PREFERENCE_KEY']);
  });

  // The language of «/» without storage: lang-init.js leaves a reader who came from a page of this
  // origin where they are, and learns it from document.referrer. So the site's own pages must
  // send one to themselves — same-origin, never no-referrer — in production and locally, and a
  // language link carries no rel that would withhold it.
  it('the pages send the referrer lang-init.js reads to their own origin only', async () => {
    const script = await readFile(new URL('../public/ds/v1/lang-init.js', import.meta.url), 'utf8');
    assert.match(script, /document\.referrer/);
    assert.match(script, /location\.origin/);
    const headers = await readFile(new URL('../public/_headers', import.meta.url), 'utf8');
    assert.deepEqual([...headers.matchAll(/^\s*Referrer-Policy: (\S+)$/gm)].map((m) => m[1]), ['same-origin']);
    assert.equal(SECURITY_HEADERS['Referrer-Policy'], 'same-origin');
    for (const page of ['index.html', '404.html']) {
      const html = await readFile(new URL(`../public/${page}`, import.meta.url), 'utf8');
      for (const [link] of html.matchAll(/<a class="v4-menu-item v4-lang-link"[^>]*>/g)) assert.doesNotMatch(link, /\srel=/, page);
      assert.doesNotMatch(html, /<meta name="referrer"/, page);
    }
  });

  // The footer is the family's, to the letter: name · year · the build mark (the version, a link
  // to CHANGELOG.md on GitHub), then the privacy line, and nothing else. Each «·» follows a
  // no-break space, so a wrapped line never starts with one. The year is the fallback for a
  // browser without scripts: i18n.js moves it with the visitor's clock (test/i18n.test.js).
  // Enter in the field submits the form; a named field would put the password
  // in the address of the next request. app.js cancels the submit as well.
  it('the password field has no name, so no form submission can carry it', async () => {
    for (const page of ['index.html', 'en/index.html']) {
      const html = await readFile(new URL(`../public/${page}`, import.meta.url), 'utf8');
      const field = /<input id="password-input"[^>]*>/.exec(html)[0];
      assert.doesNotMatch(field, /\sname=/, page);
    }
    assert.match(await readFile(new URL('../public/app.js', import.meta.url), 'utf8'), /addEventListener\('submit', \(event\) => \{\s*event\.preventDefault\(\);/);
  });

  for (const page of ['index.html', '404.html']) {
    it(`${page}: the family footer with the build mark`, async () => {
      const html = await readFile(new URL(`../public/${page}`, import.meta.url), 'utf8');
      const { version } = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
      const top = /^## (\d+\.\d+\.\d+) — /m.exec(await readFile(new URL('../CHANGELOG.md', import.meta.url), 'utf8'))[1];
      assert.equal(version, top, 'package.json names the top entry of CHANGELOG.md');
      const foot = /<footer class="v4-foot">([\s\S]*?)<\/footer>/.exec(html)[1].replace(/\s+/g, ' ').trim();
      assert.equal(foot, `<span>morgunov.tech / good pass&nbsp;· 2026&nbsp;· <a class="v4-build" href="https://github.com/morgunovtech/good-pass/blob/main/CHANGELOG.md" target="_blank" rel="noopener noreferrer">v${version}</a>&nbsp;· <a href="https://s.morgunov.tech/thanks" data-i18n="footer_thanks" data-i18n-href="footer_thanks_href">Сказать спасибо или сообщить об ошибке</a></span> <span class="v4-foot-privacy" data-i18n="footer_privacy">Пароль целиком не покидает браузер</span>`);
    });
  }

  // A panel moved off the screen with a transform, or faded to nothing, still takes the focus
  // and is still read aloud. visibility takes it out of both; it flips after the slide on the
  // way out and at once on the way in, so the motion stays.
  it('styles.css hides the closed history panel and the closed trainer from the keyboard and the screen reader', async () => {
    const css = await readFile(new URL('../public/styles.css', import.meta.url), 'utf8');
    const rule = (selector) => {
      const at = css.indexOf(`\n${selector} {`);
      assert.notEqual(at, -1, selector);
      return css.slice(at, css.indexOf('}', at));
    };
    for (const [closed, open, ms] of [['.history-sidebar', '.history-sidebar.open', 300], ['.modal-overlay', '.modal-overlay.open', 250]]) {
      assert.match(rule(closed), /visibility: hidden;/, closed);
      assert.match(rule(closed), new RegExp(`visibility 0s linear ${ms}ms`), `${closed}: hidden once the ${ms} ms are over`);
      assert.match(rule(open), /visibility: visible;/, open);
      assert.match(rule(open), /visibility 0s;/, `${open}: visible at once`);
    }
  });

  it('the breach check is a button of its own, not the form\'s submit, and nothing else in the slot can be pressed', async () => {
    for (const page of ['index.html', 'en/index.html', 'uz/index.html']) {
      const html = await readFile(new URL(`../public/${page}`, import.meta.url), 'utf8');
      const row = /<div class="badges-row">([\s\S]*?)<\/div>/.exec(html)[1];
      assert.match(row, /<span id="breach-ask" class="breach-ask" hidden>/, `${page}: nothing shown before a password is typed`);
      assert.match(row, /<button type="button" class="v4-btn v4-btn--sm btn-action" id="breach-check" data-i18n="breach_check">[^<]+<\/button>/, page);
      assert.match(row, /<span id="breach-badge" class="badge" role="status" tabindex="-1" hidden><\/span>/, page);
      assert.equal(row.match(/<button/g).length, 1, page);
    }
  });

  it('styles.css keeps no chrome of its own', async () => {
    const css = await readFile(new URL('../public/styles.css', import.meta.url), 'utf8');
    for (const own of [/^\.footer\b/m, /\.footer-controls/, /\.skip-nav/, /\.btn-primary/]) assert.doesNotMatch(css, own);
  });

  // The family's rules for a page's own stylesheet (ds/v1/USAGE.md in about-me-page,
  // "Composition rules" and "Type, space and button states"): the sizes of the scale only,
  // one caption style (sans caps), mono never caps, weight by role, no italics, square corners.
  it('styles.css keeps to the family scale', async () => {
    const css = (await readFile(new URL('../public/styles.css', import.meta.url), 'utf8')).replace(/\/\*[\s\S]*?\*\//g, '');
    const sizes = [...css.matchAll(/font-size:\s*([^;}]+)/g)].map((m) => m[1].trim());
    const scale = ['13px', '14px', '16px', '18px', '20px', '24px', 'var(--v4-label-size)', 'clamp(40px, 6.2vw, 56px)', 'clamp(32px, 10.6vw, 40px)'];
    for (const size of sizes) assert.ok(scale.includes(size), `font-size: ${size}`);
    for (const weight of css.matchAll(/font-weight:\s*([^;}]+)/g)) assert.match(weight[1].trim(), /^(500|600|var\(--v4-label-weight\))$/);
    for (const banned of [/font-style:\s*italic/, /border-radius/, /box-shadow/, /gradient\(/]) assert.doesNotMatch(css, banned);
    for (const [rule] of css.matchAll(/[^{}]+\{[^{}]*\}/g)) {
      if (/text-transform:\s*uppercase/.test(rule)) assert.doesNotMatch(rule, /--v4-mono/, rule.trim().split('{')[0]);
    }
    // The compact buttons are the layer's .v4-btn--sm, not a rule of this page.
    assert.doesNotMatch(css, /min-height:\s*34px/);
    const html = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
    for (const [tag] of html.matchAll(/<button[^>]*>/g)) {
      if (!/class="v4-(menu-item|bar-btn|icon-btn)/.test(tag)) assert.match(tag, /class="v4-btn /, tag);
    }
  });

  it('theme-init.js is the family\'s: one key, nothing written, the old key not read', async () => {
    const code = await readFile(new URL('../public/ds/v1/theme-init.js', import.meta.url), 'utf8');
    const run = (stored, dark = false) => {
      const attrs = {};
      const env = {
        document: { documentElement: { setAttribute: (name, value) => { attrs[name] = value; } }, querySelectorAll: () => [] },
        localStorage: { getItem: (k) => (k in stored ? stored[k] : null), setItem: () => { throw new Error('theme-init.js writes nothing'); } },
        window: { matchMedia: () => ({ matches: dark }) }
      };
      new Function('document', 'localStorage', 'window', code)(env.document, env.localStorage, env.window);
      return attrs;
    };
    // good-pass-theme is the key this page used before 1.5.0; since 1.6.0 it is not moved over.
    assert.deepEqual(run({ 'good-pass-theme': 'dark' }), { 'data-theme': 'light', 'data-theme-preference': 'auto' });
    assert.deepEqual(run({ 'theme-preference': 'high-contrast' }), { 'data-theme': 'high-contrast', 'data-theme-preference': 'high-contrast' });
    assert.deepEqual(run({}, true), { 'data-theme': 'dark', 'data-theme-preference': 'auto' });
  });

  it('the version of a log line is the release', async () => {
    const { version } = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
    const source = await readFile(new URL('../src/log.js', import.meta.url), 'utf8');
    assert.equal(/^const serviceVersion = '([^']+)';$/m.exec(source)?.[1], version, 'serviceVersion in src/log.js');
  });
});
