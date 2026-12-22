/**
 * Chrome Web Store screenshots (1280×800), each with a caption. Skipped unless
 * SCREENSHOTS_DIR is set:
 *
 *   SCREENSHOTS_DIR=store/screenshots npm run test:e2e -- screenshots
 *
 * The websites underneath are neutral stand-ins (tests/e2e/pages), so Meadow's
 * purple and green read as the extension, not as part of the page.
 */
import { test, waitForOverlay } from './fixtures.js';
import { framedScreenshot, SITE_VIEWPORT } from './frame.js';
import { coinsThisWeek } from './week.js';

const DIR = process.env.SCREENSHOTS_DIR;
const NEWS = 'cityledger.example/riverside-path';
const DOCS = 'docs.northwind.example/configuration';

const SHOTS = [
  {
    file: '1-start',
    page: 'light.html',
    address: NEWS,
    session: [25, 1],
    step: 'Start',
    title: 'Start a session, keep working',
    text: 'Short, pale grass appears along the bottom of every page. No countdown to watch.',
  },
  {
    file: '2-halfway',
    page: 'light.html',
    address: NEWS,
    session: [25, 13.5],
    step: 'Halfway',
    title: 'See time pass from the corner of your eye',
    text: 'The grass grows taller and greener, and violet bulbs appear at the halfway mark.',
  },
  {
    file: '3-last-five-minutes',
    page: 'light.html',
    address: NEWS,
    session: [25, 22.6],
    step: 'Last five minutes',
    title: 'Flowers open: time to finish your thought',
    text: 'The bulbs slowly open into lilies. Everything changes gently; nothing flashes.',
  },
  {
    file: '4-after-the-end',
    page: 'dark.html',
    address: DOCS,
    session: [25, 34],
    step: 'Time’s up',
    title: 'A soft chime, a coin, and a gentle nudge to rest',
    text: 'Take a five-minute break, go again, or keep working. Nothing turns red.',
  },
];

test('store screenshots', async ({ context, server, meadow }) => {
  test.skip(!DIR, 'set SCREENSHOTS_DIR to record screenshots');
  const page = await context.newPage();
  await page.setViewportSize(SITE_VIEWPORT);
  await meadow.set({ coins: coinsThisWeek([3, 2, 3, 3, 0, 0, 0]) });

  for (const shot of SHOTS) {
    const [duration, elapsed] = shot.session;
    await meadow.setSession(duration, elapsed);
    await page.goto(server.url(shot.page));
    await waitForOverlay(page);
    await page.waitForTimeout(1600); // let the end note fade in
    const capture = await page.screenshot();
    await framedScreenshot(context, { ...shot, capture, path: `${DIR}/${shot.file}.png` });
  }

  // The panel: the only place numbers appear.
  await meadow.setSession(45, 26.6, { completed: false });
  await page.goto(server.url('light.html'));
  await waitForOverlay(page);
  await page.locator('meadow-timer-overlay .menu-flower').click();
  await page.waitForTimeout(300);
  await framedScreenshot(context, {
    capture: await page.screenshot(),
    path: `${DIR}/5-menu.png`,
    address: NEWS,
    step: 'The lily menu',
    title: 'Numbers only when you ask for them',
    text: 'Hover the lily for the time, the time left, and the coins you earned this week.',
  });

  // Dark page colours (kept for reference; not used in the store listing).
  await page.keyboard.press('Escape');
  await meadow.set({ settings: { darkPages: true } });
  await page.reload();
  await waitForOverlay(page);
  await framedScreenshot(context, {
    capture: await page.screenshot(),
    path: `${DIR}/6-dark-page-colours.png`,
    address: NEWS,
    step: 'Page colours',
    title: 'Dark page colours, if you like',
    text: 'Turn bright websites dark with one switch in the settings. Meadow keeps its own colours.',
  });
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
