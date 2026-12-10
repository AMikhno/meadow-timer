#!/usr/bin/env node
/**
 * Render image assets with headless Chromium:
 *   - extension icons (16/32/48/128) from the menu lily SVG   → src/icons/
 *   - Chrome Web Store promo tile (440×280)                    → store/
 * Store screenshots come from the e2e suite (tests/e2e/screenshots.spec.js).
 *
 *   node scripts/render-assets.mjs
 */
import { chromium } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { SVG_DEFS, coinSvg } from '../src/content/overlay/artwork.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/**
 * The lily, tuned per size: tiny icons drop the dew drops and stamens, which
 * would only turn into noise at 16 px.
 * @param {number} size
 */
function iconHtml(size) {
  const simple = size <= 32;
  // Chrome's guideline: 128 px icons have ~16 px of transparent padding.
  const art = size >= 48 ? Math.round(size * 0.86) : size;
  return `<!doctype html><html><head><style>
    html,body{margin:0;background:transparent}
    #wrap{width:${size}px;height:${size}px;display:grid;place-items:center}
    ${simple ? '#wrap symbol g:nth-of-type(n+2){display:none}' : ''}
  </style></head><body>${SVG_DEFS}
  <div id="wrap"><svg width="${art}" height="${art}" viewBox="-27 -27 54 54">
    <use href="#lilyI" transform="rotate(60)"/><use href="#lilyI" transform="rotate(180)"/><use href="#lilyI" transform="rotate(300)"/>
    <use href="#lilyO" transform="rotate(-4)"/><use href="#lilyO" transform="rotate(118)"/><use href="#lilyO" transform="rotate(242)"/>
    ${simple ? '<circle r="2.4" fill="#4B1A6E"/>' : '<use href="#menuBloom" x="-27" y="-27" width="54" height="54"/>'}
  </svg></div></body></html>`;
}

const PROMO_HTML = `<!doctype html><html><head><style>
  html,body{margin:0}
  body{width:440px;height:280px;overflow:hidden;position:relative;
    background:linear-gradient(160deg,#2B1745 0%,#40225F 55%,#573080 100%);
    font-family:'Iowan Old Style','Palatino Linotype',Palatino,Georgia,serif;color:#F1E9FB}
  .title{position:absolute;left:36px;top:46px;font-style:italic;font-size:54px;letter-spacing:-0.01em}
  .tag{position:absolute;left:38px;top:122px;font:600 17px/1.4 'Avenir Next','Segoe UI',system-ui,sans-serif;color:#C9B6E4;max-width:250px}
  .lily{position:absolute;right:30px;top:34px;filter:drop-shadow(0 6px 14px rgba(20,0,40,.45))}
  .coins{position:absolute;right:62px;top:166px;display:flex;gap:6px}
  .grass{position:absolute;left:0;bottom:0}
</style></head><body>${SVG_DEFS}
  <div class="title">Meadow</div>
  <div class="tag">Watch time grow, without watching a countdown.</div>
  <svg class="lily" width="130" height="130"><use href="#menuBloom"/></svg>
  <div class="coins">${coinSvg(20)}${coinSvg(20)}${coinSvg(20)}</div>
  <svg class="grass" width="440" height="64" viewBox="0 0 440 40" preserveAspectRatio="none" id="g"></svg>
</body></html>`;

async function main() {
  const browser = await chromium.launch();
  const page = await browser.newPage({ deviceScaleFactor: 1 });

  await mkdir(path.join(root, 'src/icons'), { recursive: true });
  for (const size of [16, 32, 48, 128]) {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(iconHtml(size));
    await page.screenshot({
      path: path.join(root, `src/icons/icon-${size}.png`),
      omitBackground: true,
    });
  }

  await mkdir(path.join(root, 'store'), { recursive: true });
  await page.setViewportSize({ width: 440, height: 280 });
  await page.setContent(PROMO_HTML);
  // Grass blades, generated with the same function the extension uses.
  await page.addScriptTag({
    type: 'module',
    content: `
      ${(await import('node:fs')).readFileSync(path.join(root, 'src/shared/random.js'), 'utf8').replace(/export /g, '')}
      ${(await import('node:fs'))
        .readFileSync(path.join(root, 'src/content/overlay/artwork.js'), 'utf8')
        .replace(/export /g, '')
        .replace(/^import .*$/gm, '')}
      const g = document.getElementById('g');
      g.innerHTML = '<path fill="#228B22" d="' + bladesPath(seededRandom(7), 440, 240 / 1160, 16, 40) + '"/>' +
                    '<path fill="#3FB52E" d="' + bladesPath(seededRandom(91), 440, 190 / 1160, 8, 30) + '"/>';
    `,
  });
  await page.waitForTimeout(100);
  await page.screenshot({ path: path.join(root, 'store/promo-tile-440x280.png') });

  await browser.close();
  console.log('Rendered icons into src/icons/ and the promo tile into store/.');
}

await main();
