import { describe, expect, it } from 'vitest';
import {
  FLOWER_COUNT,
  flowerLayout,
  flowerStage,
  grassAt,
} from '../../src/content/overlay/meadow.js';

const view = (phase, bloomProgress = 0) => ({
  phase,
  bloomProgress,
  progress: 0,
  remainingMs: 0,
  overrunMs: 0,
  petalCount: 0,
});

describe('grassAt', () => {
  it('starts short, pale and see-through', () => {
    expect(grassAt(0)).toMatchObject({ height: 12, opacity: 0.45, back: 'rgb(143 214 176)' });
  });
  it('ends tall, forest green and opaque', () => {
    expect(grassAt(1)).toMatchObject({ height: 38, opacity: 1, back: 'rgb(34 139 34)' });
  });
  it('grows monotonically', () => {
    let last = 0;
    for (let p = 0; p <= 1; p += 0.05) {
      const { height } = grassAt(p);
      expect(height).toBeGreaterThanOrEqual(last);
      last = height;
    }
  });
});

describe('flowerStage', () => {
  it('hides flowers before halfway and shows buds after', () => {
    expect(flowerStage(view('growing'), 0, false)).toBe('hidden');
    expect(flowerStage(view('budding'), 0, false)).toBe('bud');
  });
  it('opens flowers gradually and at different moments', () => {
    expect(flowerStage(view('blooming', 0.02), 0, false)).toBe('half');
    expect(flowerStage(view('blooming', 0.02), 0.2, false)).toBe('bud');
    expect(flowerStage(view('blooming', 0.6), 0, false)).toBe('open');
    expect(flowerStage(view('complete'), 3, false)).toBe('open');
  });
  it('folds flowers shut on social sites', () => {
    expect(flowerStage(view('complete'), 0, true)).toBe('bud');
    expect(flowerStage(view('blooming', 0.9), 0, true)).toBe('bud');
    expect(flowerStage(view('growing'), 0, true)).toBe('hidden');
  });
});

describe('flowerLayout', () => {
  it('places nine flowers left to right, clear of the edges', () => {
    const spots = flowerLayout(12345);
    expect(spots).toHaveLength(FLOWER_COUNT);
    expect(FLOWER_COUNT).toBe(9);
    for (let i = 0; i < spots.length; i++) {
      expect(spots[i].x).toBeGreaterThan(0.02);
      expect(spots[i].x).toBeLessThan(0.94);
      if (i > 0) expect(spots[i].x - spots[i - 1].x).toBeGreaterThan(0.02);
    }
  });
  it('is the same for the same seed and differs between seeds', () => {
    expect(flowerLayout(7)).toEqual(flowerLayout(7));
    expect(flowerLayout(7).map((s) => s.x)).not.toEqual(flowerLayout(8).map((s) => s.x));
  });
  it('keeps sizes, lifts and bloom offsets gentle', () => {
    for (let seed = 1; seed < 50; seed++) {
      for (const s of flowerLayout(seed)) {
        expect(s.size).toBeGreaterThanOrEqual(0.88);
        expect(s.size).toBeLessThanOrEqual(1.12);
        expect(s.lift).toBeGreaterThanOrEqual(0);
        expect(s.lift).toBeLessThanOrEqual(9);
        expect(s.stagger).toBeLessThan(0.2);
        expect(['V', 'P']).toContain(s.tint);
      }
    }
  });
});
