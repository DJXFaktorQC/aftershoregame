/**
 * La souris fait-elle vraiment agir le jeu ? (bout en bout)
 *
 *   node tools/souris-jeu-test.mjs      (serveur de dev lancé)
 *
 * souris-input-test.mjs prouve la souris au niveau Input. Ici on vérifie le
 * CÂBLAGE dans la vraie boucle de jeu :
 *  (a) clic gauche loin du vaisseau le met en mouvement ;
 *  (b) en patrouille, clic droit déclenche le canon ;
 *  (c) hors patrouille, clic droit ne déclenche rien.
 * On dispatche de vrais PointerEvent sur le canvas (mêmes handlers que la
 * vraie souris).
 */
import { spawn } from 'node:child_process';
import { rmSync } from 'node:fs';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const CDP = 9421;
try { rmSync('D:/DEV/Void Hauler Game/.chrome-souris', { recursive: true, force: true }); } catch {}

const ch = spawn(CHROME, ['--headless=new', '--disable-gpu-sandbox', '--use-gl=swiftshader',
  '--window-size=1280,720', `--remote-debugging-port=${CDP}`,
  '--user-data-dir=D:/DEV/Void Hauler Game/.chrome-souris',
  'http://localhost:5173/index.html'], { stdio: 'ignore' });

let cible = null;
for (let i = 0; i < 40 && !cible; i++) {
  await new Promise((r) => setTimeout(r, 500));
  try {
    const l = await fetch(`http://127.0.0.1:${CDP}/json/list`).then((r) => r.json());
    cible = l.find((x) => x.type === 'page' && x.url.includes('index'));
  } catch {}
}
if (!cible) { console.error('Chrome ne répond pas — serveur lancé ?'); process.exit(1); }

const ws = new WebSocket(cible.webSocketDebuggerUrl);
let id = 0; const att = new Map(); const erreurs = [];
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id && att.has(m.id)) { att.get(m.id)(m); att.delete(m.id); }
  if (m.method === 'Runtime.exceptionThrown') {
    erreurs.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
  }
});
const cmd = (me, p) => new Promise((res) => { const n = ++id; att.set(n, res);
  ws.send(JSON.stringify({ id: n, method: me, params: p })); });
const ev = async (x) => { const r = await cmd('Runtime.evaluate',
  { expression: x, returnByValue: true, awaitPromise: true }); return r.result?.result?.value; };
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

await new Promise((r) => ws.addEventListener('open', r));
await cmd('Runtime.enable'); await cmd('Page.enable');
await cmd('Page.addScriptToEvaluateOnNewDocument', { source:
  `localStorage.setItem('voidhauler.save.v1', JSON.stringify({version:1,credits:5000,ship:'scout',ownedShips:['scout'],pret:null,campagne:0,introSeen:true}));` });
await cmd('Page.reload', {}); await pause(2600);
await ev("document.querySelector('[data-intro-skip]')?.click()"); await pause(500);

let echecs = 0;
const verifier = (nom, ok, detail) => {
  if (ok) { console.log(`  ok   ${nom} — ${detail}`); return; }
  console.error(`  ÉCHEC ${nom} — ${detail}`); echecs++;
};

// Dispatche un PointerEvent souris sur le canvas, à un point écran donné.
// buttons : masque (1 = gauche, 2 = droit, 3 = les deux).
const souris = (type, sx, sy, button, buttons) => ev(`(()=>{
  const c = window.VH.canvas;
  const r = c.getBoundingClientRect();
  const e = new PointerEvent(${JSON.stringify(type)}, {
    pointerType:'mouse', button:${button}, buttons:${buttons},
    clientX: r.left + ${sx}, clientY: r.top + ${sy}, bubbles:true, cancelable:true });
  (${type === 'pointerup' ? 'window' : 'c'}).dispatchEvent(e);
  return true;
})()`);

// --- (a) clic gauche loin du vaisseau → mouvement ---------------------------
await ev("window.VH.play()"); await pause(600);
// Position écran du vaisseau, et un point loin à droite.
const pos = await ev(`(()=>{const s = window.VH.cam.toScreen(window.VH.game.player.x, window.VH.game.player.y, window.VH.view);
  return { x: Math.round(s.x), y: Math.round(s.y) };})()`);
