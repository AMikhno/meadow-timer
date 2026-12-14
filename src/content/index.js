/**
 * Content script entry. Runs once per top-level page (not in iframes) and draws
 * the meadow. All state comes from chrome.storage.local; this script only
 * renders it and forwards user actions to the background service worker.
 */
import { DEBUG_TICK_MS, MSG, STORAGE_KEYS, TICK_MS } from '../shared/constants.js';
import { coinsOn, weekSummary } from '../shared/coins.js';
import { sendToBackground } from '../shared/messages.js';
import { isExpired, sessionView } from '../shared/session.js';
import { matchesSite, siteKey } from '../shared/sites.js';
import { loadState, parseState, saveDarkSite, saveMenuPosition } from '../shared/storage.js';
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

  const isListed = () => matchesSite(location.hostname, state.settings.socialSites);
  /** The running session, or null once it has expired (the background clears it soon after). */
  const activeSession = (now = Date.now()) =>
    state.session && !isExpired(state.session, now) ? state.session : null;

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
      dark: Boolean(state.darkSites[site]),
      pageIsDark,
      debug: state.settings.debug,
      position: state.menuPosition,
    };
  };

  const overlay = new Overlay({
    start: (minutes) =>
      void sendToBackground(
        minutes === 'debug' ? { type: MSG.START, debug: true } : { type: MSG.START, minutes },
      ),
    reset: async () => (await sendToBackground({ type: MSG.RESET }))?.sessionId ?? null,
    undoReset: (sessionId) => void sendToBackground({ type: MSG.UNDO_RESET, sessionId }),
    setDark: (dark) => void saveDarkSite(site, dark),
    openOptions: () => void sendToBackground({ type: MSG.OPEN_OPTIONS }),
    move: (position) => void saveMenuPosition(position),
    model: menuModel,
  });

  /** @param {{ animate?: boolean }} [options] */
  const render = ({ animate = true } = {}) => {
    if (!chrome.runtime?.id) return teardown(); // extension was reloaded or removed
    const model = menuModel();
    overlay.meadow.update(model.view, { sessionId: model.session?.id ?? null, folded, animate });
    overlay.menu.render(model);
    applyDarkMode(model.dark && !pageIsDark);
  };

  // --- Ticking: only while the tab is visible, so hidden tabs cost nothing. ---
  const startTicking = () => {
    clearInterval(ticker);
    ticker = setInterval(render, state.settings.debug ? DEBUG_TICK_MS : TICK_MS);
  };
  const onVisibility = () => {
    if (document.visibilityState === 'visible') {
      render();
      startTicking();
      announceArrival();
    } else {
      clearInterval(ticker);
    }
  };

  // --- Social media sites: fold flowers and ask for the short chime. ---
  const updateFold = () => {
    const shouldFold = Boolean(activeSession()) && isListed();
    if (shouldFold === folded) return;
    if (shouldFold) {
      // Let the flowers be seen open first, then fold them gently.
      setTimeout(() => {
        folded = Boolean(activeSession()) && isListed();
        render();
      }, FOLD_DELAY_MS);
    } else {
      folded = false;
    }
  };
  const announceArrival = () => {
    if (activeSession() && isListed() && document.visibilityState === 'visible') {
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
    if (STORAGE_KEYS.settings in changes && document.visibilityState === 'visible') startTicking();
    updateFold();
    render();
  };

  function teardown() {
    clearInterval(ticker);
    document.removeEventListener('visibilitychange', onVisibility);
    applyDarkMode(false);
    overlay.destroy();
  }

  chrome.storage.onChanged.addListener(onStorage);
  document.addEventListener('visibilitychange', onVisibility);

  render({ animate: false });
  updateFold();
  if (document.visibilityState === 'visible') {
    startTicking();
    announceArrival();
  }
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
