/**
 * Optional per-site "Dark" page colours: invert the page and rotate hues back,
 * then re-invert media so photos and video look normal. The Meadow overlay
 * lives in the top layer, outside the page's filter, so it needs no correction.
 * Pages that are already dark are left alone.
 */

const STYLE_ID = 'meadow-timer-page-colours';
const FILTER = 'invert(1) hue-rotate(180deg)';
const LIGHT_FALLBACK = 'rgb(255, 255, 255)';

/**
 * Is the page dark on its own? Uses the computed background of <body>, then <html>.
 */
export function isPageDark() {
  const bg = pageBackground();
  if (!bg) return false;
  const [r, g, b] = bg.map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance < 0.2;
}

/**
 * Turn the page-colour inversion on or off. Callers pass `enabled = false` for
 * pages that are already dark (measure with isPageDark() before enabling).
 * @param {boolean} enabled
 */
export function applyDarkMode(enabled) {
  const existing = document.getElementById(STYLE_ID);
  if (!enabled) {
    existing?.remove();
    return;
  }
  if (existing) return;
  // The root background paints the whole canvas; make it explicit so it inverts too.
  const bg = pageBackground();
  const rootBg = bg ? `rgb(${bg.join(', ')})` : LIGHT_FALLBACK;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
html { filter: ${FILTER} !important; background-color: ${rootBg} !important; }
img, video, canvas, iframe, embed, object { filter: ${FILTER} !important; }
`;
  (document.head ?? document.documentElement).append(style);
}

/**
 * First opaque background among <body> and <html>, as [r, g, b], or null if both are transparent.
 * @returns {number[] | null}
 */
function pageBackground() {
  for (const node of [document.body, document.documentElement]) {
    if (!node) continue;
    const match = getComputedStyle(node).backgroundColor.match(/rgba?\(([^)]+)\)/);
    if (!match) continue;
    const parts = match[1]
      .split(/[\s,/]+/)
      .filter(Boolean)
      .map(Number);
    const alpha = parts.length > 3 ? parts[3] : 1;
    if (alpha > 0.5) return parts.slice(0, 3);
  }
  return null;
}
