import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

// public/sw.js run in a sandbox that stands in for a service worker on
// good-pass.morgunov.tech: the test sees which requests the worker answers.
const source = await readFile(new URL('../public/sw.js', import.meta.url), 'utf8');
const cacheName = source.match(/const CACHE_NAME = '([^']+)'/)[1];

async function loadWorker() {
  const handlers = {};
  const fetched = [];
  const cached = [];
  const deleted = [];
  const sandbox = {
    self: {
      location: { origin: 'https://good-pass.morgunov.tech' },
      addEventListener: (type, handler) => { handlers[type] = handler; },
      skipWaiting() {},
      clients: { claim() {} }
    },
    caches: {
      match: async () => undefined,
      keys: async () => ['goodpass-v26', 'other-v1', cacheName],
      delete: async (name) => { deleted.push(name); return true; },
      open: async (name) => ({ addAll: async (requests) => { cached.push({ name, requests }); } })
    },
    fetch: async (request) => {
      fetched.push(request.url);
      return new Response('ok');
    },
    URL,
    // In a worker a relative URL resolves against its own origin.
    Request: class extends Request {
      constructor(url, init) { super(new URL(url, 'https://good-pass.morgunov.tech'), init); }
    },
    Response,
    JSON
  };
  const file = new URL('../public/sw.js', import.meta.url);
  // Named by its path, so the coverage report counts the worker's lines.
  vm.runInNewContext(await readFile(file, 'utf8'), sandbox, { filename: fileURLToPath(file) });
  return { handlers, fetched, cached, deleted };
}

function fetchEvent(url) {
  return {
    request: { url, method: 'GET' },
    responses: [],
    respondWith(response) { this.responses.push(response); }
  };
}

describe('service worker (public/sw.js)', () => {
  it('drops every other cache when it takes over', async () => {
    // The previous release's cache goes, so its modules can no longer answer.
    const { handlers, deleted } = await loadWorker();
    let activating;
    handlers.activate({ waitUntil(promise) { activating = promise; } });
    await activating;
    assert.deepEqual(deleted, ['goodpass-v26', 'other-v1']);
  });

  it('leaves other origins to the browser', async () => {
    // Its own fetch() to them is blocked by the worker's CSP (connect-src
    // 'self'), which once stripped the page of the design system's styles.
    const { handlers, fetched } = await loadWorker();
    for (const url of [
      'https://s.morgunov.tech/ds/v1/tokens.css?v=50fa198d',
      'https://s.morgunov.tech/ds/v1/fonts/IBMPlexSans-Regular.woff2'
    ]) {
      const event = fetchEvent(url);
      handlers.fetch(event);
      assert.equal(event.responses.length, 0, url);
    }
    assert.deepEqual(fetched, []);
  });

  it('answers its own static files and API calls', async () => {
    const { handlers, fetched } = await loadWorker();
    for (const path of ['/', '/app.js', '/locales/en.json', '/api/v1/analyze']) {
      const event = fetchEvent(`https://good-pass.morgunov.tech${path}`);
      handlers.fetch(event);
      assert.equal(event.responses.length, 1, path);
      assert.equal(await (await event.responses[0]).text(), 'ok');
    }
    assert.equal(fetched.length, 4);
  });

  it('fills its cache from the network, not from the HTTP cache', async () => {
    // A plain addAll() takes whatever the browser's HTTP cache holds; while the
    // zone sent the modules with a 24-day max-age, that put the previous
    // release's modules under the new pages (seen on /uz/ after 1.12.0).
    const { handlers, cached } = await loadWorker();
    let installing;
    handlers.install({ waitUntil(promise) { installing = promise; } });
    await installing;
    assert.equal(cached.length, 1);
    const { name, requests } = cached[0];
    assert.match(name, /^goodpass-v\d+$/);
    assert.ok(requests.length > 20);
    for (const request of requests) {
      assert.ok(request instanceof Request, String(request));
      assert.equal(request.cache, 'reload', request.url);
    }
  });
});

