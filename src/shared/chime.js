/**
 * Chime synthesis with the Web Audio API. No audio files are shipped.
 *
 * The sound models a soft mallet on a small glass/metal bar: a fundamental
 * near C6 with a few quiet inharmonic partials (the ratios of a free bar),
 * a gentle ~10 ms attack and an exponential decay. Upper partials die away
 * faster than the fundamental, which is what makes a struck bar sound round
 * rather than glassy.
 */

/** Free-free bar partial ratios with relative amplitudes and decay factors. */
const PARTIALS = Object.freeze([
  { ratio: 1, gain: 1, decay: 1 },
  { ratio: 2.76, gain: 0.16, decay: 0.45 },
  { ratio: 5.4, gain: 0.05, decay: 0.25 },
  { ratio: 8.93, gain: 0.015, decay: 0.15 },
]);

/** @type {Record<import('./constants.js').ChimeKind, { strikes: { freq: number, at: number, gain: number }[], decay: number }>} */
const PRESETS = Object.freeze({
  // End of session: two soft strikes, C6 then E6, about 2 s of ring.
  end: {
    strikes: [
      { freq: 1046.5, at: 0, gain: 1 },
      { freq: 1318.5, at: 0.24, gain: 0.7 },
    ],
    decay: 2.0,
  },
  // End of a break: the same two notes the other way round.
  break: {
    strikes: [
      { freq: 1318.5, at: 0, gain: 0.8 },
      { freq: 1046.5, at: 0.24, gain: 0.9 },
    ],
    decay: 2.0,
  },
  // Arriving on a listed site: one short, quieter strike.
  site: { strikes: [{ freq: 1174.7, at: 0, gain: 0.8 }], decay: 0.5 },
});

/** Overall loudness ceiling; the user's volume slider scales within this. */
const MASTER_LEVEL = 0.22;
const ATTACK_S = 0.012;

/**
 * Schedule a chime on any audio context (including an OfflineAudioContext,
 * which the tests use to check pitch and length). Returns the end time.
 * @param {BaseAudioContext} ctx
 * @param {import('./constants.js').ChimeKind} kind
 * @param {number} volume 0..1
 * @param {number} [when] Context time to start at.
 */
export function scheduleChime(ctx, kind, volume, when = ctx.currentTime + 0.02) {
  const preset = PRESETS[kind];
  const level = MASTER_LEVEL * Math.min(1, Math.max(0, volume)) ** 1.5; // perceptual curve
  if (level <= 0) return when;

  // A gentle low-pass keeps the attack soft (felt mallet, not a hard tap).
  const tone = ctx.createBiquadFilter();
  tone.type = 'lowpass';
  tone.frequency.value = 6000;
  tone.Q.value = 0.3;
  tone.connect(ctx.destination);

  let end = when;
  for (const strike of preset.strikes) {
    for (const p of PARTIALS) {
      const start = when + strike.at;
      const decay = preset.decay * p.decay;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = strike.freq * p.ratio;
      const env = ctx.createGain();
      env.gain.setValueAtTime(0, start);
      env.gain.linearRampToValueAtTime(level * strike.gain * p.gain, start + ATTACK_S);
      // setTargetAtTime gives a natural exponential ring; time constant = decay / 5,
      // so the partial is ~40 dB down after `decay` seconds.
      env.gain.setTargetAtTime(0, start + ATTACK_S, decay / 5);
      osc.connect(env).connect(tone);
      osc.start(start);
      osc.stop(start + decay + 0.1);
      end = Math.max(end, start + decay + 0.1);
    }
  }
  return end;
}

/**
 * Play a chime on a live AudioContext. Resolves when the sound has finished.
 * @param {AudioContext} ctx
 * @param {import('./constants.js').ChimeKind} kind
 * @param {number} volume 0..1
 */
export async function playChime(ctx, kind, volume) {
  if (ctx.state === 'suspended') await ctx.resume();
  const end = scheduleChime(ctx, kind, volume);
  await new Promise((resolve) =>
    setTimeout(resolve, Math.max(0, end - ctx.currentTime) * 1000 + 50),
  );
}
