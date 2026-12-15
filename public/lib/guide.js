// The logic of the «Protection» tab (public/guide.js draws it): the six steps, the one-time codes,
// the attack table, the cards of «Spot the fake», the quizzes and the quantum sums. Nothing here
// touches the page or the network, so the browser and node:test run the same code
// (test/guide.test.js). Every word is a key of public/locales/<lang>.json: a list here names the
// keys, the page puts the words.

/** The six steps, in the order of the page: the id of each <article> is `guide-<id>`. */
export const STEPS = ['password', 'twofa', 'recovery', 'passkeys', 'keys', 'quantum'];

// --- Step 1: one password everywhere ---------------------------------------------------------

/**
 * The accounts of «One password for everything». `mail` is the account the others reset their
 * password through, so when it falls every account that recovers by mail falls with it.
 */
export const ACCOUNTS = ['mail', 'telegram', 'bank', 'shop', 'forum'];

/**
 * What falls when the forum leaks: an account with the forum's password falls at once; when the
 * mail falls, «forgot password» opens every other account too. `same` is the set of accounts that
 * share the forum's password. Returns account → 'leaked' | 'reused' | 'via-mail' | 'safe'.
 */
export function leakOutcome(same) {
  const out = {};
  for (const account of ACCOUNTS) {
    if (account === 'forum') out[account] = 'leaked';
    else out[account] = same.has(account) ? 'reused' : 'safe';
  }
  if (out.mail === 'reused') {
    for (const account of ACCOUNTS) if (out[account] === 'safe') out[account] = 'via-mail';
  }
  return out;
}

// --- Step 2: one-time codes (RFC 6238) --------------------------------------------------------

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

