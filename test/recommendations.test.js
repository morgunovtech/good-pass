import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { breachRecommendation, generateRecommendations, MAX_RECOMMENDATIONS, NIST_MIN_LENGTH, nistReasons, nistVerdict } from '../public/lib/recommendations.js';
import { analyzePassword } from '../public/lib/passwordAnalyzer.js';
import { WORDLISTS } from '../public/wordlists.js';

const CYRILLIC = /[а-яё]/i;

// A stand-in for crypto randomness that repeats: a test sees the same
// examples on every run, and they are still varied (never all zeros).
function steppingRand() {
  let i = 0;
  return (max) => (i++ * 7 + 3) % max;
}

const advise = (password, lang = 'ru', options = {}) =>
  generateRecommendations(password, analyzePassword(password, lang), lang, { rand: steppingRand(), ...options });
const codes = (recs) => recs.map((r) => r.code);

describe('advice on this password (public/lib/recommendations.js)', () => {
  it('every advice has a code, a tip, an example unlike the password and a gain of zero or more', () => {
    for (const password of ['hello', 'test', 'P@ssw0rd1990', 'qwerty123', 'abcabcabc', 'Summer2024!', 'aa']) {
      const recs = advise(password);
      assert.ok(recs.length > 0 && recs.length <= MAX_RECOMMENDATIONS, password);
      for (const rec of recs) {
        assert.ok(rec.code && rec.tip && rec.example, password);
        assert.notEqual(rec.example, password);
        assert.equal(typeof rec.entropyGain, 'number');
        assert.ok(rec.entropyGain >= 0);
      }
      assert.equal(new Set(recs.map((r) => r.example)).size, recs.length, `${password}: no example twice`);
    }
  });

  it('a strong password with no weak piece gets no advice', () => {
    assert.deepEqual(advise('X$k9Lm!2qW@7nRtP-ZvBc3Fg8Jh'), []);
  });

  it('names the common word in it and replaces just that word in the example', () => {
    const recs = advise('hello12345');
    const common = recs.find((r) => r.code === 'common');
    assert.ok(common);
    assert.match(common.tip, /«hello»/);
    assert.match(common.example, /^\p{Lu}\p{Ll}+-\p{Lu}\p{Ll}+12345$/u);
  });

  it('sees a common word under letter swaps and says which word it is', () => {
    const rec = advise('P@ssw0rd1990').find((r) => r.code === 'common_leet');
    assert.ok(rec);
    assert.match(rec.tip, /«P@ssw0rd»/);
    assert.match(rec.tip, /«password»/);
    assert.ok(rec.example.endsWith('1990'));
    assert.ok(!rec.example.includes('P@ssw0rd'));
  });

  it('names a run of digits and replaces it with digits that are not a run', () => {
    const rec = advise('hello12345').find((r) => r.code === 'sequence');
    assert.ok(rec);
    assert.match(rec.tip, /«12345»/);
    const digits = /^hello(\d{5})$/.exec(rec.example)?.[1];
    assert.ok(digits, rec.example);
    assert.ok(!/(?:0123|1234|2345|3456|4567|5678|6789|9876|8765|7654|6543|5432|4321|3210)/.test(digits), digits);
  });

  it('names a year or a date', () => {
    assert.match(advise('Summer2024!').find((r) => r.code === 'date').tip, /«2024»/);
    assert.match(advise('Ivan-01.02.1990').find((r) => r.code === 'date').tip, /«01\.02\.1990»/);
  });

  it('names a keyboard walk, a repeated chunk and a run of one character', () => {
    assert.ok(codes(advise('qwertyzebra')).includes('keyboard'));
    const chunk = advise('abcabcabc').find((r) => r.code === 'chunk');
    assert.match(chunk.tip, /«abc».*3 раза/);
    const run = advise('zzzzzz1').find((r) => r.code === 'run');
    assert.match(run.tip, /«zzzzzz».*6 раз/);
  });

  it('a piece found twice (qwerty is a keyboard walk and a common word) is named once', () => {
    const recs = advise('qwerty');
    assert.equal(recs.filter((r) => r.code === 'keyboard' || r.code === 'common').length, 1);
  });

  it('the «Word2024!» shape: the advice moves the digits inside', () => {
    const rec = advise('Gravel2024!').find((r) => r.code === 'shape');
    assert.ok(rec);
    assert.match(rec.example, /^\p{Ll}+2024!\p{Lu}\p{Ll}*$/u);
  });

  it('what it lacks: length, a capital inside, digits inside, a symbol inside', () => {
    const short = advise('kotik');
    assert.equal(short[0].code, 'lengthen');
    assert.ok([...short[0].example].length >= 12);
    const upper = short.find((r) => r.code === 'upper');
    assert.match(upper.example, /^k\p{Ll}*\p{Lu}\p{Ll}*$/u, 'the capital is not the first letter');
    const digits = advise('correcthorse').find((r) => r.code === 'digits');
    assert.match(digits.example, /^c\p{Ll}+\d\d\p{Ll}+$/u, 'the digits go inside');
    const symbol = advise('correcthorse').find((r) => r.code === 'symbol');
    assert.match(symbol.example, /^c\p{Ll}+[!@#$%^&*]\p{Ll}+$/u, 'the symbol goes inside');
  });

  it('takes example words from the list it is given, none twice', () => {
    const words = ['granite', 'meadow', 'lantern', 'orbit', 'saffron'];
    const recs = advise('qwerty', 'en', { words });
    const used = recs.flatMap((r) => r.example.match(/[A-Z][a-z]+/g) ?? []);
    assert.ok(used.length > 0);
    for (const word of used) assert.ok(words.includes(word.toLowerCase()), word);
    for (const rec of recs) {
      const inOne = rec.example.match(/[A-Z][a-z]+/g) ?? [];
      assert.equal(new Set(inOne).size, inOne.length, rec.example);
    }
  });

  it('without a list given, the examples come from all the themed words, not a handful', () => {
    const themed = new Set(Object.values(WORDLISTS.en).flat());
    const seen = new Set();
    for (let i = 0; i < 40; i++) {
      const recs = generateRecommendations('hello', analyzePassword('hello', 'en'), 'en');
      for (const rec of recs.filter((r) => r.code === 'common' || r.code === 'lengthen')) {
        for (const word of rec.example.match(/[A-Z][a-z]+/g) ?? []) {
          assert.ok(themed.has(word), word);
          seen.add(word);
        }
      }
    }
    assert.ok(seen.size > 40, `${seen.size} different words`);
  });

  it('a sequence the analyzer flags is named, so the advice never stays empty for it', () => {
    const rec = advise('Violet7890!Harbor', 'en').find((r) => r.code === 'sequence');
    assert.match(rec.tip, /“7890”/);
  });

  it('English advice is all English', () => {
    for (const password of ['P@ssw0rd1990', 'hello12345', 'abcabcabc', 'zzzzzz1', 'Summer2024!', 'kotik', 'qwerty']) {
      for (const rec of advise(password, 'en')) assert.doesNotMatch(rec.tip + rec.example, CYRILLIC, password);
    }
  });
});

describe('advice for a leaked password', () => {
  it('says how often it leaked and offers a passphrase of four different words', () => {
    const analysis = analyzePassword('qwerty', 'en');
    const rec = breachRecommendation(analysis, 1234567, 'en', { rand: steppingRand() });
    assert.equal(rec.code, 'breached');
    assert.match(rec.tip, /1,234,567/);
    const parts = rec.example.split('-');
    assert.equal(parts.length, 4);
    for (const part of parts) assert.match(part, /^[A-Z][a-z]+\d$/);
    assert.equal(new Set(parts.map((p) => p.slice(0, -1))).size, 4);
    assert.ok(rec.entropyGain > 0);
  });
});

describe('nistReasons — the NIST SP 800-63B-4 badge', () => {
  it('asks for 15 characters, as NIST does when the password is the only protection', () => {
    assert.equal(NIST_MIN_LENGTH, 15);
    assert.deepEqual(nistReasons('Tr0ub4dor&3'), ['nist_reason_length'], '11 characters are not enough alone');
    assert.deepEqual(nistReasons('correct horse b'), [], '15 characters pass');
    assert.deepEqual(nistReasons('пароль-гроза-моря'.slice(0, 14)), ['nist_reason_length'], 'counts characters, not bytes');
  });
  it('names a breach, one repeated character and a common pattern', () => {
    assert.deepEqual(nistReasons('correct horse battery', { breachCount: 3 }), ['nist_reason_breached']);
    assert.deepEqual(nistReasons('aaaaaaaaaaaaaaaa'), ['nist_reason_repeated']);
    assert.deepEqual(nistReasons('correct horse battery', { weaknessCodes: ['common_pattern'] }), ['nist_reason_pattern']);
    assert.deepEqual(nistReasons('short', { breachCount: null, weaknessCodes: undefined }), ['nist_reason_length']);
  });
});

// The standard asks to compare the password with the leaked ones. Until that comparison has been
// made the badge says nothing: «no answer» is not «not breached».
describe('nistVerdict — «compliant» only after the breach check', () => {
  const good = 'correct horse battery';

  it('gives no verdict while the breach check has not answered', () => {
    assert.deepEqual(nistVerdict(good), { verdict: 'unknown', reasons: [] }, 'no answer given');
    assert.deepEqual(nistVerdict(good, { breachCount: null }), { verdict: 'unknown', reasons: [] }, 'null: not asked, or the service did not answer');
    assert.deepEqual(nistVerdict(good, { breachCount: undefined, weaknessCodes: [] }), { verdict: 'unknown', reasons: [] });
  });

  it('never reads null as «not breached»', () => {
    for (const password of [good, 'пароль-гроза-моря-и-суши', 'x'.repeat(14) + 'y1']) {
      assert.notEqual(nistVerdict(password, { breachCount: null }).verdict, 'pass', password);
      assert.notEqual(nistVerdict(password).verdict, 'pass', password);
    }
  });

  it('passes once the check has answered «not found»', () => {
    assert.deepEqual(nistVerdict(good, { breachCount: 0 }), { verdict: 'pass', reasons: [] });
  });

  it('fails with the breach as the reason when the password was found', () => {
    assert.deepEqual(nistVerdict(good, { breachCount: 12 }), { verdict: 'fail', reasons: ['nist_reason_breached'] });
  });

  it('fails at once on what needs no one\'s answer: the length, one repeated character, a common pattern', () => {
    assert.deepEqual(nistVerdict('Tr0ub4dor&3'), { verdict: 'fail', reasons: ['nist_reason_length'] });
    assert.deepEqual(nistVerdict('Tr0ub4dor&3', { breachCount: null }), { verdict: 'fail', reasons: ['nist_reason_length'] });
    assert.deepEqual(nistVerdict('aaaaaaaaaaaaaaaa'), { verdict: 'fail', reasons: ['nist_reason_repeated'] });
    assert.deepEqual(nistVerdict(good, { weaknessCodes: ['common_pattern'] }), { verdict: 'fail', reasons: ['nist_reason_pattern'] });
    assert.deepEqual(nistVerdict('short', { breachCount: 0 }), { verdict: 'fail', reasons: ['nist_reason_length'] }, 'a clean breach answer does not lengthen it');
  });
});
