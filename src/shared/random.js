/**
 * Small deterministic pseudo-random generator (Park–Miller), as in the mockup.
 * Used for grass blades and petal positions so every tab draws the same meadow.
 */

/**
 * @param {number} seed Positive integer.
 * @returns {() => number} Returns values in [0, 1).
 */
export function seededRandom(seed) {
  let s = Math.abs(Math.floor(seed)) % 2147483647 || 1;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Stable 31-bit hash of a string (FNV-1a), used to seed from a session id.
 * @param {string} text
 */
export function hashString(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 1 || 1;
}
