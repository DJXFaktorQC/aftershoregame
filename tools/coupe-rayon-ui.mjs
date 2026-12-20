/**
 * Le coupe-rayon est-il vraiment câblé, dans un vrai navigateur ?
 *
 *   node tools/coupe-rayon-ui.mjs
 *
 * rayon-mines-test.mjs vérifie la mécanique en isolation : le plafond tient,
 * la coupure agit. Il ne dit RIEN de la chaîne réelle — bouton HTML, écouteur
 * d'événement, handler de main.js, méthode du GameManager. Chacun de ces
 * maillons peut manquer sans qu'aucun test unitaire ne bronche, et le joueur
 * appuierait sur un bouton inerte.
 *
 * Ici on appuie pour de vrai et on regarde si le rayon se coupe.
 *
 * Nécessite le serveur de dev : npm run dev
 */
import { spawn } from 'node:child_process';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const CDP = 9391;

const ch = spawn(CHROME, ['--headless=new', '--disable-gpu-sandbox', '--use-gl=swiftshader',
  `--remote-debugging-port=${CDP}`,
  '--user-data-dir=D:/DEV/Void Hauler Game/.chrome-beam',
  'http://localhost:5173/index.html'], { stdio: 'ignore' });

const fin = (code) => { try { ch.kill(); } catch { /* déjà mort */ } process.exit(code); };

let cible = null;
for (let i = 0; i < 40 && !cible; i++) {
  await new Promise((r) => setTimeout(r, 500));
  try {
    const l = await fetch(`http://127.0.0.1:${CDP}/json/list`).then((r) => r.json());
    cible = l.find((x) => x.type === 'page' && x.url.includes('index'));
  } catch { /* pas encore prêt */ }
}
if (!cible) { console.error('Chrome ne répond pas — le serveur de dev tourne-t-il ?'); fin(1); }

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
    return { __erreur: r.result.exceptionDetails.exception?.description || 'exception' };
  }
  return r.result?.result?.value;
};
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

await new Promise((r) => ws.addEventListener('open', r));
await cmd('Runtime.enable'); await cmd('Page.enable');
// Format portrait réel : --window-size n'est pas fiable en headless, c'est
// setDeviceMetricsOverride qui fait foi.
await cmd('Emulation.setDeviceMetricsOverride',
  { width: 420, height: 900, deviceScaleFactor: 1, mobile: true });
await pause(2500);

let echecs = 0;
const verifier = (nom, condition, detail) => {
  if (condition) { console.log(`  ok   ${nom} — ${detail}`); return; }
  console.error(`  ÉCHEC ${nom} — ${detail}`);
  echecs++;
};

// --- lancer une expédition --------------------------------------------------
await ev("document.getElementById('btn-play')?.click()");
await pause(1800);
// Le tutoriel peut ouvrir une leçon en arrêt sur image : on la ferme.
await ev("document.querySelector('#screen-lesson button, .lesson-ok')?.click()");
await pause(600);

const etat = await ev("window.VH?.game?.state");
verifier('une expédition est en cours', etat === 'playing', `state = ${etat}`);
if (etat !== 'playing') { console.error('\nImpossible de jouer — le reste n\'a pas de sens.'); fin(1); }

console.log('\nprésence du bouton');
{
  const b = await ev(`(() => {
    const el = document.getElementById('btn-beam');
    const mod = document.getElementById('beam-module');
    if (!el || !mod) return { absent: true };
    const r = el.getBoundingClientRect();
    return { visible: !mod.classList.contains('hidden'),
             large: r.width, haut: r.height,
             dansEcran: r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth };
  })()`);
  verifier('le bouton existe', !b.absent, b.absent ? 'introuvable dans le DOM' : 'présent');
  verifier('il est visible en expédition', b.visible === true, `hidden = ${!b.visible}`);
  // Cible tactile : en dessous de 44 px on rate le bouton en manœuvrant.
  verifier('assez gros pour le pouce', b.large >= 44 && b.haut >= 44,
    `${b.large}×${b.haut} px`);
  verifier('entièrement à l\'écran', b.dansEcran === true, 'ne déborde pas du cadre');
}

