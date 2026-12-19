import { analyzePassword, findFragments } from './passwordAnalyzer.js';
import { messagesFor } from './i18n/index.js';
import { DIGITS, SEPARATOR_SYMBOLS, capitalize, pick, randomInt } from './generate.js';
import { WORDLISTS } from '../wordlists.js';

// Advice on this very password: what to change in it, where, and an example
// of the password with that change. The page runs this in the browser; the API
// returns the same. Each advice is { code, tip, example, entropyGain }.

export const MAX_RECOMMENDATIONS = 3;

// A password this strong with no weak piece in it needs no change.
const STRONG_BITS = 90;

function fill(template, params) {
  return template.replace(/\{(\w+)\}/g, (whole, key) => (key in params ? String(params[key]) : whole));
}

// The words the examples are made of: the large list the caller passes (the
// page's public/words/<lang>.txt), else every themed list of the language
// together — about 400 words, 8.6 bits a word.
function exampleWords(words, lang) {
  if (words?.length) return words;
  return [...new Set(Object.values(WORDLISTS[lang] ?? WORDLISTS.ru).flat())];
}

// Words for the examples, none twice in one call.
function wordPicker(list, rand, locale) {
  const used = new Set();
  return () => {
    let w;
    do w = pick(list, rand); while (used.has(w) && used.size < list.length);
    used.add(w);
    return capitalize(w, locale);
  };
}

function overlaps(a, b) {
  return a.index < b.index + b.length && b.index < a.index + a.length;
}

// Random digits that are neither a run (1234, 9876) nor a year (19xx, 20xx).
function randomDigits(length, rand) {
  for (;;) {
    let digits = '';
    for (let i = 0; i < length; i++) digits += DIGITS[rand(10)];
    const found = findFragments(`x${digits}x`);
    if (!found.sequence && !found.date && !found.run) return digits;
  }
}

/**
 * Up to three pieces of advice for the password, the most important first:
 * the weak pieces it contains (each named, each replaced in the example), then
 * what it lacks. `words` is the word list for the examples (the page passes
 * its large one); without it, the language's themed lists.
 */
export function generateRecommendations(password, analysis, lang, { words, rand = randomInt } = {}) {
  if (!password) return [];
  const m = messagesFor(lang);
  const list = exampleWords(words, lang);
  const chars = [...password];
  const word = wordPicker(list, rand, m.locale);
  const twoWords = () => `${word()}-${word()}`;
  const replace = (index, length, by) => [...chars.slice(0, index), by, ...chars.slice(index + length)].join('');
  const times = (count) => m.plural(count, m.times);

  // The weak pieces, in order of how precisely the advice can explain them.
  const found = findFragments(password);
  const pieces = [];
  if (found.chunk) {
    const { fragment, count } = found.chunk;
    pieces.push({
      code: 'chunk', index: 0, length: chars.length,
      tip: fill(m.tips.chunk, { fragment, count, times: times(count) }),
      example: () => `${fragment}-${twoWords()}`
    });
  }
  for (const code of ['keyboard', 'sequence', 'date']) {
    const piece = found[code];
    if (!piece) continue;
    const length = [...piece.fragment].length;
    pieces.push({
      code, index: piece.index, length,
      tip: fill(m.tips[code], { fragment: piece.fragment }),
      example: () => replace(piece.index, length, code === 'sequence' ? randomDigits(length, rand) : twoWords())
    });
  }
  for (const piece of found.common ?? []) {
    const length = [...piece.fragment].length;
    pieces.push({
      code: piece.leet ? 'common_leet' : 'common', index: piece.index, length,
      tip: fill(piece.leet ? m.tips.common_leet : m.tips.common, { fragment: piece.fragment, word: piece.word }),
      example: () => replace(piece.index, length, twoWords())
    });
  }
  if (found.run) {
    const { fragment, index, count } = found.run;
    pieces.push({
      code: 'run', index, length: count,
      tip: fill(m.tips.run, { fragment, count, times: times(count) }),
      example: () => replace(index, count, [...fragment][0] + word())
    });
  }

  const recs = [];
  const add = (code, tip, example) => {
    if (recs.some((r) => r.example === example)) return;
    const gain = analyzePassword(example, lang).entropyBits - analysis.entropyBits;
    recs.push({ code, tip, example, entropyGain: Math.max(0, Math.round(gain)) });
  };

  const named = [];
  for (const piece of pieces) {
    if (named.some((other) => overlaps(piece, other))) continue;
    named.push(piece);
    add(piece.code, piece.tip, piece.example());
  }

  if (analysis.entropyBits < STRONG_BITS) {
    for (const advice of whatItLacks(chars, m, { word, rand })) add(...advice);
  }

  return recs.slice(0, MAX_RECOMMENDATIONS);
}

