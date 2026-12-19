import { messagesFor } from './i18n/index.js';

export { pluralize } from './i18n/ru.js';

// The analysis works with codes (score "very_weak", weakness "too_short", …);
// the texts in the asked language come from ./i18n/ at the very end.

// Shared regex for special/symbol characters — used in charset, weaknesses, and strengths.
const SYMBOL_REGEX = /[~!@#$%^&*()\-_=+\[\]{}|;:'",.<>/?`\\]/;

const COMMON_PATTERNS = [
  'password', 'qwerty', 'letmein', 'welcome', 'admin', 'login',
  'abc123', '1111', '1234', '12345', '123456', '12345678', '123456789',
  'iloveyou', 'monkey', 'dragon', 'master', 'shadow', 'sunshine',
  'princess', 'football', 'charlie', 'trustno1', 'hunter', 'ranger',
  'buster', 'thomas', 'robert', 'batman', 'access', 'hello',
  'michael', 'superman', 'starwars', 'passw0rd', 'baseball',
  'mustang', 'soccer', 'hockey', 'killer', 'george', 'phoenix',
  'andrew', 'joshua', 'summer', 'secret', 'flower', 'hottie',
  'loveme', 'freedom', 'whatever', 'nicole', 'jordan', 'jennifer',
  'amanda', 'daniel', 'matthew', 'ginger', 'pepper', 'jessica',
  'silver', 'cookie', 'ashley', 'bailey', 'hannah', 'jasper',
  'maggie', 'bandit', 'yankees', 'lakers', 'junior', 'trigger',
  'harley', 'sparky', 'dallas', 'london', 'merlin', 'diamond',
  'golfer', 'cheese', 'arsenal', 'chelsea', 'falcon', 'winner',
  'orange', 'purple', 'peanut', 'butter', 'compaq', 'cowboy',
  'chicken', 'samson', 'apple', 'toyota', 'marina', 'austin',
  'dakota', 'maverick', 'matrix', 'hammer', 'murphy', 'guitar',
  'letmein', 'angel', 'tiger', 'fender', 'bigdog', 'wizard',
  'corvette', 'bulldog', 'midnight', 'computer', 'internet', 'asshole',
  'fuckyou', 'thunder', 'panther', 'elephant', 'nothing', 'yankee',
  'jackson', 'camaro', 'steelers', 'dolphins', 'eagles', 'boomer',
  'spider', 'abcdef', 'abcabc', 'qazwsx', 'qwert', 'zxcvbn',
  'пароль', 'привет', 'любовь', 'россия', 'москва', 'солнце',
  'дракон', 'мастер', 'футбол', 'лето', 'тайна', 'звезда'
];

const COMMON_SEQUENCES = [
  '0123', '1234', '2345', '3456', '4567', '5678', '6789', '7890'
];

const KEYBOARD_PATTERNS = [
  // Latin QWERTY
  'qwerty', 'qwert', 'asdf', 'asdfg', 'zxcv', 'zxcvb',
  'qazwsx', 'poiuy', 'lkjhg', 'mnbvc',
  // Russian JCUKEN
  'йцукен', 'йцуке', 'фыва', 'фывап', 'ячсми', 'ячсм',
  'ёйцуке', 'олджэ', 'ячсмит'
];

// L33t-speak substitution map.
const LEET_MAP = {
  '@': 'a', '4': 'a', '8': 'b', '(': 'c', '3': 'e',
  '6': 'g', '#': 'h', '1': 'i', '!': 'i', '|': 'l',
  '0': 'o', '$': 's', '5': 's', '7': 't', '+': 't',
  '%': 'x', '2': 'z'
};

export const GUESS_RATE_PER_SECOND = 1_000_000_000; // 1 billion guesses per second.

export function analyzePassword(password, lang) {
  const m = messagesFor(lang);
  const normalized = String(password ?? '');
  const length = [...normalized].length; // Correct length for emoji / surrogate pairs.
  const charspace = calculateCharsetSize(normalized);
  const rawEntropy = length ? length * Math.log2(charspace || 1) : 0;

  const weaknessCodes = identifyWeaknesses(normalized, rawEntropy);
  const penalty = calculatePenalty(normalized);
  const entropyBits = rawEntropy * penalty;

  const crackSeconds = estimateBruteForceSeconds(entropyBits);
  const strengthCodes = identifyStrengths(normalized, entropyBits);
  const score = scoreForEntropy(entropyBits, weaknessCodes);

  return {
    scoreLabel: m.score[score],
    entropyBits: Number(entropyBits.toFixed(2)),
    estimatedTime: formatDuration(crackSeconds, lang),
    estimatedSeconds: crackSeconds,
    strengths: strengthCodes.map((code) => m.strengths[code]),
    weaknesses: weaknessCodes.map((code) => m.weaknesses[code]),
    // The same in every language: what a client checks instead of the texts.
    score,
    weaknessCodes
  };
}

export function calculateCharsetSize(password) {
  let size = 0;
  const hasLower = /[a-z]/.test(password);
  const hasUpper = /[A-Z]/.test(password);
  const hasDigits = /\d/.test(password);
  const hasSymbols = SYMBOL_REGEX.test(password);
  const hasSpace = /\s/.test(password);
  const hasCyrillicLower = /[а-яё]/.test(password);
  const hasCyrillicUpper = /[А-ЯЁ]/.test(password);
  const hasOtherUnicode = /[^\x00-\x7Fа-яёА-ЯЁ]/.test(password);

  if (hasLower) size += 26;
  if (hasUpper) size += 26;
  if (hasDigits) size += 10;
  if (hasSymbols) size += 32; // printable ASCII punctuation; the space is counted below.
  if (hasSpace) size += 1;
  // Each case by itself, as for Latin: a lowercase-only password is not credited with capitals.
  if (hasCyrillicLower) size += 33;
  if (hasCyrillicUpper) size += 33;
  if (hasOtherUnicode) size += 100; // conservative bucket for other Unicode.

  if (size === 0) {
    size = new Set([...password]).size || 1;
  }

  return size;
}

/**
 * Penalty factor (0..1) that reduces raw entropy for passwords with
 * repetitive patterns, low unique-char ratio, or dictionary content.
 */
function calculatePenalty(password) {
  const chars = [...password];
  const length = chars.length;
  if (length === 0) return 1;

  let penalty = 1;

  // Repetition: ratio of unique chars to total length.
  const uniqueRatio = new Set(chars).size / length;
  if (uniqueRatio < 0.4) penalty *= 0.5;
  else if (uniqueRatio < 0.6) penalty *= 0.75;

  // All-same character.
  if (/^(.)\1+$/u.test(password)) {
    penalty *= 0.1;
  }

  // Sequential repetition ("abcabcabc").
  for (let chunk = 1; chunk <= Math.floor(length / 2); chunk++) {
    const slice = password.slice(0, chunk);
    if (slice.repeat(Math.ceil(length / chunk)).slice(0, length) === password) {
      penalty *= 0.3;
      break;
    }
  }

  // L33t-decoded matches against common patterns.
  const decoded = decodeLeet(password);
  const lower = password.toLowerCase();
  let known = false;
  for (const pattern of COMMON_PATTERNS) {
    if (lower === pattern || decoded === pattern) {
      penalty *= 0.15;
      known = true;
      break;
    }
    if (lower.includes(pattern) || decoded.includes(pattern)) {
      penalty *= 0.5;
      known = true;
      break;
    }
  }

  // A keyboard walk is guessed like a word: «йцукен» and «asdfg» cost what «qwerty» does. Once —
  // a walk that is also in the list above («qwerty») has paid already.
  if (!known && KEYBOARD_PATTERNS.some((walk) => lower.includes(walk))) {
    penalty *= 0.5;
  }

  return Math.max(penalty, 0.05);
}

function decodeLeet(password) {
  return [...password.toLowerCase()]
    .map(ch => LEET_MAP[ch] || ch)
    .join('');
}

export function estimateBruteForceSeconds(entropyBits) {
  if (!Number.isFinite(entropyBits) || entropyBits <= 0) {
    return 0;
  }

  const logSeconds = entropyBits - Math.log2(GUESS_RATE_PER_SECOND);
  const seconds = Math.pow(2, logSeconds);
  if (!Number.isFinite(seconds)) {
    return Number.POSITIVE_INFINITY;
  }

  return seconds;
}

const TIME_UNITS = [
  { seconds: 31_536_000, unit: 'year' },
  { seconds: 86_400, unit: 'day' },
  { seconds: 3_600, unit: 'hour' },
  { seconds: 60, unit: 'minute' },
  { seconds: 1, unit: 'second' }
];

/** Past this many seconds a brute-force time is worded as «practically impossible». */
export const BEYOND_SECONDS = 1e18;

export function formatDuration(seconds, lang) {
  const m = messagesFor(lang);
  if (!Number.isFinite(seconds) || seconds > BEYOND_SECONDS) {
    return m.time.beyond;
  }

  if (seconds <= 1) {
    return m.time.instant;
  }

  let remaining = Math.round(seconds);
  const parts = [];

  for (const { seconds: size, unit } of TIME_UNITS) {
    if (remaining < size) continue;
    const value = Math.floor(remaining / size);
    remaining -= value * size;
    const label = m.plural(value, m.time.units[unit]);
    parts.push(`${value.toLocaleString(m.locale)} ${label}`);
    if (parts.length === 2) break;
  }

  return parts.length ? parts.join(m.time.and) : m.time.underSecond;
}

/**
 * The level of the bar under the field, 0–4, drawn at once on every keystroke (the analysis
 * follows a moment later): by length and by what kinds of characters there are. A letter and a
 * digit are those of any alphabet, so a Russian password counts as a Latin one does.
 */
export function inlineLevel(password) {
  const text = String(password ?? '');
  const length = [...text].length;
  let level = 0;
  if (length >= 4) level = 1;
  if (length >= 8) level = 2;
  if (length >= 12 && /\p{L}/u.test(text) && /\p{N}/u.test(text)) level = 3;
  if (length >= 16 && /[^\p{L}\p{N}]/u.test(text)) level = 4;
  return level;
}

function identifyWeaknesses(password, entropyBits) {
  const weaknesses = [];
  const chars = [...password];
  const length = chars.length;
  const uniqueChars = new Set(chars);

  if (length < 8) {
    weaknesses.push('too_short');
  }

  if (length >= 8 && length < 12) {
    weaknesses.push('short');
  }

  if (/^(.)\1+$/u.test(password)) {
    weaknesses.push('repeated');
  }

  if (uniqueChars.size <= 2 && length > 2) {
    weaknesses.push('few_unique');
  }

  const lowerPassword = password.toLowerCase();
  const leetDecoded = decodeLeet(password);

  for (const pattern of COMMON_PATTERNS) {
    if (lowerPassword.includes(pattern) || leetDecoded.includes(pattern)) {
      weaknesses.push('common_pattern');
      break;
    }
  }

  if (COMMON_SEQUENCES.some((seq) => lowerPassword.includes(seq))) {
    weaknesses.push('sequence');
  }

  if (KEYBOARD_PATTERNS.some((seq) => lowerPassword.includes(seq))) {
    weaknesses.push('keyboard');
  }

  // Date patterns: YYYY, DD/MM/YYYY-like, DDMMYYYY.
  if (/(?:19|20)\d{2}/.test(password) || /\d{2}[./-]\d{2}[./-]\d{4}/.test(password)) {
    weaknesses.push('date');
  }

  if (entropyBits < 36) {
    weaknesses.push('low_entropy');
  }

  if (!/[A-Za-zа-яёА-ЯЁ]/.test(password)) {
    weaknesses.push('no_letters');
  }

  if (!/\d/.test(password)) {
    weaknesses.push('no_digits');
  }

  if (!SYMBOL_REGEX.test(password)) {
    weaknesses.push('no_symbols');
  }

  return [...new Set(weaknesses)];
}

// Where a weakness sits in the password, so advice can name it. Each finder
// returns the fragment as it is typed (a leet «p@ssw0rd» stays as typed) and
// its place, or null. The l33t map is one character for one, so a match in the
// decoded string has the same place in the typed one.

function longestMatch(haystacks, patterns) {
  let best = null;
  for (const pattern of patterns) {
    for (const [source, text] of haystacks) {
      const index = text.indexOf(pattern);
      if (index >= 0 && (!best || pattern.length > best.length)) {
        best = { index, length: [...pattern].length, word: pattern, leet: source === 'leet' };
      }
    }
  }
  return best;
}

function slice(chars, index, length) {
  return chars.slice(index, index + length).join('');
}

/** The fragments behind the weaknesses: { common, keyboard, sequence, date, run, chunk }. */
export function findFragments(password) {
  const typed = String(password ?? '');
  const chars = [...typed];
  // Positions count characters, not UTF-16 units: an emoji is one.
  // Lowercased one character for one («İ» would become two and shift every place after it).
  const lower = chars.map((ch) => {
    const low = ch.toLowerCase();
    return [...low].length === 1 ? low : ch;
  });
  const leet = lower.map((ch) => LEET_MAP[ch] || ch);
  const at = (match) => (match ? { ...match, index: [...lower.join('').slice(0, match.index)].length } : null);

  const fragments = {};

  // Every common word, longest first, none overlapping another.
  fragments.common = [];
  const taken = [];
  const byLength = [...new Set(COMMON_PATTERNS)].sort((x, y) => [...y].length - [...x].length);
  for (const pattern of byLength) {
    for (const text of [lower.join(''), leet.join('')]) {
      let from = text.indexOf(pattern);
      while (from >= 0) {
        const index = [...text.slice(0, from)].length;
        const length = [...pattern].length;
        if (!taken.some(([i, n]) => index < i + n && i < index + length)) {
          taken.push([index, length]);
          const fragment = slice(chars, index, length);
          fragments.common.push({ fragment, index, word: pattern, leet: fragment.toLowerCase() !== pattern });
        }
        from = text.indexOf(pattern, from + 1);
      }
    }
  }

  const keyboard = at(longestMatch([['plain', lower.join('')]], KEYBOARD_PATTERNS));
  if (keyboard) fragments.keyboard = { fragment: slice(chars, keyboard.index, keyboard.length), index: keyboard.index };

  // The longest run of digits going up by one (or down), four or more.
  let best = null;
  for (let i = 0; i < chars.length; i++) {
    for (const step of [1, -1]) {
      let j = i;
      while (j + 1 < chars.length && /\d/.test(chars[j]) && /\d/.test(chars[j + 1]) && Number(chars[j + 1]) - Number(chars[j]) === step) j++;
      const length = j - i + 1;
      if (length >= 4 && (!best || length > best.length)) best = { index: i, length };
    }
  }
  // The analyzer's own list too: «7890» goes from 9 to 0, which the run above does not count.
  const joined = lower.join('');
  for (const seq of COMMON_SEQUENCES) {
    for (let from = joined.indexOf(seq); from >= 0; from = joined.indexOf(seq, from + 1)) {
      const index = [...joined.slice(0, from)].length;
      if (best && index <= best.index + best.length && best.index <= index + seq.length) {
        const end = Math.max(best.index + best.length, index + seq.length);
        best = { index: Math.min(best.index, index), length: end - Math.min(best.index, index) };
      } else if (!best || seq.length > best.length) {
        best = { index, length: seq.length };
      }
    }
  }
  if (best) fragments.sequence = { fragment: slice(chars, best.index, best.length), index: best.index };

  const date = /\d{2}[./-]\d{2}[./-]\d{4}/.exec(typed) ?? /(?:19|20)\d{2}/.exec(typed);
  if (date) fragments.date = { fragment: date[0], index: [...typed.slice(0, date.index)].length };

  const run = /(.)\1{2,}/u.exec(typed);
  if (run && [...run[0]].length < chars.length) {
    fragments.run = { fragment: run[0], index: [...typed.slice(0, run.index)].length, count: [...run[0]].length };
  }

  // The whole password is one piece repeated: «abcabcabc».
  for (let size = 1; size <= chars.length / 2; size++) {
    if (chars.length % size) continue;
    const piece = slice(chars, 0, size);
    if (piece.repeat(chars.length / size) === typed) {
      fragments.chunk = { fragment: piece, index: 0, count: chars.length / size };
      break;
    }
  }

  return fragments;
}

function identifyStrengths(password, entropyBits) {
  const chars = [...password];
  const length = chars.length;
  const strengths = [];

  if (length >= 16) {
    strengths.push('very_long');
  } else if (length >= 12) {
    strengths.push('long');
  }

  if (/[A-ZА-ЯЁ]/u.test(password) && /[a-zа-яё]/u.test(password)) {
    strengths.push('mixed_case');
  }

  if (/\d/.test(password) && /[A-Za-zа-яёА-ЯЁ]/.test(password)) {
    strengths.push('letters_digits');
  }

  if (SYMBOL_REGEX.test(password)) {
    strengths.push('symbols');
  }

  if (/[^\x00-\x7F]/.test(password)) {
    strengths.push('unicode');
  }

  if (entropyBits >= 60) {
    strengths.push('high_entropy');
  }

  return strengths;
}

function scoreForEntropy(entropyBits, weaknessCodes) {
  const hasCriticalWeakness = weaknessCodes.includes('too_short') || weaknessCodes.includes('repeated');

  if (entropyBits < 28 || hasCriticalWeakness) {
    return 'very_weak';
  }
  if (entropyBits < 36) {
    return 'weak';
  }
  if (entropyBits < 60) {
    return 'medium';
  }
  if (entropyBits < 90) {
    return 'strong';
  }
  return 'excellent';
}
