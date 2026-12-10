import { describe, expect, it } from 'vitest';
import { clampMenuPosition, isValidMenuPosition, placePanel } from '../../src/shared/geometry.js';

const viewport = { width: 1280, height: 800 };
const flower = { width: 60, height: 80 };

describe('clampMenuPosition', () => {
  it('keeps a valid position', () => {
    expect(clampMenuPosition({ right: 18, bottom: 44 }, flower, viewport)).toEqual({
      right: 18,
      bottom: 44,
    });
  });
  it('pulls an off-screen flower back after the window shrinks', () => {
    expect(clampMenuPosition({ right: 1500, bottom: -50 }, flower, viewport)).toEqual({
      right: 1216,
      bottom: 4,
    });
  });
});

describe('placePanel', () => {
  const panel = { width: 370, height: 480 };
  it('opens above the flower, right-aligned', () => {
    const anchor = { left: 1204, top: 680, right: 1262, bottom: 738 };
    expect(placePanel(anchor, panel, viewport)).toEqual({ left: 892, top: 190 });
  });
  it('opens below when the flower is near the top', () => {
    const anchor = { left: 20, top: 10, right: 78, bottom: 68 };
    expect(placePanel(anchor, panel, viewport)).toEqual({ left: 4, top: 78 });
  });
  it('stays inside a small window', () => {
    const pos = placePanel({ left: 300, top: 200, right: 358, bottom: 258 }, panel, {
      width: 400,
      height: 500,
    });
    expect(pos.left).toBeGreaterThanOrEqual(4);
    expect(pos.top).toBeGreaterThanOrEqual(4);
  });
});

describe('isValidMenuPosition', () => {
  it('validates shape', () => {
    expect(isValidMenuPosition({ right: 1, bottom: 2 })).toBe(true);
    expect(isValidMenuPosition({ right: '1', bottom: 2 })).toBe(false);
    expect(isValidMenuPosition(null)).toBe(false);
  });
});
