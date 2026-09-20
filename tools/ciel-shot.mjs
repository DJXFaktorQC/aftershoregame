/**
 * Capture le ciel en vol et MESURE sa couleur.
 *
 *   node tools/ciel-shot.mjs
 *
 * nebuleuse-test prouve que les dégradés sont posés ; il ne prouve pas que
 * l'écran a changé. Ici on rend vraiment le jeu, puis on compte la saturation
 * des pixels du fond : « je trouve ça plus coloré » n'est pas une mesure.
 *
 * Le plan profond défile à 0.10 : on déplace la caméra très loin entre deux
 * prises, sinon les deux images sont identiques et la comparaison ne dit rien.
 */
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const CDP = 9391;

const ch = spawn(CHROME, ['--headless=new', '--disable-gpu-sandbox', '--use-gl=swiftshader',
  '--window-size=420,900', `--remote-debugging-port=${CDP}`,
  '--user-data-dir=D:/DEV/Void Hauler Game/.chrome-ciel',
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
  return r.result?.result?.value;
};
await new Promise((r) => ws.addEventListener('open', r));
await cmd('Runtime.enable'); await cmd('Page.enable');
await new Promise((r) => setTimeout(r, 2500));

// L'intro se joue au premier lancement et masque tout : la sauter, sinon on
// ne photographie qu'une image de présentation.
await ev("document.querySelector('[data-intro-skip]')?.click()");
await new Promise((r) => setTimeout(r, 900));

// Lancer une collecte : c'est le mode où l'on regarde le ciel le plus
// longtemps, et celui que le joueur voit en premier.
await ev("document.getElementById('btn-play')?.click()");
await new Promise((r) => setTimeout(r, 2000));

// Le jeu n'expose aucun objet global : on constate l'état de vol par l'écran
// lui-même — les commandes de vol apparaissent quand la run démarre.
const enVol = await ev(
  "!document.getElementById('game-controls')?.classList.contains('hidden')");
console.log('  en vol :', enVol ? 'oui' : 'NON — la run n a pas démarré');

/**
 * De combien le ciel s'ÉCARTE-T-IL du vide nu ?
 *
 * Première version fautive : elle mesurait l'écart entre canaux R, V et B et
 * annonçait « 99,9 % de pixels colorés » sur un ciel entièrement plat — le
 * vide d'AFTERSHORE est déjà bleu, donc tout pixel de fond paraissait
 * coloré. La mesure décrivait la couleur de base, pas les nébuleuses.
 *
 * Ce qu'on mesure ici : la distance de chaque pixel sombre au bleu du vide.
 * Un ciel sans nébuleuse donne ~0 ; un voile visible écarte de 15 ou plus.
 */
const MESURE = `(() => {
  const cv = document.getElementById('game');
  const c = cv.getContext('2d');
  const d = c.getImageData(0, 0, cv.width, Math.floor(cv.height * 0.45)).data;
  const VIDE = [4, 16, 31];
  let n = 0, somme = 0, marques = 0, pic = 0;
  for (let i = 0; i < d.length; i += 4) {
    const p = [d[i], d[i+1], d[i+2]];
    // Uniquement le fond : on écarte tout ce qui brille (étoiles, HUD,
    // vaisseau, butin), qui n'a rien à voir avec la couleur du ciel.
    if (Math.max(...p) > 90) continue;
    const dist = Math.hypot(p[0]-VIDE[0], p[1]-VIDE[1], p[2]-VIDE[2]);
    n++; somme += dist;
    if (dist > pic) pic = dist;
    if (dist >= 12) marques++;   // seuil de perception mesuré
  }
  return { n, moyen: n ? somme / n : 0, pic, part: n ? marques / n : 0 };
})()`;

/**
 * Faire voler le vaisseau pour de bon : le jeu n'expose pas sa caméra, alors
 * on pousse le stick au doigt, comme un joueur. Le plan profond défile à
 * 0.10 — il faut parcourir beaucoup de terrain pour changer de tuile.
 */
async function voler(ms, angle) {
  const dx = Math.round(Math.cos(angle) * 60), dy = Math.round(Math.sin(angle) * 60);
  const base = await ev(`(() => {
    const r = document.getElementById('game').getBoundingClientRect();
    return { x: Math.round(r.left + r.width * 0.28), y: Math.round(r.top + r.height * 0.82) };
  })()`);
  const pt = (type, x, y) => cmd('Input.dispatchTouchEvent', {
    type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }],
  });
  await pt('touchStart', base.x, base.y);
  await pt('touchMove', base.x + dx, base.y + dy);
  await new Promise((r) => setTimeout(r, ms));
  await pt('touchEnd', 0, 0);
  await new Promise((r) => setTimeout(r, 400));
}

const prises = [];
for (const [nom, ms, angle] of [['a', 0, 0], ['b', 4000, -0.6], ['c', 4000, 2.4]]) {
  if (ms) await voler(ms, angle);
  const m = await ev(MESURE);
  prises.push({ nom, ...m });
  await cmd('Page.captureScreenshot', { format: 'png' });   // premier rendu jeté
  await new Promise((r) => setTimeout(r, 200));
  const s = await cmd('Page.captureScreenshot', { format: 'png' });
  writeFileSync(`tools/_ciel-${nom}.png`, Buffer.from(s.result.data, 'base64'));
  console.log(`  ${nom} · fond ${String(m.n).padStart(6)} px` +
    ` · écart au vide : moyen ${m.moyen.toFixed(1)} pic ${m.pic.toFixed(0)}` +
    ` · nuageux ${(m.part * 100).toFixed(1)} %`);
}

ws.close(); ch.kill();

const pic = Math.max(...prises.map((p) => p.pic));
const part = prises.reduce((s, p) => s + p.part, 0) / prises.length;
console.log(`\n  pic d'écart au vide : ${pic.toFixed(0)} · surface nuageuse : ${(part * 100).toFixed(1)} %`);
console.log('  captures : tools/_ciel-a.png · _ciel-b.png · _ciel-c.png');

// Le ciel doit rester coloré. Sous 30 % de surface nuageuse il repassait
// presque plat — c'était le reproche de départ, et deux réglages successifs
// (rayon, puis opacité) l'ont ramené sans que la moyenne d'écart le montre.
// Au-delà de 75 %, le décor deviendrait une purée qui noie le butin.
const ko = part < 0.30 || part > 0.75 || pic < 40;
console.log(ko
  ? `\nCIEL À REVOIR — nuageux ${(part * 100).toFixed(1)} % (30-75 attendu), pic ${pic.toFixed(0)} (≥ 40)`
  : '\nciel coloré : vérifié à l\'écran');
process.exit(ko ? 1 : 0);
