// The English page of this service, /en/: its address, its words and its link-preview card.
// functions/en/index.js (production) and src/server.js (locally) hand it to the family's
// locale-page.js, which rewrites the <head> of public/index.html with it.
export const EN = {
  site: 'https://good-pass.morgunov.tech',
  lang: 'en',
  locale: 'en_US',
  // The same as "meta_title" in public/locales/en.json, which the page sets itself.
  title: 'Good Pass — password strength check',
  description:
    'Explains password strength: entropy, crack time, a k-anonymous breach check, a generator and a memory trainer.',
  image: 'og-image-en.png',
  imageAlt: 'Good Pass — password strength check'
};
