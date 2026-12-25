/**
 * Background service worker: the single writer of session and coin state.
 *
 * - Starts, ends and repeats sessions, and starts breaks, on request from the panel.
 * - Schedules chrome.alarms for the halfway, bloom, end and expiry moments. Tabs work
 *   out the visuals from timestamps themselves; an alarm only nudges every tab
 *   to re-render at the exact moment (via a storage write) and, at the end,
 *   awards the coin and plays the chime.
 * - Plays sounds through an offscreen document so they work whichever tab is
 *   active.
 */
import {
  ALARMS,
  BREAK_MS,
  DEBUG_BREAK_MS,
  DEBUG_PETAL_INTERVAL_MS,
  DEBUG_SESSION_MS,
  MINUTE,
  MSG,
  PETAL_INTERVAL_MS,
  SESSION_STORAGE_KEYS,
  SITE_CHIME_COOLDOWN_MS,
  STORAGE_KEYS,
  TOGGLE_COMMAND,
  UNDO_WINDOW_MS,
} from '../shared/constants.js';
import {
  createBreak,
  createSession,
  isBreak,
  isExpired,
  isValidSession,
  timeline,
} from '../shared/session.js';
import { formatMinutes } from '../shared/format.js';
import { addCoin } from '../shared/coins.js';
import { matchesSite, siteKey } from '../shared/sites.js';
import { isBackgroundMessage } from '../shared/messages.js';
import {
  loadState,
  saveCoins,
  saveLastLength,
  saveSession,
  updateSettings,
} from '../shared/storage.js';
import { playChimeOffscreen } from './audio.js';
import { clearNotification, notify, watchNotificationClicks } from './notifications.js';

const WELCOME_PAGE = 'welcome/welcome.html';

/** Only play the end chime if we notice the end within this long (e.g. not after a restart). */
const LATE_CHIME_LIMIT_MS = MINUTE;

/** @typedef {import('../shared/session.js').Session} Session */
/**
 * The session that was just ended or restarted, for the flower's Undo.
 * @typedef {{ session: Session, at: number, replacedBy?: string }} LastReset
 */
/** @typedef {{ site: string, sessionId: string, at: number }} LastSiteChime */

// ---------------------------------------------------------------------------
// Lifecycle
// ---------------------------------------------------------------------------

chrome.runtime.onInstalled.addListener(({ reason }) => {
  void oneAtATime(reconcile).then(updateActionState);
  // First install only: show what Meadow does, since nothing else would.
  if (reason === 'install') void chrome.tabs.create({ url: WELCOME_PAGE });
});
chrome.runtime.onStartup.addListener(() => void oneAtATime(reconcile).then(updateActionState));
watchNotificationClicks();

// The toolbar icon and the keyboard shortcut hide Meadow everywhere, or show
// it again. Settings stay one right-click away (Chrome's "Options" item).
chrome.action.onClicked.addListener(() => void toggleHidden());
chrome.commands.onCommand.addListener((command) => {
  if (command === TOGGLE_COMMAND) void toggleHidden();
});
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && STORAGE_KEYS.settings in changes) void updateActionState();
});

chrome.alarms.onAlarm.addListener((alarm) => void oneAtATime(() => onAlarm(alarm.name)));

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  // Accept messages from this extension's own contexts only.
  if (sender.id !== chrome.runtime.id || !isBackgroundMessage(message)) return false;
  oneAtATime(() => handleMessage(message, sender)).then(sendResponse, (error) => {
    console.error('[Meadow]', error);
    sendResponse({ ok: false });
  });
  return true; // keep the channel open for the async reply
});

/** @type {Promise<unknown>} */
let queue = Promise.resolve();

/**
 * Run state changes one after another. The end alarm and a click on "Go again"
 * can arrive together; overlapping reads and writes could lose or double a coin.
 * @template T
 * @param {() => Promise<T>} task
 * @returns {Promise<T>}
 */
function oneAtATime(task) {
  const result = queue.then(task);
  queue = result.catch(() => {});
  return result;
}

// ---------------------------------------------------------------------------
// Messages
// ---------------------------------------------------------------------------

/**
 * @param {import('../shared/messages.js').BackgroundMessage} message
 * @param {chrome.runtime.MessageSender} sender
 */
