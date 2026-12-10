#!/usr/bin/env node
/**
 * Zip dist/ into release/meadow-<version>.zip for upload to the Chrome Web Store.
 * Run via `npm run package`, which builds first.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const { version } = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));

if (!existsSync(path.join(dist, 'manifest.json'))) {
  console.error('dist/ is missing. Run `npm run build` first.');
  process.exit(1);
}

const releaseDir = path.join(root, 'release');
mkdirSync(releaseDir, { recursive: true });
const zipPath = path.join(releaseDir, `meadow-${version}.zip`);
rmSync(zipPath, { force: true });

// `zip` ships with macOS and most Linux distributions. -X drops extra file
// attributes, so the archive only depends on file contents.
execFileSync('zip', ['-r', '-X', '-q', zipPath, '.', '-x', '.*', '-x', '__MACOSX'], {
  cwd: dist,
  stdio: 'inherit',
});
console.log(`Created ${path.relative(root, zipPath)}`);
