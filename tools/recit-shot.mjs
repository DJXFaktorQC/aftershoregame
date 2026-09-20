/**
 * Le récit se DÉROULE-t-il, au lieu de s'afficher ?
 *
 *   node tools/recit-shot.mjs
 *
 * L'ancien écran d'histoire était « un texte, une image, un bouton pour
 * continuer » — rejeté sans détour par le joueur du jeu. Ce test vérifie ce
 * qui le remplace, et ce qu'il faut pour que ça tienne :
 *
 *   - la scène BOUGE : deux images prises à une seconde d'intervalle ne
 *     peuvent pas être identiques, sinon c'est encore une illustration ;
 *   - le texte MONTE : la même ligne doit être plus haut une seconde après ;
 *   - « PASSER » sort tout de suite ;
 *   - à la fin du défilement, la mission démarre sans écran intermédiaire.
 */
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const CDP = 9423;

const ch = spawn(CHROME, ['--headless=new', '--disable-gpu-sandbox', '--use-gl=swiftshader',
  '--window-size=420,900', `--remote-debugging-port=${CDP}`,
  '--user-data-dir=D:/DEV/Void Hauler Game/.chrome-recit',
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
await cmd('Page.addScriptToEvaluateOnNewDocument', {
  source: `localStorage.setItem('voidhauler.save.v1', JSON.stringify({
    version: 1, credits: 0, ship: 'scout', ownedShips: ['scout'],
    pret: null, campagne: 0, introSeen: true,
  }));`,
});
await cmd('Page.reload', {});
await pause(3200);
await ev("document.querySelector('[data-intro-skip]')?.click()");
await pause(900);

let echecs = 0;
const verifier = (nom, ok, detail) => {
  if (ok) { console.log(`  ok   ${nom} — ${detail}`); return; }
  console.error(`  ÉCHEC ${nom} — ${detail}`);
  echecs++;
};

/**
 * Empreinte de la SCÈNE SEULE, texte exclu.
 *
 * Première version fautive : elle prenait toute l'image. Le texte qui monte
 * suffisait alors à la faire changer, si bien qu'une scène complètement
 * figée — une illustration, exactement ce qu'on veut éviter — passait au
 * vert. On repeint donc la scène seule dans un canevas à part.
 */
const SIGNATURE = `(() => {
  const r = window.VH.recit;
  const cv = document.createElement('canvas');
  cv.width = 210; cv.height = 450;
  const c = cv.getContext('2d');
  c.fillStyle = '#04101f';
  c.fillRect(0, 0, cv.width, cv.height);
  c.scale(0.5, 0.5);
  r._scene(c, { w: 420, h: 900 }, r.t);
  const d = c.getImageData(0, 0, cv.width, cv.height).data;
  let h = 0;
  for (let i = 0; i < d.length; i += 97 * 4) {
    h = (h * 31 + d[i] + d[i+1] * 7 + d[i+2] * 13) >>> 0;
  }
  return h;
})()`;

const capture = async (nom) => {
  await cmd('Page.captureScreenshot', { format: 'png' });
  await pause(150);
  const s = await cmd('Page.captureScreenshot', { format: 'png' });
  writeFileSync(`tools/_recit-${nom}.png`, Buffer.from(s.result.data, 'base64'));
};

// --- ouvrir l'histoire ------------------------------------------------------
await ev("document.getElementById('btn-camp').click()");
await pause(1200);
await ev("document.querySelector('[data-camp=\"lu\"]')?.click()");
await pause(900);

console.log('le récit se lance');
const etat = await ev(`(() => {
  const g = window.VH?.game;
  return { etat: g?.state,
           ecran: [...document.querySelectorAll('.screen')]
             .filter((s) => !s.classList.contains('hidden')).map((s) => s.id) };
})()`);
verifier('l\'état est « récit »', etat?.etat === 'recit', `état ${etat?.etat}`);
// Les commandes de vol ne doivent pas flotter par-dessus le générique :
// le bouton pause s'y affichait, et il ne commandait rien.
const cachees = await ev(
  "document.getElementById('game-controls')?.classList.contains('hidden')");
verifier('les commandes de vol sont masquées', cachees === true,
  cachees ? 'aucun bouton par-dessus le récit' : 'le HUD flotte sur le générique');
verifier('aucun écran DOM par-dessus',
  !etat?.ecran?.some((s) => s !== 'screen-menu' && s.includes('camp')),
  `écrans : ${etat?.ecran?.join(', ') || 'aucun'}`);

// --- la scène bouge-t-elle ? ------------------------------------------------
console.log('\nla scène est animée');
await capture('1-debut');
const s1 = await ev(SIGNATURE);
await pause(1100);
const s2 = await ev(SIGNATURE);
await pause(1100);
const s3 = await ev(SIGNATURE);
verifier('l\'image change d\'un instant à l\'autre',
  s1 !== s2 && s2 !== s3,
  `trois empreintes distinctes (${s1}, ${s2}, ${s3})`);

// --- le texte monte-t-il ? --------------------------------------------------
console.log('\nle texte défile');
const d1 = await ev("window.VH?.recit?.defile ?? null");
await pause(1200);
const d2 = await ev("window.VH?.recit?.defile ?? null");
verifier('le défilement progresse', d2 > d1,
  `${Math.round(d1)} → ${Math.round(d2)} px`);
await capture('2-milieu');

// --- lisibilité --------------------------------------------------------------
// Du texte clair doit être présent : une scène magnifique sur laquelle on ne
// peut pas lire le récit ne vaut rien.
const lisible = await ev(`(() => {
  const cv = document.getElementById('game');
  const c = cv.getContext('2d');
  const d = c.getImageData(0, 0, cv.width, cv.height).data;
  let clairs = 0;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i] > 190 && d[i+1] > 205 && d[i+2] > 215) clairs++;
  }
  return clairs;
})()`);
verifier('du texte clair est peint', lisible > 400,
  `${lisible} pixels de texte`);

// --- « PASSER » -------------------------------------------------------------
console.log('\n« PASSER » sort du récit');
const zone = await ev(`(() => {
  const z = window.VH.recit.zonePasser();
  const r = document.getElementById('game').getBoundingClientRect();
  return { x: Math.round(r.left + z.x + z.w / 2), y: Math.round(r.top + z.y + z.h / 2) };
})()`);
await cmd('Input.dispatchMouseEvent', {
  type: 'mousePressed', x: zone.x, y: zone.y, button: 'left', clickCount: 1 });
await cmd('Input.dispatchMouseEvent', {
  type: 'mouseReleased', x: zone.x, y: zone.y, button: 'left', clickCount: 1 });
await pause(2200);

const apres = await ev(`(() => {
  const g = window.VH?.game;
  return { etat: g?.state, course: !!g?.race,
           ouverture: !!g?.ouverture?.active,
           enVol: !document.getElementById('game-controls')?.classList.contains('hidden') };
})()`);
verifier('le récit est quitté', apres?.etat !== 'recit', `état ${apres?.etat}`);
verifier('la mission a démarré', apres?.course === true && apres?.enVol === true,
  `course ${apres?.course}, en vol ${apres?.enVol}`);
verifier('et c\'est bien la scène d\'ouverture', apres?.ouverture === true,
  'la dernière course');
await capture('3-mission');

verifier('aucune exception JavaScript', erreurs.length === 0,
  erreurs[0] || 'console propre');

ws.close(); ch.kill();
console.log('\n  captures : tools/_recit-1-debut.png … _recit-3-mission.png');
process.exit(echecs ? 1 : 0);
