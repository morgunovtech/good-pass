import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULTS, DIGITS, LIMITS, LOOKALIKES, SEPARATOR_SYMBOLS, SYMBOLS,
  characterGroups, charKind, generatePassphrase, generateRandom, parseWordList,
  passphraseEntropy, randomEntropy, randomInt,
  redoOnLanguageChange,
} from '../public/lib/generate.js';
import { findFragments } from '../public/lib/passwordAnalyzer.js';

// The generator of the page (public/lib/generate.js): what it promises in the
// tab and in the FAQ, checked on many draws.

describe('randomInt: uniform, from crypto', () => {
  it('throws away the values that would favour small numbers', () => {
    // 2^32 is not a multiple of 3: the top value 4294967295 is above the last
    // whole multiple and has to be drawn again.
    const values = [4294967295, 7];
    const source = { getRandomValues: (buffer) => { buffer[0] = values.shift(); return buffer; } };
    assert.equal(randomInt(3, source), 1);
    assert.equal(values.length, 0, 'the first value was rejected');
  });

  it('stays in range and hits every value', () => {
    const seen = new Set();
    for (let i = 0; i < 2000; i++) {
      const n = randomInt(10);
      assert.ok(n >= 0 && n < 10);
      seen.add(n);
    }
    assert.equal(seen.size, 10);
  });

  it('refuses a range it cannot serve', () => {
    for (const bad of [0, -1, 1.5, 2 ** 33]) assert.throws(() => randomInt(bad), RangeError);
  });
});

describe('random passwords', () => {
  it('every switched-on group is there, no character follows itself, the length is kept', () => {
    for (let i = 0; i < 300; i++) {
      const length = 8 + (i % 20);
      const password = generateRandom({ ...DEFAULTS.random, length });
      assert.equal(password.length, length);
      assert.match(password, /[a-z]/);
      assert.match(password, /[A-Z]/);
      assert.match(password, /\d/);
      assert.ok([...password].some((c) => SYMBOLS.includes(c)), password);
      for (let j = 1; j < password.length; j++) assert.notEqual(password[j], password[j - 1], password);
    }
  });

  it('look-alikes are left out when asked (the default), and in when not', () => {
    const many = Array.from({ length: 200 }, () => generateRandom({ ...DEFAULTS.random, length: 64 })).join('');
    for (const c of LOOKALIKES) assert.ok(!many.includes(c), c);
    const groups = characterGroups({ ...DEFAULTS.random, noLookalikes: false }).join('');
    for (const c of LOOKALIKES) assert.ok(groups.includes(c), c);
  });

  it('with every group off it still makes a password: lowercase and digits', () => {
    const password = generateRandom({ length: 12, lower: false, upper: false, digits: false, symbols: false });
    assert.match(password, /^[a-z\d]{12}$/);
  });

  it('the length is held to its limits', () => {
    assert.equal(generateRandom({ ...DEFAULTS.random, length: 2 }).length, LIMITS.length.min);
    assert.equal(generateRandom({ ...DEFAULTS.random, length: 500 }).length, LIMITS.length.max);
  });

  it('the entropy is the exact count: no repeats, every group present', () => {
    const noRepeat = (a, n) => a * (a - 1) ** (n - 1);
    // One group: lowercase only, a·(a−1)^(n−1) passwords.
    const lowerOnly = { length: 10, lower: true, upper: false, digits: false, symbols: false, noLookalikes: false };
    assert.ok(Math.abs(randomEntropy(lowerOnly) - Math.log2(noRepeat(26, 10))) < 1e-9);
    // Two groups: all no-repeat strings, less those missing one of them.
    const two = { ...lowerOnly, digits: true };
    const count = noRepeat(36, 10) - noRepeat(26, 10) - noRepeat(10, 10);
    assert.ok(Math.abs(randomEntropy(two) - Math.log2(count)) < 1e-9);
    // The default: 20 characters from the pool come to a little under 20·log2(pool).
    const pool = characterGroups(DEFAULTS.random).join('').length;
    const bits = randomEntropy(DEFAULTS.random);
    assert.ok(bits > 120 && bits < 20 * Math.log2(pool), `${bits} of ${pool}`);
  });
});

