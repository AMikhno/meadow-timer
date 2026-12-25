/**
 * Typed access to chrome.storage.local. Everything read from storage is
 * validated, because storage can be edited from DevTools and must never be
 * able to crash a page.
 */
import {
  DEFAULT_MINUTES,
  DEFAULT_SETTINGS,
  MAX_SESSION_MINUTES,
  MIN_SESSION_MINUTES,
  STORAGE_KEYS,
} from './constants.js';
import { isValidSession } from './session.js';
import { sanitizeLedger } from './coins.js';
import { sanitizeSiteList } from './sites.js';
import { isValidMenuPosition } from './geometry.js';

/** @typedef {import('./session.js').Session} Session */
/** @typedef {import('./constants.js').Settings} Settings */
/** @typedef {import('./constants.js').SessionLength} SessionLength */
/** @typedef {import('./coins.js').CoinLedger} CoinLedger */
/** @typedef {import('./geometry.js').MenuPosition} MenuPosition */
/** @typedef {Record<string, boolean>} SiteFlags  Sites (siteKey) with a per-site switch on. */

/**
 * @typedef {object} StoredState
 * @property {Session | null} session
 * @property {Settings} settings
 * @property {CoinLedger} coins
 * @property {SessionLength} lastLength  What one-click Start repeats.
 * @property {SiteFlags} originalColourSites Sites left in their own colours when dark pages are on.
 * @property {SiteFlags} hiddenSites Sites where Meadow is hidden.
 * @property {MenuPosition | null} menuPosition
 */

/**
 * Normalize raw storage values into a StoredState.
 * @param {Record<string, unknown>} raw
 * @returns {StoredState}
 */
export function parseState(raw) {
  const settings = parseSettings(raw[STORAGE_KEYS.settings]);
  return {
    session: parseSession(raw[STORAGE_KEYS.session]),
    settings,
    lastLength: parseLength(raw[STORAGE_KEYS.lastLength], settings.debug),
    coins: sanitizeLedger(raw[STORAGE_KEYS.coins]),
    originalColourSites: parseSiteFlags(raw[STORAGE_KEYS.originalColourSites]),
    hiddenSites: parseSiteFlags(raw[STORAGE_KEYS.hiddenSites]),
    menuPosition: isValidMenuPosition(raw[STORAGE_KEYS.menuPosition])
      ? /** @type {MenuPosition} */ (raw[STORAGE_KEYS.menuPosition])
      : null,
  };
}

/** @param {unknown} value @returns {Session | null} */
export function parseSession(value) {
  return isValidSession(value) ? value : null;
}

/**
 * @param {unknown} value
 * @param {boolean} debug  The test session only counts while test mode is on.
 * @returns {SessionLength}
 */
function parseLength(value, debug) {
  if (value === 'debug' && debug) return value;
  const valid =
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= MIN_SESSION_MINUTES &&
    value <= MAX_SESSION_MINUTES;
  return valid ? value : DEFAULT_MINUTES;
}

/**
 * @param {unknown} value
 * @returns {Settings}
 */
export function parseSettings(value) {
  const v =
    value && typeof value === 'object' ? /** @type {Record<string, unknown>} */ (value) : {};
  const volume =
    typeof v.volume === 'number' && Number.isFinite(v.volume) ? v.volume : DEFAULT_SETTINGS.volume;
  return {
    volume: Math.min(1, Math.max(0, volume)),
    muted: typeof v.muted === 'boolean' ? v.muted : DEFAULT_SETTINGS.muted,
    socialSites: Array.isArray(v.socialSites)
      ? sanitizeSiteList(v.socialSites)
      : [...DEFAULT_SETTINGS.socialSites],
    debug: typeof v.debug === 'boolean' ? v.debug : DEFAULT_SETTINGS.debug,
    darkPages: typeof v.darkPages === 'boolean' ? v.darkPages : DEFAULT_SETTINGS.darkPages,
    notify: typeof v.notify === 'boolean' ? v.notify : DEFAULT_SETTINGS.notify,
    hideEverywhere:
      typeof v.hideEverywhere === 'boolean' ? v.hideEverywhere : DEFAULT_SETTINGS.hideEverywhere,
  };
}

/** @param {unknown} value @returns {SiteFlags} */
function parseSiteFlags(value) {
  /** @type {SiteFlags} */
  const out = {};
  if (!value || typeof value !== 'object') return out;
  for (const [site, enabled] of Object.entries(value)) {
    if (enabled === true && site.length <= 253) out[site] = true;
  }
  return out;
}

/** @returns {Promise<StoredState>} */
export async function loadState() {
  const raw = await chrome.storage.local.get(Object.values(STORAGE_KEYS));
  return parseState(raw);
}

/** @param {Session | null} session */
export async function saveSession(session) {
  if (session) await chrome.storage.local.set({ [STORAGE_KEYS.session]: session });
  else await chrome.storage.local.remove(STORAGE_KEYS.session);
}

/** @param {Partial<Settings>} patch */
export async function updateSettings(patch) {
  const { [STORAGE_KEYS.settings]: current } = await chrome.storage.local.get(
    STORAGE_KEYS.settings,
  );
  const next = parseSettings({ ...parseSettings(current), ...patch });
  await chrome.storage.local.set({ [STORAGE_KEYS.settings]: next });
  return next;
}

/** @param {SessionLength} length */
export async function saveLastLength(length) {
  await chrome.storage.local.set({ [STORAGE_KEYS.lastLength]: length });
}

/** @param {CoinLedger} coins */
export async function saveCoins(coins) {
  await chrome.storage.local.set({ [STORAGE_KEYS.coins]: coins });
}

/**
 * Turn a per-site switch on or off. Only sites with the switch on are stored.
 * @param {typeof STORAGE_KEYS.originalColourSites | typeof STORAGE_KEYS.hiddenSites} key
 * @param {string} site
 * @param {boolean} on
 */
export async function saveSiteFlag(key, site, on) {
  const { [key]: raw } = await chrome.storage.local.get(key);
  const next = parseSiteFlags(raw);
  if (on) next[site] = true;
  else delete next[site];
  await chrome.storage.local.set({ [key]: next });
}

/**
 * Keep one site in its original colours while dark page colours are on, or not.
 * @param {string} site
 * @param {boolean} keep
 */
export const saveOriginalColourSite = (site, keep) =>
  saveSiteFlag(STORAGE_KEYS.originalColourSites, site, keep);

/**
 * Hide Meadow on one site, or show it there again.
 * @param {string} site
 * @param {boolean} hidden
 */
export const saveHiddenSite = (site, hidden) =>
  saveSiteFlag(STORAGE_KEYS.hiddenSites, site, hidden);

/** @param {MenuPosition} position */
export async function saveMenuPosition(position) {
  await chrome.storage.local.set({ [STORAGE_KEYS.menuPosition]: position });
}