async function handleMessage(message, sender) {
  switch (message.type) {
    case MSG.START: {
      const { settings } = await loadSettled();
      if ('debug' in message && !settings.debug) return { ok: false };
      const length = 'debug' in message ? 'debug' : message.minutes;
      const session = newSession(length);
      await saveLastLength(length);
      await startSession(session);
      return { ok: true, session };
    }
    case MSG.RESET: {
      const { session } = await loadSettled();
      await clearSession();
      if (session) await rememberForUndo(session);
      return { ok: true, sessionId: session?.id ?? null };
    }
    case MSG.RESTART: {
      // A fresh session of the same length, starting now. After a break, the
      // length of the session before it.
      const { session, lastLength } = await loadSettled();
      if (!session) return { ok: false, sessionId: null };
      const next = newSession(isBreak(session) ? lastLength : lengthOf(session));
      await startSession(next);
      await rememberForUndo(session, next.id);
      return { ok: true, sessionId: session.id };
    }
    case MSG.TAKE_BREAK: {
      const { session } = await loadSettled();
      if (!session?.completed || isBreak(session)) return { ok: false, sessionId: null };
      const length = lengthOf(session);
      const rest = createBreak(session, Date.now(), length === 'debug' ? DEBUG_BREAK_MS : BREAK_MS);
      await saveLastLength(length);
      await startSession(rest);
      await rememberForUndo(session, rest.id);
      return { ok: true, sessionId: session.id };
    }
    case MSG.DISMISS_NOTE: {
      const { session } = await loadSettled();
      if (session?.id !== message.sessionId) return { ok: false };
      await clearNotification();
      await saveSession({ ...session, dismissed: true });
      return { ok: true };
    }
    case MSG.UNDO_RESET:
      return { ok: await undoReset(message.sessionId) };
    case MSG.OPEN_OPTIONS:
      await chrome.runtime.openOptionsPage();
      return { ok: true };
    case MSG.SITE_ARRIVED:
      return { ok: await onSiteArrived(message.site, sender) };
  }
}

/**
 * The stored state, with a session that has just ended already completed: a
 * quick click at the end can beat the end alarm, and must not cost the coin.
 */
async function loadSettled() {
  const state = await loadState();
  const { session } = state;
  if (!session || session.completed || Date.now() < session.endAt) return state;
  await completeSession(session, { announce: false });
  return loadState();
}

/** @param {import('../shared/constants.js').SessionLength} length */
function newSession(length) {
  return length === 'debug'
    ? createSession(Date.now(), DEBUG_SESSION_MS, DEBUG_PETAL_INTERVAL_MS)
    : createSession(Date.now(), length * MINUTE, PETAL_INTERVAL_MS);
}

/** @param {Session} session @returns {import('../shared/constants.js').SessionLength} */
function lengthOf(session) {
  if (session.petalIntervalMs === DEBUG_PETAL_INTERVAL_MS) return 'debug';
  return Math.max(1, Math.round((session.endAt - session.startAt) / MINUTE));
}

/** @param {Session} session @param {string} [replacedBy] */
async function rememberForUndo(session, replacedBy) {
  await chrome.storage.session.set({
    [SESSION_STORAGE_KEYS.lastReset]: { session, at: Date.now(), replacedBy },
  });
}

/** @param {Session} session */
async function startSession(session) {
  await chrome.alarms.clearAll();
  await clearNotification();
  await saveSession(session);
  await scheduleAlarms(session);
}

async function clearSession() {
  await chrome.alarms.clearAll();
  await clearNotification();
  await saveSession(null);
}

/**
 * Restore a session that was ended or restarted a moment ago (the "Undo" on
 * the flower). Only the exact session, only briefly, and only if nothing else
 * was started since (the restart's own new session is fine to replace).
 * @param {string} sessionId
 */
async function undoReset(sessionId) {
  const key = SESSION_STORAGE_KEYS.lastReset;
  const stored = await chrome.storage.session.get(key);
  const last = /** @type {LastReset | undefined} */ (stored[key]);
  const { session: current } = await loadState();
  if (
    !last ||
    (current && current.id !== last.replacedBy) ||
    !isValidSession(last.session) ||
    last.session.id !== sessionId ||
    Date.now() - last.at > UNDO_WINDOW_MS + 2000
  ) {
    return false;
  }
  await chrome.storage.session.remove(key);
  await startSession(last.session); // also drops the restarted session's alarms
  await reconcile();
  return true;
}

/**
 * A tab on a listed social site became visible. Play the short chime once per
 * arrival: not again for the same site until it has been left alone for a while.
 * The content script decides "listed" locally; we re-check here so a page can't
 * make us chime for arbitrary sites.
 * @param {string} site
 * @param {chrome.runtime.MessageSender} sender
 */
