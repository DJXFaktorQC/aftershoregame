// Convertit les modèles 3D de assets/3d/ en sprites PNG utilisables par le
// jeu. Le rendu se fait dans Chrome (three.js + WebGL), piloté sans fenêtre,
// puis les images sont récupérées et écrites sur disque.
//
//   node tools/make-sprites.mjs
//   node tools/make-sprites.mjs Toilet.glb=toilet Sputnik.glb=satellite
//
// Sans arguments, l'outil devine la correspondance à partir des noms.

import { execFileSync, spawn } from 'node:child_process';
import { existsSync, readdirSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'assets', '3d');
const DEST = join(ROOT, 'assets', 'sprites');

const CHROME = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/usr/bin/google-chrome',
].find((p) => existsSync(p));

if (!CHROME) { console.error('Chrome introuvable.'); process.exit(1); }
if (!existsSync(SRC)) { console.error('assets/3d/ absent.'); process.exit(1); }

// Correspondance entre un nom de fichier 3D et l'identifiant d'épave du jeu.
// Les identifiants viennent de DEBRIS dans balance.js.
// Teinte appliquee aux surfaces sombres et desaturees d'un modele. Le
// modele de voiture est noir : a 48 px il ne se lit pas, alors qu'un rouge
// franc dit tout de suite 'decapotable a la derive'.
const TEINTES = { roadster: 'cc2222' };

const DEVINE = {
  toilet: 'toilet',
  sputnik: 'satellite',
  satellite: 'satellite',
  policecar: 'roadster',      // une voiture reste une voiture à la dérive
  car: 'roadster',
  firehydrant: 'hydrant',
  crate: 'crate',
  battery: 'battery',
  astronaut: 'astronaut',
  pod: 'pod',
  engine: 'engine',
  drone: 'wreckdrone',
};

const args = process.argv.slice(2);
const paires = [];

if (args.length) {
  for (const a of args) {
    const [f, id] = a.split('=');
    paires.push({ file: f, id: id || f.replace(/\.glb$/i, '').toLowerCase() });
  }
} else {
  for (const f of readdirSync(SRC).filter((n) => /\.glb$/i.test(n))) {
    const base = f.replace(/\.glb$/i, '').toLowerCase().replace(/[^a-z]/g, '');
    const id = DEVINE[base] || base;
    paires.push({ file: f, id });
  }
}

if (!paires.length) { console.log('Aucun modèle .glb dans assets/3d/.'); process.exit(0); }

console.log('\nVOID HAULER — conversion 3D vers sprites');
console.log('='.repeat(60));
for (const p of paires) console.log(`  ${p.file.padEnd(24)} -> ${p.id}.png`);
console.log('');

// Un serveur local est nécessaire : les modules ES et le chargement des .glb
// ne fonctionnent pas depuis file://.
const PORT = 5199;
const serveur = spawn('node', [join(ROOT, 'tools', 'serve.cjs')], {
  env: { ...process.env, PORT: String(PORT) },
  stdio: 'ignore',
  detached: false,
});
await new Promise((r) => setTimeout(r, 1200));

const CDP_PORT = 9333;
const profil = join(ROOT, '.chrome-sprite-profile');
// Profil neuf a chaque fois : un profil laisse par une execution
// interrompue fait rouvrir a Chrome son ancien onglet, et l'outil relisait
// les images de la fois precedente — quatre planches identiques.
rmSync(profil, { recursive: true, force: true });
// Les fichiers sont passés bruts : encodeURIComponent transformait les
// virgules séparatrices et la page ne recevait qu'un seul nom illisible —
// d'où quatre images vides identiques.
const chrome = spawn(CHROME, [
  '--headless=new', '--disable-gpu-sandbox', '--use-gl=swiftshader',
  `--remote-debugging-port=${CDP_PORT}`,
  `--user-data-dir=${profil}`,
  '--window-size=900,700',
  `http://localhost:${PORT}/tools/glb-to-sprite.html?files=`
    + paires.map((p) => p.file).join(',')
    + '&tints=' + paires.map((p) => TEINTES[p.id] || '').join(','),
], { stdio: 'ignore' });

const nettoyer = () => {
  try { chrome.kill(); } catch (e) { /* déjà arrêté */ }
  try { serveur.kill(); } catch (e) { /* déjà arrêté */ }
};

try {
  // Attente du protocole de débogage, puis de la fin du rendu.
  let cible = null;
  for (let i = 0; i < 40 && !cible; i++) {
    await new Promise((r) => setTimeout(r, 500));
    try {
      const liste = await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`).then((r) => r.json());
      cible = liste.find((t) => t.type === 'page' && t.url.includes('glb-to-sprite'));
    } catch (e) { /* Chrome n'écoute pas encore */ }
  }
  if (!cible) throw new Error('Chrome n’a pas ouvert la page de rendu.');

  const ws = new WebSocket(cible.webSocketDebuggerUrl);
  let id = 0;
  const attente = new Map();
  ws.addEventListener('message', (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && attente.has(m.id)) { attente.get(m.id)(m); attente.delete(m.id); }
  });
  const envoyer = (method, params) => new Promise((res) => {
    const n = ++id;
    attente.set(n, res);
    ws.send(JSON.stringify({ id: n, method, params }));
  });
  await new Promise((res, rej) => {
    ws.addEventListener('open', res);
    ws.addEventListener('error', rej);
  });
  await envoyer('Runtime.enable');

  // On attend le drapeau de fin, pas la simple présence de l'objet : celui-ci
  // existe dès le premier modèle et on lisait des images incomplètes.
  let pret = false;
  for (let i = 0; i < 90; i++) {
    const r = await envoyer('Runtime.evaluate', {
      expression: 'window.SPRITES_DONE === true',
      returnByValue: true,
    });
    if (r.result?.result?.value === true) { pret = true; break; }
    await new Promise((r2) => setTimeout(r2, 500));
  }
  if (!pret) throw new Error('Le rendu ne s’est jamais terminé.');

  mkdirSync(DEST, { recursive: true });
  // Les données d'image dépassent 20 Ko : on les récupère par tranches, car
  // une seule évaluation renvoie une chaîne tronquée sans le signaler — d'où
  // des PNG valides mais entièrement transparents.
  const CHUNK = 8000;
  const lire = async (fichier) => {
    const taille = await envoyer('Runtime.evaluate', {
      expression: `(window.SPRITES[${JSON.stringify(fichier)}]||'').length`,
      returnByValue: true,
    });
    const n = taille.result?.result?.value || 0;
    if (!n) return '';
    let s = '';
    for (let i = 0; i < n; i += CHUNK) {
      const part = await envoyer('Runtime.evaluate', {
        expression: `(window.SPRITES[${JSON.stringify(fichier)}]||'')`
          + `.slice(${i}, ${i + CHUNK})`,
        returnByValue: true,
      });
      s += part.result?.result?.value || '';
    }
    return s;
  };

  for (const p of paires) {
    const data = await lire(p.file);
    if (!data.startsWith('data:image/png;base64,')) {
      console.log(`  ${p.file} : ÉCHEC (aucune image)`);
      continue;
    }
    const buf = Buffer.from(data.slice('data:image/png;base64,'.length), 'base64');
    const out = join(DEST, p.id + '.png');
    writeFileSync(out, buf);
    console.log(`  ${p.id}.png  ${(buf.length / 1024).toFixed(1)} Ko`);
  }
  ws.close();
  console.log('\nSprites écrits dans assets/sprites/.');
} catch (e) {
  console.error('\nÉchec :', e.message);
  process.exitCode = 1;
} finally {
  nettoyer();
}
