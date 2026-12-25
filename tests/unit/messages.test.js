import { describe, expect, it } from 'vitest';
import { isBackgroundMessage, isOffscreenMessage } from '../../src/shared/messages.js';
import { MSG } from '../../src/shared/constants.js';

describe('isBackgroundMessage', () => {
  it.each([
    { type: MSG.START, minutes: 25 },
    { type: MSG.START, debug: true },
    { type: MSG.RESET },
    { type: MSG.TAKE_BREAK },
    { type: MSG.DISMISS_NOTE, sessionId: 'abc' },
    { type: MSG.UNDO_RESET, sessionId: 'abc' },
    { type: MSG.OPEN_OPTIONS },
    { type: MSG.SITE_ARRIVED, site: 'youtube.com' },
  ])('accepts %j', (msg) => expect(isBackgroundMessage(msg)).toBe(true));

  it.each([
    null,
    { type: 'nope' },
    { type: MSG.START },
    { type: MSG.START, minutes: 0 },
    { type: MSG.START, minutes: 241 },
    { type: MSG.START, minutes: 2.5 },
    { type: MSG.START, debug: 'true' },
    { type: MSG.DISMISS_NOTE },
    { type: MSG.UNDO_RESET, sessionId: 5 },
    { type: MSG.SITE_ARRIVED, site: 'x'.repeat(300) },
  ])('rejects %j', (msg) => expect(isBackgroundMessage(msg)).toBe(false));
});

describe('isOffscreenMessage', () => {
  it('validates target, kind and volume', () => {
    expect(
      isOffscreenMessage({ target: 'offscreen', type: MSG.PLAY_CHIME, kind: 'end', volume: 0.3 }),
    ).toBe(true);
    expect(
      isOffscreenMessage({ target: 'offscreen', type: MSG.PLAY_CHIME, kind: 'boom', volume: 0.3 }),
    ).toBe(false);
    expect(
      isOffscreenMessage({ target: 'offscreen', type: MSG.PLAY_CHIME, kind: 'end', volume: 2 }),
    ).toBe(false);
    expect(isOffscreenMessage({ type: MSG.PLAY_CHIME, kind: 'end', volume: 0.3 })).toBe(false);
  });
});
