import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { hashOfTab, tabOfHash } from '../public/lib/tabs.js';

describe('the tabs and the address (public/lib/tabs.js)', () => {
  it('an address fragment opens its tab; another anchor opens none', () => {
    assert.equal(tabOfHash(''), 'analyzer');
    assert.equal(tabOfHash('#'), 'analyzer');
    assert.equal(tabOfHash('#generator'), 'generator');
    assert.equal(tabOfHash('#guide'), 'guide');
    assert.equal(tabOfHash('#guide-twofa'), 'guide');
    // The skip link and any other anchor leave the tab as it is.
    assert.equal(tabOfHash('#main'), null);
    assert.equal(tabOfHash('#guidebook'), null);
    assert.equal(tabOfHash('#generator-x'), null);
  });

  it('a tab chosen on the page puts its fragment in the address, and only when it changes', () => {
    assert.equal(hashOfTab('generator', ''), '#generator');
    assert.equal(hashOfTab('generator', '#generator'), null);
    assert.equal(hashOfTab('analyzer', '#generator'), '');
    assert.equal(hashOfTab('analyzer', ''), null);
    assert.equal(hashOfTab('guide', ''), '#guide');
    assert.equal(hashOfTab('guide', '#generator'), '#guide');
    // The guide keeps the step already in the address.
    assert.equal(hashOfTab('guide', '#guide-quantum'), null);
    assert.equal(hashOfTab('analyzer', '#guide-quantum'), '');
  });

  it('what one function writes, the other reads back as the same tab', () => {
    for (const tab of ['analyzer', 'generator', 'guide']) {
      for (const from of ['', '#generator', '#guide', '#guide-keys', '#main']) {
        const hash = hashOfTab(tab, from) ?? from;
        assert.equal(tabOfHash(hash), tab, `${tab} from ${from || '(none)'}`);
      }
    }
  });
});

describe('the empty analysis section', () => {
  it('is out of the layout until a password is analysed, so no band stands above the generator', async () => {
    const { readFile } = await import('node:fs/promises');
    const css = await readFile(new URL('../public/styles.css', import.meta.url), 'utf8');
    assert.match(css, /\.analysis:not\(\.visible\)\s*\{\s*display:\s*none;\s*\}/);
  });
});
