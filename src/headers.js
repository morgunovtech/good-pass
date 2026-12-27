// The headers the site answers with where public/_headers does not reach: the local Express
// server (src/server.js, every path) and the API in production (functions/_middleware.js —
// Cloudflare Pages applies public/_headers to static files only, never to what a Function builds).
// Both take the values from here. public/_headers repeats them for the static files, since Pages
// reads nothing else there; test/pages.test.js holds the two equal.

export const SECURITY_HEADERS = Object.freeze({
  // same-origin, never no-referrer: lang-init.js reads the referrer of the site's own pages.
  'Referrer-Policy': 'same-origin',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  // The owner hides the site from search engines while it is not ready (2026-11-25).
  'X-Robots-Tag': 'noindex',
  'Content-Security-Policy':
    "default-src 'self'; font-src https://s.morgunov.tech; style-src 'self' https://s.morgunov.tech; img-src 'self' data: blob:; script-src 'self'; connect-src 'self'; worker-src 'self'"
});

// Over https only: the local server sends it with NODE_ENV=production, plain http://localhost has
// no use for it.
export const STRICT_TRANSPORT_SECURITY = 'max-age=31536000; includeSubDomains';

// An answer of the API is about one password or one hash prefix: no cache keeps it.
export const API_CACHE_CONTROL = 'no-store';

/**
 * The same response with the headers of an API answer, in production: whatever the path under
 * /api/ gave — an answer, an error, the 404 page or the bare 405 of a path with no Function.
 *
 * @param {Response} response
 * @returns {Response}
 */
export function withApiHeaders(response) {
  const answer = new Response(response.body, response);
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) answer.headers.set(name, value);
  answer.headers.set('Strict-Transport-Security', STRICT_TRANSPORT_SECURITY);
  answer.headers.set('Cache-Control', API_CACHE_CONTROL);
  return answer;
}
