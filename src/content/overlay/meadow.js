/**
 * The meadow strip along the bottom of the page: grass, seven flowers and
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

/** Flower positions as fractions of the width, and their gentle lean (deg). */
const FLOWERS = Object.freeze([
  { x: 0.078, lean: 5, tint: 'V' },
  { x: 0.198, lean: -5, tint: 'P' },
  { x: 0.34, lean: 4, tint: 'V' },
  { x: 0.466, lean: -6, tint: 'P' },
  { x: 0.603, lean: 5, tint: 'V' },
  { x: 0.724, lean: -4, tint: 'P' },
  { x: 0.862, lean: 6, tint: 'V' },
]);
/** Each flower starts opening at a slightly different point of the bloom window. */
const BLOOM_STAGGER = Object.freeze([0, 0.12, 0.05, 0.2, 0.08, 0.16, 0.1]);
const PETAL_COLOURS = Object.freeze(['#8E4FD6', '#C27BD0', '#6A2FB8', '#C79BF2']);
/** Height of a flower head above the bottom edge, where a petal starts its fall. */
const FLOWER_HEAD_Y = 26;

/** @typedef {'hidden' | 'bud' | 'half' | 'open'} FlowerStage */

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
    this.flowers = FLOWERS.map((f) => {
      const flower = el('div', { class: 'flower', 'data-stage': 'hidden' });
      flower.style.left = `${f.x * 100}%`;
      flower.style.setProperty('--lean', `${f.lean}deg`);
      flower.innerHTML = flowerSvg(/** @type {'V' | 'P'} */ (f.tint));
      this.flowerLayer.append(flower);
      return flower;
    });

    this.petalLayer = el('div', { class: 'petals' });
    this.root.append(this.grass, this.flowerLayer, this.petalLayer);
    parent.append(this.root);

    /** @type {{ sessionId: string | null, count: number }} */
    this.petals = { sessionId: null, count: 0 };
    this.bladesWidth = 0;
    this.hasRendered = false;
  }

  /**
   * Regenerate blades when the viewport width changes noticeably.
   * @param {number} width
   */
  layout(width) {
    const w = Math.ceil(width / 100) * 100; // bucket to avoid regenerating on tiny resizes
    if (w === this.bladesWidth) return;
    this.bladesWidth = w;
    this.grassSvg.setAttribute('viewBox', `0 0 ${w} 40`);
    this.grassSvg.setAttribute('width', String(w));
    this.backPath.setAttribute('d', bladesPath(seededRandom(7), w, 240 / 1160, 16, 40));
    this.frontPath.setAttribute('d', bladesPath(seededRandom(91), w, 190 / 1160, 8, 30));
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

    const g = grassAt(view.progress);
    this.grass.style.transform = `scaleY(${(g.height / MAX_GRASS_HEIGHT).toFixed(4)})`;
    this.grass.style.opacity = g.opacity.toFixed(3);
    this.backPath.style.fill = g.back;
    this.frontPath.style.fill = g.front;

    this.flowers.forEach((flower, i) => {
      flower.dataset.stage = flowerStage(view, i, folded);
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
      this.petalLayer.append(makePetal(sessionId, i, width, animate));
    }
    this.petals.count = target;
  }
}

/**
 * @param {import('../../shared/session.js').SessionView} view
 * @param {number} i
 * @param {boolean} folded
 * @returns {FlowerStage}
 */
export function flowerStage(view, i, folded) {
  switch (view.phase) {
    case 'idle':
    case 'growing':
      return 'hidden';
    case 'budding':
      return 'bud';
    case 'complete':
      return folded ? 'bud' : 'open';
    case 'blooming': {
      if (folded) return 'bud';
      const t = view.bloomProgress;
      const offset = BLOOM_STAGGER[i] ?? 0;
      if (t >= 0.55 + offset) return 'open';
      if (t >= offset) return 'half';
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
 * @param {number} width
 * @param {boolean} animate
 */
function makePetal(sessionId, i, width, animate) {
  const random = seededRandom(hashString(sessionId) + i * 7919);
  const flower = FLOWERS[i % FLOWERS.length];
  const fromX = flower.x * width + 15 + (random() - 0.5) * 8;
  const x = Math.min(width - 12, Math.max(2, fromX + (random() - 0.5) * 90));
  const y = 2 + random() * 11;
  const rotation = Math.round((random() - 0.5) * 140);

  const petal = el('span', { class: 'petal-fallen' });
  petal.style.left = `${x.toFixed(1)}px`;
  petal.style.bottom = `${y.toFixed(1)}px`;
  petal.style.background = PETAL_COLOURS[i % PETAL_COLOURS.length];
  petal.style.transform = `rotate(${rotation}deg)`;

  if (animate) {
    // Start at the flower head, then drift down to the landing spot.
    petal.style.transition = 'none';
    petal.style.transform = `translate(${(fromX - x).toFixed(1)}px, ${-(FLOWER_HEAD_Y - y).toFixed(1)}px) rotate(${rotation - 120}deg)`;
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
