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
    // 'self'), which used to strip the page of the design system's styles.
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

  it('leaves the pages and the probe file to their own rules', async () => {
    for (const path of ['/', '/en/', '/uz/', '/404.html']) {
      assert.equal((await headersFor(path))['cache-control'], undefined, path);
    }
    assert.equal((await headersFor('/probe-64k.bin'))['cache-control'], 'no-store');
  });
});
