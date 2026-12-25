/**
 * Welcome page, opened once after installing. It plays a whole session in a
 * few seconds with the real meadow artwork, and starts the first session. The
 * page also loads the content script, so the real flower sits in the corner.
 */
import { DEFAULT_MINUTES, MINUTE, MSG, SECOND, STORAGE_KEYS } from '../shared/constants.js';
import { formatMinutes, shortcutLabel } from '../shared/format.js';
import { sendToBackground } from '../shared/messages.js';
import { createSession, isBreak, sessionView } from '../shared/session.js';
import { loadState } from '../shared/storage.js';
import { SVG_DEFS } from '../content/overlay/artwork.js';
import { Meadow } from '../content/overlay/meadow.js';
import overlayStyles from '../content/overlay/overlay.css';

/** @param {string} id */
const $ = (id) => /** @type {HTMLElement} */ (document.getElementById(id));

/** The demo plays once: moments of a 25-minute session, and what to notice. */
const STEPS = /** @type {const} */ ([
  { minute: 0, holdMs: 1200, caption: 'Grass grows along the bottom of every page.' },
  { minute: 12, holdMs: 2600, caption: 'It gets taller and greener as time passes.' },
  { minute: 14, holdMs: 2400, caption: 'Halfway: flower bulbs appear.' },
  { minute: 21.5, holdMs: 2400, caption: 'Last five minutes: they slowly open.' },
  { minute: 25, holdMs: 0, caption: 'Done: a soft chime, a coin, and time for a break.' },
]);

/** The real thing takes minutes; here each change takes a couple of seconds. */
const DEMO_SPEED = `
  :host { --grow: 2.2s; }
  .flower, .flower * { transition-duration: 1.8s !important; }
`;

const demo = $('demo');
const shadow = demo.attachShadow({ mode: __SHADOW_MODE__ });
const style = document.createElement('style');
style.textContent = overlayStyles + DEMO_SPEED;
const defs = document.createElement('div');
defs.innerHTML = SVG_DEFS; // static artwork only
const layer = document.createElement('div');
shadow.append(style, defs, layer);
const meadow = new Meadow(layer);
const resize = () => meadow.layout(demo.clientWidth);
window.addEventListener('resize', resize, { passive: true });
resize();

function play() {
  $('replay').hidden = true;
  const session = createSession(0, 25 * MINUTE, MINUTE, () => 'welcome');
  const show = (/** @type {number} */ i) => {
    const step = STEPS[i];
    $('caption').textContent = step.caption;
    meadow.update(sessionView(session, step.minute * MINUTE), {
      sessionId: session.id,
      folded: false,
      animate: i > 0,
    });
    if (i + 1 < STEPS.length) setTimeout(() => show(i + 1), step.holdMs);
    else setTimeout(() => ($('replay').hidden = false), 2 * SECOND);
  };
  show(0);
}

const startButton = /** @type {HTMLButtonElement} */ ($('start'));

/** Reflect the real session, however it was started. */
async function renderStart() {
  const { session } = await loadState();
  const running = session && !isBreak(session) && Date.now() < session.endAt;
  startButton.disabled = Boolean(running);
  startButton.textContent = running ? 'Your meadow is growing' : 'Start my first session';
  $('start-note').textContent = running
    ? 'Look at the bottom of this page. Now open any website: it comes along.'
    : `${formatMinutes(DEFAULT_MINUTES * MINUTE)}. You can end it at any time.`;
}

startButton.addEventListener(
  'click',
  () => void sendToBackground({ type: MSG.START, minutes: DEFAULT_MINUTES }),
);
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && STORAGE_KEYS.session in changes) void renderStart();
});
$('replay').addEventListener('click', play);
$('shortcut').textContent = shortcutLabel();

void renderStart();
play();
