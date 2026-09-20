// Assemble le jeu dans dist/ : uniquement ce qui doit partir dans
// l'application. Les outils de dev, les sources musicales non compressées et
// les node_modules restent à la maison.
//
//   node tools/build-app.mjs

import { cpSync, existsSync, mkdirSync, rmSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');

rmSync(DIST, { recursive: true, force: true });
mkdirSync(DIST, { recursive: true });

// Fichiers à la racine
for (const f of ['index.html', 'styles.css', 'manifest.webmanifest']) {
  cpSync(join(ROOT, f), join(DIST, f));
}

// Tout le code du jeu, y compris src/tools : le mode démo est devenu une
// fonctionnalité des options, il doit partir dans l'application.
cpSync(join(ROOT, 'src'), join(DIST, 'src'), { recursive: true });

// Assets — sans les sources musicales non compressées ni les notes.
cpSync(join(ROOT, 'assets'), join(DIST, 'assets'), {
  recursive: true,
  filter: (src) => {
    const p = src.replace(/\\/g, '/');
    if (p.includes('/music/src')) return false;
    if (p.endsWith('.md')) return false;
    if (p.endsWith('icon.svg')) return false;     // seuls les PNG servent
    // Les modèles 3D ne servent qu'à l'outil de conversion en sprites, jamais
    // à l'exécution : ils partaient dans l'APK pour rien.
    if (p.includes('/assets/3d')) return false;
    // Sources d'illustrations en attente d'usage : gardées à portée de main
    // dans le dépôt, mais elles n'ont rien à faire dans l'application tant
    // que rien ne les affiche. Trois PNG de vaisseau pesaient 5 Mo.
    if (p.includes('/assets/ships-src')) return false;
    return true;
  },
});

// --- rapport ---------------------------------------------------------------
let total = 0;
const walk = (dir, depth = 0) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, depth + 1);
    else total += st.size;
  }
};
walk(DIST);

const mb = (n) => (n / 1048576).toFixed(2) + ' Mo';
console.log(`dist/ assemblé — ${mb(total)}`);
for (const name of readdirSync(DIST)) {
  const p = join(DIST, name);
  if (statSync(p).isDirectory()) {
    let s = 0;
    const w = (d) => { for (const n of readdirSync(d)) {
      const q = join(d, n); const t = statSync(q);
      if (t.isDirectory()) w(q); else s += t.size;
    } };
    w(p);
    console.log(`  ${name}/`.padEnd(16) + mb(s));
  } else {
    console.log(`  ${name}`.padEnd(16) + mb(statSync(p).size));
  }
}

if (!existsSync(join(DIST, 'assets', 'icon-512.png'))) {
  console.warn('Attention : icônes absentes. Lance `npm run icons`.');
}