// What the page loads from its own origin, found the way a browser finds it: the scripts and the
// style sheets its markup names, every module those import (statically or with import()), and
// the data the modules fetch by language — a dictionary and a word list each.
async function loadedByThePage(page) {
  const root = new URL('../public', import.meta.url);
  const read = (path) => readFile(new URL(`${root.href}${path}`), 'utf8');
  const html = await read(page);
  const own = (address) => address.startsWith('/') && !address.startsWith('//');
  const loaded = new Set();
  const modules = [];
  for (const [tag, src] of html.matchAll(/<script\b[^>]*\ssrc="([^"]+)"[^>]*>/g)) {
    if (!own(src)) continue;
    loaded.add(src);
    if (/\stype="module"/.test(tag)) modules.push(src);
  }
  for (const [, href] of html.matchAll(/<link\b[^>]*\srel="(?:stylesheet|manifest)"[^>]*\shref="([^"]+)"/g)) {
    if (own(href)) loaded.add(href);
  }

  const imports = /(?:import|export)\s[^'"()]*?\sfrom\s*['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)|import\s*['"]([^'"]+)['"]/g;
  const fetches = new Set();
  const walked = new Set();
  async function walk(file) {
    if (walked.has(file)) return;
    walked.add(file);
    loaded.add(file);
    const source = await read(file);
    for (const [, a, b, c] of source.matchAll(imports)) {
      await walk(new URL(a ?? b ?? c, `https://page${file}`).pathname);
    }
    for (const [, address] of source.matchAll(/fetch\(\s*[`'"]([^`'"]+)[`'"]/g)) fetches.add(address);
  }
  for (const module of modules) await walk(module);

  // fetch(`/locales/${lang}.json`), fetch(`/words/${code}.txt`): one file per language the page
  // has; a fetch of /api/ is the network's, never the cache's.
  const languages = (await readdir(new URL(`${root.href}/locales/`))).map((name) => name.replace(/\.json$/, '')).sort();
  for (const address of fetches) {
    if (address.startsWith('/api/')) continue;
    const template = /^(\/[\w/-]*\/)\$\{\w+\}(\.\w+)$/.exec(address);
    assert.ok(template, `a fetch the test cannot follow: ${address}`);
    for (const lang of languages) loaded.add(`${template[1]}${lang}${template[2]}`);
  }
  return { loaded, languages, fetches };
}

describe('the worker caches what the page loads (STATIC_ASSETS)', () => {
  async function precached() {
    const { handlers, cached } = await loadWorker();
    let installing;
    handlers.install({ waitUntil(promise) { installing = promise; } });
    await installing;
    // Array.from: the worker's list is an array of the sandbox, not one of this realm.
    return Array.from(cached[0].requests, (request) => {
      const url = new URL(request.url);
      return url.pathname + url.search;
    });
  }

  it('the test follows the page: its scripts, its modules and its three fetches', async () => {
    const { loaded, languages, fetches } = await loadedByThePage('/index.html');
    assert.deepEqual(languages, ['en', 'ru', 'uz']);
    assert.deepEqual([...fetches].sort(), ['/api/v1/breach-check', '/locales/${lang}.json', '/words/${code}.txt']);
    for (const file of ['/app.js', '/i18n.js', '/lib/passwordAnalyzer.js', '/lib/i18n/uz.js', '/styles.css', '/sw-register.js', '/manifest.json', '/words/uz.txt', '/locales/en.json']) {
      assert.ok(loaded.has(file), file);
    }
    assert.ok([...loaded].some((file) => file.startsWith('/ds/v1/chrome.js?v=')));
  });

  // Both directions. A module the page imports and the list lacks is fetched from the network
  // by a returning visitor — and is missing offline; a line the page no longer loads is a
  // request and a copy for nothing, and a typo in it fails the whole install.
  it('lists the three pages and exactly what a page loads, with the same ?v=', async () => {
    const pages = ['/', '/en/', '/uz/'];
    const { loaded } = await loadedByThePage('/index.html');
    const expected = [...pages, ...loaded].sort();
    const listed = (await precached()).sort();
    assert.deepEqual(listed.filter((file) => !expected.includes(file)), [], 'listed, but no page loads it');
    assert.deepEqual(expected.filter((file) => !listed.includes(file)), [], 'loaded by the page, but not listed');
    assert.equal(new Set(listed).size, listed.length, 'no line twice');
  });

  it('the built pages load the same files as the one they are built from', async () => {
    const { loaded } = await loadedByThePage('/index.html');
    for (const page of ['/en/index.html', '/uz/index.html']) {
      assert.deepEqual([...(await loadedByThePage(page)).loaded].sort(), [...loaded].sort(), page);
    }
  });

  it('every line is a file of public/', async () => {
    const files = await publicFiles();
    for (const listed of await precached()) {
      const path = listed.split('?')[0];
      assert.ok(files.includes(path.endsWith('/') ? `${path}index.html` : path), listed);
    }
  });
});

// How Cloudflare Pages picks the rules of public/_headers for a path: a rule
// line with a splat (*) matches any run of characters, slashes included, and
// every matching rule applies.
async function headersFor(path) {
  const text = await readFile(new URL('../public/_headers', import.meta.url), 'utf8');
  const found = {};
  let matches = false;
  for (const line of text.split('\n')) {
    if (!line.trim() || line.startsWith('#')) continue;
    if (!/^\s/.test(line)) {
      const pattern = line.trim().replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
      matches = new RegExp(`^${pattern}$`).test(path);
      continue;
    }
    if (!matches) continue;
    const [name, ...value] = line.trim().split(':');
    const key = name.toLowerCase();
    found[key] = found[key] ? `${found[key]}, ${value.join(':').trim()}` : value.join(':').trim();
  }
  return found;
}

async function publicFiles(dir = new URL('../public/', import.meta.url), prefix = '/') {
  const files = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) files.push(...await publicFiles(new URL(`${entry.name}/`, dir), `${prefix}${entry.name}/`));
    else files.push(`${prefix}${entry.name}`);
  }
  return files;
}

describe('a release reaches returning visitors (public/_headers)', () => {
  it('scripts, styles, dictionaries and word lists revalidate on every use', async () => {
    // The zone's Browser Cache TTL raises a short public max-age to 24 days;
    // it leaves «private» alone, so that word must stay.
    const files = (await publicFiles()).filter((f) => /\.(js|css|json|txt)$/.test(f));
    assert.ok(files.includes('/app.js') && files.includes('/lib/i18n/uz.js') && files.includes('/words/uz.txt'));
    for (const file of files) {
      assert.equal((await headersFor(file))['cache-control'], 'private, no-cache', file);
    }
  });

  it('leaves the pages, the fonts and the probe file to their own rules', async () => {
    for (const path of ['/', '/en/', '/uz/', '/404.html']) {
      assert.equal((await headersFor(path))['cache-control'], undefined, path);
    }
    for (const file of (await publicFiles()).filter((f) => f.endsWith('.woff2'))) {
      assert.equal((await headersFor(file))['cache-control'], 'public, max-age=31536000, immutable', file);
    }
    assert.equal((await headersFor('/probe-64k.bin'))['cache-control'], 'no-store');
  });
});
