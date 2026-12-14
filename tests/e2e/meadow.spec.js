/**
 * End-to-end behaviour of the extension in Chromium, using the e2e build
 * (open shadow root) from dist/.
 */
import { expect, test, waitForOverlay } from './fixtures.js';

const overlay = (page, selector) => page.locator(`meadow-timer-overlay ${selector}`);

/** Local calendar day, as the coin ledger keys it. */
function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

test.describe('overlay', () => {
  test('shows only the menu flower when no session is running', async ({ context, server }) => {
    const page = await context.newPage();
    await page.goto(server.url('light.html'));
    await waitForOverlay(page);
    await expect(overlay(page, '.menu-flower')).toBeVisible();
    await expect(overlay(page, '.meadow')).toHaveAttribute('data-state', 'idle');
    // The label under the flower invites starting a session and opens the menu.
    await expect(overlay(page, '.reset-pill')).toHaveText('Start');
    await overlay(page, '.reset-pill').click();
    await expect(overlay(page, '.panel')).toBeVisible();
  });

  test('a session forgotten for over 12 hours is cleared and shows as idle', async ({
    context,
    server,
    meadow,
  }) => {
    await meadow.setSession(25, 25 + 13 * 60);
    const page = await context.newPage();
    await page.goto(server.url('light.html'));
    await waitForOverlay(page);
    await expect(overlay(page, '.meadow')).toHaveAttribute('data-state', 'idle');
    await expect(overlay(page, '.reset-pill')).toHaveText('Start');
    await overlay(page, '.menu-flower').click();
    await expect(overlay(page, '.panel')).toContainText('No session');
  });

  test('grass, flowers and petals never catch clicks', async ({ context, server, meadow }) => {
    await meadow.setSession(25, 30);
    const page = await context.newPage();
    await page.goto(server.url('light.html'));
    await waitForOverlay(page);
    const hit = await page.evaluate(() => document.elementFromPoint(300, 790)?.tagName);
    expect(hit).not.toBe('MEADOW-TIMER-OVERLAY'); // the click reaches the page
  });

  test('stages follow the clock', async ({ context, server, meadow }) => {
    const page = await context.newPage();
    const stages = /** @type {const} */ ([
      [5, 'hidden'],
      [13, 'bud'],
      [24.9, 'open'],
      [27, 'open'],
    ]);
    for (const [elapsed, stage] of stages) {
      await meadow.setSession(25, elapsed, { completed: false });
      await page.goto(server.url('light.html'));
      await waitForOverlay(page);
      await expect(overlay(page, '.flower').first()).toHaveAttribute('data-stage', stage);
    }
    // Two minutes past the end: two petals on the grass.
    await expect(overlay(page, '.petal-fallen')).toHaveCount(2);
  });

  test('hides while something is fullscreen', async ({ context, server }) => {
    const page = await context.newPage();
    await page.goto(server.url('light.html'));
    await waitForOverlay(page);
    await page.evaluate(() => document.querySelector('main')?.requestFullscreen());
    await expect(page.locator('meadow-timer-overlay')).toBeHidden();
    await page.evaluate(() => document.exitFullscreen());
    await expect(page.locator('meadow-timer-overlay')).toBeVisible();
  });
});

