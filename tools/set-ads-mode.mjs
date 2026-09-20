// Bascule le mode publicitaire dans src/config/ads.js.
//
//   node tools/set-ads-mode.mjs off | test | prod
//
// Sert aux scripts de build : la version qu'on garde sur son propre téléphone
// se compile en 'off', celle qu'on teste en 'test'. Un seul fichier change,
// et il revient toujours à 'test' après le build pour ne pas laisser le dépôt
// dans un état surprenant.

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const FICHIER = join(ROOT, 'src', 'config', 'ads.js');

const mode = process.argv[2];
if (!['off', 'test', 'prod'].includes(mode)) {
  console.error('Usage : node tools/set-ads-mode.mjs off|test|prod');
  process.exit(1);
}

const avant = readFileSync(FICHIER, 'utf8');
const apres = avant.replace(/^export const MODE = '(?:off|test|prod)';$/m,
  `export const MODE = '${mode}';`);

if (avant === apres) {
  console.error('Ligne MODE introuvable dans src/config/ads.js — rien changé.');
  process.exit(1);
}
writeFileSync(FICHIER, apres);
console.log(`publicités : mode « ${mode} »`);
