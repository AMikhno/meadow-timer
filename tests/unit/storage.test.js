import { describe, expect, it } from 'vitest';
import { parseSettings, parseState } from '../../src/shared/storage.js';
import { DEFAULT_SETTINGS } from '../../src/shared/constants.js';

describe('parseSettings', () => {
  it('fills defaults for a fresh install', () => {
    expect(parseSettings(undefined)).toEqual(DEFAULT_SETTINGS);
  });
  it('clamps volume and keeps an intentionally empty site list', () => {
    expect(parseSettings({ volume: 7, socialSites: [] })).toMatchObject({
      volume: 1,
      socialSites: [],
    });
  });
  it('ignores wrong types', () => {
    expect(parseSettings({ volume: 'loud', muted: 1, debug: 'yes' })).toMatchObject({
      volume: DEFAULT_SETTINGS.volume,
      muted: false,
      debug: false,
    });
  });
});

describe('parseState', () => {
  it.each([
    [undefined, false, 25],
    [45, false, 45],
    [0, false, 25],
    ['45', false, 25],
    ['debug', true, 'debug'],
    ['debug', false, 25],
  ])('reads last length %j (test mode %s) as %j', (lastLength, debug, expected) => {
    expect(parseState({ lastLength, settings: { debug } }).lastLength).toBe(expected);
  });

  it('survives garbage in storage', () => {
    const state = parseState({
      session: { id: 1 },
      coins: 'x',
      originalColourSites: { 'a.com': 'yes', 'b.com': true },
      menuPosition: 'x',
    });
    expect(state.session).toBeNull();
    expect(state.coins).toEqual({});
    expect(state.originalColourSites).toEqual({ 'b.com': true });
    expect(state.menuPosition).toBeNull();
  });
});
