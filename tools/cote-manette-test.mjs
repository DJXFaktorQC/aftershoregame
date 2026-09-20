/**
 * Le côté de manette est un réglage : tout le suit-il vraiment ?
 *
 *   node tools/cote-manette-test.mjs
 *
 * Le joueur choisit dans les options si la manette est à gauche ou à droite.
 * Le stick suit — mais tout ce qui l'entoure doit suivre aussi : les bulles
 * de bonus se placent le long du stick, et le module du rayon se place en
 * face. Un élément resté en arrière se retrouve sous le pouce de pilotage,
 * ou hors d'atteinte.
 *
 * Le module vivait justement sur des positions CSS fixes : en basculant la
 * manette à droite, il restait planté sous elle.
 *
 * Nécessite le serveur de dev : npm run dev
 */
import { spawn } from 'node:child_process';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const CDP = 9397;
const W = 420, H = 900;

const ch = spawn(CHROME, ['--headless=new', '--disable-gpu-sandbox', '--use-gl=swiftshader',
  `--remote-debugging-port=${CDP}`,
  '--user-data-dir=D:/DEV/Void Hauler Game/.chrome-cote',
  'http://localhost:5173/index.html'], { stdio: 'ignore' });
const fin = (c) => { try { ch.kill(); } catch { /* déjà mort */ } process.exit(c); };

let cible = null;
for (let i = 0; i < 40 && !cible; i++) {
  await new Promise((r) => setTimeout(r, 500));
  try {
    const l = await fetch(`http://127.0.0.1:${CDP}/json/list`).then((r) => r.json());
    cible = l.find((x) => x.type === 'page' && x.url.includes('index'));
  } catch { /* pas prêt */ }
}
if (!cible) { console.error('Chrome ne répond pas — serveur de dev lancé ?'); fin(1); }

const ws = new WebSocket(cible.webSocketDebuggerUrl);
let id = 0; const att = new Map();
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id && att.has(m.id)) { att.get(m.id)(m); att.delete(m.id); }
});
const cmd = (m, p) => new Promise((res) => {
  const n = ++id; att.set(n, res);
  ws.send(JSON.stringify({ id: n, method: m, params: p }));
});
const ev = async (x) => (await cmd('Runtime.evaluate',
  { expression: x, returnByValue: true, awaitPromise: true })).result?.result?.value;
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

await new Promise((r) => ws.addEventListener('open', r));
await cmd('Runtime.enable'); await cmd('Page.enable');
await cmd('Emulation.setDeviceMetricsOverride',
  { width: W, height: H, deviceScaleFactor: 1, mobile: true });
await pause(2500);

let echecs = 0;
const verifier = (nom, ok, detail) => {
  if (ok) { console.log(`  ok   ${nom} — ${detail}`); return; }
  console.error(`  ÉCHEC ${nom} — ${detail}`);
  echecs++;
};

// Trois consommables en stock, sinon aucune bulle n'existe.
await ev(`(() => {
  const s = window.VH.game.save.data;
  s.consumables = { nitro: 3, decoy: 3, repulse: 3 };
  return true;
})()`);
await ev("document.getElementById('btn-play')?.click()");
await pause(1800);
await ev("document.querySelector('#screen-lesson button, .lesson-ok')?.click()");
await pause(500);

if (await ev('window.VH.game.state') !== 'playing') {
  console.error('Impossible de lancer une expédition.'); fin(1);
}

/** Bascule le réglage et relit toute la géométrie du HUD. */
async function mesurer(cote) {
  await ev(`(() => {
    const V = window.VH;
    V.save.settings.stick = 'fixed';
    V.save.settings.stickSide = '${cote}';
    V.save.save();
    V.screens.onStickMode && V.screens.onStickMode();
    V.screens.applyHanded();
    V.screens.refreshConsumables(true);
    return true;
  })()`);
  await pause(500);
  return ev(`(() => {
    const a = window.VH.game.input.anchor;
    const bulles = [...document.querySelectorAll('#consumables .item-btn')].map((b) => {
      const r = b.getBoundingClientRect();
      return { id: b.dataset.use, x: r.left + r.width / 2, y: r.top + r.height / 2,
               l: r.left, r: r.right, t: r.top, b: r.bottom };
    });
    const m = document.getElementById('beam-module');
    const rm = m.getBoundingClientRect();
    return {
      stick: a ? { x: a.x, y: a.y } : null,
      rayon: (window.VH.game.input.stick || {}).max || 83,
      bulles,
      module: { x: rm.left + rm.width / 2, y: rm.top + rm.height / 2,
                l: rm.left, r: rm.right, t: rm.top, b: rm.bottom },
      W: innerWidth, H: innerHeight,
    };
  })()`);
}

for (const cote of ['left', 'right']) {
  console.log(`\nmanette à ${cote === 'left' ? 'GAUCHE' : 'DROITE'}`);
  const g = await mesurer(cote);
  if (!g.stick) { console.error('  pas d\'ancre : la manette n\'est pas fixe.'); echecs++; continue; }

  const aGauche = cote === 'left';
  verifier('le stick est du bon côté',
    aGauche ? g.stick.x < g.W / 2 : g.stick.x > g.W / 2,
    `x = ${g.stick.x.toFixed(0)} sur ${g.W}`);

  // Les bulles longent le stick, du côté intérieur de l'écran.
  for (const b of g.bulles) {
    const bonSens = aGauche ? b.x > g.stick.x : b.x < g.stick.x;
    verifier(`bulle ${b.id} du bon côté du stick`, bonSens,
      `bulle en ${b.x.toFixed(0)}, stick en ${g.stick.x.toFixed(0)}`);
    // Et jamais dans son cercle : on y poserait le doigt pour piloter.
    verifier(`bulle ${b.id} hors du cercle du stick`,
      Math.hypot(b.x - g.stick.x, b.y - g.stick.y) >= g.rayon + 20,
      `${Math.hypot(b.x - g.stick.x, b.y - g.stick.y).toFixed(0)} px du centre`);
  }

  // Le module du rayon part EN FACE du stick : c'est la seule bande que le
  // pouce de pilotage n'occupe jamais.
  verifier('le module du rayon est en face du stick',
    aGauche ? g.module.x > g.W / 2 : g.module.x < g.W / 2,
    `module en ${g.module.x.toFixed(0)}, stick en ${g.stick.x.toFixed(0)}`);
  verifier('le module reste entièrement à l\'écran',
    g.module.l >= 0 && g.module.r <= g.W && g.module.t >= 0 && g.module.b <= g.H,
    `${g.module.l.toFixed(0)},${g.module.t.toFixed(0)} → ${g.module.r.toFixed(0)},${g.module.b.toFixed(0)}`);
  verifier('le module ne recouvre aucune bulle',
    !g.bulles.some((b) => !(b.r <= g.module.l || g.module.r <= b.l
      || b.b <= g.module.t || g.module.b <= b.t)),
    'aucun chevauchement');
}

console.log();
try { ch.kill(); } catch { /* déjà mort */ }
if (echecs) { console.error(`${echecs} vérification(s) en échec.`); process.exit(1); }
console.log('OK — tout le HUD suit le côté de manette choisi.');
process.exit(0);
