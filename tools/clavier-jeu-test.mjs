/**
 * Les touches d'action font-elles vraiment agir le jeu ? (bout en bout)
 *
 *   node tools/clavier-jeu-test.mjs      (serveur de dev lancé)
 *
 * clavier-action-test.mjs prouve les edges au niveau Input. Ici on vérifie le
 * CÂBLAGE dans la vraie boucle de jeu : Échap met en pause, K coupe le rayon.
 * On envoie de vrais évènements clavier via CDP (Input.dispatchKeyEvent).
 */
import { spawn } from 'node:child_process';
import { rmSync } from 'node:fs';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const CDP = 9420;
try { rmSync('D:/DEV/Void Hauler Game/.chrome-clav', { recursive: true, force: true }); } catch {}

const ch = spawn(CHROME, ['--headless=new', '--disable-gpu-sandbox', '--use-gl=swiftshader',
  '--window-size=1280,720', `--remote-debugging-port=${CDP}`,
  '--user-data-dir=D:/DEV/Void Hauler Game/.chrome-clav',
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

// Envoie une vraie frappe (down + up) au document.
const touche = async (key, code) => {
  await cmd('Input.dispatchKeyEvent', { type: 'keyDown', key, code });
  await pause(40);
  await cmd('Input.dispatchKeyEvent', { type: 'keyUp', key, code });
};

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

// --- K coupe le rayon tracteur ---------------------------------------------
await ev("window.VH.play()"); await pause(700);
const avant = await ev("window.VH.game.state");
await touche('k', 'KeyK');
await pause(120);
const coupe = await ev("window.VH.game.tractor?.coupe || 0");
verifier('K coupe le rayon tracteur', coupe > 0, `coupe = ${coupe} s (état ${avant})`);

// --- Échap met en pause -----------------------------------------------------
await touche('Escape', 'Escape');
await pause(150);
const etat = await ev("({ state: window.VH.game.state, ecran: window.VH.screens.current })");
verifier('Échap met le jeu en pause', etat.ecran === 'pause', `écran = ${etat.ecran}, état = ${etat.state}`);

verifier('aucune exception JavaScript', erreurs.length === 0, erreurs[0] || 'console propre');

ws.close(); ch.kill();
console.log('');
process.exit(echecs ? 1 : 0);
