/**
 * Static SVG artwork, taken from docs/mockup-source.html (shapes, gradients and
 * colours). These strings are compile-time constants: no page or user data is
 * ever interpolated into them, so assigning them with innerHTML is safe.
 */

/** Gradients and shared shapes. Rendered once in a hidden <svg> in the shadow root. */
export const SVG_DEFS = `
<svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false">
  <defs>
    <linearGradient id="gV" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#4E2290"/><stop offset="0.55" stop-color="#8C4FE0"/><stop offset="1" stop-color="#BE94F5"/></linearGradient>
    <linearGradient id="gP" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#6E2484"/><stop offset="0.55" stop-color="#B455C6"/><stop offset="1" stop-color="#E7A6E4"/></linearGradient>
    <linearGradient id="gL" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#3A1378"/><stop offset="0.5" stop-color="#7A3BDF"/><stop offset="1" stop-color="#A97BF3"/></linearGradient>
    <linearGradient id="gL2" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#4A1C8E"/><stop offset="0.55" stop-color="#8E55EA"/><stop offset="1" stop-color="#C3A0F8"/></linearGradient>
    <linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0.62"/><stop offset="0.45" stop-color="#fff" stop-opacity="1"/></linearGradient>
    <mask id="tips" maskContentUnits="objectBoundingBox"><rect width="1" height="1" fill="url(#fade)"/></mask>
    <g id="lilyO"><path d="M0 0C-8-5-9-16 0-26C9-16 8-5 0 0Z" fill="url(#gL)"/><path d="M0-2Q0.6-13 0-24" stroke="#C9A8FB" stroke-opacity="0.55" stroke-width="0.7" fill="none"/></g>
    <g id="lilyI"><path d="M0 0C-6.5-5-7.5-14 0-22C7.5-14 6.5-5 0 0Z" fill="url(#gL2)"/><path d="M0-2Q-0.5-11 0-20" stroke="#D8BEFC" stroke-opacity="0.5" stroke-width="0.6" fill="none"/></g>
    <symbol id="menuBloom" viewBox="-27 -27 54 54">
      <use href="#lilyI" transform="rotate(60)"/><use href="#lilyI" transform="rotate(180)"/><use href="#lilyI" transform="rotate(300)"/>
      <use href="#lilyO" transform="rotate(-4)"/><use href="#lilyO" transform="rotate(118)"/><use href="#lilyO" transform="rotate(242)"/>
      <g stroke="#4B1A6E" stroke-width="0.7" fill="none"><path d="M0 0Q-2-5-5-9"/><path d="M0 0Q1-6 1-10"/><path d="M0 0Q3-5 6-8"/><path d="M0 0Q-4-2-8-4"/><path d="M0 0Q5-1 8-3"/></g>
      <g fill="#6B2C8C"><ellipse cx="-5" cy="-9.4" rx="0.9" ry="1.6" transform="rotate(-30 -5 -9.4)"/><ellipse cx="1" cy="-10.5" rx="0.9" ry="1.6"/><ellipse cx="6.2" cy="-8.4" rx="0.9" ry="1.6" transform="rotate(35 6.2 -8.4)"/><ellipse cx="-8.4" cy="-4.2" rx="0.9" ry="1.6" transform="rotate(-60 -8.4 -4.2)"/><ellipse cx="8.4" cy="-3.2" rx="0.9" ry="1.6" transform="rotate(70 8.4 -3.2)"/></g>
      <g fill="#FFFFFF"><circle cx="-12" cy="-14" r="0.9" fill-opacity="0.8"/><circle cx="14" cy="-10" r="0.7" fill-opacity="0.75"/><circle cx="-3" cy="-19" r="0.6" fill-opacity="0.7"/><circle cx="16" cy="9" r="0.8" fill-opacity="0.75"/><circle cx="-15" cy="8" r="0.6" fill-opacity="0.7"/><circle cx="4" cy="17" r="0.9" fill-opacity="0.8"/><circle cx="9" cy="-17" r="0.5" fill-opacity="0.7"/></g>
    </symbol>
    <symbol id="coin" viewBox="0 0 20 20"><circle cx="10" cy="10" r="9" fill="#E3B23C" stroke="#B98A1C" stroke-width="0.8"/><circle cx="10" cy="10" r="6" fill="none" stroke="#F6D77A" stroke-width="1.4"/></symbol>
  </defs>
</svg>`;

