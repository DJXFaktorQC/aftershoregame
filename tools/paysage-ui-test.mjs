/**
 * L'interface HORS-JEU exploite-t-elle la largeur en paysage PC ?
 *
 *   node tools/paysage-ui-test.mjs      (serveur de dev lancé : npm run dev)
 *
 * Le jeu (canvas) remplit déjà l'écran paysage, mais les menus HTML étaient
 * restés en colonne portrait 380px centrée dans du noir. Ce test ouvre Chrome
 * en 1280×720, va sur le menu puis le garage, et vérifie que chaque bloc
 * d'interface occupe la largeur sans déborder. Il capture une image pour l'œil.
 *
 * On s'appuie sur les mécanismes de debug réels : window.VH.screens et les
 * crochets d'URL de DEV (?screen=garage, ?credits=...).
 */
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const CDP = 9421;
const W = 1280, H = 720;

const ch = spawn(CHROME, ['--headless=new', '--disable-gpu-sandbox', '--use-gl=swiftshader',
  `--window-size=${W},${H}`, `--remote-debugging-port=${CDP}`,
  '--user-data-dir=D:/DEV/Void Hauler Game/.chrome-paysage-ui',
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

// Un joueur qui a déjà vu l'intro et possède de quoi acheter : droit au menu.
await cmd('Page.addScriptToEvaluateOnNewDocument', {
  source: `localStorage.setItem('voidhauler.save.v1', JSON.stringify({
    version: 1, credits: 9000, ship: 'scout', ownedShips: ['scout'],
    pret: null, campagne: 0, introSeen: true,
  }));`,
});
await cmd('Page.reload', {});
await pause(2600);
await ev("document.querySelector('[data-intro-skip]')?.click()");
await pause(600);

let echecs = 0;
const verifier = (nom, ok, detail) => {
  if (ok) { console.log(`  ok   ${nom} — ${detail}`); return; }
  console.error(`  ÉCHEC ${nom} — ${detail}`);
  echecs++;
};

// === MENU ===================================================================
console.log('\n  — menu —');
const m = await ev(`(() => {
  const st = document.querySelector('#screen-menu > .stack');
  const r = st.getBoundingClientRect();
  const cs = getComputedStyle(st);
  const cols = cs.gridTemplateColumns === 'none'
    ? 1 : cs.gridTemplateColumns.trim().split(/\\s+/).length;
  return { blocW: r.width, iw: window.innerWidth,
           grille: cs.display === 'grid', cols,
           deborde: st.scrollHeight > st.clientHeight + 2 };
})()`);
verifier('le menu exploite la largeur', m.blocW / m.iw > 0.6, `ratio ${(m.blocW / m.iw).toFixed(2)}`);
verifier('le menu est en grille multi-colonnes', m.grille && m.cols >= 2, `display grid:${m.grille}, ${m.cols} colonnes`);
verifier('le menu ne déborde pas en hauteur', !m.deborde, `déborde:${m.deborde}`);

// Capture du menu.
{
  await cmd('Page.captureScreenshot', { format: 'png' });
  await pause(150);
  const s = await cmd('Page.captureScreenshot', { format: 'png' });
  writeFileSync('tools/_paysage-ui.png', Buffer.from(s.result.data, 'base64'));
}

// === GARAGE =================================================================
console.log('\n  — garage —');
await ev("window.VH.screens.renderGarage(); window.VH.screens.show('garage')");
await pause(300);

// Structure : chaque onglet est enveloppé dans un wrapper de classe `g-<tab>`,
// pour que le CSS puisse cibler chaque comptoir séparément (Task 3).
const g = await ev(`(() => {
  const body = document.getElementById('garage-body');
  const wrap = body.firstElementChild;
  return { classe: wrap ? wrap.className : null,
           aRuban: !!body.querySelector('.ships') };
})()`);
verifier('le corps du garage est enveloppé par onglet', /g-dealer/.test(g.classe || ''), `classe "${g.classe}"`);

// Scroll X préservé après re-render (simule un achat qui rappelle renderGarage).
const scroll = await ev(`(() => {
  const ships = document.querySelector('#garage-body .ships');
  if (ships) ships.scrollLeft = 120;
  window.VH.screens.renderGarage();
  const after = document.querySelector('#garage-body .ships');
  return { avant: 120, apres: after ? after.scrollLeft : -1 };
})()`);
verifier('le ruban garde sa position après re-render', scroll.apres >= 100, `scrollLeft ${scroll.apres}`);

verifier('aucune exception JavaScript', erreurs.length === 0, erreurs[0] || 'console propre');

ws.close(); ch.kill();
console.log('\n  capture : tools/_paysage-ui.png');
process.exit(echecs ? 1 : 0);
