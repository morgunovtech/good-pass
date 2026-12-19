import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { CACHE_MAX, cachedPrefixes, clearCache, fetchBreachRange, parseRangeResponse } from '../src/breachCheck.js';

describe('breachCheck', () => {
  describe('parseRangeResponse', () => {
    it('parses standard HIBP response format', () => {
      const text = 'AABBCCDDEE:5\r\n1122334455:123\r\nFFEEDDCCBB:0\r\n';
      const result = parseRangeResponse(text);
      assert.equal(result.length, 3);
      assert.deepEqual(result[0], { suffix: 'AABBCCDDEE', count: 5 });
      assert.deepEqual(result[1], { suffix: '1122334455', count: 123 });
      assert.deepEqual(result[2], { suffix: 'FFEEDDCCBB', count: 0 });
    });

    it('handles Unix line endings', () => {
      const text = 'AABBCCDDEE:5\n1122334455:10\n';
      const result = parseRangeResponse(text);
      assert.equal(result.length, 2);
    });

    it('handles empty input', () => {
      const result = parseRangeResponse('');
      assert.equal(result.length, 0);
    });

    it('handles malformed count', () => {
      const result = parseRangeResponse('AABBCCDDEE:abc');
      assert.equal(result[0].count, 0);
    });

    it('uppercases suffixes', () => {
      const result = parseRangeResponse('aabbccddee:1');
      assert.equal(result[0].suffix, 'AABBCCDDEE');
    });
  });

  // The answers of HIBP are kept for a day. Without a cap every new prefix stayed for that day
  // (about 80 kB each); the Functions have no rate limit, so anyone could fill the memory.
  describe('the cache of answers', () => {
    const hex = (n) => n.toString(16).toUpperCase().padStart(5, '0');

    function stubHibp(t) {
      const asked = [];
      t.mock.method(globalThis, 'fetch', async (url) => {
        const prefix = String(url).split('/').pop();
        asked.push(prefix);
        return new Response(`${prefix}AAAAAAAAAAAAAAAAAAAAAAAAAAAAAA:${asked.length}\r\n`);
      });
      return asked;
    }

    it('answers a repeated prefix from the cache, whatever the letter case', async (t) => {
      clearCache();
      const asked = stubHibp(t);
      const first = await fetchBreachRange('abcde');
      const second = await fetchBreachRange('ABCDE');
      assert.deepEqual(asked, ['ABCDE'], 'HIBP was asked once');
      assert.deepEqual(second, first);
      assert.deepEqual(first, [{ suffix: 'ABCDEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA', count: 1 }]);
    });

    it(`keeps no more than ${CACHE_MAX} answers, the oldest goes first`, async (t) => {
      clearCache();
      const asked = stubHibp(t);
      assert.equal(CACHE_MAX, 100);
      for (let i = 0; i < CACHE_MAX + 25; i++) {
        await fetchBreachRange(hex(i));
        assert.ok(cachedPrefixes().length <= CACHE_MAX, `after ${i + 1} prefixes`);
      }
      const kept = cachedPrefixes();
      assert.equal(kept.length, CACHE_MAX);
      assert.equal(kept[0], hex(25), 'the first 25 went');
      assert.equal(kept.at(-1), hex(CACHE_MAX + 24));

      // A kept prefix is still answered without a request, a dropped one is asked again.
      const before = asked.length;
      await fetchBreachRange(hex(CACHE_MAX + 24));
      assert.equal(asked.length, before);
      await fetchBreachRange(hex(0));
      assert.equal(asked.length, before + 1);
      assert.equal(cachedPrefixes().length, CACHE_MAX);
    });

    it('does not keep an answer HIBP did not give', async (t) => {
      clearCache();
      t.mock.method(globalThis, 'fetch', async () => new Response('busy', { status: 503 }));
      await assert.rejects(fetchBreachRange('00000'), /HIBP API returned 503/);
      assert.deepEqual(cachedPrefixes(), []);
    });

    it('asks again when the kept answer is older than a day', async (t) => {
      clearCache();
      const asked = stubHibp(t);
      t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 11, 19) });
      await fetchBreachRange('0000A');
      t.mock.timers.tick(24 * 60 * 60 * 1000 - 1);
      await fetchBreachRange('0000A');
      assert.equal(asked.length, 1, 'a second short of a day: the cache');
      t.mock.timers.tick(1);
      await fetchBreachRange('0000A');
      assert.equal(asked.length, 2, 'a day old: asked again');
      assert.deepEqual(cachedPrefixes(), ['0000A']);
    });
  });
});