async function onSiteArrived(site, sender) {
  const { session, settings } = await loadState();
  const pageHost = sender.url ? safeHostname(sender.url) : null;
  if (!session || isBreak(session) || !pageHost || siteKey(pageHost) !== siteKey(site))
    return false;
  if (!matchesSite(pageHost, settings.socialSites)) return false;

  const key = SESSION_STORAGE_KEYS.lastSiteChime;
  const stored = await chrome.storage.session.get(key);
  const last = /** @type {LastSiteChime | undefined} */ (stored[key]);
  const now = Date.now();
  const recent = last && last.site === siteKey(site) && last.sessionId === session.id;
  await chrome.storage.session.set({
    [key]: { site: siteKey(site), sessionId: session.id, at: now },
  });
  if (recent && now - last.at < SITE_CHIME_COOLDOWN_MS) return false;
  await playChime('site');
  return true;
}

/** @param {string} url */
function safeHostname(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Hiding everywhere
// ---------------------------------------------------------------------------

async function toggleHidden() {
  const { settings } = await loadState();
  await updateSettings({ hideEverywhere: !settings.hideEverywhere });
}

/** Show on the toolbar icon whether Meadow is hidden, and what a click does. */
async function updateActionState() {
  const { settings } = await loadState();
  const hidden = settings.hideEverywhere;
  await chrome.action.setBadgeText({ text: hidden ? 'off' : '' });
  await chrome.action.setBadgeBackgroundColor({ color: '#6b4e8a' });
  await chrome.action.setTitle({
    title: hidden ? 'Meadow is hidden. Click to show it again.' : 'Hide Meadow on every page',
  });
}

// ---------------------------------------------------------------------------
// Alarms and reconciliation
// ---------------------------------------------------------------------------

/** @param {Session} session */
async function scheduleAlarms(session) {
  const { halfwayAt, bloomAt, endAt, expireAt } = timeline(session);
  const now = Date.now();
  for (const [name, when] of /** @type {const} */ ([
    [ALARMS.HALFWAY, halfwayAt],
    [ALARMS.BLOOM, bloomAt],
    [ALARMS.END, endAt],
    [ALARMS.EXPIRE, expireAt],
  ])) {
    if (when > now) await chrome.alarms.create(name, { when });
  }
}

/** @param {string} name */
async function onAlarm(name) {
  const { session } = await loadState();
  if (!session) return;
  if (name === ALARMS.END) {
    // After a long sleep the alarm fires on wake; a chime hours late would only startle.
    await completeSession(session, { announce: Date.now() - session.endAt < LATE_CHIME_LIMIT_MS });
  } else if (name === ALARMS.EXPIRE) {
    await expireSession(session);
  } else if (name === ALARMS.HALFWAY || name === ALARMS.BLOOM) {
    // Touch the session so every open tab re-renders right at this moment.
    await chrome.storage.local.set({ [STORAGE_KEYS.session]: { ...session } });
  }
}

/**
 * Mark the session completed, award the coin once (not for breaks) and
 * (optionally) announce it with the chime and, if turned on, a notification.
 * @param {Session} session
 * @param {{ announce: boolean }} options
 */
async function completeSession(session, { announce }) {
  if (session.completed) return;
  const { coins, settings } = await loadState();
  if (!isBreak(session)) await saveCoins(addCoin(coins, new Date(session.endAt)));
  await saveSession({ ...session, completed: true });
  if (!announce) return;
  if (settings.notify) {
    await notify(
      isBreak(session)
        ? { title: 'Break’s over', message: 'Your meadow is in bloom again. Ready for another?' }
        : {
            title: `${formatMinutes(session.endAt - session.startAt)} done`,
            message: 'You earned a coin. Time for a short break?',
          },
    );
  }
  void playChime(isBreak(session) ? 'break' : 'end');
}

/**
 * Clear a session that ran long past its end (the coin is kept).
 * @param {Session} session
 */
async function expireSession(session) {
  if (!isExpired(session, Date.now())) return;
  await completeSession(session, { announce: false });
  await clearSession();
}

/**
 * Bring state in line with the clock after a browser restart, an extension
 * update, or a sleep long enough for alarms to be dropped.
 */
async function reconcile() {
  const { session } = await loadState();
  if (!session) return;
  const now = Date.now();
  if (isExpired(session, now)) {
    await expireSession(session);
  } else if (now >= session.endAt) {
    await completeSession(session, { announce: now - session.endAt < LATE_CHIME_LIMIT_MS });
    await scheduleAlarms(session);
  } else {
    await scheduleAlarms(session);
  }
}

/** @param {import('../shared/constants.js').ChimeKind} kind */
async function playChime(kind) {
  const { settings } = await loadState();
  if (settings.muted || settings.volume <= 0) return;
  try {
    await playChimeOffscreen(kind, settings.volume);
  } catch (error) {
    console.warn('[Meadow] chime failed', error);
  }
}
