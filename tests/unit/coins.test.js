import { describe, expect, it } from 'vitest';
import {
  addCoin,
  coinsOn,
  dayKey,
  mondayOf,
  sanitizeLedger,
  weekSummary,
} from '../../src/shared/coins.js';

// Local-time dates: tests don't depend on the machine's time zone.
const d = (y, m, day, h = 12) => new Date(y, m - 1, day, h);

describe('dayKey / mondayOf', () => {
  it('formats local calendar days', () => {
    expect(dayKey(d(2026, 1, 5))).toBe('2026-01-05');
  });
  it('finds Monday for every weekday, with Sunday ending the week', () => {
    expect(dayKey(mondayOf(d(2026, 12, 7)))).toBe('2026-12-07'); // Monday
    expect(dayKey(mondayOf(d(2026, 12, 10)))).toBe('2026-12-07'); // Thursday
    expect(dayKey(mondayOf(d(2026, 12, 13, 23)))).toBe('2026-12-07'); // Sunday night
    expect(dayKey(mondayOf(d(2026, 12, 14, 0)))).toBe('2026-12-14'); // next Monday, midnight
  });
});

describe('addCoin', () => {
  it('adds to the day and keeps the ledger immutable', () => {
    const ledger = { '2026-12-10': 2 };
    const next = addCoin(ledger, d(2026, 12, 10));
    expect(next['2026-12-10']).toBe(3);
    expect(ledger['2026-12-10']).toBe(2);
  });
  it('drops history older than the retention window', () => {
    const next = addCoin({ '2026-10-01': 4, '2026-12-01': 1 }, d(2026, 12, 10));
    expect(next).toEqual({ '2026-12-01': 1, '2026-12-10': 1 });
  });
});

describe('today and week', () => {
  const ledger = { '2026-12-07': 3, '2026-12-08': 2, '2026-12-10': 1, '2026-12-06': 9 };
  it('today resets at local midnight', () => {
    expect(coinsOn(ledger, d(2026, 12, 10, 23))).toBe(1);
    expect(coinsOn(ledger, d(2026, 12, 11, 0))).toBe(0);
  });
  it('summarises Monday to Sunday and ignores last week', () => {
    const week = weekSummary(ledger, d(2026, 12, 10));
    expect(week.total).toBe(6);
    expect(week.days.map((x) => x.count)).toEqual([3, 2, 0, 1, 0, 0, 0]);
    expect(week.days[3].isToday).toBe(true);
    expect(week.days[4].isFuture).toBe(true);
  });
});

describe('sanitizeLedger', () => {
  it('drops malformed entries', () => {
    expect(
      sanitizeLedger({ '2026-12-10': 2, bad: 1, '2026-12-11': -1, '2026-12-12': 1.5 }),
    ).toEqual({ '2026-12-10': 2 });
    expect(sanitizeLedger(null)).toEqual({});
  });
});