/** Petal shape of the meadow flowers: a smaller menu-lily petal, full-bodied with a pointed tip. */
const PETAL_PATH = 'M0 0C-6.6-4-7-13.5 0-19C7-13.5 6.6-4 0 0Z';
/** Faint centre vein, as on the menu lily. */
const VEIN_PATH = 'M0-1.5Q0.4-9.5 0-17';

/**
 * One meadow flower. The head is turned by a per-flower angle (CSS --twist), so
 * bulbs nod and open flowers don't all point the same way. All three looks
 * (bud, half-open, open) come from the same six petals: CSS rotates them between stacked (bud), fanned (half) and spread
 * (open), so opening is a slow, continuous transition rather than a swap.
 * @param {'V' | 'P'} tint Violet or orchid-pink gradient.
 */
export function flowerSvg(tint) {
  const petals = Array.from(
    { length: 6 },
    (_, i) =>
      `<g class="petal p${i}"><path d="${PETAL_PATH}" fill="url(#g${tint})"/>` +
      `<path d="${VEIN_PATH}" stroke="#E2CCFF" stroke-opacity="0.5" stroke-width="0.5" fill="none"/></g>`,
  ).join('');
  return `
<svg class="flower-art" viewBox="-20 -20 40 52" width="30" height="39" aria-hidden="true" focusable="false">
  <path d="M0 2Q1 18 0 32" stroke="#2F7D3A" stroke-width="1.6" fill="none"/>
  <g class="twist">
  <g class="head">${petals}</g>
  <g class="stamens">
    <path d="M0 0L5 -4M0 0L-5 -4M0 0L1 -6.5M0 0L-2.5 -6M0 0L3.5 -5.5" stroke="#D9B45A" stroke-width="0.6"/>
    <circle cx="5" cy="-4" r="0.9" fill="#E8C56B"/><circle cx="-5" cy="-4" r="0.9" fill="#E8C56B"/><circle cx="1" cy="-6.5" r="0.9" fill="#E8C56B"/><circle cx="-2.5" cy="-6" r="0.9" fill="#E8C56B"/><circle cx="3.5" cy="-5.5" r="0.9" fill="#E8C56B"/>
    <circle r="1.6" fill="#3B1A5C"/>
  </g>
  </g>
</svg>`;
}

/** Menu lily at a given pixel size. */
/** @param {number} size */
export function menuBloomSvg(size) {
  return `<svg class="bloom" width="${size}" height="${size}" aria-hidden="true" focusable="false"><use href="#menuBloom"/></svg>`;
}

/** @param {number} size */
export function coinSvg(size) {
  return `<svg width="${size}" height="${size}" aria-hidden="true" focusable="false"><use href="#coin"/></svg>`;
}

/**
 * Grass blades as one SVG path, using the mockup's generator. Blades are
 * generated for the actual width so they keep their shape on wide screens.
 * @param {() => number} random Seeded random source.
 * @param {number} width       Width in px (viewBox units).
 * @param {number} density     Blades per px.
 * @param {number} minH        Minimum blade height (of 40).
 * @param {number} maxH        Maximum blade height (of 40).
 */
export function bladesPath(random, width, density, minH, maxH) {
  const n = Math.max(10, Math.round(width * density));
  const f = (/** @type {number} */ v) => v.toFixed(1);
  let d = '';
  for (let i = 0; i < n; i++) {
    const x = (i / n) * (width + 4) - 4 + random() * 5;
    const w = 3 + random() * 3.5;
    const h = minH + random() * (maxH - minH);
    const lean = (random() - 0.4) * 16;
    d +=
      `M${f(x)} 40Q${f(x + lean * 0.2)} ${f(40 - h * 0.55)} ${f(x + w / 2 + lean)} ${f(40 - h)}` +
      `Q${f(x + w + lean * 0.4)} ${f(40 - h * 0.5)} ${f(x + w)} 40Z`;
  }
  return d;
}
