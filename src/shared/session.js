/**
 * Pure session model. A session is stored only as timestamps, never as a
 * ticking counter, so every tab derives the same picture from the clock and it
 * stays correct across sleep, restarts and multiple windows.
 */
import {
  BREAK_OVERRUN_LIMIT_MS,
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
 * @property {boolean} completed     True once the end has been handled (coin awarded, chime played).
 * @property {'break'} [kind]        Set for the rest after a session; it earns no coin.
 * @property {string} [meadowId]     Keep the flower arrangement of this session (used by breaks).
 * @property {boolean} [dismissed]   The "time's up" note was closed.
 */

/**
 * 'resting' and 'rested' are the break and its end.
 * @typedef {'idle' | 'growing' | 'budding' | 'blooming' | 'complete' | 'resting' | 'rested'} Phase
 */

/**
 * @typedef {object} SessionView
 * @property {Phase} phase
 * @property {number} progress       0..1 through the session (1 after the end and in breaks).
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
 * The rest after a session: the same meadow, with its flowers closed until
 * the break is nearly over.
 * @param {Session} session  The finished session.
 * @param {number} now
 * @param {number} durationMs
 * @param {() => string} [makeId]
 * @returns {Session}
 */
export function createBreak(session, now, durationMs, makeId) {
  return {
    ...createSession(now, durationMs, session.petalIntervalMs, makeId),
    kind: 'break',
    meadowId: session.id,
  };
}

/** @param {Session | null} session */
export const isBreak = (session) => session?.kind === 'break';

/** How long a session may run past its end. @param {Session} session */
const overrunLimit = (session) => (isBreak(session) ? BREAK_OVERRUN_LIMIT_MS : OVERRUN_LIMIT_MS);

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
    expireAt: session.endAt + overrunLimit(session),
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
  return session !== null && now >= session.endAt + overrunLimit(session);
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
  // A break keeps the full-grown meadow of the session before it.
  const progress = isBreak(session) ? 1 : clamp01((now - session.startAt) / duration);
  const bloomProgress = clamp01((now - bloomAt) / (endAt - bloomAt));
  const overrunMs = Math.max(0, now - endAt);
  const petalCount = isBreak(session)
    ? 0
    : Math.min(MAX_PETALS, Math.floor(overrunMs / session.petalIntervalMs));

  /** @type {Phase} */
  let phase = 'growing';
  if (isBreak(session)) phase = now >= endAt ? 'rested' : 'resting';
  else if (now >= endAt) phase = 'complete';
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
    typeof s.completed === 'boolean' &&
    (s.kind === undefined || s.kind === 'break') &&
    (s.meadowId === undefined || (typeof s.meadowId === 'string' && s.meadowId.length <= 64)) &&
    (s.dismissed === undefined || typeof s.dismissed === 'boolean')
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
