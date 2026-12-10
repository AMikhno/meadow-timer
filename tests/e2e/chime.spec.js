/**
 * Renders the chime offline and checks what we promise in the brief:
 * fundamental around 900–1300 Hz, soft attack, ~2 s (end) and ~0.5 s (site)
 * decay, quiet by default.
 */
import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';

test('chime pitch, attack and decay', async ({ page }) => {
  const source = (
    await readFile(new URL('../../src/shared/chime.js', import.meta.url), 'utf8')
  ).replace(/export /g, '');
  await page.setContent('<!doctype html><title>chime</title>');
  await page.addScriptTag({ content: `${source}\nwindow.scheduleChime = scheduleChime;` });

  const analyse = (kind) =>
    page.evaluate(async (kind) => {
      const rate = 44100;
      const ctx = new OfflineAudioContext(1, rate * 3, rate);
      /** @type {any} */ (window).scheduleChime(ctx, kind, 0.35, 0);
      const data = (await ctx.startRendering()).getChannelData(0);
      const peak = data.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
      const rms = (from, to) => {
        let sum = 0;
        for (let i = Math.floor(from * rate); i < Math.floor(to * rate); i++) sum += data[i] ** 2;
        return Math.sqrt(sum / ((to - from) * rate));
      };
      // Zero crossings over the first 0.2 s estimate the dominant frequency.
      let crossings = 0;
      for (let i = 1; i < rate * 0.2; i++) if (data[i - 1] < 0 !== data[i] < 0) crossings++;
      const peakIndex = data.findIndex((v) => Math.abs(v) >= peak * 0.9);
      return {
        peak,
        attackMs: (peakIndex / rate) * 1000,
        freq: crossings / 2 / 0.2,
        early: rms(0.02, 0.1),
        at05: rms(0.45, 0.55),
        at2: rms(1.9, 2.1),
      };
    }, kind);

  const end = await analyse('end');
  expect(end.freq).toBeGreaterThan(900);
  expect(end.freq).toBeLessThan(1300);
  expect(end.attackMs).toBeGreaterThan(5); // no click
  expect(end.peak).toBeLessThan(0.25); // quiet by default
  expect(end.at2).toBeLessThan(end.early / 50); // ~2 s ring

  const site = await analyse('site');
  expect(site.freq).toBeGreaterThan(900);
  expect(site.freq).toBeLessThan(1300);
  expect(site.at05).toBeLessThan(site.early / 50); // ~0.5 s
});
