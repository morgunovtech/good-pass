import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import compression from 'compression';
import rateLimit from 'express-rate-limit';

import { handleAnalyze, handleBreachCheck, jsonContentType, UNSUPPORTED_CHARSET } from './api.js';
import { langFromAcceptLanguage, messagesFor, resolveLang } from '../public/lib/i18n/index.js';
import { log } from './log.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const port = (() => {
  const raw = process.env.PORT;
  if (raw === undefined) return 3000;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 65535) {
    throw new Error(`Invalid PORT: "${raw}"`);
  }
  return parsed;
})();

app.disable('x-powered-by');
app.use(compression());
// The body is read as pagesFunction() in src/api.js reads it, by the same reading of Content-Type:
// application/json in any letter case, UTF-8 only (415 otherwise), an object or an array only.
app.use((req, res, next) => {
  const contentType = jsonContentType(req.headers['content-type']);
  if (contentType.json && !contentType.utf8) {
    res.status(UNSUPPORTED_CHARSET.status).json(UNSUPPORTED_CHARSET.body);
    return;
  }
  next();
});
app.use(express.json({ limit: '5kb', type: (req) => jsonContentType(req.headers['content-type']).json }));

// Rate limit for API (express.json() has run, so the body's "lang" is known).
const apiLimiter = rateLimit({
  windowMs: 60_000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: (req) => ({ error: messagesFor(resolveLang(req.body?.lang)).errors.rate_limited })
});

// Security headers.
app.use((req, res, next) => {
  // same-origin, as public/_headers: lang-init.js reads the referrer of the site's own pages.
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  // The owner hides the site from search engines while it is not ready
  // (2026-11-25): the header public/_headers sends on every path in production.
  res.setHeader('X-Robots-Tag', 'noindex');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; font-src https://s.morgunov.tech; style-src 'self' https://s.morgunov.tech; img-src 'self' data: blob:; script-src 'self'; connect-src 'self'; worker-src 'self'"
  );
  if (process.env.NODE_ENV === 'production') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
});

// Static files with caching. The three pages are files: / is public/index.html, /en/ and /uz/
// are public/en/index.html and public/uz/index.html, the English and Uzbek pages built from it
// before deploy (scripts/locale-pages.mjs); /en and /uz move to /en/ and /uz/ as on Cloudflare
// Pages, the query kept. A page is never cached.
app.use(
  express.static(path.join(__dirname, '..', 'public'), {
    maxAge: process.env.NODE_ENV === 'production' ? '1d' : 0,
    setHeaders(res) {
      if (res.req.path.endsWith('.html') || res.req.path.endsWith('/')) {
        res.setHeader('Cache-Control', 'no-store');
      }
    }
  })
);

app.get('/healthz', (req, res) => {
  res.json({ status: 'ok' });
});

// --- API: the same handlers serve the Pages Functions in production ---
app.post('/api/v1/analyze', apiLimiter, (req, res) => {
  const { status, body } = handleAnalyze(req.body);
  res.status(status).json(body);
});

app.post('/api/v1/breach-check', apiLimiter, async (req, res) => {
  const { status, body } = await handleBreachCheck(req.body);
  res.status(status).json(body);
});

// Legacy route redirect.
app.post('/api/analyze', apiLimiter, (req, res) => {
  res.redirect(307, '/api/v1/analyze');
});

// Errors of express.json() answer like pagesFunction() in src/api.js: 413 for
// a body over 5 kB, 400 for malformed JSON. The body is unread, so its "lang"
// is too: Accept-Language decides.
const BODY_ERRORS = {
  'entity.too.large': { status: 413, key: 'too_large' },
  'entity.parse.failed': { status: 400, key: 'bad_json' }
};

app.use((err, req, res, _next) => {
  const { errors } = messagesFor(langFromAcceptLanguage(req.get('accept-language')));
  const bodyError = BODY_ERRORS[err?.type];
  if (bodyError) {
    log('warn', 'invalid_body', { reason: err.type });
    res.status(bodyError.status).json({ error: errors[bodyError.key] });
    return;
  }
  log('error', 'unhandled_error', { message: err?.message ?? 'unknown' });
  res.status(500).json({ error: errors.internal });
});

export { app };

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  app.listen(port, () => {
    log('info', 'server_started', { port });
  });
}
