import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  ACCOUNTS, ATTACKS, CARDS, DEFENCES, KEY_QUIZ, OUTCOMES, PUSHES, RECOVERY, SHELF, STEPS,
  base32Decode, cardScore, groverBits, harvestRisk, keyVerdict, leakOutcome, recoveryVerdict,
  registrableDomain, secondsLeft, stoppedCount, totp
} from '../public/lib/guide.js';

const locale = async (lang) =>
  JSON.parse(await readFile(new URL(`../public/locales/${lang}.json`, import.meta.url), 'utf8'));

describe('guide: one password everywhere', () => {
  it('the forum always leaks; a different password keeps an account', () => {
    const out = leakOutcome(new Set(['bank']));
    assert.equal(out.forum, 'leaked');
    assert.equal(out.bank, 'reused');
    assert.equal(out.mail, 'safe');
    assert.equal(out.shop, 'safe');
  });
  it('a reused mail password opens every other account', () => {
    const out = leakOutcome(new Set(['mail']));
    assert.equal(out.mail, 'reused');
    for (const account of ['telegram', 'bank', 'shop']) assert.equal(out[account], 'via-mail');
  });
});

describe('guide: one-time codes (RFC 6238)', () => {
  const secret = new TextEncoder().encode('12345678901234567890');
  it('matches the test vectors of the RFC', async () => {
    assert.equal(await totp(secret, 59, { digits: 8 }), '94287082');
    assert.equal(await totp(secret, 1111111109, { digits: 8 }), '07081804');
    assert.equal(await totp(secret, 1234567890, { digits: 8 }), '89005924');
    assert.equal(await totp(secret, 59), '287082');
  });
  it('decodes base32 and counts the seconds left', () => {
    assert.deepEqual([...base32Decode('MZXW6===')], [...new TextEncoder().encode('foo')]);
    assert.equal(base32Decode('JBSWY3DPEHPK3PXP').length, 10);
    assert.equal(secondsLeft(60), 30);
    assert.equal(secondsLeft(89.2), 1);
  });
});

describe('guide: the attack table', () => {
  it('has an outcome for every defence and attack', () => {
    for (const d of DEFENCES) for (const a of ATTACKS) assert.match(OUTCOMES[d][a], /^(in|stopped|you)$/);
  });
  it('a key stops everything, nothing stops nothing, SMS falls to a SIM swap', () => {
    assert.equal(stoppedCount('key'), 4);
    assert.equal(stoppedCount('none'), 0);
    assert.equal(OUTCOMES.sms.simswap, 'in');
    assert.equal(OUTCOMES.app.simswap, 'stopped');
    assert.equal(OUTCOMES.app.phishing, 'in');
  });
});

describe('guide: spot the fake', () => {
  it('scores the answers', () => {
    assert.deepEqual(cardScore({ 1: true, 2: true }), { right: 1, answered: 2, total: CARDS.length });
  });
  it('reads the owner of an address from its end', () => {
    assert.equal(registrableDomain('accounts.google.com.secure-login.site'), 'secure-login.site');
    assert.equal(registrableDomain('https://myaccount.google.com/security'), 'google.com');
  });
  it('a card is fake exactly when its address does not belong to the sender', () => {
    for (const card of CARDS.filter((c) => c.address && !c.fake)) {
      assert.ok(['google.com', 'telegram.org'].includes(registrableDomain(card.address)), card.id);
    }
  });
});

