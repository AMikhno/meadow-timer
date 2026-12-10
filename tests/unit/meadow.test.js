import { describe, expect, it } from 'vitest';
import { flowerStage, grassAt } from '../../src/content/overlay/meadow.js';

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
    expect(flowerStage(view('blooming', 0.02), 3, false)).toBe('bud');
    expect(flowerStage(view('blooming', 0.6), 0, false)).toBe('open');
    expect(flowerStage(view('complete'), 3, false)).toBe('open');
  });
  it('folds flowers shut on social sites', () => {
    expect(flowerStage(view('complete'), 0, true)).toBe('bud');
    expect(flowerStage(view('blooming', 0.9), 0, true)).toBe('bud');
    expect(flowerStage(view('growing'), 0, true)).toBe('hidden');
  });
});
