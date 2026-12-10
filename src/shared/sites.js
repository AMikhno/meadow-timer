/**
 * Pure helpers for the social-media site list. Matching happens locally
 * against the page's own hostname; URLs are never stored or sent anywhere.
 */

const MAX_SITES = 200;

/**
 * Turn user input such as "https://www.YouTube.com/feed" into "youtube.com".
 * Returns null when the input is not a plausible hostname.
 * @param {string} input
 * @returns {string | null}
 */
export function normalizeSite(input) {
  if (typeof input !== 'string') return null;
  const trimmed = input.trim().toLowerCase();
  if (!trimmed || trimmed.length > 253) return null;
  let host;
  try {
    host = new URL(/^[a-z][a-z0-9+.-]*:\/\//.test(trimmed) ? trimmed : `https://${trimmed}`)
      .hostname;
  } catch {
    return null;
  }
  host = siteKey(host);
  // Labels of hostname characters, at least one dot, and a real-looking TLD
  // (letters, or punycode). This rejects IP addresses and "localhost".
  const HOSTNAME =
    /^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]{1,59})$/;
  if (!HOSTNAME.test(host)) return null;
  return host;
}

/**
 * Canonical key for a hostname: lower-case, without a leading "www.".
 * Also used to remember per-site page colours.
 * @param {string} hostname
 */
export function siteKey(hostname) {
  return hostname.toLowerCase().replace(/^www\./, '');
}

/**
 * True when `hostname` is a listed site or a subdomain of one
 * (m.youtube.com matches youtube.com; notyoutube.com does not).
 * @param {string} hostname
 * @param {readonly string[]} list
 */
export function matchesSite(hostname, list) {
  const host = siteKey(hostname);
  return list.some((site) => host === site || host.endsWith(`.${site}`));
}

/**
 * Normalize, de-duplicate and bound a stored list.
 * @param {unknown} list
 * @returns {string[]}
 */
export function sanitizeSiteList(list) {
  if (!Array.isArray(list)) return [];
  const out = new Set();
  for (const item of list) {
    const site = normalizeSite(item);
    if (site) out.add(site);
    if (out.size >= MAX_SITES) break;
  }
  return [...out];
}
