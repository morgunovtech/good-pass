import { analyzePassword } from '../public/lib/passwordAnalyzer.js';
import { generateRecommendations } from '../public/lib/recommendations.js';
import { fetchBreachRange } from './breachCheck.js';
import { langFromAcceptLanguage, messagesFor, resolveLang } from '../public/lib/i18n/index.js';
import { log } from './log.js';

// The API is served twice: by Express in src/server.js (local dev, tests) and
// by Cloudflare Pages Functions in functions/api/v1/ (production). Both call
// these handlers: each takes the parsed JSON body and returns { status, body }.
// The texts follow the body's "lang" ("ru" by default, "en" or "uz").

// Same as express.json({ limit: '5kb' }) in src/server.js.
const BODY_LIMIT_BYTES = 5 * 1024;

// --- Password analysis ---
export function handleAnalyze(input) {
  const { password, lang: asked } = input ?? {};
  const lang = resolveLang(asked);
  const m = messagesFor(lang);

  try {
    if (typeof password !== 'string') {
      log('warn', 'invalid_input', { reason: 'non-string password' });
      return { status: 400, body: { error: m.errors.not_string } };
    }

    if (password.length === 0) {
      log('info', 'empty_password', {});
      return {
        status: 200,
        body: {
          scoreLabel: m.score.empty,
          entropyBits: 0,
          estimatedTime: m.time.instant,
          estimatedSeconds: 0,
          strengths: [],
          weaknesses: [m.weaknesses.empty],
          score: 'empty',
          weaknessCodes: ['empty'],
          recommendations: []
        }
      };
    }

    if ([...password].length > 128) {
      return { status: 400, body: { error: m.errors.too_long } };
    }

    const analysis = analyzePassword(password, lang);
    const recommendations = generateRecommendations(password, analysis, lang);

    log('info', 'password_analyzed', {
      length: password.length,
      entropy: analysis.entropyBits,
      score: analysis.score,
      lang
    });

    return { status: 200, body: { ...analysis, recommendations } };
  } catch (err) {
    log('error', 'analyze_error', { message: err?.message ?? 'unknown' });
    return { status: 500, body: { error: m.errors.internal } };
  }
}

// --- Breach check (HIBP k-anonymity proxy) ---
// Only the first 5 hex characters of the SHA-1 reach the server and HIBP; the
// browser compares the returned suffixes itself.
export async function handleBreachCheck(input) {
  const { hashPrefix, lang } = input ?? {};
  try {
    if (typeof hashPrefix !== 'string' || !/^[0-9a-fA-F]{5}$/.test(hashPrefix)) {
      // A message for developers, the same in every language.
      return { status: 400, body: { error: 'hashPrefix must be exactly 5 hex characters.' } };
    }

    const suffixes = await fetchBreachRange(hashPrefix);
    return { status: 200, body: { suffixes } };
  } catch (err) {
    log('error', 'breach_check_error', { message: err?.message ?? 'unknown' });
    return { status: 200, body: { suffixes: [], error: messagesFor(lang).errors.breach_unavailable } };
  }
}

/**
 * What the Content-Type of a request says, read the same way by both servers: `json` — the media
 * type is application/json, whatever its letter case and parameters («Application/JSON;
 * charset=utf-8» is, «application/json-patch+json» and «text/plain» are not: their body is not
 * read, as express.json() leaves it); `utf8` — no charset is named, or UTF-8 is.
 */
export function jsonContentType(header) {
  const [type, ...params] = String(header ?? '').split(';');
  let charset = 'utf-8';
  // Read by hand, not by a regular expression: the header is the client's, and a pattern with
  // two optional runs of spaces backtracks on a long one.
  for (const param of params) {
    const eq = param.indexOf('=');
    if (eq === -1 || param.slice(0, eq).trim().toLowerCase() !== 'charset') continue;
    let value = param.slice(eq + 1).trim();
    if (value.startsWith('"')) value = value.slice(1);
    if (value.endsWith('"')) value = value.slice(0, -1);
    charset = value.trim().toLowerCase();
  }
  return { json: type.trim().toLowerCase() === 'application/json', utf8: charset === 'utf-8' };
}

// A JSON body in another charset: 415 from both servers. A message for developers, the same in
// every language, as the one about hashPrefix.
export const UNSUPPORTED_CHARSET = { status: 415, body: { error: 'Unsupported charset: the body must be UTF-8.' } };

/**
 * Wrap a handler as a Pages Function (`onRequestPost`). The body is read the way src/server.js
 * reads it with express.json(): a JSON content type only (otherwise an empty body), UTF-8 only,
 * and an object or an array only — `null`, a number or a string is malformed JSON there too.
 */
export function pagesFunction(handler) {
  return async ({ request }) => {
    let input = {};

    const contentType = jsonContentType(request.headers.get('content-type'));
    if (contentType.json) {
      if (!contentType.utf8) return Response.json(UNSUPPORTED_CHARSET.body, { status: UNSUPPORTED_CHARSET.status });
      // The body is unread here, so its "lang" is too: Accept-Language decides.
      const bodyError = (status, key) => Response.json(
        { error: messagesFor(langFromAcceptLanguage(request.headers.get('accept-language'))).errors[key] },
        { status }
      );
      if (Number(request.headers.get('content-length')) > BODY_LIMIT_BYTES) {
        return bodyError(413, 'too_large');
      }
      const raw = await request.arrayBuffer();
      if (raw.byteLength > BODY_LIMIT_BYTES) {
        return bodyError(413, 'too_large');
      }
      // No body at all is an empty one, as for express.json(); the handler says what is missing.
      if (raw.byteLength > 0) {
        try {
          input = JSON.parse(new TextDecoder().decode(raw));
        } catch {
          return bodyError(400, 'bad_json');
        }
        if (input === null || typeof input !== 'object') return bodyError(400, 'bad_json');
      }
    }

    const { status, body } = await handler(input);
    return Response.json(body, { status });
  };
}
