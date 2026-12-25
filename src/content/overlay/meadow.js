/**
 * The meadow strip along the bottom of the page: grass, nine flowers and
 * fallen petals. Purely decorative and never catches pointer events.
 *
 * Rendering model: `update()` is called on a slow tick (every ~15 s) and on
 * state changes. It only sets target values; CSS transitions do the motion,
 * so nothing runs per frame.
 */
import { MAX_PETALS } from '../../shared/constants.js';
import { hashString, seededRandom } from '../../shared/random.js';
import { bladesPath, flowerSvg } from './artwork.js';
import { el } from './dom.js';

/** Grass look at key points of session progress (mockup steps 1–4). */
const GRASS_KEYFRAMES = Object.freeze([
  { at: 0, height: 12, opacity: 0.45, back: [0x8f, 0xd6, 0xb0], front: [0xa8, 0xeb, 0xc8] },
  { at: 0.5, height: 24, opacity: 0.72, back: [0x5b, 0xbe, 0x77], front: [0x7f, 0xd5, 0x8f] },
  { at: 0.85, height: 32, opacity: 0.9, back: [0x2f, 0x9e, 0x3e], front: [0x4c, 0xbb, 0x4a] },
  { at: 1, height: 38, opacity: 1, back: [0x22, 0x8b, 0x22], front: [0x3f, 0xb5, 0x2e] },
]);
const MAX_GRASS_HEIGHT = 38;

export const FLOWER_COUNT = 9;
/** Flowers spread over this part of the width (fractions), clear of the screen edges. */
const FLOWER_SPAN = Object.freeze({ from: 0.04, to: 0.92 });
const PETAL_COLOURS = Object.freeze(['#8E4FD6', '#C27BD0', '#6A2FB8', '#C79BF2']);
/** Height of a flower head above the bottom edge, where a petal starts its fall. */
const FLOWER_HEAD_Y = 26;

/** @typedef {'hidden' | 'bud' | 'half' | 'open'} FlowerStage */

/**
 * @typedef {object} FlowerSpot
 * @property {number} x        Position as a fraction of the width.
 * @property {number} lift     Px above the usual baseline, so heads aren't in a straight line.
 * @property {number} size     Scale factor around 1.
 * @property {number} lean     Gentle lean of the whole flower, in degrees.
 * @property {number} twist    Turn of the head (bulb or open star), in degrees.
 * @property {'V' | 'P'} tint  Violet or orchid.
 * @property {number} stagger  Where in the bloom window this flower starts opening (0..0.2).
 */

/**
 * A loose, natural-looking arrangement: one flower per equal slot, jittered
 * well inside its slot so neighbours can drift together or apart without
 * overlapping much. Seeded, so every tab draws the same meadow for a session.
 * @param {number} seed
 * @param {number} [count]
 * @returns {FlowerSpot[]}
 */
export function flowerLayout(seed, count = FLOWER_COUNT) {
  const random = seededRandom(seed);
  const twistRandom = seededRandom(seed + 104729);
  const slot = (FLOWER_SPAN.to - FLOWER_SPAN.from) / count;
  return Array.from({ length: count }, (_, i) => ({
    x: FLOWER_SPAN.from + slot * (i + 0.5 + (random() - 0.5) * 0.75),
    lift: Math.round(random() * 9),
    size: 0.88 + random() * 0.24,
    lean: Math.round((random() - 0.5) * 16),
    // Mostly alternate, with the odd pair of the same colour.
    tint: (i % 2 === 0) !== random() < 0.25 ? 'V' : 'P',
    stagger: random() * 0.2,
    // From its own sequence, so the twist didn't change any earlier arrangement.
    twist: Math.round((twistRandom() - 0.5) * 34),
  }));
}

