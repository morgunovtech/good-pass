import { buildOf, technicalHostRedirect as redirectTo, withBuild } from './_lib/edge.js';
import { withApiHeaders } from '../src/headers.js';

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
// gets its own pages.dev address and keeps it. The rule itself is the family's
// (functions/_lib/edge.js, a copy pinned in ds.json), as is the X-Build header: the commit the
// deployment was built from, which `land` compares with the merged one (since 1.6.0).
//
// Every answer under /api/ (the redirect above aside) gets the headers public/_headers gives the
// static files, and no-store (since 1.13.2): Pages does not apply that file to what a Function
// builds. The values are src/headers.js, the ones the local server sends.
export const SITE = 'https://good-pass.morgunov.tech';
const TECHNICAL_HOST = 'good-pass.pages.dev';

export function technicalHostRedirect(request) {
  return redirectTo(request, { site: SITE, host: TECHNICAL_HOST });
}

export async function onRequest({ request, next, env }) {
  const moved = technicalHostRedirect(request);
  if (moved) return moved;
  const response = await next();
  const { pathname } = new URL(request.url);
  const isApi = pathname === '/api' || pathname.startsWith('/api/');
  return withBuild(isApi ? withApiHeaders(response) : response, buildOf(env));
}