test.describe('menu panel', () => {
  test('starts, shows time left, resets and undoes', async ({ context, server, meadow }) => {
    const page = await context.newPage();
    await page.goto(server.url('light.html'));
    await waitForOverlay(page);

    await overlay(page, '.menu-flower').click();
    await expect(overlay(page, '.panel')).toBeVisible();
    await overlay(page, '.pill[data-minutes="25"]').click();
    await expect(overlay(page, '.time-block.right .big-number')).toHaveText(/^2[45]:\d\d$/);
    await expect(overlay(page, '.pill[data-minutes="25"]')).toHaveClass(/active/);

    const { session } = await meadow.get();
    expect(session.endAt - session.startAt).toBe(25 * 60_000);
    const alarms = await meadow.evaluate(() => chrome.alarms.getAll());
    expect(alarms.map((a) => a.name).sort()).toEqual([
      'meadow/bloom',
      'meadow/end',
      'meadow/expire',
      'meadow/halfway',
    ]);

    // Custom minutes, with validation.
    await overlay(page, '.custom-input').fill('500');
    await overlay(page, '.start').click();
    await expect(overlay(page, '.custom-input')).toHaveAttribute('aria-invalid', 'true');
    await overlay(page, '.custom-input').fill('35');
    await overlay(page, '.custom-input').press('Enter');
    await expect
      .poll(async () => (await meadow.get()).session?.endAt - (await meadow.get()).session?.startAt)
      .toBe(35 * 60_000);

    // Reset from the flower's label, then undo.
    await page.keyboard.press('Escape');
    await overlay(page, '.reset-pill').click();
    await expect.poll(async () => (await meadow.get()).session).toBeUndefined();
    await expect(overlay(page, '.reset-pill')).toHaveText('Undo');
    await overlay(page, '.reset-pill').click();
    await expect.poll(async () => Boolean((await meadow.get()).session)).toBe(true);
    await expect(overlay(page, '.reset-pill')).toHaveText('Reset');
  });

  test('opens on hover and closes when the pointer leaves', async ({ context, server }) => {
    const page = await context.newPage();
    await page.goto(server.url('light.html'));
    await waitForOverlay(page);
    await overlay(page, '.menu-flower').hover();
    await expect(overlay(page, '.panel')).toBeVisible();
    await page.mouse.move(100, 100);
    await expect(overlay(page, '.panel')).toBeHidden();
  });

  test('the flower can be dragged and remembers its place', async ({ context, server, meadow }) => {
    const page = await context.newPage();
    await page.goto(server.url('light.html'));
    await waitForOverlay(page);
    const box = await overlay(page, '.menu-flower').boundingBox();
    if (!box) throw new Error('no flower');
    await page.mouse.move(box.x + 29, box.y + 29);
    await page.mouse.down();
    await page.mouse.move(box.x + 29 - 300, box.y + 29 - 200, { steps: 8 });
    await page.mouse.up();
    await expect(overlay(page, '.panel')).toBeHidden(); // a drag is not a click
    await expect
      .poll(async () => (await meadow.get()).menuPosition)
      .toEqual({ right: 318, bottom: 244 });

    await page.reload();
    await waitForOverlay(page);
    const moved = await overlay(page, '.menu-flower').boundingBox();
    expect(Math.round(moved?.x ?? 0)).toBe(Math.round(box.x - 300));

    // Shrinking the window keeps it on screen.
    await page.setViewportSize({ width: 300, height: 260 });
    await page.waitForTimeout(100);
    const clamped = await overlay(page, '.menu-flower').boundingBox();
    expect(clamped?.x).toBeGreaterThanOrEqual(0);
    expect(clamped?.y).toBeGreaterThanOrEqual(0);
  });
});

test.describe('coins', () => {
  test('finishing a session earns exactly one coin', async ({ context, server, meadow }) => {
    const page = await context.newPage();
    await page.goto(server.url('light.html'));
    await waitForOverlay(page);
    // A session that is about to end, with its end alarm due now.
    await meadow.evaluate(async () => {
      const now = Date.now();
      await chrome.storage.local.set({
        session: {
          id: 'ending',
          startAt: now - 60_000,
          endAt: now + 300,
          petalIntervalMs: 60_000,
          completed: false,
        },
      });
      await chrome.alarms.create('meadow/end', { when: now + 300 });
    });
    await expect
      .poll(async () => (await meadow.get()).session?.completed, { timeout: 10_000 })
      .toBe(true);
    const { coins } = await meadow.get();
    expect(Object.values(coins)).toEqual([1]);
    await expect(overlay(page, '.corner-coins .coin')).toHaveCount(1);

    // The end chime is played from an offscreen document.
    const contexts = await meadow.evaluate(() =>
      chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] }),
    );
    expect(contexts).toHaveLength(1);

    // Firing again (e.g. after a restart) must not award a second coin.
    await meadow.evaluate(() => chrome.alarms.create('meadow/end', { when: Date.now() + 100 }));
    await page.waitForTimeout(1000);
    expect(Object.values((await meadow.get()).coins)).toEqual([1]);
  });

  test('coins pile up centred under the flower', async ({ context, server, meadow }) => {
    const page = await context.newPage();
    await page.goto(server.url('light.html'));
    await waitForOverlay(page);
    // Coins pile up under the flower: a row of four, then two on top, centred.
    await meadow.set({ coins: { [todayKey()]: 6 } });
    await expect(overlay(page, '.corner-coins .coin-row')).toHaveCount(2);
    const flower = await overlay(page, '.menu-flower').boundingBox();
    const pile = await overlay(page, '.corner-coins').boundingBox();
    if (!flower || !pile) throw new Error('no flower or pile');
    expect(Math.abs(flower.x + flower.width / 2 - (pile.x + pile.width / 2))).toBeLessThan(1.5);
  });

  test('resetting before the end earns nothing', async ({ context, server, meadow }) => {
    await meadow.setSession(25, 10);
    const page = await context.newPage();
    await page.goto(server.url('light.html'));
    await waitForOverlay(page);
    await overlay(page, '.reset-pill').click();
    await expect.poll(async () => (await meadow.get()).session).toBeUndefined();
    expect((await meadow.get()).coins).toBeUndefined();
  });
});

