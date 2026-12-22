/**
 * Product constants shared by every part of the extension.
 * Keep tunable numbers here so behaviour can be adjusted in one place.
 */

export const SECOND = 1000;
export const MINUTE = 60 * SECOND;

/** Preset session lengths offered as pills in the panel, in minutes. */
export const PRESET_MINUTES = Object.freeze([15, 25, 45, 60]);

/** Length offered by one-click Start until a session has been started. */
export const DEFAULT_MINUTES = 25;

/** Bounds for the custom minutes field. */
export const MIN_SESSION_MINUTES = 1;
export const MAX_SESSION_MINUTES = 240;

/** Length of the fast-forward session offered when debug mode is on. */
export const DEBUG_SESSION_MS = 2 * MINUTE;

/** The rest offered after a session (shorter after a test session). */
export const BREAK_MS = 5 * MINUTE;
export const DEBUG_BREAK_MS = 30 * SECOND;

/** "Break's over" waits this long for an answer, then the meadow clears itself. */
export const BREAK_OVERRUN_LIMIT_MS = 60 * MINUTE;

/** Flowers open over this window before the end (shorter for very short sessions). */
export const BLOOM_WINDOW_MS = 5 * MINUTE;

/** After the end, one petal falls per interval. Debug sessions use a faster interval. */
export const PETAL_INTERVAL_MS = MINUTE;
export const DEBUG_PETAL_INTERVAL_MS = 6 * SECOND;

/**
 * A finished session is cleared this long after its end, so a forgotten
 * session doesn't keep the meadow (and "+67:01:18") on every page for days.
 * The coin was already awarded at the end; the menu flower then shows "Start".
 */
export const OVERRUN_LIMIT_MS = 12 * 60 * MINUTE;

/** Upper bound of petals drawn on the grass, to keep the DOM small (~2 hours of overrun). */
export const MAX_PETALS = 120;

/** How often a visible tab re-renders the meadow. Growth between ticks is a CSS transition. */
export const TICK_MS = 15 * SECOND;
export const DEBUG_TICK_MS = 2 * SECOND;

/** A listed site only chimes again after this quiet period on the same site. */
export const SITE_CHIME_COOLDOWN_MS = 3 * MINUTE;

/** A reset can be undone from the flower's label for this long. */
export const UNDO_WINDOW_MS = 6 * SECOND;

/** Coin history kept in storage; enough for the current week plus margin. */
export const COIN_HISTORY_DAYS = 35;

export const DEFAULT_SOCIAL_SITES = Object.freeze([
  'facebook.com',
  'instagram.com',
  'youtube.com',
  'reddit.com',
  'x.com',
  'twitter.com',
  'tiktok.com',
]);

/**
 * @typedef {object} Settings
 * @property {number} volume
 * @property {boolean} muted
 * @property {string[]} socialSites
 * @property {boolean} debug
 * @property {boolean} darkPages  Show every bright website in dark colours.
 * @property {boolean} notify  Desktop notification at the end (needs Chrome's optional permission).
 * @property {boolean} hideEverywhere  Meadow is hidden on every page (toolbar icon or shortcut).
 */

/** @type {Readonly<Settings>} */
export const DEFAULT_SETTINGS = Object.freeze({
  volume: 0.35,
  muted: false,
  socialSites: [...DEFAULT_SOCIAL_SITES],
  debug: false,
  darkPages: false,
  notify: false,
  hideEverywhere: false,
});

/** Keys in chrome.storage.local. */
export const STORAGE_KEYS = Object.freeze({
  session: 'session',
  settings: 'settings',
  coins: 'coins',
  /** Length of the last session started, repeated by one-click Start. */
  lastLength: 'lastLength',
  /** Sites kept in their original colours while dark page colours are on. */
  originalColourSites: 'originalColourSites',
  hiddenSites: 'hiddenSites',
  menuPosition: 'menuPosition',
});

/** Keys in chrome.storage.session (in-memory, never written to disk, background only). */
export const SESSION_STORAGE_KEYS = Object.freeze({
  lastReset: 'lastReset',
  lastSiteChime: 'lastSiteChime',
});

/** Message types exchanged between contexts. */
export const MSG = Object.freeze({
  START: 'session/start',
  RESET: 'session/reset',
  RESTART: 'session/restart',
  TAKE_BREAK: 'session/take-break',
  DISMISS_NOTE: 'session/dismiss-note',
  UNDO_RESET: 'session/undo-reset',
  OPEN_OPTIONS: 'options/open',
  SITE_ARRIVED: 'site/arrived',
  PLAY_CHIME: 'offscreen/play-chime',
});

/** Keyboard command (manifest `commands`) that hides or shows Meadow everywhere. */
export const TOGGLE_COMMAND = 'toggle-visibility';

export const ALARMS = Object.freeze({
  HALFWAY: 'meadow/halfway',
  BLOOM: 'meadow/bloom',
  END: 'meadow/end',
  EXPIRE: 'meadow/expire',
});

/** @typedef {'end' | 'break' | 'site'} ChimeKind */
/** @typedef {number | 'debug'} SessionLength  Minutes, or the fast test session. */
