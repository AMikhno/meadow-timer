/**
 * Content script entry. Runs once per top-level page (not in iframes) and draws
 * the meadow. All state comes from chrome.storage.local; this script only
 * renders it and forwards user actions to the background service worker.
 */
import { DEBUG_TICK_MS, MSG, STORAGE_KEYS, TICK_MS } from '../shared/constants.js';
import { coinsOn, weekSummary } from '../shared/coins.js';
import { sendToBackground } from '../shared/messages.js';
import { isBreak, isExpired, sessionView } from '../shared/session.js';
import { matchesSite, siteKey } from '../shared/sites.js';
import {
  loadState,
  parseState,
  saveHiddenSite,
  saveMenuPosition,
  updateSettings,
} from '../shared/storage.js';
import { applyDarkMode, isPageDark } from './dark-mode.js';
import { HOST_TAG, Overlay } from './overlay/overlay.js';

/** On a listed site, flowers are first shown as they are, then fold shut after this pause. */
const FOLD_DELAY_MS = 900;

/**
 * Pages we should not draw on. Chrome already blocks content scripts on
 * chrome:// pages and the Web Store; this covers PDFs, images and other
 * non-HTML documents opened directly in a tab.
 */
function shouldRun() {
  const type = document.contentType;
  return (
    document.documentElement instanceof HTMLHtmlElement &&
    (type === 'text/html' || type === 'application/xhtml+xml' || type === 'text/plain') &&
    !document.querySelector(HOST_TAG)
  );
}

async function main() {
  if (!shouldRun()) return;

  const site = siteKey(location.hostname);
  /** @type {import('../shared/storage.js').StoredState} */
  let state = await loadState();
  const pageIsDark = isPageDark(); // measured before we change anything
  let folded = false;
  /** @type {ReturnType<typeof setInterval> | undefined} */
  let ticker;
  let tickMs = 0;
  /** Built only while Meadow is shown on this site. @type {Overlay | null} */
  let overlay = null;

  const isListed = () => matchesSite(location.hostname, state.settings.socialSites);
  // Site lists match subdomains too, like the social media list.
  const isHidden = () =>
    state.settings.hideEverywhere || matchesSite(location.hostname, Object.keys(state.hiddenSites));
  const isDark = () =>
    state.settings.darkPages &&
    !matchesSite(location.hostname, Object.keys(state.originalColourSites));
  /** The running session, or null once it has expired (the background clears it soon after). */
  const activeSession = (now = Date.now()) =>
    state.session && !isExpired(state.session, now) ? state.session : null;
  /** Social sites only matter during a session; a break is free time. */
  const isFocusing = () => {
    const session = activeSession();
    return Boolean(session) && !isBreak(session);
  };

  /** @returns {import('./overlay/menu.js').MenuModel} */
  const menuModel = () => {
    const now = Date.now();
    const session = activeSession(now);
    return {
      view: sessionView(session, now),
      session,
      now,
      coinsToday: coinsOn(state.coins, new Date(now)),
      week: weekSummary(state.coins, new Date(now)),
      debug: state.settings.debug,
      lastLength: state.lastLength,
      position: state.menuPosition,
    };
  };

  /** @type {import('./overlay/menu.js').MenuActions} */
  const actions = {
    start: (minutes) =>
      void sendToBackground(
        minutes === 'debug' ? { type: MSG.START, debug: true } : { type: MSG.START, minutes },
      ),
    reset: async () => (await sendToBackground({ type: MSG.RESET }))?.sessionId ?? null,
    restart: async () => (await sendToBackground({ type: MSG.RESTART }))?.sessionId ?? null,
    takeBreak: async () => (await sendToBackground({ type: MSG.TAKE_BREAK }))?.sessionId ?? null,
    dismissNote: (sessionId) => void sendToBackground({ type: MSG.DISMISS_NOTE, sessionId }),
    undoReset: (sessionId) => void sendToBackground({ type: MSG.UNDO_RESET, sessionId }),
    hideHere: () => void saveHiddenSite(site, true),
    hideEverywhere: () => void updateSettings({ hideEverywhere: true }),
    openOptions: () => void sendToBackground({ type: MSG.OPEN_OPTIONS }),
    move: (position) => void saveMenuPosition(position),
    model: menuModel,
  };

  /** @param {{ animate?: boolean }} [options] */
  const render = ({ animate = true } = {}) => {
    if (!chrome.runtime?.id) return teardown(); // extension was reloaded or removed
    applyDarkMode(isDark() && !pageIsDark);
    if (isHidden()) {
      overlay?.destroy();
      overlay = null;
    } else {
      const fresh = !overlay;
      overlay ??= new Overlay(actions);
      const model = menuModel();
      overlay.meadow.update(model.view, {
        sessionId: model.session?.meadowId ?? model.session?.id ?? null,
        folded,
        animate: animate && !fresh,
      });
      overlay.menu.render(model);
    }
    syncTicking();
  };

  // --- Ticking: only while a session runs on a visible tab where Meadow is shown. ---
  function syncTicking() {
    const period = state.settings.debug ? DEBUG_TICK_MS : TICK_MS;
    const wanted =
      overlay && activeSession() && document.visibilityState === 'visible' ? period : 0;
    if (wanted === tickMs) return;
    clearInterval(ticker);
    tickMs = wanted;
    if (wanted) ticker = setInterval(render, wanted);
  }
  const onVisibility = () => {
    if (document.visibilityState === 'visible') {
      render();
      announceArrival();
    } else {
      syncTicking();
    }
  };

  // --- Social media sites: fold flowers and ask for the short chime. ---
  const updateFold = () => {
    const shouldFold = isFocusing() && isListed();
    if (shouldFold === folded) return;
    if (shouldFold) {
      // Let the flowers be seen open first, then fold them gently.
      setTimeout(() => {
        folded = isFocusing() && isListed();
        render();
      }, FOLD_DELAY_MS);
    } else {
      folded = false;
    }
  };
  const announceArrival = () => {
    // No site chime while Meadow is hidden here: hiding means "leave me alone".
    if (isFocusing() && isListed() && !isHidden() && document.visibilityState === 'visible') {
      void sendToBackground({ type: MSG.SITE_ARRIVED, site });
    }
  };

  // --- Storage is the single source of truth, shared by all tabs. ---
  /** @param {Record<string, chrome.storage.StorageChange>} changes @param {string} area */
  const onStorage = (changes, area) => {
    if (area !== 'local') return;
    if (!Object.values(STORAGE_KEYS).some((key) => key in changes)) return;
    const raw = {};
    for (const key of Object.values(STORAGE_KEYS)) {
      raw[key] = key in changes ? changes[key].newValue : rawOf(state, key);
    }
    state = parseState(raw);
    updateFold();
    render();
  };

  function teardown() {
    clearInterval(ticker);
    document.removeEventListener('visibilitychange', onVisibility);
    applyDarkMode(false);
    overlay?.destroy();
    overlay = null;
  }

  chrome.storage.onChanged.addListener(onStorage);
  document.addEventListener('visibilitychange', onVisibility);

  render({ animate: false });
  updateFold();
  announceArrival();
}

/**
 * Map a parsed state field back to its raw storage value (they are the same
 * shape once validated), so partial storage changes can be re-parsed as a whole.
 * @param {import('../shared/storage.js').StoredState} state
 * @param {string} key
 */
function rawOf(state, key) {
  return /** @type {Record<string, unknown>} */ (state)[key];
}

main().catch((error) => {
  // Fail quietly on pages where we can't run; never break the page.
  if (chrome.runtime?.id) console.debug('[Meadow] not shown on this page:', error);
});
