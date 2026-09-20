// Rend assets/icon.svg en PNG aux tailles Android, via Chrome headless.
// Aucune dépendance : on réutilise le navigateur déjà installé.
//
//   node tools/make-icons.mjs

import { execFileSync } from 'node:child_process';
import { existsSync, writeFileSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SIZES = [192, 512];

const CHROME = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe',
  '/usr/bin/google-chrome',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].find((p) => p && existsSync(p));

if (!CHROME) {
  console.error('Chrome introuvable — impossible de générer les icônes.');
  process.exit(1);
}

for (const size of SIZES) {
  // Page d'enrobage : le SVG occupe exactement le viewport, sans marge.
  const html = `<!doctype html><meta charset="utf-8">
<style>html,body{margin:0;padding:0;background:#04101f}
img{display:block;width:${size}px;height:${size}px}</style>
<img src="./icon.svg">`;
  const tmp = join(ROOT, 'assets', `_icon-${size}.html`);
  writeFileSync(tmp, html, 'utf8');

  const out = join(ROOT, 'assets', `icon-${size}.png`);
  execFileSync(CHROME, [
    '--headless=new', '--disable-gpu', '--hide-scrollbars',
    `--window-size=${size},${size}`,
    '--default-background-color=00000000',
    '--virtual-time-budget=1500',
    `--screenshot=${out}`,
    'file:///' + tmp.replace(/\\/g, '/'),
  ], { stdio: 'ignore' });

  rmSync(tmp, { force: true });
  console.log(`assets/icon-${size}.png`);
}

console.log('Icônes générées.');