// --- le canon et le coupe-rayon ne coexistent jamais -----------------------
// Ils partagent la même position à l'écran : s'ils s'affichaient ensemble,
// l'un serait invisible sous l'autre.
//
// Ils peuvent désormais COEXISTER : le bouton d'action porte le souffle de
// coque hors patrouille, et il sert en même temps que le coupe-rayon. Ce
// qu'on interdit, c'est le recouvrement — mesuré sur les rectangles, pas sur
// les classes. Au premier jet ils tombaient à 15 px l'un de l'autre.
console.log('\npas de collision avec le canon');
{
  const c = await ev(`(() => {
    const b = document.getElementById('beam-module'), f = document.getElementById('btn-fire');
    const vb = !b.classList.contains('hidden'), vf = !f.classList.contains('hidden');
    const rb = b.getBoundingClientRect(), rf = f.getBoundingClientRect();
    const chevauche = vb && vf && !(rb.right <= rf.left || rf.right <= rb.left
      || rb.bottom <= rf.top || rf.bottom <= rb.top);
    return { beam: vb, fire: vf, chevauche,
      ecart: Math.round(Math.min(Math.abs(rb.top - rf.bottom), Math.abs(rf.top - rb.bottom))) };
  })()`);
  verifier('les deux boutons ne se recouvrent pas', c.chevauche === false,
    `rayon ${c.beam ? 'visible' : 'caché'}, action ${c.fire ? 'visible' : 'caché'}`
    + (c.beam && c.fire ? `, ${c.ecart} px entre eux` : ''));
}

// --- appuyer coupe réellement le rayon -------------------------------------
console.log('\nle geste');
{
  const avant = await ev('window.VH.game.tractor.coupe');
  verifier('le rayon est actif au départ', avant === 0, `coupe = ${avant}`);

  // Un VRAI pointerdown, pas un appel direct au handler : c'est justement le
  // câblage qu'on veut prouver.
  await ev(`(() => {
    const el = document.getElementById('btn-beam');
    const r = el.getBoundingClientRect();
    el.dispatchEvent(new PointerEvent('pointerdown', {
      bubbles: true, cancelable: true, pointerId: 1, pointerType: 'touch',
      clientX: r.left + r.width / 2, clientY: r.top + r.height / 2,
    }));
    return true;
  })()`);
  await pause(120);

  const apres = await ev('window.VH.game.tractor.coupe');
  verifier('appuyer coupe le rayon', typeof apres === 'number' && apres > 0,
    `coupe = ${typeof apres === 'number' ? apres.toFixed(2) + 's' : apres}`);

  // Le HUD doit le montrer : un bouton qui agit sans le dire laisse croire à
  // une panne.
  const marque = await ev("document.getElementById('beam-module').classList.contains('off')");
  verifier('le bouton se montre inerte', marque === true, `classe « off » = ${marque}`);

  // Et il revient tout seul.
  await pause(3400);
  const revenu = await ev('window.VH.game.tractor.coupe');
  verifier('le rayon se rallume seul', revenu <= 0, `coupe = ${revenu}`);
  const rendu = await ev("document.getElementById('beam-module').classList.contains('off')");
  verifier('et le bouton redevient actif', rendu === false, `classe « off » = ${rendu}`);
}

// --- le doigt ne doit pas piloter en même temps ----------------------------
// Le bouton est du côté opposé au stick, mais un pointerdown qui remonte
// jusqu'au canvas ferait aussi virer le vaisseau.
console.log('\nle doigt ne pilote pas');
{
  const fuite = await ev(`(() => {
    let recu = false;
    const c = document.querySelector('canvas');
    const espion = () => { recu = true; };
    c.addEventListener('pointerdown', espion);
    const el = document.getElementById('btn-beam');
    const r = el.getBoundingClientRect();
    el.dispatchEvent(new PointerEvent('pointerdown', {
      bubbles: true, cancelable: true, pointerId: 2, pointerType: 'touch',
      clientX: r.left + r.width / 2, clientY: r.top + r.height / 2,
    }));
    c.removeEventListener('pointerdown', espion);
    return recu;
  })()`);
  verifier('l\'appui n\'atteint pas le canvas', fuite === false,
    fuite ? 'le doigt prendrait aussi le stick' : 'stopPropagation tient');
}

console.log();
try { ch.kill(); } catch { /* déjà mort */ }
if (echecs) { console.error(`${echecs} vérification(s) en échec.`); process.exit(1); }
console.log('OK — le coupe-rayon est câblé de bout en bout.');
process.exit(0);
