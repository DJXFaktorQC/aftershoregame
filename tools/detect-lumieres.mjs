/**
 * Détecte les petites lumières de coque sur un portrait de vaisseau.
 *
 *   node tools/detect-lumieres.mjs scout
 *
 * Objectif : passer d'un scintillement d'ensemble — une copie filtrée de
 * l'image dont on fait varier l'opacité — à des lumières animées une par une.
 * Pour ça il faut leurs COORDONNÉES, que le navigateur ne peut pas déduire :
 * une image est une grille de pixels, il n'y voit pas « douze lumières ».
 *
 * La méthode : isoler les pixels chauds et vifs (les témoins orange, pas les
 * grands néons bleus), les regrouper par contiguïté, et ne garder que les
 * taches de taille plausible. Le résultat est un petit tableau de positions
 * en pourcentage, que le garage pourra placer par-dessus le portrait.
 */
import { spawn } from 'node:child_process';
import { writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ship = process.argv[2] || 'scout';
const src = `/assets/ships/${ship}.webp`;
if (!existsSync(join(ROOT, 'assets', 'ships', ship + '.webp'))) {
  console.error(`Portrait introuvable : ${ship}`);
  process.exit(1);
}

const CDP = 9423;
const ch = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',
  ['--headless=new', '--disable-gpu-sandbox', '--use-gl=swiftshader',
   `--remote-debugging-port=${CDP}`,
   '--user-data-dir=' + join(ROOT, '.chrome-det'),
   'http://localhost:5173/index.html'], { stdio: 'ignore' });

let cible = null;
for (let i = 0; i < 40 && !cible; i++) {
  await new Promise((r) => setTimeout(r, 500));
  try {
    const l = await fetch(`http://127.0.0.1:${CDP}/json/list`).then((r) => r.json());
    cible = l.find((x) => x.type === 'page' && x.url.includes('index'));
  } catch { /* pas encore prêt */ }
}
if (!cible) { console.error('Chrome ne répond pas.'); process.exit(1); }

const ws = new WebSocket(cible.webSocketDebuggerUrl);
let id = 0; const att = new Map();
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id && att.has(m.id)) { att.get(m.id)(m); att.delete(m.id); }
});
const cmd = (me, p) => new Promise((r) => {
  const n = ++id; att.set(n, r); ws.send(JSON.stringify({ id: n, method: me, params: p }));
});
const ev = async (x) => {
  const r = await cmd('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true });
  if (r.result?.exceptionDetails) {
    throw new Error(String(r.result.exceptionDetails.exception?.description || '').slice(0, 200));
  }
  return r.result?.result?.value;
};
await new Promise((r) => ws.addEventListener('open', r));
await cmd('Runtime.enable');
await new Promise((r) => setTimeout(r, 2200));

const taches = await ev(`(async () => {
  const img = new Image();
  img.src = '${src}';
  await img.decode();
  const N = 200;                       // grille d'analyse, suffisante et rapide
  const c = document.createElement('canvas');
  c.width = N; c.height = N;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(img, 0, 0, N, N);
  const d = x.getImageData(0, 0, N, N).data;

  // Un point lumineux : vif et opaque, quelle que soit sa TEINTE.
  //
  // Le premier filtre ne cherchait que des tons chauds : il trouvait les
  // témoins orange du Scout, mais rendait zéro sur le Hornet et le Raptor,
  // dont toute la coque est violette, et sur le Mammoth, vert. La couleur ne
  // peut pas servir de critère quand chaque lignée a la sienne.
  //
  // On garde donc la LUMINOSITÉ, et c'est la forme de la tache — mesurée
  // plus bas — qui distingue un témoin ponctuel d'une longue bande néon.
  const vif = (i) => {
    const R = d[i], G = d[i + 1], B = d[i + 2], A = d[i + 3];
    if (A < 200) return false;
    const max = Math.max(R, G, B);
    const min = Math.min(R, G, B);
    // Lumineux ET coloré : écarte les reflets blancs du métal, qui sont
    // clairs mais gris.
    return max > 175 && (max - min) > 45;
  };

  // Regroupement par contiguïté : chaque tache devient une lumière.
  const vu = new Uint8Array(N * N);
  const out = [];
  for (let p = 0; p < N * N; p++) {
    if (vu[p] || !vif(p * 4)) continue;
    let sx = 0, sy = 0, n = 0;
    let minx = N, maxx = 0, miny = N, maxy = 0;
    const pile = [p];
    vu[p] = 1;
    while (pile.length) {
      const q = pile.pop();
      const qx = q % N, qy = (q / N) | 0;
      sx += qx; sy += qy; n++;
      if (qx < minx) minx = qx;
      if (qx > maxx) maxx = qx;
      if (qy < miny) miny = qy;
      if (qy > maxy) maxy = qy;
      for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
        const nx = qx + dx, ny = qy + dy;
        if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
        const r = ny * N + nx;
        if (vu[r] || !vif(r * 4)) continue;
        vu[r] = 1;
        pile.push(r);
      }
    }
    // La FORME décide, pas la couleur. Une bande néon est longue et fine :
    // son rapport longueur/largeur trahit ce qu'elle est. Un témoin, lui,
    // est ramassé. On écarte aussi les taches minuscules (bruit de
    // compression) et les très grandes (aplats lumineux).
    const l = maxx - minx + 1;
    const h = maxy - miny + 1;
    const allonge = Math.max(l, h) / Math.max(1, Math.min(l, h));
    if (n >= 3 && n <= 150 && allonge <= 2.6) {
      out.push({
        x: Math.round((sx / n) / N * 1000) / 10,
        y: Math.round((sy / n) / N * 1000) / 10,
        n,
      });
    }
  }
  // Les plus grosses d'abord : ce sont les plus visibles, et on plafonne.
  out.sort((a, b) => b.n - a.n);
  return JSON.stringify(out.slice(0, 26));
})()`);

ws.close(); ch.kill();

const liste = JSON.parse(taches);
console.log(`  ${ship} : ${liste.length} lumières détectées`);
for (const t of liste.slice(0, 8)) {
  console.log(`    ${String(t.x).padStart(5)}% ${String(t.y).padStart(5)}%   ${t.n} px`);
}
if (liste.length > 8) console.log(`    … et ${liste.length - 8} autres`);

writeFileSync(join(ROOT, 'tools', `_lum-${ship}.json`),
  JSON.stringify(liste.map((t) => [t.x, t.y])));
console.log(`\n  tools/_lum-${ship}.json écrit`);
