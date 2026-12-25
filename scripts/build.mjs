#!/usr/bin/env node
/**
 * Build the extension into dist/ (load this folder unpacked in Chrome).
 * With MEADOW_E2E=1 it builds the test variant into dist-e2e/ instead.
 *
 * esbuild bundles each entry point from ES modules into a single readable,
 * non-minified file: content scripts can't use `import`, and readable output
 * keeps Chrome Web Store review fast. Static files are copied as-is.
 *
 *   node scripts/build.mjs           one-off build
 *   node scripts/build.mjs --watch   rebuild on change
 */
import * as esbuild from 'esbuild';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(root, 'src');
const watch = process.argv.includes('--watch');
// End-to-end tests build with an open shadow root so Playwright locators can
// reach inside it. Release builds always use a closed root.
const e2e = process.env.MEADOW_E2E === '1';
// The e2e build goes to its own folder, so dist/ is always the release build.
const dist = path.join(root, e2e ? 'dist-e2e' : 'dist');

const pkg = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));

/** @type {esbuild.BuildOptions} */
const common = {
  bundle: true,
  minify: false,
  sourcemap: false,
  legalComments: 'inline',
  target: 'chrome120',
  charset: 'utf8',
  logLevel: 'info',
  define: { __SHADOW_MODE__: JSON.stringify(e2e ? 'open' : 'closed') },
  loader: { '.css': 'text' }, // overlay CSS is injected into the shadow root as text
  banner: {
    js: `// Meadow ${pkg.version} — ${pkg.license}. Source: https://github.com/AMikhno/meadow-timer`,
  },
};

const builds = [
  { entryPoints: { background: 'src/background/service-worker.js' }, format: 'esm' },
  { entryPoints: { content: 'src/content/index.js' }, format: 'iife' },
  { entryPoints: { 'offscreen/offscreen': 'src/offscreen/offscreen.js' }, format: 'esm' },
  { entryPoints: { 'welcome/welcome': 'src/welcome/welcome.js' }, format: 'esm' },
  { entryPoints: { 'options/options': 'src/options/options.js' }, format: 'esm' },
].map((b) => ({ ...common, ...b, outdir: dist, absWorkingDir: root }));

async function copyStatic() {
  await mkdir(dist, { recursive: true });
  const manifest = JSON.parse(await readFile(path.join(src, 'manifest.json'), 'utf8'));
  manifest.version = pkg.version; // package.json is the single source of the version
  await writeFile(path.join(dist, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  await cp(path.join(src, 'icons'), path.join(dist, 'icons'), { recursive: true });
  for (const file of [
    'offscreen/offscreen.html',
    'options/options.html',
    'options/options.css',
    'welcome/welcome.html',
    'welcome/welcome.css',
  ]) {
    await mkdir(path.dirname(path.join(dist, file)), { recursive: true });
    await cp(path.join(src, file), path.join(dist, file));
  }
}

await rm(dist, { recursive: true, force: true });
await copyStatic();

if (watch) {
  const contexts = await Promise.all(builds.map((b) => esbuild.context(b)));
  await Promise.all(contexts.map((c) => c.watch()));
  const { watch: fsWatch } = await import('node:fs');
  fsWatch(src, { recursive: true }, (_event, file) => {
    if (file && !file.endsWith('.js') && !file.endsWith('overlay.css')) void copyStatic();
  });
  console.log('Watching src/ for changes…');
} else {
  await Promise.all(builds.map((b) => esbuild.build(b)));
  console.log(
    `Built Meadow ${pkg.version} into dist/${e2e ? ' (e2e build: open shadow root)' : ''}`,
  );
}
