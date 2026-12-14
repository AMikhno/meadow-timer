import { describe, expect, it } from 'vitest';
import { formatDuration } from '../../src/shared/format.js';

describe('formatDuration', () => {
  it.each([
    [0, '0:00'],
    [1, '0:01'], // rounds up so 0:00 only shows at the very end
    [61_000, '1:01'],
    [18 * 60_000 + 24_000, '18:24'],
    [3_600_000 + 5_000, '1:00:05'],
    [-5, '0:00'],
    [23 * 3_600_000 + 59 * 60_000, '23:59:00'],
    [24 * 3_600_000, '1d 0h'],
    [67 * 3_600_000 + 61_000, '2d 19h'],
  ])('%i ms → %s', (ms, text) => {
    expect(formatDuration(ms)).toBe(text);
  });
});
