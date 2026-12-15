// The page's three tabs and the address: #generator opens the generator, #guide and
// #guide-<step> the guide, no fragment the analyzer. A shared link and a picture of a tab
// (scripts/shots.mjs takes a page by its address only) open what was on screen.

/** The tab an address fragment opens; null for an anchor that is not a tab's (the skip link's #main). */
export function tabOfHash(hash) {
  if (hash === '' || hash === '#') return 'analyzer';
  if (hash === '#guide' || hash.startsWith('#guide-')) return 'guide';
  if (hash === '#generator') return 'generator';
  return null;
}

/**
 * The fragment the address takes when a tab is chosen on the page, or null to leave it as it is:
 * the guide keeps the #guide-<step> already there, the analyzer has none.
 */
export function hashOfTab(tab, currentHash) {
  const hash = { guide: '#guide', generator: '#generator' }[tab] ?? '';
  if (currentHash === hash) return null;
  if (tab === 'guide' && tabOfHash(currentHash) === 'guide') return null;
  return hash;
}
