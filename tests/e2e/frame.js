/**
 * Frames a raw browser capture as a 1280×800 store screenshot: a purple Meadow
 * caption band on top, and the website below inside a neutral grey browser
 * window, so it's clear which part is Meadow and which part is the website.
 */

/** Size of the website area inside the frame. Capture the page at this viewport. */
export const SITE_VIEWPORT = { width: 1160, height: 600 };

/**
 * @param {import('@playwright/test').BrowserContext} context
 * @param {{ capture: Buffer, step: string, title: string, text: string, address: string, path: string }} shot
 */
export async function framedScreenshot(context, { capture, step, title, text, address, path }) {
  const page = await context.newPage();
  await page.setViewportSize({ width: 1280, height: 800 });
  // about:blank: the extension's content script doesn't run here.
  await page.setContent(`<!doctype html><html><head><style>
    html, body { margin: 0; }
    body {
      width: 1280px; height: 800px; overflow: hidden; position: relative;
      background: linear-gradient(160deg, #2b1745 0%, #40225f 55%, #573080 100%);
      font-family: 'Avenir Next', 'Segoe UI', system-ui, -apple-system, sans-serif; color: #f1e9fb;
    }
    .caption { position: absolute; left: 60px; right: 60px; top: 34px; }
    .step { font-size: 13px; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase; color: #f2cf75; }
    h1 { margin: 6px 0 6px; font: italic 400 38px/1.15 'Iowan Old Style', 'Palatino Linotype', Palatino, Georgia, serif; }
    p { margin: 0; font-size: 17px; color: #d9c6f5; }
    .window {
      position: absolute; left: 60px; top: 170px; width: 1160px; height: 630px;
      border-radius: 12px 12px 0 0; overflow: hidden; background: #fff;
      box-shadow: 0 -4px 30px rgba(10, 0, 25, 0.45);
    }
    .bar { height: 30px; background: #e4e6ea; display: flex; align-items: center; gap: 7px; padding: 0 12px; }
    .dot { width: 11px; height: 11px; border-radius: 50%; background: #c3c7cd; }
    .address { margin-left: 16px; padding: 3px 14px; border-radius: 999px; background: #fff; color: #5f6670; font-size: 12px; }
    img { display: block; width: 1160px; height: 600px; }
  </style></head><body>
    <div class="caption">
      <div class="step">${step}</div>
      <h1>${title}</h1>
      <p>${text}</p>
    </div>
    <div class="window">
      <div class="bar"><span class="dot"></span><span class="dot"></span><span class="dot"></span><span class="address">${address}</span></div>
      <img src="data:image/png;base64,${capture.toString('base64')}" alt="" />
    </div>
  </body></html>`);
  await page.screenshot({ path });
  await page.close();
}