const v0 = await ev("Math.round(window.VH.game.player.speed)");
await souris('pointerdown', pos.x + 300, pos.y, 0, 1);
await pause(700);
const v1 = await ev("Math.round(window.VH.game.player.speed)");
await souris('pointerup', pos.x + 300, pos.y, 0, 0);
verifier('(a) clic gauche met le vaisseau en mouvement', v1 > v0 + 5, `vitesse ${v0} -> ${v1}`);

// --- (c) hors patrouille, clic droit ne fait RIEN (ni tir, ni orientation) --
// Vaisseau à l'arrêt, cap figé : hors patrouille, tenir le clic droit à 90°
// du cap ne doit ni tirer ni faire pivoter le vaisseau.
await ev(`(()=>{const p=window.VH.game.player; p.vx=0; p.vy=0; p.heading=-Math.PI/2; window.VH.game.bullets.length=0;})()`);
const cap0 = await ev("window.VH.game.player.heading");
// Curseur à droite du vaisseau (cap 0), à 90° du cap actuel (-PI/2).
await souris('pointerdown', pos.x + 120, pos.y, 2, 2);
await pause(600);
const horsPat = await ev("window.VH.game.bullets.filter(b=>b.ami).length");
const cap1 = await ev("window.VH.game.player.heading");
await souris('pointerup', pos.x + 120, pos.y, 2, 0);
verifier('(c) clic droit hors patrouille : aucun tir', horsPat === 0, `${horsPat} balle(s) amie(s)`);
verifier('(c) clic droit hors patrouille : pas d\'orientation', Math.abs(cap1 - cap0) < 0.01,
  `cap ${cap0.toFixed(2)} -> ${cap1.toFixed(2)}`);

// --- (b) en patrouille, clic droit déclenche le canon -----------------------
await ev("window.VH.game.abandonRun(); window.VH.screens.show('menu')"); await pause(300);
// La patrouille exige l'AEGIS et un niveau suffisant : sans ça l'écran est
// verrouillé (comme dans canon-test.mjs).
await ev(`(()=>{const V=window.VH;
  if(!V.save.data.ownedShips.includes('aegis')) V.save.data.ownedShips.push('aegis');
  V.save.data.xp = 999999; V.save.save();})()`);
await ev("document.getElementById('btn-gardian').click()"); await pause(700);
await ev("document.querySelector('[data-gardian-start]').click()"); await pause(2000);
// Poser un drone droit devant pour donner une cible, et vider les balles.
await ev(`(()=>{const g=window.VH.game, p=g.player; g.mines.length=0; g.drones.length=0; g.bullets.length=0;
  g.drones.push({kind:'drone', x:p.x+Math.cos(p.heading)*260, y:p.y+Math.sin(p.heading)*260,
    vx:0, vy:0, r:14, mass:6, hp:6, hpMax:6, heading:0, state:'patrol', patrolAngle:0,
    patrolTimer:9, cooldown:99, chaseTime:0, rest:0, strafe:1, alertPulse:0, hitFlash:0});
  return true;})()`);
const posP = await ev(`(()=>{const s=window.VH.cam.toScreen(window.VH.game.player.x, window.VH.game.player.y, window.VH.view);
  return { x: Math.round(s.x), y: Math.round(s.y) };})()`);
// Clic droit maintenu ~1 s (on renvoie l'événement plusieurs fois car le
// masque buttons doit rester présent ; ici un seul down suffit car fireMouse
// tient jusqu'au up).
await souris('pointerdown', posP.x + 50, posP.y, 2, 2);
await pause(1100);
const enPat = await ev("window.VH.game.bullets.filter(b=>b.ami).length");
await souris('pointerup', posP.x + 50, posP.y, 2, 0);
verifier('(b) clic droit en patrouille déclenche le canon', enPat > 0, `${enPat} balle(s) amie(s)`);

verifier('aucune exception JavaScript', erreurs.length === 0, erreurs[0] || 'console propre');

ws.close(); ch.kill();
console.log('');
process.exit(echecs ? 1 : 0);