describe('guide: verdicts', () => {
  it('recovery: five or six is good, three or four some, fewer a risk', () => {
    assert.equal(recoveryVerdict(new Set(RECOVERY)), 'good');
    assert.equal(recoveryVerdict(new Set(RECOVERY.slice(0, 5))), 'good');
    assert.equal(recoveryVerdict(new Set(RECOVERY.slice(0, 3))), 'some');
    assert.equal(recoveryVerdict(new Set(['codes'])), 'risk');
  });
  it('keys: an admin under attack needs one, a regular user does not', () => {
    assert.equal(keyVerdict(3 + 3 + 2 + 0), 'need');
    assert.equal(keyVerdict(0 + 1 + 0 + 0), 'passkeys');
    assert.equal(keyVerdict(2), 'nice');
  });
  it('harvest now, decrypt later (Mosca)', () => {
    assert.deepEqual(harvestRisk({ now: 2026, years: 10, quantumYear: 2035 }), { until: 2036, atRisk: true, margin: -1 });
    assert.equal(harvestRisk({ now: 2026, years: 1, quantumYear: 2035 }).atRisk, false);
  });
  it('Grover halves the bits', () => {
    assert.deepEqual(groverBits(40), { before: 40, after: 20, tier: 'weak' });
    assert.equal(groverBits(100).tier, 'ok');
    assert.deepEqual(groverBits(130), { before: 130, after: 65, tier: 'safe' });
  });
});

describe('guide: the texts the script writes', () => {
  // public/guide.js builds these keys at run time, so the literal-key check of i18n.test.js
  // cannot see them.
  const keys = [
    'g_progress', 'g_done', 'g_done_ok', 'g_totp_left', 'g_totp_match', 'g_totp_offline_on', 'g_totp_unavailable',
    'g_push_start', 'g_push_again', 'g_push_count', 'g_push_where', 'g_push_lost', 'g_push_won',
    'g_card_count', 'g_card_from', 'g_card_address', 'g_card_right', 'g_card_wrong', 'g_card_total', 'g_card_again', 'g_card_next',
    'g_keyq_incomplete', 'g_q_risk', 'g_q_safe', 'g_q_pq_safe', 'g_atk_summary',
    'g_reuse_lesson_mail', 'g_reuse_lesson_some', 'g_reuse_lesson_none',
    ...ACCOUNTS.map((a) => `g_acc_${a}`),
    ...['leaked', 'reused', 'via_mail', 'safe'].map((s) => `g_reuse_${s}`),
    ...ATTACKS.map((a) => `g_attack_${a}`),
    ...['in', 'stopped', 'you'].map((o) => `g_out_${o}`),
    ...DEFENCES.flatMap((d) => ATTACKS.map((a) => `g_atk_${d}_${a}`)),
    ...PUSHES.map((p) => p.city),
    ...['sms', 'tg', 'mail', 'page'].map((k) => `g_kind_${k}`),
    ...CARDS.flatMap((c) => [`g_card_${c.id}_text`, `g_card_${c.id}_why`]),
    ...CARDS.filter((c) => c.from.startsWith('g_')).map((c) => c.from),
    ...['good', 'some', 'risk'].map((v) => `g_rec_${v}`),
    ...RECOVERY.map((id) => `g_rec_fix_${id}`),
    ...['real', 'fake'].flatMap((s) => [`g_pk_${s}_password`, `g_pk_${s}_passkey`]),
    ...['passkeys', 'nice', 'need'].map((v) => `g_keyq_${v}`),
    ...['weak', 'ok', 'safe'].map((v) => `g_gr_${v}`)
  ];
  it('every key is in every language, with the same {placeholders}', async () => {
    const [ru, en, uz] = await Promise.all(['ru', 'en', 'uz'].map(locale));
    const marks = (text) => (text.match(/\{\w+\}/g) || []).sort().join();
    for (const key of keys) {
      for (const [lang, words] of [['ru', ru], ['en', en], ['uz', uz]]) assert.ok(words[key], `${lang}: ${key}`);
      assert.equal(marks(en[key]), marks(ru[key]), `en: ${key}`);
      assert.equal(marks(uz[key]), marks(ru[key]), `uz: ${key}`);
    }
  });
  it('the steps, the quiz and the data types have their words', async () => {
    const ru = await locale('ru');
    for (const step of STEPS) assert.ok(ru[`g_map_${step}`], step);
    for (const q of KEY_QUIZ) assert.ok(ru[`g_keyq_${q.id}`], q.id);
    for (const item of SHELF) assert.ok(ru[`g_q_data_${item.id}`], item.id);
  });
});
