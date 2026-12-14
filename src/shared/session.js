/**
 * Pure session model. A session is stored only as timestamps, never as a
 * ticking counter, so every tab derives the same picture from the clock and it
 * stays correct across sleep, restarts and multiple windows.
 */
import {
  BLOOM_WINDOW_MS,
  MAX_PETALS,
  MAX_SESSION_MINUTES,
  MINUTE,
  OVERRUN_LIMIT_MS,
} from './constants.js';

/**
 * @typedef {object} Session
 * @property {string} id             Random id; seeds the petal layout so all tabs match.
 * @property {number} startAt        Epoch ms.
 * @property {number} endAt          Epoch ms.
 * @property {number} petalIntervalMs One petal falls per interval after the end.
 * @property {boolean} completed     True once the coin for this session has been awarded.
 */

/** @typedef {'idle' | 'growing' | 'budding' | 'blooming' | 'complete'} Phase */

/**
 * @typedef {object} SessionView
 * @property {Phase} phase
 * @property {number} progress       0..1 through the session (1 after the end).
 * @property {number} bloomProgress  0..1 through the bloom window (1 after the end).
 * @property {number} remainingMs    Time left; 0 after the end.
 * @property {number} overrunMs      Time past the end; 0 before.
 * @property {number} petalCount     Petals on the grass.
 */

/**
 * @param {number} now
 * @param {number} durationMs
 * @param {number} petalIntervalMs
 * @param {() => string} [makeId]
 * @returns {Session}
 */
export function createSession(
  now,
  durationMs,
  petalIntervalMs,
  makeId = () => crypto.randomUUID(),
) {
  return {
    id: makeId(),
    startAt: now,
    endAt: now + durationMs,
    petalIntervalMs,
    completed: false,
  };
}

/**
 * Key moments of a session. The bloom window is five minutes, or a third of
 * the session if that is shorter, so short sessions still show every stage.
 * @param {Session} session
 */
export function timeline(session) {
  const duration = session.endAt - session.startAt;
  const bloomWindow = Math.min(BLOOM_WINDOW_MS, duration / 3);
  return {
    halfwayAt: session.startAt + duration / 2,
    bloomAt: session.endAt - bloomWindow,
    endAt: session.endAt,
    expireAt: session.endAt + OVERRUN_LIMIT_MS,
  };
}

/**
 * A session left running long past its end counts as over: tabs draw nothing
 * and the background clears it. Derived from the clock, so it holds even if
 * the clearing alarm was missed while the computer slept.
 * @param {Session | null} session
 * @param {number} now
 */
export function isExpired(session, now) {
  return Boolean(session) && now >= /** @type {Session} */ (session).endAt + OVERRUN_LIMIT_MS;
}

/**
 * Derive everything the UI needs from a session and the current time.
 * @param {Session | null} session
 * @param {number} now
 * @returns {SessionView}
 */
export function sessionView(session, now) {
  if (!session || isExpired(session, now)) {
    return {
      phase: 'idle',
      progress: 0,
      bloomProgress: 0,
      remainingMs: 0,
      overrunMs: 0,
      petalCount: 0,
    };
  }
  const { halfwayAt, bloomAt, endAt } = timeline(session);
  const duration = endAt - session.startAt;
  const progress = clamp01((now - session.startAt) / duration);
  const bloomProgress = clamp01((now - bloomAt) / (endAt - bloomAt));
  const overrunMs = Math.max(0, now - endAt);
  const petalCount = Math.min(MAX_PETALS, Math.floor(overrunMs / session.petalIntervalMs));

  /** @type {Phase} */
  let phase = 'growing';
  if (now >= endAt) phase = 'complete';
  else if (now >= bloomAt) phase = 'blooming';
  else if (now >= halfwayAt) phase = 'budding';

  return {
    phase,
    progress,
    bloomProgress,
    remainingMs: Math.max(0, endAt - now),
    overrunMs,
    petalCount,
  };
}

/**
 * Runtime validation for data read from storage or received in a message.
 * @param {unknown} value
 * @returns {value is Session}
 */
export function isValidSession(value) {
  if (!value || typeof value !== 'object') return false;
  const s = /** @type {Record<string, unknown>} */ (value);
  return (
    typeof s.id === 'string' &&
    s.id.length > 0 &&
    s.id.length <= 64 &&
    isFiniteNumber(s.startAt) &&
    isFiniteNumber(s.endAt) &&
    isFiniteNumber(s.petalIntervalMs) &&
    s.petalIntervalMs >= 1000 &&
    s.endAt > s.startAt &&
    s.endAt - s.startAt <= MAX_SESSION_MINUTES * MINUTE &&
    typeof s.completed === 'boolean'
  );
}

/** @param {unknown} n @returns {n is number} */
function isFiniteNumber(n) {
  return typeof n === 'number' && Number.isFinite(n);
}

/** @param {number} n */
function clamp01(n) {
  return Math.min(1, Math.max(0, n));
}
