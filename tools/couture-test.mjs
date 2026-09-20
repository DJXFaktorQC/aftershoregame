/**
 * La tuile du ciel se raccorde-t-elle à elle-même ?
 *
 *   node tools/couture-test.mjs
 *
 * Le ciel est un damier : la colonne de droite d'une tuile touche la colonne
 * de gauche de la suivante. Si les deux ne se ressemblent pas, la jointure
 * se lit comme une ligne droite en travers de l'espace — et une droite
 * parfaite dans un ciel se remarque immédiatement.
 *
 * On repeint donc la tuile hors ligne, avec la vraie fonction du jeu, et on
 * compare bord à bord. Une capture d'écran ne suffisait pas : j'y voyais une
 * diagonale sans pouvoir dire si elle venait de la couture ou d'un voile.
 */
import { spawn } from 'node:child_process';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const CDP = 9393;

const ch = spawn(CHROME, ['--headless=new', '--disable-gpu-sandbox', '--use-gl=swiftshader',
  '--window-size=420,900', `--remote-debugging-port=${CDP}`,
  '--user-data-dir=D:/DEV/Void Hauler Game/.chrome-couture',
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
const cmd = (methode, params) => new Promise((res) => {
  const n = ++id; att.set(n, res);
  ws.send(JSON.stringify({ id: n, method: methode, params }));
});
const ev = async (expr) => {
  const r = await cmd('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.result?.exceptionDetails) {
    console.error('  erreur JS :', r.result.exceptionDetails.text,
      r.result.exceptionDetails.exception?.description || '');
    return null;
  }
  return r.result?.result?.value;
};
await new Promise((r) => ws.addEventListener('open', r));
await cmd('Runtime.enable');
await new Promise((r) => setTimeout(r, 2500));

// On mesure la tuile RÉELLEMENT utilisée par le jeu, pas une reconstruction :
// le rendu garde ses couches, et une copie du code pourrait diverger.
const m = await ev(`(async () => {
  const { Renderer } = await import('/src/render/Renderer.js');
  const cv = document.createElement('canvas');
  cv.width = 420; cv.height = 900;
  const r = new Renderer(cv.getContext('2d'), { w: 420, h: 900 });
  const couche = r.couches[0];                 // le plan profond
  if (!couche || !couche.image) return { erreur: 'pas de tuile' };
  const T = couche.cfg.tuile;
  const c = couche.image.getContext('2d');
  const px = c.getImageData(0, 0, T, T).data;
  const at = (x, y) => { const i = (y * T + x) * 4; return [px[i], px[i+1], px[i+2]]; };

  // Écart moyen entre les colonnes qui se touchent, et entre les lignes.
  let cols = 0, lignes = 0, picC = 0, picL = 0;
  for (let y = 0; y < T; y++) {
    const a = at(0, y), b = at(T - 1, y);
    const d = Math.hypot(a[0]-b[0], a[1]-b[1], a[2]-b[2]);
    cols += d; if (d > picC) picC = d;
  }
  for (let x = 0; x < T; x++) {
    const a = at(x, 0), b = at(x, T - 1);
    const d = Math.hypot(a[0]-b[0], a[1]-b[1], a[2]-b[2]);
    lignes += d; if (d > picL) picL = d;
  }

  // Repère : de combien deux colonnes VOISINES diffèrent-elles à l'intérieur
  // de la tuile ? C'est le bruit normal du dégradé. La couture doit rester
  // du même ordre — sinon c'est une marche, pas une transition.
  let interne = 0;
  for (let y = 0; y < T; y++) {
    const a = at(Math.floor(T/2), y), b = at(Math.floor(T/2) + 1, y);
    interne += Math.hypot(a[0]-b[0], a[1]-b[1], a[2]-b[2]);
  }
  return { T, cols: cols/T, lignes: lignes/T, picC, picL, interne: interne/T };
})()`);

ws.close(); ch.kill();

if (!m || m.erreur) { console.error('mesure impossible :', m?.erreur || 'aucune donnée'); process.exit(1); }

console.log(`  tuile ${m.T}px`);
console.log(`  écart bord gauche/droit : ${m.cols.toFixed(2)} (pic ${m.picC.toFixed(1)})`);
console.log(`  écart bord haut/bas     : ${m.lignes.toFixed(2)} (pic ${m.picL.toFixed(1)})`);
console.log(`  bruit interne (repère)  : ${m.interne.toFixed(2)}`);

// Une couture passe inaperçue si elle ne dépasse pas le grain du dégradé
// lui-même, avec un peu de marge pour les étoiles posées près du bord.
const seuil = Math.max(1.5, m.interne * 3);
const ko = m.cols > seuil || m.lignes > seuil;
console.log(ko
  ? `\nCOUTURE VISIBLE — écart au-delà de ${seuil.toFixed(2)}`
  : `\ncouture invisible (seuil ${seuil.toFixed(2)})`);
process.exit(ko ? 1 : 0);
