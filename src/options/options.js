/**
 * Options page: social media list, sound, per-site page colours, test mode
 * and data controls. Reads and writes chrome.storage.local directly; open tabs
 * pick up changes through storage events.
 */
import { DEFAULT_SOCIAL_SITES, STORAGE_KEYS } from '../shared/constants.js';
import { playChime } from '../shared/chime.js';
import { normalizeSite } from '../shared/sites.js';
import { loadState, saveDarkSite, updateSettings } from '../shared/storage.js';

/** @param {string} id */
const $ = (id) => /** @type {HTMLElement} */ (document.getElementById(id));

const siteList = $('site-list');
const siteForm = /** @type {HTMLFormElement} */ ($('site-form'));
const siteInput = /** @type {HTMLInputElement} */ ($('site-input'));
const siteError = $('site-error');
const volume = /** @type {HTMLInputElement} */ ($('volume'));
const volumeValue = $('volume-value');
const muted = /** @type {HTMLInputElement} */ ($('muted'));
const debug = /** @type {HTMLInputElement} */ ($('debug'));
const darkList = $('dark-list');
const darkEmpty = $('dark-empty');

/** @type {AudioContext | null} */
let audio = null;

async function render() {
  const { settings, darkSites } = await loadState();

  siteList.replaceChildren(
    ...settings.socialSites.map((site) => chip(site, `Remove ${site}`, () => removeSite(site))),
  );
  volume.value = String(Math.round(settings.volume * 100));
  volumeValue.textContent = `${volume.value}%`;
  muted.checked = settings.muted;
  debug.checked = settings.debug;

  const dark = Object.keys(darkSites).sort();
  darkList.replaceChildren(
    ...dark.map((site) =>
      chip(site, `Show ${site} in original colours`, () => saveDarkSite(site, false)),
    ),
  );
  darkEmpty.hidden = dark.length > 0;
}

/**
 * @param {string} label
 * @param {string} removeLabel
 * @param {() => Promise<unknown>} onRemove
 */
function chip(label, removeLabel, onRemove) {
  const li = document.createElement('li');
  const text = document.createElement('span');
  text.textContent = label;
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = '×';
  button.setAttribute('aria-label', removeLabel);
  button.addEventListener('click', () => void onRemove());
  li.append(text, button);
  return li;
}

/** @param {string} site */
async function removeSite(site) {
  const { settings } = await loadState();
  await updateSettings({ socialSites: settings.socialSites.filter((s) => s !== site) });
}

siteForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const site = normalizeSite(siteInput.value);
  if (!site) {
    showSiteError('That doesn’t look like a website address. Try something like example.com.');
    return;
  }
  const { settings } = await loadState();
  if (settings.socialSites.includes(site)) {
    showSiteError(`${site} is already on the list.`);
    return;
  }
  await updateSettings({ socialSites: [...settings.socialSites, site] });
  siteInput.value = '';
  showSiteError(null);
});

siteInput.addEventListener('input', () => showSiteError(null));

/** @param {string | null} message */
function showSiteError(message) {
  siteError.hidden = !message;
  siteError.textContent = message ?? '';
  if (message) siteInput.setAttribute('aria-invalid', 'true');
  else siteInput.removeAttribute('aria-invalid');
}

$('site-defaults').addEventListener(
  'click',
  () => void updateSettings({ socialSites: [...DEFAULT_SOCIAL_SITES] }),
);

volume.addEventListener('input', () => {
  volumeValue.textContent = `${volume.value}%`;
});
volume.addEventListener(
  'change',
  () => void updateSettings({ volume: Number(volume.value) / 100 }),
);
muted.addEventListener('change', () => void updateSettings({ muted: muted.checked }));
debug.addEventListener('change', () => void updateSettings({ debug: debug.checked }));

/** @param {import('../shared/constants.js').ChimeKind} kind */
async function testChime(kind) {
  // Played right here (the click is a user gesture), at the slider's volume.
  audio ??= new AudioContext();
  await playChime(audio, kind, muted.checked ? 0 : Number(volume.value) / 100);
}
$('test-end').addEventListener('click', () => void testChime('end'));
$('test-site').addEventListener('click', () => void testChime('site'));

$('clear').addEventListener('click', async () => {
  if (!confirm('Clear your session, coins, settings and site list? This cannot be undone.')) return;
  await chrome.alarms.clearAll();
  await chrome.storage.local.clear();
  $('clear-done').hidden = false;
  await render();
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && (STORAGE_KEYS.settings in changes || STORAGE_KEYS.darkSites in changes))
    void render();
});

void render();