export class Meadow {
  /** @param {HTMLElement} parent */
  constructor(parent) {
    this.root = el('div', { class: 'meadow', 'data-state': 'idle' });
    this.grass = el('div', { class: 'grass' });
    this.grass.innerHTML =
      '<svg preserveAspectRatio="none" height="38" aria-hidden="true" focusable="false"><g mask="url(#tips)"><path class="back"/><path class="front"/></g></svg>';
    this.grassSvg = /** @type {SVGSVGElement} */ (this.grass.firstElementChild);
    this.backPath = /** @type {SVGPathElement} */ (this.grassSvg.querySelector('.back'));
    this.frontPath = /** @type {SVGPathElement} */ (this.grassSvg.querySelector('.front'));

    this.flowerLayer = el('div', { class: 'flowers' });
    /** @type {HTMLElement[]} Created with the first session, so idle pages stay light. */
    this.flowers = [];
    /** @type {FlowerSpot[]} */
    this.layoutSpots = [];
    /** @type {string | null} Session the flowers are arranged for. */
    this.layoutFor = null;

    this.petalLayer = el('div', { class: 'petals' });
    this.root.append(this.grass, this.flowerLayer, this.petalLayer);
    parent.append(this.root);

    /** @type {{ sessionId: string | null, count: number }} */
    this.petals = { sessionId: null, count: 0 };
    this.bladesWidth = 0;
    this.viewWidth = 0;
    this.hasRendered = false;
  }

  /**
   * Note the viewport width; blades are (re)generated for it while a session runs.
   * @param {number} width
   */
  layout(width) {
    this.viewWidth = width;
    if (this.root.dataset.state === 'active') this.generateBlades();
  }

  /** Generate grass blades for the current width, bucketed so tiny resizes don't redo it. */
  generateBlades() {
    const w = Math.ceil(this.viewWidth / 100) * 100;
    if (w === this.bladesWidth) return;
    this.bladesWidth = w;
    this.grassSvg.setAttribute('viewBox', `0 0 ${w} 40`);
    this.grassSvg.setAttribute('width', String(w));
    this.backPath.setAttribute('d', bladesPath(seededRandom(7), w, 240 / 1160, 16, 40));
    this.frontPath.setAttribute('d', bladesPath(seededRandom(91), w, 190 / 1160, 8, 30));
  }

  /**
   * Place the flowers for a session (each session gets its own arrangement).
   * Called when a session starts, while the flowers are still hidden.
   * @param {string} sessionId
   */
  arrangeFlowers(sessionId) {
    if (sessionId === this.layoutFor) return;
    this.layoutFor = sessionId;
    this.layoutSpots = flowerLayout(hashString(sessionId));
    this.layoutSpots.forEach((spot, i) => {
      let flower = this.flowers[i];
      if (!flower) {
        flower = el('div', { class: 'flower', 'data-stage': 'hidden' });
        this.flowerLayer.append(flower);
        this.flowers.push(flower);
      }
      flower.style.left = `${(spot.x * 100).toFixed(2)}%`;
      flower.style.bottom = `${2 + spot.lift}px`;
      flower.style.setProperty('--lean', `${spot.lean}deg`);
      flower.style.setProperty('--twist', `${spot.twist}deg`);
      flower.style.setProperty('--size', spot.size.toFixed(3));
      if (flower.dataset.tint !== spot.tint) {
        flower.dataset.tint = spot.tint;
        flower.innerHTML = flowerSvg(spot.tint);
      }
    });
  }

  /**
   * @param {import('../../shared/session.js').SessionView} view
   * @param {{ sessionId: string | null, folded: boolean, animate: boolean }} options
   *   folded: flowers fold shut (on a listed social site).
   *   animate: false for the first paint, so a page opened mid-session doesn't replay growth.
   */
  update(view, { sessionId, folded, animate }) {
    const instant = !animate || !this.hasRendered;
    this.root.classList.toggle('instant', instant);
    this.root.dataset.state = view.phase === 'idle' ? 'idle' : 'active';
    if (view.phase !== 'idle') this.generateBlades();

    const g = grassAt(view.progress);
    this.grass.style.transform = `scaleY(${(g.height / MAX_GRASS_HEIGHT).toFixed(4)})`;
    this.grass.style.opacity = g.opacity.toFixed(3);
    this.backPath.style.fill = g.back;
    this.frontPath.style.fill = g.front;

    if (sessionId) this.arrangeFlowers(sessionId);
    this.flowers.forEach((flower, i) => {
      flower.dataset.stage = flowerStage(view, this.layoutSpots[i].stagger, folded);
    });

    this.renderPetals(view.petalCount, sessionId, !instant);

    if (instant) {
      // Re-enable transitions after this frame has been styled.
      requestAnimationFrame(() =>
        requestAnimationFrame(() => this.root.classList.remove('instant')),
      );
    }
    this.hasRendered = true;
  }

