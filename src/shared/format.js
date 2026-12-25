/**
 * Formatting helpers for the panel, the only place numbers are shown.
 */

const DAY_S = 24 * 3600;

/**
 * Wall-clock time in the user's locale, e.g. "12:51" or "12:51 PM".
 * @param {Date} date
 */
export function formatClock(date) {
  return date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

/**
 * Duration as "m:ss", "h:mm:ss", or "2d 19h" from a day on (seconds stop
 * mattering by then). Rounds up so "0:00" only shows at the end.
 * @param {number} ms
 */
export function formatDuration(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  if (total >= DAY_S) {
    const d = Math.floor(total / DAY_S);
    const h = Math.floor((total % DAY_S) / 3600);
    return `${d}d ${h}h`;
  }
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

/**
 * A session's length in words: "25 minutes", "1 minute".
 * @param {number} ms
 */
export function formatMinutes(ms) {
  const minutes = Math.max(1, Math.round(ms / 60_000));
  return `${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`;
}

/** The shortcut that hides or shows Meadow, as written on this keyboard. */
export function shortcutLabel() {
  return /Mac/.test(navigator.platform) ? 'Option+Shift+M' : 'Alt+Shift+M';
}