test.describe('social media sites', () => {
  test('flowers fold shut on a listed site and stay open elsewhere', async ({
    context,
    server,
    meadow,
  }) => {
    await meadow.set({
      settings: { volume: 0.3, muted: false, debug: false, socialSites: ['youtube.localhost'] },
    });
    await meadow.setSession(25, 27);
    const page = await context.newPage();

    await page.goto(server.url('light.html', 'youtube.localhost'));
    await waitForOverlay(page);
    await expect(overlay(page, '.flower').first()).toHaveAttribute('data-stage', 'bud', {
      timeout: 3000,
    });
    // Arriving played the short chime through the offscreen document.
    await expect
      .poll(() =>
        meadow
          .evaluate(() => chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] }))
          .then((c) => c.length),
      )
      .toBe(1);

    await page.goto(server.url('light.html'));
    await waitForOverlay(page);
    await expect(overlay(page, '.flower').first()).toHaveAttribute('data-stage', 'open');
  });
});

test.describe('page colours', () => {
  test('Dark inverts a light page and is remembered per site', async ({
    context,
    server,
    meadow,
  }) => {
    const page = await context.newPage();
    await page.goto(server.url('light.html'));
    await waitForOverlay(page);
    await overlay(page, '.menu-flower').click();
    await page.locator('meadow-timer-overlay .seg').filter({ hasText: 'Dark' }).click();
    await expect(page.locator('#meadow-timer-page-colours')).toHaveCount(1);
    expect((await meadow.get()).darkSites).toEqual({ localhost: true });

    await page.reload();
    await waitForOverlay(page);
    await expect(page.locator('#meadow-timer-page-colours')).toHaveCount(1);

    // A different site keeps its original colours.
    await page.goto(server.url('light.html', 'other.localhost'));
    await waitForOverlay(page);
    await expect(page.locator('#meadow-timer-page-colours')).toHaveCount(0);
  });

  test('pages that are already dark are left alone', async ({ context, server, meadow }) => {
    await meadow.set({ darkSites: { localhost: true } });
    const page = await context.newPage();
    await page.goto(server.url('dark.html'));
    await waitForOverlay(page);
    await expect(page.locator('#meadow-timer-page-colours')).toHaveCount(0);
    await overlay(page, '.menu-flower').click();
    await expect(overlay(page, '.hint')).toBeVisible();
  });
});

test.describe('options page', () => {
  test('edits the social media list', async ({ context, worker }) => {
    const extensionId = new URL(worker.url()).host;
    const page = await context.newPage();
    await page.goto(`chrome-extension://${extensionId}/options/options.html`);
    await expect(page.locator('#site-list li')).toHaveCount(7);

    await page.fill('#site-input', 'https://www.News.ycombinator.com/item?id=1');
    await page.click('button[type=submit]');
    await expect(page.locator('#site-list')).toContainText('news.ycombinator.com');

    await page.fill('#site-input', 'not a site');
    await page.click('button[type=submit]');
    await expect(page.locator('#site-error')).toBeVisible();

    await page.click('button[aria-label="Remove tiktok.com"]');
    await expect(page.locator('#site-list li')).toHaveCount(7);
    await expect(page.locator('#site-list')).not.toContainText('tiktok.com');
  });
});
