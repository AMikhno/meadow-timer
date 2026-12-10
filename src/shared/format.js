/**
 * Formatting helpers for the panel, the only place numbers are shown.
 */

/**
 * Wall-clock time in the user's locale, e.g. "12:51" or "12:51 PM".
 * @param {Date} date
 */
export function formatClock(date) {
  return date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

/**
 * Duration as "m:ss" or "h:mm:ss". Rounds up so "0:00" only shows at the end.
 * @param {number} ms
 */
export function formatDuration(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}
