import { describe, expect, it } from 'vitest';
import { coinPileRows } from '../../src/content/overlay/menu.js';

describe('coinPileRows', () => {
  it.each([
    [0, []],
    [1, [1]],
    [3, [3]],
    [4, [4]],
    [6, [4, 2]],
    [8, [4, 3, 1]],
    [10, [4, 3, 2, 1]],
    [25, [4, 3, 2, 1]], // the rest shows as "+15"
  ])('%i coins → %j', (count, rows) => {
    expect(coinPileRows(count)).toEqual(rows);
  });
});
