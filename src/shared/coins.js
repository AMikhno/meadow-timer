/**
 * Pure coin bookkeeping. Coins are stored as a map of local calendar day
 * ("YYYY-MM-DD") to count, so "today" naturally resets at local midnight and
 * the week is derived from the Monday of the current week.
 */
import { COIN_HISTORY_DAYS } from './constants.js';

/** @typedef {Record<string, number>} CoinLedger */

/**
 * Local calendar day key.
 * @param {Date} date
 */
export function dayKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Local midnight of the Monday that starts the week containing `date`.
 * @param {Date} date
 */
export function mondayOf(date) {
  const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const daysSinceMonday = (monday.getDay() + 6) % 7; // getDay(): Sunday = 0
  monday.setDate(monday.getDate() - daysSinceMonday);
  return monday;
}

/**
 * Return a new ledger with one coin added on `date`, dropping old history.
 * @param {CoinLedger} ledger
 * @param {Date} date
 * @returns {CoinLedger}
 */
export function addCoin(ledger, date) {
  const key = dayKey(date);
  const cutoff = new Date(date.getFullYear(), date.getMonth(), date.getDate() - COIN_HISTORY_DAYS);
  const cutoffKey = dayKey(cutoff);
  /** @type {CoinLedger} */
  const next = {};
  for (const [day, count] of Object.entries(sanitizeLedger(ledger))) {
    if (day > cutoffKey) next[day] = count; // ISO-like keys sort chronologically
  }
  next[key] = (next[key] ?? 0) + 1;
  return next;
}

/**
 * @param {CoinLedger} ledger
 * @param {Date} date
 */
export function coinsOn(ledger, date) {
  return sanitizeLedger(ledger)[dayKey(date)] ?? 0;
}

/**
 * Monday-to-Sunday summary for the week containing `now`.
 * @param {CoinLedger} ledger
 * @param {Date} now
 */
export function weekSummary(ledger, now) {
  const clean = sanitizeLedger(ledger);
  const monday = mondayOf(now);
  const todayKey = dayKey(now);
  const days = [];
  let total = 0;
  for (let i = 0; i < 7; i++) {
    const date = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
    const key = dayKey(date);
    const count = clean[key] ?? 0;
    total += count;
    days.push({ key, count, isToday: key === todayKey, isFuture: key > todayKey });
  }
  return { days, total };
}

/**
 * Keep only well-formed entries; storage is user-controlled data.
 * @param {unknown} ledger
 * @returns {CoinLedger}
 */
export function sanitizeLedger(ledger) {
  /** @type {CoinLedger} */
  const out = {};
  if (!ledger || typeof ledger !== 'object') return out;
  for (const [day, count] of Object.entries(ledger)) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isInteger(count) && count > 0 && count < 10_000) {
      out[day] = count;
    }
  }
  return out;
}
