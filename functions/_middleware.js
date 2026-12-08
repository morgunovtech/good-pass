// Cloudflare Pages middleware: runs before every Function and on the paths public/_routes.json
// sends to Functions (the two pages, the API, /sitemap.xml); static files never reach it.
//
// The project's own technical host, good-pass.pages.dev, answers a page request with a permanent
// redirect to the same path on https://good-pass.morgunov.tech (since 1.5.5), as s.morgunov.tech
// and fprint.morgunov.tech do for theirs: noindex alone keeps a URL out of an index only once a
// crawler comes back, and points nowhere. Only GET and HEAD move, so a POST to the API there is
// answered as before. A preview host has one more label (<hash|branch>.good-pass.pages.dev) and
// stays reachable for checking a branch. Static files on the technical host keep the noindex of
// public/_headers. The host is matched exactly (since 1.5.6): a copy someone deploys from this repo
// gets its own pages.dev address and keeps it.
export const SITE = 'https://good-pass.morgunov.tech';
const TECHNICAL_HOST = 'good-pass.pages.dev';

export function technicalHostRedirect(request) {
  const url = new URL(request.url);
  if (url.hostname !== TECHNICAL_HOST) return null;
  if (request.method !== 'GET' && request.method !== 'HEAD') return null;
  return new Response(null, {
    status: 301,
    headers: {
      Location: SITE + url.pathname + url.search,
      'X-Robots-Tag': 'noindex',
      'Cache-Control': 'public, max-age=3600'
    }
  });
}

export async function onRequest({ request, next }) {
  return technicalHostRedirect(request) || next();
}
