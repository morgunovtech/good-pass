// Cloudflare Pages Function for /en/: public/index.html with the English <head> — the title,
// the description, the address, the link-preview card and the description of the JSON-LD block
// (the family's locale-page.js; the words are in ../_lib/en.js). The body stays as it is: the
// page's script puts it into English. The headers from public/_headers, the CSP and
// X-Robots-Tag among them, come with the static page it rewrites.
import { pageIn } from '../_lib/locale-page.js';
import { EN } from '../_lib/en.js';

export const onRequest = pageIn(EN);
