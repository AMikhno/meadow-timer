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
    await expect(overlay(page, '.note')).toHaveCount(0);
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
    await expect(overlay(page, '.reset-pill')).toHaveText('Start 25');
    await expect(overlay(page, '.note')).toHaveCount(0);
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

  test('adds nothing directly under <html>, where React apps would rebuild the page', async ({
    context,
    server,
  }) => {
    const page = await context.newPage();
    await page.goto(server.url('light.html'));
    await waitForOverlay(page);
    const tags = await page.evaluate(() => ({
      html: [...document.documentElement.children].map((node) => node.tagName),
      lastInBody: document.body.lastElementChild?.tagName,
    }));
    expect(tags).toEqual({ html: ['HEAD', 'BODY'], lastInBody: 'MEADOW-TIMER-OVERLAY' });
  });

  test('does not fight a page that keeps removing it', async ({ context, server }) => {
    const page = await context.newPage();
    await page.goto(server.url('light.html'));
    await waitForOverlay(page);
    const comebacks = await page.evaluate(async () => {
      let count = 0;
      const remove = () => {
        const host = document.querySelector('meadow-timer-overlay');
        if (host) {
          count++;
          host.remove();
        }
      };
      new MutationObserver(remove).observe(document.body, { childList: true });
      remove();
      await new Promise((resolve) => setTimeout(resolve, 2000));
      return count;
    });
    expect(comebacks).toBeLessThanOrEqual(5);
  });

  const rewrites = {
    'empties <html>': () =>
      document.documentElement.replaceChildren(
        document.createElement('head'),
        document.createElement('body'),
      ),
    'replaces <html>': () => {
      const html = document.createElement('html');
      html.append(document.createElement('head'), document.createElement('body'));
      document.replaceChild(html, document.documentElement);
    },
  };
  for (const [name, rewrite] of Object.entries(rewrites)) {
    test(`comes back when a web app ${name}`, async ({ context, server, meadow }) => {
      await meadow.setSession(25, 14);
      const page = await context.newPage();
      await page.goto(server.url('light.html'));
      await waitForOverlay(page);
      // Twice: the replacement page is watched too.
      for (let i = 0; i < 2; i++) {
        await page.evaluate(rewrite);
        await expect(overlay(page, '.menu-flower')).toBeVisible();
      }
      await expect(overlay(page, '.flower').first()).toHaveAttribute('data-stage', 'bud');
      await overlay(page, '.menu-flower').click();
      await expect(overlay(page, '.panel')).toBeVisible();
      await page.mouse.click(100, 100); // clicks on the page still close it
      await expect(overlay(page, '.panel')).toBeHidden();
    });
  }

  test('hides while something is fullscreen', async ({ context, server }) => {
    const page = await context.newPage();
    await page.goto(server.url('light.html'));
    await waitForOverlay(page);
    await page.bringToFront(); // the welcome page may have opened on top
    await page.evaluate(() => document.querySelector('main')?.requestFullscreen());
    await expect(page.locator('meadow-timer-overlay')).toBeHidden();
    await page.evaluate(() => document.exitFullscreen());
    await expect(page.locator('meadow-timer-overlay')).toBeVisible();
  });
});