  /**
   * Add newly fallen petals; existing ones stay where they landed.
   * @param {number} count
   * @param {string | null} sessionId
   * @param {boolean} animate
   */
  renderPetals(count, sessionId, animate) {
    if (sessionId !== this.petals.sessionId || count < this.petals.count) {
      this.petalLayer.replaceChildren();
      this.petals = { sessionId, count: 0 };
    }
    if (!sessionId) return;
    const target = Math.min(count, MAX_PETALS);
    const width = this.root.clientWidth || window.innerWidth;
    for (let i = this.petals.count; i < target; i++) {
      this.petalLayer.append(makePetal(sessionId, i, this.layoutSpots, width, animate));
    }
    this.petals.count = target;
  }
}

/**
 * @param {import('../../shared/session.js').SessionView} view
 * @param {number} stagger  Where in the bloom window this flower starts opening.
 * @param {boolean} folded
 * @returns {FlowerStage}
 */
export function flowerStage(view, stagger, folded) {
  switch (view.phase) {
    case 'idle':
    case 'growing':
      return 'hidden';
    case 'budding':
      return 'bud';
    case 'rested':
      return 'open';
    case 'complete':
      return folded ? 'bud' : 'open';
    case 'resting': // closed for the break, opening again as it ends
    case 'blooming': {
      if (folded) return 'bud';
      const t = view.bloomProgress;
      if (t >= 0.55 + stagger) return 'open';
      if (t >= stagger) return 'half';
      return 'bud';
    }
  }
}

/**
 * Interpolate the grass look for a progress value.
 * @param {number} progress 0..1
 */
export function grassAt(progress) {
  const keys = GRASS_KEYFRAMES;
  let k = 0;
  while (k < keys.length - 2 && progress > keys[k + 1].at) k++;
  const a = keys[k];
  const b = keys[k + 1];
  const t = Math.min(1, Math.max(0, (progress - a.at) / (b.at - a.at)));
  const mix = (/** @type {number} */ x, /** @type {number} */ y) => x + (y - x) * t;
  const rgb = (/** @type {number[]} */ c1, /** @type {number[]} */ c2) =>
    `rgb(${c1.map((c, j) => Math.round(mix(c, c2[j]))).join(' ')})`;
  return {
    height: mix(a.height, b.height),
    opacity: mix(a.opacity, b.opacity),
    back: rgb(a.back, b.back),
    front: rgb(a.front, b.front),
  };
}

/**
 * Build petal number `i`. Positions are seeded by the session id so that every
 * tab shows the same petals in the same places.
 * @param {string} sessionId
 * @param {number} i
 * @param {FlowerSpot[]} spots
 * @param {number} width
 * @param {boolean} animate
 */
function makePetal(sessionId, i, spots, width, animate) {
  const random = seededRandom(hashString(sessionId) + i * 7919);
  const flower = spots[i % spots.length];
  const fromX = flower.x * width + (random() - 0.5) * 8;
  const x = Math.min(width - 12, Math.max(2, fromX + (random() - 0.5) * 90));
  const y = 2 + random() * 11;
  const headY = FLOWER_HEAD_Y + flower.lift;
  const rotation = Math.round((random() - 0.5) * 140);

  const petal = el('span', { class: 'petal-fallen' });
  petal.style.left = `${x.toFixed(1)}px`;
  petal.style.bottom = `${y.toFixed(1)}px`;
  petal.style.background = PETAL_COLOURS[i % PETAL_COLOURS.length];
  petal.style.transform = `rotate(${rotation}deg)`;

  if (animate) {
    // Start at the flower head, then drift down to the landing spot.
    petal.style.transition = 'none';
    petal.style.transform = `translate(${(fromX - x).toFixed(1)}px, ${-(headY - y).toFixed(1)}px) rotate(${rotation - 120}deg)`;
    petal.style.opacity = '0.4';
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        petal.style.transition = '';
        petal.style.transform = `rotate(${rotation}deg)`;
        petal.style.opacity = '';
      }),
    );
  }
  return petal;
}
