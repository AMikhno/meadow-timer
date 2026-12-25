/**
 * Message contracts between the content script, options page, background
 * service worker and offscreen document. Every inbound message is validated
 * before it is acted on.
 */
import { MAX_SESSION_MINUTES, MIN_SESSION_MINUTES, MSG } from './constants.js';

/**
 * @typedef {{ type: typeof MSG.START, minutes: number } | { type: typeof MSG.START, debug: true }} StartMessage
 * @typedef {{ type: typeof MSG.RESET }} ResetMessage
 * @typedef {{ type: typeof MSG.RESTART }} RestartMessage
 * @typedef {{ type: typeof MSG.TAKE_BREAK }} TakeBreakMessage
 * @typedef {{ type: typeof MSG.DISMISS_NOTE, sessionId: string }} DismissNoteMessage
 * @typedef {{ type: typeof MSG.UNDO_RESET, sessionId: string }} UndoResetMessage
 * @typedef {{ type: typeof MSG.OPEN_OPTIONS }} OpenOptionsMessage
 * @typedef {{ type: typeof MSG.SITE_ARRIVED, site: string }} SiteArrivedMessage
 * @typedef {StartMessage | ResetMessage | RestartMessage | TakeBreakMessage | DismissNoteMessage | UndoResetMessage | OpenOptionsMessage | SiteArrivedMessage} BackgroundMessage
 *
 * @typedef {{ target: 'offscreen', type: typeof MSG.PLAY_CHIME, kind: import('./constants.js').ChimeKind, volume: number }} OffscreenMessage
 */

/**
 * @param {unknown} msg
 * @returns {msg is BackgroundMessage}
 */
export function isBackgroundMessage(msg) {
  if (!msg || typeof msg !== 'object') return false;
  const m = /** @type {Record<string, unknown>} */ (msg);
  switch (m.type) {
    case MSG.START:
      return (
        m.debug === true ||
        (Number.isInteger(m.minutes) &&
          /** @type {number} */ (m.minutes) >= MIN_SESSION_MINUTES &&
          /** @type {number} */ (m.minutes) <= MAX_SESSION_MINUTES)
      );
    case MSG.RESET:
    case MSG.RESTART:
    case MSG.TAKE_BREAK:
    case MSG.OPEN_OPTIONS:
      return true;
    case MSG.UNDO_RESET:
    case MSG.DISMISS_NOTE:
      return typeof m.sessionId === 'string' && m.sessionId.length <= 64;
    case MSG.SITE_ARRIVED:
      return typeof m.site === 'string' && m.site.length <= 253;
    default:
      return false;
  }
}

/**
 * @param {unknown} msg
 * @returns {msg is OffscreenMessage}
 */
export function isOffscreenMessage(msg) {
  if (!msg || typeof msg !== 'object') return false;
  const m = /** @type {Record<string, unknown>} */ (msg);
  return (
    m.target === 'offscreen' &&
    m.type === MSG.PLAY_CHIME &&
    (m.kind === 'end' || m.kind === 'break' || m.kind === 'site') &&
    typeof m.volume === 'number' &&
    m.volume >= 0 &&
    m.volume <= 1
  );
}

/**
 * Send a message to the background and resolve with its reply. Resolves to
 * undefined instead of throwing when the extension was reloaded or updated
 * underneath an open page ("Extension context invalidated").
 * @param {BackgroundMessage} message
 * @returns {Promise<any>}
 */
export async function sendToBackground(message) {
  try {
    return await chrome.runtime.sendMessage(message);
  } catch {
    return undefined;
  }
}
