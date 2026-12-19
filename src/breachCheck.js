import { fetchWithTimeout } from '../functions/_lib/edge.js';

// The answers of HIBP, by prefix: the text as it came (about 80 kB for a range of 2,000 lines;
// the parsed list costs three times that), each for 24 hours, and no more than CACHE_MAX of them —
// the oldest goes first. Without the cap every new prefix stayed for a day: a few hundred of them
// fill the 128 MB a Pages Function has, and the Functions have no rate limit.
const cache = new Map();
const CACHE_TTL = 24 * 60 * 60 * 1000; // 24 hours.
export const CACHE_MAX = 100;

/**
 * Fetch HIBP range data for a SHA-1 hash prefix (first 5 hex chars).
 * Returns an array of { suffix, count } objects.
 * Results are cached in memory for 24 hours, the newest CACHE_MAX prefixes.
 */
export async function fetchBreachRange(hashPrefix) {
  const prefix = String(hashPrefix).toUpperCase();

  if (!/^[0-9A-F]{5}$/.test(prefix)) {
    throw new Error('Hash prefix must be exactly 5 hexadecimal characters.');
  }

  const cached = cache.get(prefix);
  if (cached) {
    if (Date.now() - cached.ts < CACHE_TTL) return parseRangeResponse(cached.text);
    cache.delete(prefix);
  }

  const url = `https://api.pwnedpasswords.com/range/${prefix}`;
  // Eight seconds, the family's limit for an upstream (functions/_lib/edge.js): a hung HIBP
  // answers the visitor with an error instead of holding the request open.
  const upstream = await fetchWithTimeout(url, {
    headers: { 'User-Agent': 'GoodPass-BreachCheck/1.0' }
  });

  if (!upstream.ok) {
    throw new Error(upstream.reason === 'status' ? `HIBP API returned ${upstream.status}` : `HIBP API: ${upstream.reason}`);
  }

  // A Map keeps the order of insertion: its first key is the oldest answer.
  while (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value);
  cache.set(prefix, { text: upstream.text, ts: Date.now() });
  return parseRangeResponse(upstream.text);
}

/**
 * Parse the HIBP range response text into structured data.
 * Format: "SUFFIX:COUNT\r\n" per line.
 */
export function parseRangeResponse(text) {
  return text
    .trim()
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => {
      const [suffix, countStr] = line.split(':');
      return { suffix: suffix.toUpperCase(), count: Number.parseInt(countStr, 10) || 0 };
    });
}

/** Clear the in-memory cache (useful for testing). */
export function clearCache() {
  cache.clear();
}

/** The prefixes the cache holds now, the oldest first (for the tests of the cap). */
export function cachedPrefixes() {
  return [...cache.keys()];
}