// What the password lacks: length, a capital, digits, a symbol — each put
// where it helps, not where everyone puts it.
function whatItLacks(chars, m, { word, rand }) {
  const password = chars.join('');
  const out = [];
  const inner = () => 1 + rand(Math.max(1, chars.length - 1)); // A place after the first character, before the end.
  const insert = (at, text) => [...chars.slice(0, at), text, ...chars.slice(at)].join('');

  // «Word2024!»: a capital first, the rest lowercase, digits and signs at the end.
  const shape = /^(\p{Lu}\p{Ll}{2,})([\d\p{P}\p{S}]+)$/u.exec(password);
  if (shape && /\d/.test(shape[2])) {
    const letters = [...shape[1].toLocaleLowerCase(m.locale)];
    const half = Math.ceil(letters.length / 2);
    const head = letters.slice(0, half).join('');
    const tail = letters.slice(half).join('');
    out.push(['shape', m.tips.shape, `${head}${shape[2]}${capitalize(tail, m.locale)}`]);
  }

  if (chars.length < 12) {
    let longer = password;
    while ([...longer].length < 12) longer += `-${word()}`;
    out.push(['lengthen', fill(m.tips.lengthen, { length: chars.length, count: 12 - chars.length }), longer]);
  }

  if (!/\p{Lu}/u.test(password) && /\p{Ll}/u.test(password)) {
    const places = chars.map((c, i) => (i > 0 && /\p{Ll}/u.test(c) ? i : -1)).filter((i) => i >= 0);
    const at = places.length ? pick(places, rand) : chars.findIndex((c) => /\p{Ll}/u.test(c));
    const upper = chars.map((c, i) => (i === at ? c.toLocaleUpperCase(m.locale) : c)).join('');
    out.push(['upper', m.tips.upper, upper]);
  }

  if (!/\d/.test(password)) {
    out.push(['digits', m.tips.digits, insert(inner(), randomDigits(2, rand))]);
  }

  if (!/[\p{P}\p{S}]/u.test(password)) {
    out.push(['symbol', m.tips.symbol, insert(inner(), pick(SEPARATOR_SYMBOLS, rand))]);
  }

  return out;
}

/**
 * The advice for a password found in breaches (the page learns that from its
 * breach check): change it everywhere; the example is a new passphrase.
 */
export function breachRecommendation(analysis, count, lang, { words, rand = randomInt } = {}) {
  const m = messagesFor(lang);
  const list = exampleWords(words, lang);
  const word = wordPicker(list, rand, m.locale);
  const parts = [];
  for (let i = 0; i < 4; i++) parts.push(word() + DIGITS[rand(10)]);
  const example = parts.join('-');
  const gain = analyzePassword(example, lang).entropyBits - analysis.entropyBits;
  return {
    code: 'breached',
    tip: fill(m.tips.breached, { count: Number(count).toLocaleString(m.locale) }),
    example,
    entropyGain: Math.max(0, Math.round(gain))
  };
}

// NIST SP 800-63B-4: the keys of what keeps a password from the badge. 15 characters when the
// password is the only protection; 8 is enough only with a second sign-in step, which this page
// cannot see, so it asks for 15.
export const NIST_MIN_LENGTH = 15;

/**
 * What keeps the password from the badge. `breachCount` is the answer of the breach check: a
 * number once it has answered, null while it has not run (or could not) — and null names no
 * reason here, which is not «not breached»: nistVerdict() says what follows from it.
 */
export function nistReasons(password, { breachCount = null, weaknessCodes = [] } = {}) {
  const reasons = [];
  if ([...password].length < NIST_MIN_LENGTH) reasons.push('nist_reason_length');
  if (breachCount > 0) reasons.push('nist_reason_breached');
  if (/^(.)\1+$/u.test(password)) reasons.push('nist_reason_repeated');
  if (weaknessCodes?.includes('common_pattern')) reasons.push('nist_reason_pattern');
  return reasons;
}

/**
 * The badge: 'fail' with its reasons as soon as one is known (the length needs no breach check),
 * 'pass' only when nothing is wrong and the breach check has answered «not found» (a count of 0),
 * and 'unknown' — no badge — while the comparison with the leaked passwords, which the standard
 * asks for, has not been made.
 */
export function nistVerdict(password, { breachCount = null, weaknessCodes = [] } = {}) {
  const reasons = nistReasons(password, { breachCount, weaknessCodes });
  if (reasons.length) return { verdict: 'fail', reasons };
  return { verdict: breachCount === 0 ? 'pass' : 'unknown', reasons };
}
