/**
 * Pure layout helpers for the draggable menu flower and its panel.
 */

/** @typedef {{ right: number, bottom: number }} MenuPosition */
/** @typedef {{ width: number, height: number }} Size */

export const DEFAULT_MENU_POSITION = Object.freeze({ right: 18, bottom: 44 });
const EDGE_MARGIN = 4;

/**
 * Keep the flower fully on screen. Position is stored as distance from the
 * bottom-right corner, which is where most people leave it.
 * @param {MenuPosition} pos
 * @param {Size} size      Size of the flower widget.
 * @param {Size} viewport
 * @returns {MenuPosition}
 */
export function clampMenuPosition(pos, size, viewport) {
  const maxRight = Math.max(EDGE_MARGIN, viewport.width - size.width - EDGE_MARGIN);
  const maxBottom = Math.max(EDGE_MARGIN, viewport.height - size.height - EDGE_MARGIN);
  return {
    right: Math.round(clamp(pos.right, EDGE_MARGIN, maxRight)),
    bottom: Math.round(clamp(pos.bottom, EDGE_MARGIN, maxBottom)),
  };
}

/**
 * Place the panel next to the flower: above it when there is room, otherwise
 * below; right edges aligned, then clamped into the viewport.
 * @param {{ left: number, top: number, right: number, bottom: number }} anchor  Flower rect.
 * @param {Size} panel
 * @param {Size} viewport
 * @param {number} [gap]
 * @returns {{ left: number, top: number }}
 */
export function placePanel(anchor, panel, viewport, gap = 10) {
  const fitsAbove = anchor.top - gap - panel.height >= EDGE_MARGIN;
  const fitsBelow = anchor.bottom + gap + panel.height <= viewport.height - EDGE_MARGIN;
  let top;
  if (fitsAbove) top = anchor.top - gap - panel.height;
  else if (fitsBelow) top = anchor.bottom + gap;
  else top = viewport.height - panel.height - EDGE_MARGIN;

  let left = anchor.right - panel.width;
  left = clamp(left, EDGE_MARGIN, viewport.width - panel.width - EDGE_MARGIN);
  top = clamp(
    top,
    EDGE_MARGIN,
    Math.max(EDGE_MARGIN, viewport.height - panel.height - EDGE_MARGIN),
  );
  return { left: Math.round(left), top: Math.round(top) };
}

/**
 * @param {unknown} value
 * @returns {value is MenuPosition}
 */
export function isValidMenuPosition(value) {
  if (!value || typeof value !== 'object') return false;
  const p = /** @type {Record<string, unknown>} */ (value);
  return Number.isFinite(p.right) && Number.isFinite(p.bottom);
}

/** @param {number} n @param {number} min @param {number} max */
function clamp(n, min, max) {
  return Math.min(max, Math.max(min, n));
}
