/**
 * Store screenshots (1280×800) of each stage. Skipped unless SCREENSHOTS_DIR is
 * set, e.g.: SCREENSHOTS_DIR=store/screenshots npm run test:e2e -- screenshots
 */
import { test, waitForOverlay } from './fixtures.js';
import { coinsThisWeek } from './week.js';

const DIR = process.env.SCREENSHOTS_DIR;

test('store screenshots', async ({ context, server, meadow }) => {
  test.skip(!DIR, 'set SCREENSHOTS_DIR to record screenshots');
  const page = await context.newPage();
  await meadow.set({ coins: coinsThisWeek([3, 2, 3, 3, 0, 0, 0]) });

  const shots = /** @type {const} */ ([
    ['1-start', 'light.html', 25, 1],
    ['2-halfway', 'light.html', 25, 13.5],
    ['3-last-five-minutes', 'light.html', 25, 22.6],
    ['4-after-the-end', 'dark.html', 25, 34],
  ]);
  for (const [name, file, duration, elapsed] of shots) {
    await meadow.setSession(duration, elapsed);
    await page.goto(server.url(file));
    await waitForOverlay(page);
    await page.screenshot({ path: `${DIR}/${name}.png` });
  }

  await meadow.setSession(45, 26.6, { completed: false });
  await page.goto(server.url('light.html'));
  await waitForOverlay(page);
  await page.locator('meadow-timer-overlay .menu-flower').click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${DIR}/5-menu.png` });

  await meadow.set({ darkSites: { localhost: true } });
  await page.reload();
  await waitForOverlay(page);
  await page.screenshot({ path: `${DIR}/6-dark-page-colours.png` });
});

test('social site fold (visual check)', async ({ context, server, meadow }) => {
  test.skip(!DIR, 'set SCREENSHOTS_DIR to record screenshots');
  await meadow.set({
    settings: { volume: 0.3, muted: false, debug: false, socialSites: ['youtube.localhost'] },
  });
  await meadow.setSession(25, 27);
  const page = await context.newPage();
  await page.goto(server.url('light.html', 'youtube.localhost'));
  await waitForOverlay(page);
  await page.waitForTimeout(16_000); // fold delay + fold transition
  await page.screenshot({ path: `${DIR}/check-social-folded.png` });
});
