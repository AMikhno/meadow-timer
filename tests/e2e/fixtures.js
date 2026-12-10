/**
 * Playwright fixtures: a Chromium profile with the e2e build of the extension
 * loaded (from dist-e2e/), a local HTTP server for test pages, and helpers that set
 * session state directly through the service worker.
 */
import { test as base, chromium } from '@playwright/test';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const dist = path.resolve(here, '../../dist-e2e'); // built by `npm run pretest:e2e`
const MINUTE = 60_000;

/**
 * Serve tests/e2e/pages on 127.0.0.1. Any hostname maps to the same files, so
 * tests can use e.g. http://youtube.localhost:<port>/light.html.
 */
async function startServer() {
  const server = createServer(async (req, res) => {
    const name = path.basename(new URL(req.url ?? '/', 'http://x').pathname) || 'light.html';
    try {
      const body = await readFile(path.join(here, 'pages', name));
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(body);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(undefined)));
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;
  return { server, port };
}

export const test = base.extend({
  server: [
    async ({}, use) => {
      const { server, port } = await startServer();
      await use({
        url: (/** @type {string} */ file, host = 'localhost') => `http://${host}:${port}/${file}`,
      });
      server.close();
    },
    { scope: 'worker' },
  ],
  context: async ({}, use) => {
    const context = await chromium.launchPersistentContext('', {
      channel: 'chromium', // the full Chromium build, which supports extensions in headless mode
      headless: true,
      viewport: { width: 1280, height: 800 },
      args: [
        `--disable-extensions-except=${dist}`,
        `--load-extension=${dist}`,
        '--autoplay-policy=no-user-gesture-required',
      ],
    });
    await use(context);
    await context.close();
  },

  worker: async ({ context }, use) => {
    let [sw] = context.serviceWorkers();
    sw ??= await context.waitForEvent('serviceworker');
    await use(sw);
  },

  meadow: async ({ worker }, use) => {
    await use({
      /** Run code in the service worker (has full chrome.* access). */
      evaluate: (/** @type {any} */ fn, /** @type {any} */ arg) => worker.evaluate(fn, arg),
      /**
       * Put a session in storage as if it had started `elapsedMin` minutes ago.
       * @param {number} durationMin
       * @param {number} elapsedMin
       * @param {{ completed?: boolean }} [options]
       */
      setSession: (durationMin, elapsedMin, { completed = elapsedMin >= durationMin } = {}) =>
        worker.evaluate(
          ({ durationMin, elapsedMin, completed, MINUTE }) => {
            const now = Date.now();
            const startAt = now - elapsedMin * MINUTE;
            return chrome.storage.local.set({
              session: {
                id: 'test-session',
                startAt,
                endAt: startAt + durationMin * MINUTE,
                petalIntervalMs: MINUTE,
                completed,
              },
            });
          },
          { durationMin, elapsedMin, completed, MINUTE },
        ),
      /** @param {Record<string, unknown>} values */
      set: (values) => worker.evaluate((v) => chrome.storage.local.set(v), values),
      get: () => worker.evaluate(() => chrome.storage.local.get(null)),
    });
  },
});

export { expect } from '@playwright/test';

/**
 * Wait until the overlay is drawn. The e2e build uses an open shadow root, so
 * locators like page.locator('meadow-timer-overlay .menu-flower') work.
 * @param {import('@playwright/test').Page} page
 */
export async function waitForOverlay(page) {
  await page.waitForSelector('meadow-timer-overlay', { state: 'attached' });
  await page.waitForTimeout(400); // first paint, then transitions are re-enabled
}
