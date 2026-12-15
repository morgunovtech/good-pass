// The generator's logic, without the page: random passwords and passphrases,
// and their exact entropy. public/generator.js draws the controls; the tests
// call these functions directly. Everything runs in the browser: the
// randomness is the browser's (crypto.getRandomValues), nothing is sent.

export const LOWER = 'abcdefghijklmnopqrstuvwxyz';
export const UPPER = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
export const DIGITS = '0123456789';
export const SYMBOLS = '!@#$%^&*()-_=+[]{}|;:,.<>?';

// Characters a reader mixes up when copying by hand: l, I, 1 and |; O and 0; o and i.
export const LOOKALIKES = 'iIlLoO01|';

// The symbols of the «digit or symbol» separator: they need no Shift-dance on
// a phone and never end a word for a double-click.
export const SEPARATOR_SYMBOLS = '!@#$%^&*';

// A separator is one fixed character or a set: a random one of the set goes
// between every two words.
export const SEPARATORS = {
  hyphen: '-',
  space: ' ',
  dot: '.',
  comma: ',',
  underscore: '_',
  digit: { set: DIGITS },
  digitsymbol: { set: DIGITS + SEPARATOR_SYMBOLS }
};

export const LIMITS = {
  length: { min: 8, max: 64, default: 20 },
  words: { min: 3, max: 10, default: 5 }
};

export const DEFAULTS = {
  random: { length: LIMITS.length.default, upper: true, lower: true, digits: true, symbols: true, noLookalikes: true },
  passphrase: { words: LIMITS.words.default, separator: 'hyphen', capitalize: true, numbers: true, theme: 'default' }
};

/**
 * A uniform random integer in [0, max): rejection sampling, so no value is
 * likelier than another (a plain «% max» favours the small ones).
 */
export function randomInt(max, source = globalThis.crypto) {
  if (!Number.isInteger(max) || max < 1 || max > 2 ** 32) throw new RangeError(`randomInt: ${max}`);
  const limit = Math.floor(2 ** 32 / max) * max;
  const buffer = new Uint32Array(1);
  for (;;) {
    source.getRandomValues(buffer);
    if (buffer[0] < limit) return buffer[0] % max;
  }
}

export function pick(items, rand = randomInt) {
  return items[rand(items.length)];
}

/** The character groups the settings switch on; with none on, lowercase and digits. */
export function characterGroups(settings) {
  const strip = (chars) => (settings.noLookalikes ? [...chars].filter((c) => !LOOKALIKES.includes(c)).join('') : chars);
  const groups = [];
  if (settings.lower) groups.push(strip(LOWER));
  if (settings.upper) groups.push(strip(UPPER));
  if (settings.digits) groups.push(strip(DIGITS));
  if (settings.symbols) groups.push(strip(SYMBOLS));
  return groups.length ? groups : [strip(LOWER), strip(DIGITS)];
}

function clampLength(length) {
  const n = Math.round(Number(length));
  if (!Number.isFinite(n)) return LIMITS.length.default;
  return Math.min(LIMITS.length.max, Math.max(LIMITS.length.min, n));
}

/**
 * A random password: every switched-on group appears at least once and no
 * character stands twice in a row. Drawn uniformly among all such passwords —
 * a draw that misses a group is thrown away whole, not patched.
 */
export function generateRandom(settings, rand = randomInt) {
  const groups = characterGroups(settings);
  const pool = groups.join('');
  const length = clampLength(settings.length);

  for (;;) {
    const chars = [];
    for (let i = 0; i < length; i++) {
      let c;
      do c = pool[rand(pool.length)]; while (c === chars[i - 1]);
      chars.push(c);
    }
    if (groups.every((group) => chars.some((c) => group.includes(c)))) return chars.join('');
  }
}

// Strings of length n over a alphabet letters with no letter twice in a row.
function noRepeatCount(a, n) {
  if (a <= 0) return 0;
  if (a === 1) return n === 1 ? 1 : 0;
  return a * (a - 1) ** (n - 1);
}

/**
 * The exact entropy of generateRandom with these settings, in bits: log2 of
 * how many passwords it can give, all equally likely. Inclusion–exclusion
 * over the groups that may be missing.
 */
export function randomEntropy(settings) {
  const sizes = characterGroups(settings).map((g) => g.length);
  const pool = sizes.reduce((a, b) => a + b, 0);
  const length = clampLength(settings.length);
  let count = 0;
  for (let mask = 0; mask < 1 << sizes.length; mask++) {
    let missing = 0;
    let bits = 0;
    for (let i = 0; i < sizes.length; i++) {
      if (mask & (1 << i)) {
        missing += sizes[i];
        bits++;
      }
    }
    count += (bits % 2 ? -1 : 1) * noRepeatCount(pool - missing, length);
  }
  return Math.log2(count);
}

function clampWords(words) {
  const n = Math.round(Number(words));
  if (!Number.isFinite(n)) return LIMITS.words.default;
  return Math.min(LIMITS.words.max, Math.max(LIMITS.words.min, n));
}

function separatorOf(name) {
  return SEPARATORS[name] ?? SEPARATORS.hyphen;
}

export function capitalize(word, locale) {
  const lower = word.toLocaleLowerCase(locale);
  return lower.charAt(0).toLocaleUpperCase(locale) + lower.slice(1);
}

/**
 * A passphrase from a word list: { text, words } — the words as drawn, for
 * the mnemonic sentence. Words may repeat (each is an independent draw, which
 * is what the entropy counts).
 */
export function generatePassphrase(settings, list, rand = randomInt, locale) {
  if (!list?.length) throw new Error('generatePassphrase: empty word list');
  const count = clampWords(settings.words);
  const separator = separatorOf(settings.separator);
  const words = [];
  const parts = [];
  for (let i = 0; i < count; i++) {
    const word = pick(list, rand);
    words.push(word);
    let part = settings.capitalize ? capitalize(word, locale) : word.toLocaleLowerCase(locale);
    if (settings.numbers) part += DIGITS[rand(10)];
    parts.push(part);
  }
  let text = parts[0];
  for (let i = 1; i < parts.length; i++) {
    text += (typeof separator === 'string' ? separator : pick(separator.set, rand)) + parts[i];
  }
  return { text, words };
}

/** The exact entropy of generatePassphrase with these settings and a list of listSize words. */
export function passphraseEntropy(settings, listSize) {
  const count = clampWords(settings.words);
  const separator = separatorOf(settings.separator);
  let bits = count * Math.log2(listSize);
  if (settings.numbers) bits += count * Math.log2(10);
  if (typeof separator !== 'string') bits += (count - 1) * Math.log2(separator.set.length);
  return bits;
}

/** A word list file of public/words/: one word a line, «#» starts a note. */
export function parseWordList(text) {
  return String(text)
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#'));
}

/** What a character is, for the colours of the result: letter, digit or symbol. */
export function charKind(c) {
  if (/\p{L}/u.test(c)) return 'letter';
  if (/\p{Nd}/u.test(c)) return 'digit';
  return 'symbol';
}

/**
 * Whether a language change has to make the generator's result again: a result
 * on screen speaks the old language, and so would one still on its way (a newer
 * ticket than the one shown), such as the first passphrase waiting for its list.
 */
export function redoOnLanguageChange(hasResult, ticket, shownTicket) {
  return hasResult || ticket !== shownTicket;
}
