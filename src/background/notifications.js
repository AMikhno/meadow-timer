/**
 * The optional desktop notification at the end of a session or break, for
 * when another app is in front. The `notifications` permission is only asked
 * for when the user turns the setting on, so `chrome.notifications` may not
 * exist; every function here is a quiet no-op then.
 */

/** One id, so a new notification replaces the old one. */
const ID = 'meadow/end';

let watching = false;

/** Clicking the notification brings Chrome to the front, where the note is waiting. */
export function watchNotificationClicks() {
  if (!watching && chrome.notifications) {
    watching = true;
    chrome.notifications.onClicked.addListener(() => void showBrowser());
  }
}
// The API appears once the permission is granted, without a restart.
chrome.permissions.onAdded.addListener(watchNotificationClicks);

/** @param {{ title: string, message: string }} content */
export async function notify({ title, message }) {
  if (!chrome.notifications) return;
  try {
    await chrome.notifications.create(ID, {
      type: 'basic',
      iconUrl: chrome.runtime.getURL('icons/icon-128.png'),
      title,
      message,
      silent: true, // Meadow plays its own chime
    });
  } catch (error) {
    console.warn('[Meadow] notification failed', error);
  }
}

export async function clearNotification() {
  await chrome.notifications?.clear(ID);
}

async function showBrowser() {
  await clearNotification();
  const window = await chrome.windows.getLastFocused();
  if (window.id !== undefined) await chrome.windows.update(window.id, { focused: true });
}
