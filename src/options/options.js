/**
 * Options page: social media list, sound, sites where Meadow is hidden,
 * dark page colours (with exceptions), test mode and data controls. Reads and writes chrome.storage.local directly; open tabs
 * pick up changes through storage events.
 */
import { DEFAULT_SOCIAL_SITES, STORAGE_KEYS } from '../shared/constants.js';
import { playChime } from '../shared/chime.js';
import { shortcutLabel } from '../shared/format.js';
import { normalizeSite } from '../shared/sites.js';
import {
  loadState,
  saveHiddenSite,
  saveOriginalColourSite,
  updateSettings,
} from '../shared/storage.js';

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
const notify = /** @type {HTMLInputElement} */ ($('notify'));
const notifyError = $('notify-error');
const darkPages = /** @type {HTMLInputElement} */ ($('dark-pages'));
const hideEverywhere = /** @type {HTMLInputElement} */ ($('hide-everywhere'));
const originalSection = $('original-section');
const originalList = $('original-list');
const hiddenList = $('hidden-list');
const hiddenEmpty = $('hidden-empty');

/** @type {{ permissions: chrome.runtime.ManifestPermission[] }} */
const NOTIFICATIONS = { permissions: ['notifications'] };

/** @type {AudioContext | null} */
let audio = null;

async function render() {
  const { settings, originalColourSites, hiddenSites } = await loadState();

  siteList.replaceChildren(
    ...settings.socialSites.map((site) => chip(site, `Remove ${site}`, () => removeSite(site))),
  );
  volume.value = String(Math.round(settings.volume * 100));
  volumeValue.textContent = `${volume.value}%`;
  muted.checked = settings.muted;
  debug.checked = settings.debug;
  // The permission can also be taken away in Chrome's own settings.
  notify.checked = settings.notify && (await chrome.permissions.contains(NOTIFICATIONS));

  darkPages.checked = settings.darkPages;
  hideEverywhere.checked = settings.hideEverywhere;
  originalSection.hidden = !settings.darkPages;
  originalList.replaceChildren(
    ...Object.keys(originalColourSites)
      .sort()
      .map((site) =>
        chip(site, `Show ${site} in dark colours too`, () => saveOriginalColourSite(site, false)),
      ),
  );

  const hidden = Object.keys(hiddenSites).sort();
  hiddenList.replaceChildren(
    ...hidden.map((site) =>
      chip(site, `Show Meadow on ${site} again`, () => saveHiddenSite(site, false)),
    ),
  );
  hiddenEmpty.hidden = hidden.length > 0;
}

/**
 * Wire an "add a site" form for one of the per-site lists.
 * @param {string} prefix  Element id prefix: `${prefix}-form`, `-input`, `-error`.
 * @param {(site: string) => Promise<unknown>} add
 * @param {(state: import('../shared/storage.js').StoredState) => Record<string, boolean>} current
 */
function siteFlagForm(prefix, add, current) {
  const form = /** @type {HTMLFormElement} */ ($(`${prefix}-form`));
  const input = /** @type {HTMLInputElement} */ ($(`${prefix}-input`));
  const error = $(`${prefix}-error`);
  const show = (/** @type {string | null} */ message) => {
    error.hidden = !message;
    error.textContent = message ?? '';
    if (message) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
  };
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const site = normalizeSite(input.value);
    if (!site) {
      show('That doesn’t look like a website address. Try something like example.com.');
      return;
    }
    if (current(await loadState())[site]) {
      show(`${site} is already on the list.`);
      return;
    }
    await add(site);
    input.value = '';
    show(null);
  });
  input.addEventListener('input', () => show(null));
}

siteFlagForm(
  'hidden',
  (site) => saveHiddenSite(site, true),
  (s) => s.hiddenSites,
);
siteFlagForm(
  'original',
  (site) => saveOriginalColourSite(site, true),
  (s) => s.originalColourSites,
);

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
notify.addEventListener('change', async () => {
  // Asked for only here, when wanted. Must be the first thing after the click.
  const on = notify.checked && (await chrome.permissions.request(NOTIFICATIONS).catch(() => false));
  notifyError.hidden = !notify.checked || on;
  notifyError.textContent = 'Chrome didn’t allow notifications, so this stays off.';
  notify.checked = on;
  await updateSettings({ notify: on });
});
debug.addEventListener('change', () => void updateSettings({ debug: debug.checked }));
darkPages.addEventListener('change', () => void updateSettings({ darkPages: darkPages.checked }));
hideEverywhere.addEventListener(
  'change',
  () => void updateSettings({ hideEverywhere: hideEverywhere.checked }),
);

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

$('shortcut').textContent = shortcutLabel();

chrome.storage.onChanged.addListener((changes, area) => {
  if (
    area === 'local' &&
    [STORAGE_KEYS.settings, STORAGE_KEYS.originalColourSites, STORAGE_KEYS.hiddenSites].some(
      (key) => key in changes,
    )
  )
    void render();
});

void render();