test.describe('menu panel', () => {
  test('starts, shows time left, ends and undoes', async ({ context, server, meadow }) => {
    const page = await context.newPage();
    await page.goto(server.url('light.html'));
    await waitForOverlay(page);

    await overlay(page, '.menu-flower').click();
    await expect(overlay(page, '.panel')).toBeVisible();
    // Nothing runs yet: lengths to choose from, no session buttons.
    await expect(overlay(page, '.actions')).toBeHidden();
    await overlay(page, '.pill[data-minutes="25"]').click();
    await expect(overlay(page, '.panel')).toBeHidden(); // the choice is made
    await expect(overlay(page, '.meadow')).toHaveAttribute('data-state', 'active');
    await overlay(page, '.menu-flower').click();
    await expect(overlay(page, '.presets')).toBeHidden();
    await expect(overlay(page, '.time-block.right .big-number')).toHaveText(/^2[45]:\d\d$/);

    const { session } = await meadow.get();
    expect(session.endAt - session.startAt).toBe(25 * 60_000);
    const alarms = await meadow.evaluate(() => chrome.alarms.getAll());
    expect(alarms.map((a) => a.name).sort()).toEqual([
      'meadow/bloom',
      'meadow/end',
      'meadow/expire',
      'meadow/halfway',
    ]);

    // End it, then custom minutes, with validation.
    await overlay(page, '.outline').filter({ hasText: 'End session' }).click();
    await expect.poll(async () => (await meadow.get()).session).toBeUndefined();
    await overlay(page, '.menu-flower').click();
    await expect(overlay(page, '.pill[data-minutes="25"]')).toHaveClass(/active/);
    await overlay(page, '.custom-input').fill('500');
    await overlay(page, '.custom .start').click();
    await expect(overlay(page, '.custom-input')).toHaveAttribute('aria-invalid', 'true');
    await overlay(page, '.custom-input').fill('35');
    await overlay(page, '.custom-input').press('Enter');
    await expect
      .poll(async () => (await meadow.get()).session?.endAt - (await meadow.get()).session?.startAt)
      .toBe(35 * 60_000);

    await expect(overlay(page, '.panel')).toBeHidden(); // Enter doesn't also press the flower

    // End the session from the panel, then undo from the flower's label.
    await overlay(page, '.menu-flower').click();
    await overlay(page, '.outline').filter({ hasText: 'End session' }).click();
    await expect.poll(async () => (await meadow.get()).session).toBeUndefined();
    await expect(overlay(page, '.reset-pill')).toHaveText('Undo');
    await overlay(page, '.reset-pill').click();
    await expect.poll(async () => Boolean((await meadow.get()).session)).toBe(true);
    await expect(overlay(page, '.reset-pill')).toHaveText('Restart');
  });

  test('Start under the flower repeats the last length in one click', async ({
    context,
    server,
    meadow,
  }) => {
    const page = await context.newPage();
    await page.goto(server.url('light.html'));
    await waitForOverlay(page);
    await expect(overlay(page, '.reset-pill')).toHaveText('Start 25');
    await meadow.set({ lastLength: 45 });
    await expect(overlay(page, '.reset-pill')).toHaveText('Start 45');
    await overlay(page, '.reset-pill').click();
    await expect.poll(async () => Boolean((await meadow.get()).session)).toBe(true);
    const { session } = await meadow.get();
    expect(session.endAt - session.startAt).toBe(45 * 60_000);
    await expect(overlay(page, '.panel')).toHaveCount(0);
  });

  test('Go again under the flower starts the same length again, and can be undone', async ({
    context,
    server,
    meadow,
  }) => {
    await meadow.setSession(45, 50); // finished five minutes ago
    const before = (await meadow.get()).session;
    const page = await context.newPage();
    await page.goto(server.url('light.html'));
    await waitForOverlay(page);
    await expect(overlay(page, '.reset-pill')).toHaveText('Go again');

    await overlay(page, '.reset-pill').click();
    await expect.poll(async () => (await meadow.get()).session?.id).not.toBe(before.id);
    const after = (await meadow.get()).session;
    expect(after.endAt - after.startAt).toBe(45 * 60_000);
    expect(Math.abs(after.startAt - Date.now())).toBeLessThan(5_000);
    expect(after.completed).toBe(false);
    await expect(overlay(page, '.meadow')).toHaveAttribute('data-state', 'active');
    await expect(overlay(page, '.flower').first()).toHaveAttribute('data-stage', 'hidden');

    // Undo brings the previous session back, with its alarms.
    await expect(overlay(page, '.reset-pill')).toHaveText('Undo');
    await overlay(page, '.reset-pill').click();
    await expect.poll(async () => (await meadow.get()).session?.id).toBe(before.id);
    const alarms = await meadow.evaluate(() => chrome.alarms.getAll());
    expect(alarms.map((a) => a.name)).toEqual(['meadow/expire']);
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

test.describe('the end and the break', () => {
  const note = (page) => overlay(page, '.note');
  const inNote = (page, name) => overlay(page, '.note button').filter({ hasText: name });

  test('the end says so in every tab until answered', async ({ context, server, meadow }) => {
    await meadow.setSession(25, 26);
    const page = await context.newPage();
    await page.goto(server.url('light.html'));
    await waitForOverlay(page);
    await expect(note(page)).toContainText('25 minutes done');
    await expect(overlay(page, '.menu')).toHaveClass(/finished/);
    const other = await context.newPage();
    await other.goto(server.url('dark.html'));
    await waitForOverlay(other);
    await expect(note(other)).toBeVisible();

    // The open menu takes the note's place, and gives it back.
    await overlay(page, '.menu-flower').click();
    await expect(note(page)).toHaveCount(0);
    await page.keyboard.press('Escape');
    await overlay(page, '.menu-flower').click();
    await expect(note(page)).toBeVisible();

    // Keep working: gone everywhere, the session goes on, and it stays gone.
    await inNote(page, '×').click();
    await expect(note(page)).toHaveCount(0);
    await expect(note(other)).toHaveCount(0);
    await page.reload();
    await waitForOverlay(page);
    await expect(note(page)).toHaveCount(0);
    await expect(overlay(page, '.meadow')).toHaveAttribute('data-state', 'active');
  });

  test('a break rests the flowers, earns no coin and leads to the next session', async ({
    context,
    server,
    meadow,
  }) => {
    await meadow.setSession(45, 48);
    const page = await context.newPage();
    await page.goto(server.url('light.html'));
    await waitForOverlay(page);
    const left = await overlay(page, '.flower')
      .first()
      .evaluate((f) => f.style.left);
    await inNote(page, 'Take a break').click();
    await expect.poll(async () => (await meadow.get()).session?.kind).toBe('break');
    let { session } = await meadow.get();
    expect(session.endAt - session.startAt).toBe(5 * 60_000);
    await expect(note(page)).toHaveCount(0);
    // The same meadow, buds closed, petals gone.
    await expect(overlay(page, '.flower').first()).toHaveAttribute('data-stage', 'bud');
    expect(
      await overlay(page, '.flower')
        .first()
        .evaluate((f) => f.style.left),
    ).toBe(left);
    await expect(overlay(page, '.petal-fallen')).toHaveCount(0);

    // Undo brings the finished session and its note back; then rest after all.
    await overlay(page, '.reset-pill').click();
    await expect(note(page)).toContainText('45 minutes done');
    await inNote(page, 'Take a break').click();
    await expect.poll(async () => (await meadow.get()).session?.kind).toBe('break');

    // Let the break end now.
    await meadow.evaluate(async () => {
      const { session } = await chrome.storage.local.get('session');
      const now = Date.now();
      await chrome.storage.local.set({
        session: { ...session, startAt: now - 300_000, endAt: now + 300 },
      });
      await chrome.alarms.create('meadow/end', { when: now + 300 });
    });
    await expect(note(page)).toContainText('Break’s over', { timeout: 10_000 });
    await expect(overlay(page, '.flower').first()).toHaveAttribute('data-stage', 'open');
    expect((await meadow.get()).coins).toBeUndefined();

    await inNote(page, 'Go again').click();
    await expect.poll(async () => (await meadow.get()).session?.kind).toBeUndefined();
    ({ session } = await meadow.get());
    expect(session.endAt - session.startAt).toBe(45 * 60_000);
    await expect(note(page)).toHaveCount(0);
  });

  test('a click that beats the end alarm still earns the coin, once', async ({
    context,
    server,
    meadow,
  }) => {
    await meadow.setSession(25, 25.01, { completed: false });
    const page = await context.newPage();
    await page.goto(server.url('light.html'));
    await waitForOverlay(page);
    await meadow.evaluate(() => chrome.alarms.create('meadow/end', { when: Date.now() }));
    await inNote(page, 'Take a break').click();
    await expect.poll(async () => (await meadow.get()).session?.kind).toBe('break');
    await page.waitForTimeout(800);
    expect(Object.values((await meadow.get()).coins)).toEqual([1]);
  });
});

test.describe('desktop notification', () => {
  /** Stand in for the API, which Chrome only provides once the user allows it. */
  const endSessionNow = (meadow, notify) =>
    meadow.evaluate(async (notify) => {
      const sent = (globalThis.sentNotifications = []);
      const api = { create: async (_id, options) => sent.push(options), clear: async () => true };
      Object.defineProperty(chrome, 'notifications', { value: api, configurable: true });
      const now = Date.now();
      await chrome.storage.local.set({
        settings: { muted: true, notify },
        session: {
          id: 'ending',
          startAt: now - 25 * 60_000,
          endAt: now + 200,
          petalIntervalMs: 60_000,
          completed: false,
        },
      });
      await chrome.alarms.create('meadow/end', { when: now + 200 });
    }, notify);

  for (const [notify, titles] of /** @type {const} */ ([
    [true, ['25 minutes done']],
    [false, []],
  ])) {
    test(`is ${notify ? 'sent once' : 'not sent'} when turned ${notify ? 'on' : 'off'}`, async ({
      meadow,
    }) => {
      await endSessionNow(meadow, notify);
      await expect
        .poll(async () => (await meadow.get()).session?.completed, { timeout: 10_000 })
        .toBe(true);
      await expect
        .poll(() => meadow.evaluate(() => globalThis.sentNotifications.map((n) => n.title)))
        .toEqual(titles);
    });
  }
});

test.describe('welcome page', () => {
  test('opens once on install and starts the first session', async ({ context, meadow }) => {
    await expect
      .poll(() => context.pages().filter((p) => p.url().endsWith('/welcome/welcome.html')).length)
      .toBe(1);
    const page = context.pages().find((p) => p.url().endsWith('/welcome/welcome.html'));
    // The demo plays a whole session once, then stops.
    await expect(page.locator('#caption')).toContainText('Done', { timeout: 15_000 });
    await expect(page.locator('#demo .flower').first()).toHaveAttribute('data-stage', 'open');
    await expect(page.locator('#replay')).toBeVisible();

    await waitForOverlay(page); // the real flower is on this page too
    await page.click('#start');
    await expect(page.locator('#start')).toBeDisabled();
    await expect(overlay(page, '.meadow')).toHaveAttribute('data-state', 'active');
    const { session } = await meadow.get();
    expect(session.endAt - session.startAt).toBe(25 * 60_000);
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

  test('restarting or ending before the end earns nothing', async ({ context, server, meadow }) => {
    await meadow.setSession(25, 10);
    const page = await context.newPage();
    await page.goto(server.url('light.html'));
    await waitForOverlay(page);
    await overlay(page, '.reset-pill').click(); // Restart
    await expect.poll(async () => (await meadow.get()).session?.id).not.toBe('test-session');
    await overlay(page, '.menu-flower').click();
    await overlay(page, '.outline').filter({ hasText: 'End session' }).click();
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

  test('a break is free time: no fold on listed sites', async ({ context, server, meadow }) => {
    await meadow.set({ settings: { muted: true, socialSites: ['youtube.localhost'] } });
    await meadow.setSession(5, 5.5);
    const { session } = await meadow.get();
    await meadow.set({ session: { ...session, kind: 'break' } });
    const page = await context.newPage();
    await page.goto(server.url('light.html', 'youtube.localhost'));
    await waitForOverlay(page);
    await page.waitForTimeout(1500);
    await expect(overlay(page, '.flower').first()).toHaveAttribute('data-stage', 'open');
  });
});

test.describe('page colours', () => {
  test('dark colours apply to every light site, except kept ones', async ({
    context,
    server,
    meadow,
  }) => {
    await meadow.set({ settings: { darkPages: true } });
    const page = await context.newPage();
    await page.goto(server.url('light.html'));
    await waitForOverlay(page);
    await expect(page.locator('#meadow-timer-page-colours')).toHaveCount(1);
    await page.goto(server.url('light.html', '127.0.0.1'));
    await waitForOverlay(page);
    await expect(page.locator('#meadow-timer-page-colours')).toHaveCount(1);
    // The panel has no colour switch: it lives in the settings.
    await overlay(page, '.menu-flower').click();
    await expect(overlay(page, '.panel')).not.toContainText('Dark');

    // A site kept in its original colours switches back at once.
    await page.goto(server.url('light.html'));
    await waitForOverlay(page);
    await meadow.set({ originalColourSites: { localhost: true } });
    await expect(page.locator('#meadow-timer-page-colours')).toHaveCount(0);

    // Turning the setting off applies everywhere without a reload.
    await page.goto(server.url('light.html', '127.0.0.1'));
    await waitForOverlay(page);
    await meadow.set({ settings: { darkPages: false } });
    await expect(page.locator('#meadow-timer-page-colours')).toHaveCount(0);
  });

  test('pages that are already dark are left alone', async ({ context, server, meadow }) => {
    await meadow.set({ settings: { darkPages: true } });
    const page = await context.newPage();
    await page.goto(server.url('dark.html'));
    await waitForOverlay(page);
    await expect(page.locator('#meadow-timer-page-colours')).toHaveCount(0);
  });
});

test.describe('hide on this site', () => {
  test('hides everything on the site until it is shown again', async ({
    context,
    server,
    meadow,
  }) => {
    await meadow.setSession(25, 14);
    const page = await context.newPage();
    await page.goto(server.url('light.html'));
    await waitForOverlay(page);
    await overlay(page, '.menu-flower').click();
    await expect(overlay(page, '.chip-button').first()).toBeHidden(); // tucked behind "Hide"
    await overlay(page, '.link').filter({ hasText: 'Hide' }).click();
    await overlay(page, '.chip-button').filter({ hasText: 'This site' }).click();
    await expect(page.locator('meadow-timer-overlay')).toHaveCount(0);
    expect((await meadow.get()).hiddenSites).toEqual({ localhost: true });

    // Still hidden after a reload; other sites are unaffected.
    await page.reload();
    await page.waitForTimeout(500);
    await expect(page.locator('meadow-timer-overlay')).toHaveCount(0);
    const other = await context.newPage();
    await other.goto(server.url('light.html', '127.0.0.1'));
    await waitForOverlay(other);

    // Removing it from the list (as the settings page does) brings it back at once.
    await meadow.set({ hiddenSites: {} });
    await expect(page.locator('meadow-timer-overlay .menu-flower')).toBeVisible();
    await expect(page.locator('meadow-timer-overlay .flower').first()).toHaveAttribute(
      'data-stage',
      'bud',
    );
  });

  test('hides everywhere from the panel, and the toolbar state follows', async ({
    context,
    server,
    meadow,
  }) => {
    await meadow.setSession(25, 5);
    const page = await context.newPage();
    await page.goto(server.url('light.html'));
    await waitForOverlay(page);
    await overlay(page, '.menu-flower').click();
    await overlay(page, '.link').filter({ hasText: 'Hide' }).click();
    await overlay(page, '.chip-button').filter({ hasText: 'Everywhere' }).click();
    await expect(page.locator('meadow-timer-overlay')).toHaveCount(0);
    expect((await meadow.get()).settings.hideEverywhere).toBe(true);
    // The session keeps running; the toolbar icon says Meadow is off.
    expect((await meadow.get()).session).toBeTruthy();
    await expect.poll(() => meadow.evaluate(() => chrome.action.getBadgeText({}))).toBe('off');

    // Other tabs follow, and showing it again (what the icon or shortcut does) restores it.
    const other = await context.newPage();
    await other.goto(server.url('light.html', '127.0.0.1'));
    await other.waitForTimeout(500);
    await expect(other.locator('meadow-timer-overlay')).toHaveCount(0);
    const { settings } = await meadow.get();
    await meadow.set({ settings: { ...settings, hideEverywhere: false } });
    await expect(page.locator('meadow-timer-overlay .menu-flower')).toBeVisible();
    await expect(other.locator('meadow-timer-overlay .menu-flower')).toBeVisible();
    await expect.poll(() => meadow.evaluate(() => chrome.action.getBadgeText({}))).toBe('');
  });

  test('idle pages carry no panel, flowers or grass until needed', async ({ context, server }) => {
    const page = await context.newPage();
    await page.goto(server.url('light.html'));
    await waitForOverlay(page);
    await expect(overlay(page, '.panel')).toHaveCount(0);
    await expect(overlay(page, '.flower')).toHaveCount(0);
    expect(await overlay(page, '.grass path.back').getAttribute('d')).toBeNull();
    await overlay(page, '.menu-flower').click();
    await expect(overlay(page, '.panel')).toBeVisible();
  });
});

test.describe('options page', () => {
  test('edits the social media list', async ({ context, worker }) => {
    const extensionId = new URL(worker.url()).host;
    const page = await context.newPage();
    await page.goto(`chrome-extension://${extensionId}/options/options.html`);
    await expect(page.locator('#site-list li')).toHaveCount(7);

    await page.fill('#site-input', 'https://www.News.ycombinator.com/item?id=1');
    await page.click('#site-form button[type=submit]');
    await expect(page.locator('#site-list')).toContainText('news.ycombinator.com');

    await page.fill('#site-input', 'not a site');
    await page.click('#site-form button[type=submit]');
    await expect(page.locator('#site-error')).toBeVisible();

    await page.click('button[aria-label="Remove tiktok.com"]');
    await expect(page.locator('#site-list li')).toHaveCount(7);
    await expect(page.locator('#site-list')).not.toContainText('tiktok.com');
  });

  test('edits the hidden sites and dark page colours', async ({ context, worker, meadow }) => {
    const extensionId = new URL(worker.url()).host;
    const page = await context.newPage();
    await page.goto(`chrome-extension://${extensionId}/options/options.html`);
    await expect(page.locator('#hidden-empty')).toBeVisible();

    await page.fill('#hidden-input', 'https://meet.google.com/abc-defg-hij');
    await page.click('#hidden-form button[type=submit]');
    await expect(page.locator('#hidden-list')).toContainText('meet.google.com');
    // Exceptions only show once dark colours are on.
    await expect(page.locator('#original-section')).toBeHidden();
    await page.check('#dark-pages');
    await expect(page.locator('#original-section')).toBeVisible();
    await page.fill('#original-input', 'maps.google.com');
    await page.click('#original-form button[type=submit]');
    await expect(page.locator('#original-list')).toContainText('maps.google.com');
    const stored = await meadow.get();
    expect(stored.hiddenSites).toEqual({ 'meet.google.com': true });
    expect(stored.settings.darkPages).toBe(true);
    expect(stored.originalColourSites).toEqual({ 'maps.google.com': true });

    await page.click('button[aria-label="Show Meadow on meet.google.com again"]');
    await expect(page.locator('#hidden-list li')).toHaveCount(0);
    await expect(page.locator('#hidden-empty')).toBeVisible();
  });
});