/** The bytes of a base32 secret, the form an authenticator app is given in a QR code. */
export function base32Decode(text) {
  const clean = String(text).toUpperCase().replace(/[\s=]/g, '');
  let bits = 0;
  let value = 0;
  const out = [];
  for (const char of clean) {
    const index = BASE32.indexOf(char);
    if (index < 0) throw new Error(`not base32: ${char}`);
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return new Uint8Array(out);
}

/**
 * The one-time code of RFC 6238 (TOTP, HMAC-SHA-1): the phone and the server each take the
 * shared secret and the number of the current 30-second window, and get the same digits without
 * talking to each other. `subtle` is crypto.subtle (the browser's, or node's in the tests).
 */
export async function totp(secret, seconds, { subtle = globalThis.crypto.subtle, step = 30, digits = 6 } = {}) {
  const counter = Math.floor(seconds / step);
  const message = new Uint8Array(8);
  let rest = counter;
  for (let i = 7; i >= 0; i--) {
    message[i] = rest % 256;
    rest = Math.floor(rest / 256);
  }
  const key = await subtle.importKey('raw', secret, { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  const mac = new Uint8Array(await subtle.sign('HMAC', key, message));
  const offset = mac[mac.length - 1] & 0x0f;
  const number =
    ((mac[offset] & 0x7f) << 24) | (mac[offset + 1] << 16) | (mac[offset + 2] << 8) | mac[offset + 3];
  return String(number % 10 ** digits).padStart(digits, '0');
}

/** The seconds left in the current window of `step` seconds. */
export function secondsLeft(seconds, step = 30) {
  return step - (Math.floor(seconds) % step);
}

// --- Step 2: «You are the attacker» ------------------------------------------------------------

/** The second factors a reader can put on the made-up account, weakest first. */
export const DEFENCES = ['none', 'sms', 'app', 'push', 'key'];

/** The four attacks, in the order of the table. */
export const ATTACKS = ['password', 'simswap', 'phishing', 'pushbomb'];

/**
 * How each attack ends against each defence: 'in' — the attacker is in; 'stopped'; 'you' — it
 * depends on what the owner taps. The reason of a cell is the key `g_atk_<defence>_<attack>`.
 */
export const OUTCOMES = {
  none: { password: 'in', simswap: 'in', phishing: 'in', pushbomb: 'in' },
  sms: { password: 'stopped', simswap: 'in', phishing: 'in', pushbomb: 'stopped' },
  app: { password: 'stopped', simswap: 'stopped', phishing: 'in', pushbomb: 'stopped' },
  push: { password: 'stopped', simswap: 'stopped', phishing: 'you', pushbomb: 'you' },
  key: { password: 'stopped', simswap: 'stopped', phishing: 'stopped', pushbomb: 'stopped' }
};

/** How many of the four attacks a defence stops for sure. */
export function stoppedCount(defence) {
  return Object.values(OUTCOMES[defence]).filter((outcome) => outcome === 'stopped').length;
}

// --- Step 2: the push storm ---------------------------------------------------------------------

/** The made-up sign-in requests of the push storm: the city and the device of each. */
export const PUSHES = [
  { city: 'g_push_city_1', device: 'Chrome · Windows' },
  { city: 'g_push_city_2', device: 'Safari · macOS' },
  { city: 'g_push_city_1', device: 'Firefox · Linux' },
  { city: 'g_push_city_3', device: 'Chrome · Android' },
  { city: 'g_push_city_2', device: 'Edge · Windows' },
  { city: 'g_push_city_1', device: 'Chrome · Windows' }
];

// --- Step 3: «Spot the fake» ------------------------------------------------------------------

/**
 * The cards: what it is (the kind of message), who sent it, the text and, where there is one, the
 * address in it — written as text, never a link. `fake` is the answer; `why` the key that says
 * how one tells. The addresses of the fakes are made up; the real ones are the services' own.
 */
export const CARDS = [
  { id: 1, kind: 'sms', from: 'BANK', address: 'bank-unblock24.top', fake: true },
  { id: 2, kind: 'tg', from: 'Telegram', fake: false },
  { id: 3, kind: 'tg', from: 'g_card_3_from', address: 'vote-konkurs.top', fake: true },
  { id: 4, kind: 'mail', from: 'Google <no-reply@accounts.google.com>', address: 'myaccount.google.com', fake: false },
  { id: 5, kind: 'page', from: '', address: 'accounts.google.com.secure-login.site', fake: true },
  { id: 6, kind: 'sms', from: 'BANK', fake: true },
  { id: 7, kind: 'page', from: '', address: 'web.telegram.org', fake: false },
  { id: 8, kind: 'mail', from: 'Mail Support <support@mail-storage-upgrade.com>', address: 'mail-storage-upgrade.com', fake: true }
];

/** The score of «Spot the fake»: right answers out of the cards answered. */
export function cardScore(answers) {
  let right = 0;
  for (const card of CARDS) if (card.id in answers && answers[card.id] === card.fake) right++;
  return { right, answered: Object.keys(answers).length, total: CARDS.length };
}

/**
 * The part of an address that names its owner: the last two labels of the host, the way to read
 * an address in a hurry. accounts.google.com.secure-login.site belongs to secure-login.site.
 */
export function registrableDomain(address) {
  const host = String(address).replace(/^[a-z]+:\/\//i, '').split(/[/?#]/)[0].toLowerCase();
  const labels = host.split('.').filter(Boolean);
  return labels.slice(-2).join('.');
}

// --- Step 3: «Could you get the account back?» ------------------------------------------------

/** The questions, each a yes/no; the key `g_rec_q_<id>` asks, `g_rec_fix_<id>` says what to do on «no». */
export const RECOVERY = ['codes', 'contacts', 'second', 'sessions', 'simpin', 'trusted'];

/** The verdict for the «yes» answers: 'good' (all or all but one), 'some' (3–4), 'risk' (fewer). */
export function recoveryVerdict(yes) {
  const n = yes.size;
  if (n >= RECOVERY.length - 1) return 'good';
  if (n >= 3) return 'some';
  return 'risk';
}

// --- Step 5: «Do you need a key?» ---------------------------------------------------------------

/** The questions and the points of each answer; `g_keyq_<q>` asks, `g_keyq_<q>_<a>` answers. */
export const KEY_QUIZ = [
  { id: 'who', answers: { regular: 0, public: 2, admin: 3 } },
  { id: 'stake', answers: { personal: 0, money: 1, systems: 3 } },
  { id: 'targeted', answers: { no: 0, yes: 2 } },
  { id: 'carry', answers: { yes: 0, no: -1 } }
];

/** 'passkeys' (passkeys and an app are enough), 'nice' (a key helps), 'need' (buy two keys). */
export function keyVerdict(points) {
  if (points >= 4) return 'need';
  if (points >= 2) return 'nice';
  return 'passkeys';
}

// --- Step 6: how long a secret must last ----------------------------------------------------------

/** The kinds of data and the years each must stay secret (a rough figure for a reader to move). */
export const SHELF = [
  { id: 'chat', years: 10 },
  { id: 'medical', years: 50 },
  { id: 'passport', years: 30 },
  { id: 'business', years: 7 },
  { id: 'password', years: 1 }
];

/**
 * Mosca's rule, the plain sum behind «harvest now, decrypt later»: what is recorded today in transit
 * and has to stay secret for `years` is at risk if a machine that breaks it may come before
 * `now + years`. `migrate` is how long the service still needs to move to the new algorithms
 * (0 when it already uses them, as a messenger with post-quantum encryption does).
 */
export function harvestRisk({ now, years, quantumYear, migrate = 0 }) {
  const until = now + migrate + years;
  return { until, atRisk: until >= quantumYear, margin: quantumYear - until };
}

/**
 * Grover's algorithm, the best a quantum machine can do against a password or a symmetric key: the
 * search takes about the square root of the tries, as if the secret had half its bits. The tier:
 * 'weak' — under 60 bits, weak today without any quantum machine; 'ok' — strong today, but the half
 * left is under 64; 'safe' — 128 bits and more, 64 or more after the halving.
 */
export function groverBits(bits) {
  const before = Math.max(0, Math.floor(bits));
  const after = Math.floor(before / 2);
  const tier = before < 60 ? 'weak' : after < 64 ? 'ok' : 'safe';
  return { before, after, tier };
}
