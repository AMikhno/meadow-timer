import { describe, expect, it } from 'vitest';
import {
  createBreak,
  createSession,
  isExpired,
  isValidSession,
  sessionView,
  timeline,
} from '../../src/shared/session.js';
import { BREAK_OVERRUN_LIMIT_MS, MINUTE, OVERRUN_LIMIT_MS } from '../../src/shared/constants.js';

const T0 = Date.UTC(2026, 11, 10, 9, 0);
const make = (minutes, petal = MINUTE) => createSession(T0, minutes * MINUTE, petal, () => 'id-1');

describe('timeline', () => {
  it('uses a 5-minute bloom window for normal sessions', () => {
    const t = timeline(make(25));
    expect(t.halfwayAt).toBe(T0 + 12.5 * MINUTE);
    expect(t.bloomAt).toBe(T0 + 20 * MINUTE);
    expect(t.endAt).toBe(T0 + 25 * MINUTE);
  });

  it('shrinks the bloom window to a third for short sessions', () => {
    const t = timeline(make(2));
    expect(t.endAt - t.bloomAt).toBe((2 * MINUTE) / 3);
    expect(t.bloomAt).toBeGreaterThan(t.halfwayAt);
  });
});

describe('sessionView', () => {
  const s = make(25);
  it('is idle without a session', () => {
    expect(sessionView(null, T0).phase).toBe('idle');
  });
  it.each([
    [0, 'growing'],
    [12.4, 'growing'],
    [12.5, 'budding'],
    [20, 'blooming'],
    [24.99, 'blooming'],
    [25, 'complete'],
    [90, 'complete'],
  ])('at %f minutes the phase is %s', (min, phase) => {
    expect(sessionView(s, T0 + min * MINUTE).phase).toBe(phase);
  });

  it('reports progress, remaining time and bloom progress', () => {
    const v = sessionView(s, T0 + 22.5 * MINUTE);
    expect(v.progress).toBeCloseTo(0.9);
    expect(v.remainingMs).toBe(2.5 * MINUTE);
    expect(v.bloomProgress).toBeCloseTo(0.5);
    expect(v.petalCount).toBe(0);
  });

  it('counts one petal per interval of overrun, capped', () => {
    expect(sessionView(s, T0 + 25 * MINUTE + 59_000).petalCount).toBe(0);
    expect(sessionView(s, T0 + 28 * MINUTE).petalCount).toBe(3);
    expect(sessionView(s, T0 + 300 * MINUTE).petalCount).toBe(120);
  });

  it('clamps progress before the start (clock changes)', () => {
    expect(sessionView(s, T0 - MINUTE).progress).toBe(0);
  });
});

describe('isValidSession', () => {
  it('accepts a created session', () => {
    expect(isValidSession(make(25))).toBe(true);
  });
  it.each([
    null,
    'x',
    {},
    { ...make(25), id: '' },
    { ...make(25), endAt: T0 - 1 },
    { ...make(25), endAt: T0 + 500 * MINUTE },
    { ...make(25), petalIntervalMs: 0 },
    { ...make(25), completed: 'yes' },
    { ...make(25), startAt: Number.NaN },
  ])('rejects %j', (value) => {
    expect(isValidSession(value)).toBe(false);
  });
});

describe('expiry', () => {
  const s = make(25);
  const end = T0 + 25 * MINUTE;
  it('keeps a finished session for a while, then lets it go', () => {
    expect(isExpired(s, end + OVERRUN_LIMIT_MS - 1)).toBe(false);
    expect(sessionView(s, end + OVERRUN_LIMIT_MS - 1).phase).toBe('complete');
    expect(isExpired(s, end + OVERRUN_LIMIT_MS)).toBe(true);
    expect(sessionView(s, end + OVERRUN_LIMIT_MS).phase).toBe('idle');
    expect(isExpired(null, end + OVERRUN_LIMIT_MS)).toBe(false);
  });
  it('schedules the expiry in the timeline', () => {
    expect(timeline(s).expireAt).toBe(end + OVERRUN_LIMIT_MS);
  });
});

describe('breaks', () => {
  const rest = createBreak(make(25), T0, 5 * MINUTE, () => 'rest');

  it('rests, blooms again at its end, and drops no petals', () => {
    expect(isValidSession(rest)).toBe(true);
    expect(rest.meadowId).toBe('id-1');
    expect(sessionView(rest, T0)).toMatchObject({
      phase: 'resting',
      progress: 1, // the grass stays full-grown
      bloomProgress: 0,
    });
    expect(sessionView(rest, T0 + 30 * MINUTE)).toMatchObject({ phase: 'rested', petalCount: 0 });
  });

  it('clears itself sooner than a session', () => {
    expect(isExpired(rest, rest.endAt + BREAK_OVERRUN_LIMIT_MS - 1)).toBe(false);
    expect(isExpired(rest, rest.endAt + BREAK_OVERRUN_LIMIT_MS)).toBe(true);
    expect(isExpired(make(25), T0 + 25 * MINUTE + BREAK_OVERRUN_LIMIT_MS)).toBe(false);
  });

  it('rejects malformed break fields from storage', () => {
    expect(isValidSession({ ...rest, kind: 'nap' })).toBe(false);
    expect(isValidSession({ ...rest, meadowId: 5 })).toBe(false);
    expect(isValidSession({ ...rest, dismissed: 'yes' })).toBe(false);
  });
});
