/**
 * Offscreen document: owns the one AudioContext and plays chimes on request
 * from the background service worker.
 */
import { playChime } from '../shared/chime.js';
import { isOffscreenMessage } from '../shared/messages.js';

/** @type {AudioContext | null} */
let ctx = null;

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id || !isOffscreenMessage(message)) return false;
  ctx ??= new AudioContext({ latencyHint: 'playback' });
  playChime(ctx, message.kind, message.volume).then(
    () => sendResponse({ ok: true }),
    () => sendResponse({ ok: false }),
  );
  return true;
});
