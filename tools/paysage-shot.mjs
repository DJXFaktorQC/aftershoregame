/**
 * Le jeu remplit-il l'écran en paysage 16:9 ?
 *
 *   node tools/paysage-shot.mjs      (serveur de dev lancé : npm run dev)
 *
 * Depuis le passage au jeu web PC, le canvas doit occuper tout l'écran large,
 * et plus une bande portrait centrée dans du noir. Ce shot ouvre Chrome en
 * 1280×720, mesure le ratio de la vue réelle et la taille du canvas, et
 * capture une image pour l'œil.
 *
 * On vérifie aussi un écran in-game : les boutons du HUD (coupe-rayon) doivent
 * rester DANS l'écran en paysage, pas s'ancrer hors cadre.
 */
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const CDP = 9418;
const W = 1280, H = 720;

const ch = spawn(CHROME, ['--headless=new', '--disable-gpu-sandbox', '--use-gl=swiftshader',
  `--window-size=${W},${H}`, `--remote-debugging-port=${CDP}`,
  '--user-data-dir=D:/DEV/Void Hauler Game/.chrome-paysage',
  'http://localhost:5173/index.html'], { stdio: 'ignore' });

let cible = null;
for (let i = 0; i < 40 && !cible; i++) {
  await new Promise((r) => setTimeout(r, 500));
  try {
    const l = await fetch(`http://127.0.0.1:${CDP}/json/list`).then((r) => r.json());
    cible = l.find((x) => x.type === 'page' && x.url.includes('index'));
  } catch { /* pas prêt */ }
}
if (!cible) { console.error('Chrome ne répond pas — serveur de dev lancé ?'); process.exit(1); }

const ws = new WebSocket(cible.webSocketDebuggerUrl);
let id = 0; const att = new Map(); const erreurs = [];
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id && att.has(m.id)) { att.get(m.id)(m); att.delete(m.id); }
  if (m.method === 'Runtime.exceptionThrown') {
    erreurs.push(m.params.exceptionDetails.exception?.description
      || m.params.exceptionDetails.text);
  }
});
const cmd = (me, p) => new Promise((res) => {
  const n = ++id; att.set(n, res);
  ws.send(JSON.stringify({ id: n, method: me, params: p }));
});
const ev = async (x) => {
  const r = await cmd('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true });
  if (r.result?.exceptionDetails) {
    return { __erreur: String(r.result.exceptionDetails.exception?.description || '').slice(0, 200) };
  }
  return r.result?.result?.value;
};
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

await new Promise((r) => ws.addEventListener('open', r));
await cmd('Runtime.enable'); await cmd('Page.enable');

// Un joueur qui a déjà vu l'intro : on va droit au menu puis au jeu.
await cmd('Page.addScriptToEvaluateOnNewDocument', {
  source: `localStorage.setItem('voidhauler.save.v1', JSON.stringify({
    version: 1, credits: 5000, ship: 'scout', ownedShips: ['scout'],
    pret: null, campagne: 0, introSeen: true,
  }));`,
});
await cmd('Page.reload', {});
await pause(2600);
// Au cas où une intro reste affichée : la passer.
await ev("document.querySelector('[data-intro-skip]')?.click()");
await pause(600);

let echecs = 0;
const verifier = (nom, ok, detail) => {
  if (ok) { console.log(`  ok   ${nom} — ${detail}`); return; }
  console.error(`  ÉCHEC ${nom} — ${detail}`);
  echecs++;
};

// --- la vue est-elle en paysage ? -------------------------------------------
const vue = await ev(`(() => {
  const v = window.VH.view, c = window.VH.canvas;
  return { w: v.w, h: v.h, ratio: v.w / v.h, cw: c.width, ch: c.height };
})()`);
console.log(`\n  vue ${vue.w}×${vue.h} (ratio ${vue.ratio.toFixed(2)}) · canvas ${vue.cw}×${vue.ch}`);
verifier('la vue est en paysage', vue.ratio > 1.4,
  `ratio ${vue.ratio.toFixed(2)} (> 1.4 attendu)`);
verifier('le canvas occupe la largeur', vue.cw >= 1200, `canvas ${vue.cw}px de large`);

// Capture du menu en paysage.
{
  await cmd('Page.captureScreenshot', { format: 'png' });
  await pause(150);
  const s = await cmd('Page.captureScreenshot', { format: 'png' });
  writeFileSync('tools/_paysage-menu.png', Buffer.from(s.result.data, 'base64'));
}

// --- un écran in-game : le HUD reste dans le cadre --------------------------
await ev("window.VH.play()");
await pause(900);
// Forcer l'affichage du coupe-rayon pour tester son placement.
await ev("window.VH.screens.setBeamVisible(true)");
await pause(200);
const hud = await ev(`(() => {
  const b = document.getElementById('beam-module');
  if (!b) return { ok: false };
  const r = b.getBoundingClientRect();
  return { hidden: b.classList.contains('hidden'),
           x: r.x, y: r.y, w: r.width, h: r.height,
           iw: window.innerWidth, ih: window.innerHeight };
})()`);
verifier('le coupe-rayon est dans l\'écran',
  hud.x >= 0 && hud.x + hud.w <= hud.iw && hud.y >= 0 && hud.y + hud.h <= hud.ih,
  `x ${Math.round(hud.x)} y ${Math.round(hud.y)} (écran ${hud.iw}×${hud.ih})`);

// Le bouton d'action (souffle/canon) : le moteur ne l'affiche qu'en patrouille
// ou en course, jamais en expédition de collecte. On teste donc son PLACEMENT
// calculé par Screens.placerBulles() — c'est lui qui le positionne en JS à
// partir de innerWidth — en le rendant visible et en appelant placerBulles
// directement, sans dépendre de la frame de jeu (qui le remasquerait).
const fire = await ev(`(() => {
  const b = document.getElementById('btn-fire');
  if (!b) return { ok: false };
  b.classList.remove('hidden');
  window.VH.screens.placerBulles();
  const r = b.getBoundingClientRect();
  return { x: r.x, y: r.y, w: r.width, h: r.height,
           iw: window.innerWidth, ih: window.innerHeight };
})()`);
verifier('le bouton d\'action tient dans l\'écran paysage',
  fire.x >= 0 && fire.x + fire.w <= fire.iw && fire.y >= 0 && fire.y + fire.h <= fire.ih,
  `x ${Math.round(fire.x)} y ${Math.round(fire.y)} ${fire.w}×${fire.h} (écran ${fire.iw}×${fire.ih})`);

{
  await cmd('Page.captureScreenshot', { format: 'png' });
  await pause(150);
  const s = await cmd('Page.captureScreenshot', { format: 'png' });
  writeFileSync('tools/_paysage-jeu.png', Buffer.from(s.result.data, 'base64'));
}

verifier('aucune exception JavaScript', erreurs.length === 0,
  erreurs[0] || 'console propre');

ws.close(); ch.kill();
console.log('\n  captures : tools/_paysage-menu.png · tools/_paysage-jeu.png');
process.exit(echecs ? 1 : 0);
