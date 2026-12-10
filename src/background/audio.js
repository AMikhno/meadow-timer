/**
 * Plays chimes through an offscreen document. A service worker has no audio
 * output, and playing from a content script would only work in the active
 * tab, so the offscreen document is the one place sound comes from.
 */
import { MSG } from '../shared/constants.js';

const OFFSCREEN_URL = 'offscreen/offscreen.html';

/** @type {Promise<void> | null} */
let creating = null;

async function ensureOffscreenDocument() {
  const url = chrome.runtime.getURL(OFFSCREEN_URL);
  const existing = await chrome.runtime.getContexts({
    contextTypes: [chrome.runtime.ContextType.OFFSCREEN_DOCUMENT],
    documentUrls: [url],
  });
  if (existing.length > 0) return;
  // Avoid racing two createDocument calls when two chimes arrive together.
  creating ??= chrome.offscreen
    .createDocument({
      url: OFFSCREEN_URL,
      reasons: [chrome.offscreen.Reason.AUDIO_PLAYBACK],
      justification: 'Play the soft session chime, generated with Web Audio.',
    })
    .finally(() => {
      creating = null;
    });
  await creating;
}

/**
 * @param {import('../shared/constants.js').ChimeKind} kind
 * @param {number} volume
 */
export async function playChimeOffscreen(kind, volume) {
  await ensureOffscreenDocument();
  /** @type {import('../shared/messages.js').OffscreenMessage} */
  const message = { target: 'offscreen', type: MSG.PLAY_CHIME, kind, volume };
  await chrome.runtime.sendMessage(message);
  // Chrome closes an AUDIO_PLAYBACK offscreen document by itself after ~30 s of silence.
}
