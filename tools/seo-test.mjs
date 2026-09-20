/**
 * Verifie le referencement et le partage social de la page d'accueil.
 *
 *   node tools/seo-test.mjs
 *
 * Ce que ca attrape : une balise oubliee, une URL relative la ou Facebook
 * exige une adresse absolue, une image de partage absente ou mal
 * dimensionnee, un JSON-LD invalide.
 */
import { readFileSync, existsSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SORTIE = join(ROOT, 'web', '_lp', 'out');
const html = readFileSync(join(SORTIE, 'index.html'), 'utf8');
let soucis = 0;
const ko = (m) => { console.log('  MANQUE  ' + m); soucis++; };
const ok = (m) => console.log('  ok      ' + m);

// --- balises indispensables -------------------------------------------------
const REQUIS = [
  [/<title>[^<]{25,70}<\/title>/, 'title (25-70 caracteres)'],
  [/<meta name="description" content="[^"]{70,165}"/, 'description (70-165 caracteres)'],
  [/<link rel="canonical" href="https:\/\/[^"]+"/, 'canonical absolu'],
  [/<meta property="og:title"/, 'og:title'],
  [/<meta property="og:description"/, 'og:description'],
  [/<meta property="og:image" content="https:\/\/[^"]+"/, 'og:image (URL absolue)'],
  [/<meta property="og:image:width" content="1200"/, 'og:image:width 1200'],
  [/<meta property="og:image:height" content="630"/, 'og:image:height 630'],
  [/<meta property="og:url" content="https:\/\/[^"]+"/, 'og:url absolu'],
  [/<meta property="og:type"/, 'og:type'],
  [/<meta name="twitter:card" content="summary_large_image"/, 'twitter:card'],
  [/<meta name="twitter:image" content="https:\/\/[^"]+"/, 'twitter:image absolu'],
  [/application\/ld\+json/, 'donnees structurees JSON-LD'],
  [/<html lang="[a-z]{2}"/, 'attribut lang'],
];
for (const [re, nom] of REQUIS) (re.test(html) ? ok : ko)(nom);

// --- longueurs qui comptent -------------------------------------------------
const titre = html.match(/<title>([^<]*)<\/title>/)?.[1] || '';
const desc = html.match(/<meta name="description" content="([^"]*)"/)?.[1] || '';
console.log(`  title       ${titre.length} car.` + (titre.length > 70 ? '  TRONQUE PAR GOOGLE' : ''));
console.log(`  description ${desc.length} car.` + (desc.length > 165 ? '  TRONQUEE PAR GOOGLE' : ''));
if (titre.length > 70 || desc.length > 165) soucis++;

// --- JSON-LD valide ---------------------------------------------------------
const ld = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)?.[1];
try {
  const d = JSON.parse(ld);
  ok(`JSON-LD valide (@type ${d['@type']})`);
} catch (e) { ko('JSON-LD illisible : ' + e.message); }

// --- fichiers attendus ------------------------------------------------------
for (const f of ['robots.txt', 'sitemap.xml']) {
  existsSync(join(SORTIE, f)) ? ok(f) : ko(f);
}

// --- image de partage -------------------------------------------------------
const partage = join(SORTIE, 'share.jpg');
if (!existsSync(partage)) {
  ko('share.jpg — sans elle, Facebook affiche un lien nu');
} else {
  const poids = statSync(partage).size;
  let dim = '?';
  try {
    dim = execFileSync('C:/ffmpeg/bin/ffprobe.exe',
      ['-v', 'error', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', partage],
      { encoding: 'utf8' }).trim();
  } catch { /* ffprobe absent */ }
  const bonnesDim = dim.startsWith('1200,630');
  console.log(`  share.jpg   ${dim} · ${(poids / 1024).toFixed(0)} Ko`
    + (bonnesDim ? '' : '  ATTENDU 1200x630')
    + (poids > 1048576 ? '  TROP LOURD (>1 Mo)' : ''));
  if (!bonnesDim || poids > 1048576) soucis++;
}

// --- repli d'indexation -----------------------------------------------------
// Le HTML brut doit porter du texte : un robot qui n'execute pas le
// JavaScript ne verrait qu'une div vide.
const corps = html.match(/<div id="root">([\s\S]*?)<\/body>/)?.[1] || '';
const mots = corps.replace(/<[^>]*>/g, ' ').trim().split(/\s+/).filter(Boolean).length;
console.log(`  repli HTML  ${mots} mots dans le HTML brut`);
if (mots < 40) { console.log('  MANQUE  contenu de repli pour les robots'); soucis++; }

console.log('');
if (soucis) { console.error(`${soucis} point(s) a corriger.`); process.exit(1); }
console.log('OK — la page est prete pour le referencement et le partage.');