describe('passphrases', () => {
  const list = ['granite', 'meadow', 'lantern', 'orbit', 'saffron', 'thistle', 'quarry', 'beacon'];

  it('words, capitals and a digit after each word, joined by the separator', () => {
    const { text, words } = generatePassphrase({ ...DEFAULTS.passphrase, words: 5 }, list, randomInt, 'en-US');
    assert.equal(words.length, 5);
    assert.match(text, /^([A-Z][a-z]+\d-){4}[A-Z][a-z]+\d$/);
  });

  it('every separator works, the random ones from their own set', () => {
    for (const [name, expected] of [['hyphen', '-'], ['space', ' '], ['dot', '.'], ['comma', ','], ['underscore', '_']]) {
      const { text } = generatePassphrase({ words: 3, separator: name, capitalize: false, numbers: false }, list);
      assert.equal(text.split(expected).length, 3, name);
    }
    const digit = generatePassphrase({ words: 6, separator: 'digit', capitalize: false, numbers: false }, list).text;
    assert.match(digit, /^[a-z]+(\d[a-z]+){5}$/);
    const mixed = generatePassphrase({ words: 6, separator: 'digitsymbol', capitalize: false, numbers: false }, list).text;
    const seps = mixed.replace(/[a-z]+/g, '');
    assert.equal(seps.length, 5);
    for (const c of seps) assert.ok((DIGITS + SEPARATOR_SYMBOLS).includes(c), c);
  });

  it('the word count is held to 3–10', () => {
    assert.equal(generatePassphrase({ words: 1, separator: 'hyphen' }, list).words.length, LIMITS.words.min);
    assert.equal(generatePassphrase({ words: 99, separator: 'hyphen' }, list).words.length, LIMITS.words.max);
  });

  it('Russian words are capitalised by the Russian rules', () => {
    const { text } = generatePassphrase({ words: 3, separator: 'hyphen', capitalize: true, numbers: false }, ['ёж'], randomInt, 'ru-RU');
    assert.equal(text, 'Ёж-Ёж-Ёж');
  });

  it('the entropy: words, digits and random separators each add their bits', () => {
    const plain = { words: 5, separator: 'hyphen', capitalize: true, numbers: false };
    assert.ok(Math.abs(passphraseEntropy(plain, 7776) - 5 * Math.log2(7776)) < 1e-9);
    assert.ok(Math.abs(passphraseEntropy({ ...plain, numbers: true }, 7776) - 5 * (Math.log2(7776) + Math.log2(10))) < 1e-9);
    assert.ok(Math.abs(passphraseEntropy({ ...plain, separator: 'digit' }, 7776) - (5 * Math.log2(7776) + 4 * Math.log2(10))) < 1e-9);
  });

  it('refuses an empty list', () => {
    assert.throws(() => generatePassphrase(DEFAULTS.passphrase, []));
  });
});

describe('small helpers', () => {
  it('parseWordList skips notes and blank lines', () => {
    assert.deepEqual(parseWordList('# source\nalpha\n\n  beta \r\n#x\ngamma'), ['alpha', 'beta', 'gamma']);
  });

  it('charKind tells letters, digits and symbols apart in any script', () => {
    assert.deepEqual([...'aЖ7!-'].map(charKind), ['letter', 'letter', 'digit', 'symbol', 'symbol']);
  });
});

describe('findFragments: the pieces the advice names', () => {
  it('a common word, under letter swaps too, with its place', () => {
    const { common } = findFragments('xxP@ssw0rd');
    assert.deepEqual(common[0], { fragment: 'P@ssw0rd', index: 2, word: 'password', leet: true });
  });

  it('several common words do not overlap', () => {
    const { common } = findFragments('hellodragon');
    const spans = common.map((c) => [c.index, c.index + c.fragment.length]).sort((a, b) => a[0] - b[0]);
    for (let i = 1; i < spans.length; i++) assert.ok(spans[i][0] >= spans[i - 1][1]);
    assert.ok(common.some((c) => c.word === 'hello') && common.some((c) => c.word === 'dragon'));
  });

  it('a keyboard walk, a run of digits, a year and a date', () => {
    assert.equal(findFragments('zzqwertyzz').keyboard.fragment, 'qwerty');
    assert.deepEqual(findFragments('ab98765c').sequence, { fragment: '98765', index: 2 });
    // The analyzer's list has 7890 (9 to 0): the advice names it too, joined to a run before it.
    assert.deepEqual(findFragments('Violet7890!Harbor').sequence, { fragment: '7890', index: 6 });
    assert.deepEqual(findFragments('x567890').sequence, { fragment: '567890', index: 1 });
    assert.equal(findFragments('Summer2024!').date.fragment, '2024');
    assert.equal(findFragments('Ivan-01.02.1990').date.fragment, '01.02.1990');
  });

  it('one character over and over, and a whole password made of one repeated piece', () => {
    assert.deepEqual(findFragments('ab!!!!c').run, { fragment: '!!!!', index: 2, count: 4 });
    assert.deepEqual(findFragments('abcabcabc').chunk, { fragment: 'abc', index: 0, count: 3 });
    assert.ok(!findFragments('Gravel-Comet7').chunk);
  });

  it('places are counted in characters, not code units', () => {
    assert.equal(findFragments('🙂🙂qwerty').keyboard.index, 2);
  });
});

describe('redoOnLanguageChange: the result follows the language', () => {
  it('redoes a result on screen and one still on its way, nothing else', () => {
    assert.equal(redoOnLanguageChange(true, 3, 3), true);
    assert.equal(redoOnLanguageChange(false, 1, 0), true); // the first passphrase waits for its list
    assert.equal(redoOnLanguageChange(false, 0, 0), false); // nothing asked yet
  });
});
