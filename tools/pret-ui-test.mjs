/**
 * Le prêt de coque fonctionne-t-il dans le vrai jeu ?
 *
 *   node tools/pret-ui-test.mjs
 *
 * pret-coque-test.mjs vérifie la MÉCANIQUE hors navigateur. Celui-ci vérifie
 * le CHEMIN : un débutant ouvre l'histoire, arrive à l'étape de convoi,
 * appuie sur « Y ALLER » — et se retrouve vraiment en vol dans un MULE, au
 * lieu d'être renvoyé au garage réclamer 50 000 crédits.
 *
 * C'est le parcours que le prêt existe pour débloquer : le tester ailleurs
 * qu'en bout de chaîne ne prouverait rien.
 */
import { spawn } from 'node:child_process';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const CDP = 9395;

const ch = spawn(CHROME, ['--headless=new', '--disable-gpu-sandbox', '--use-gl=swiftshader',
  '--window-size=420,900', `--remote-debugging-port=${CDP}`,
  '--user-data-dir=D:/DEV/Void Hauler Game/.chrome-pret',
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
  const r = await cmd('Runtime.evaluate', {
    expression: expr, returnByValue: true, awaitPromise: true });
  if (r.result?.exceptionDetails) {
    console.error('  erreur JS :', r.result.exceptionDetails.exception?.description
      || r.result.exceptionDetails.text);
    return null;
  }
  return r.result?.result?.value;
};
await new Promise((r) => ws.addEventListener('open', r));
await cmd('Runtime.enable');
// Sans Page.enable, addScriptToEvaluateOnNewDocument est accepté puis
// ignoré en silence : la sauvegarde n'était jamais posée, et le test jouait
// l'étape 0 en croyant tester le convoi.
await cmd('Page.enable');
await new Promise((r) => setTimeout(r, 2500));

let echecs = 0;
const verifier = (nom, ok, detail) => {
  if (ok) { console.log(`  ok   ${nom} — ${detail}`); return; }
  console.error(`  ÉCHEC ${nom} — ${detail}`);
  echecs++;
};

// --- un joueur qui débute : le SCOUT, rien d'autre, à l'étape du convoi ---
// On écrit la sauvegarde puis on recharge : c'est l'état réel d'un débutant,
// pas un objet bricolé en mémoire que le jeu n'aurait jamais chargé.
//
// La première version de ce test se croyait à l'étape 4 et jouait en fait
// l'étape 0 — elle testait la course. Ce n'était pas le test qui mentait :
// la fusion au chargement JETAIT `campagne`, absente du modèle. Voir
// sauvegarde-cles-test.mjs. Le fait que l'étape imposée tienne fait donc
// partie de ce qu'on vérifie ici.
const ETAPE_CONVOI = 4;   // 'abri', objectif 'livrer' — voir campagne.js

// La sauvegarde est posée AVANT que la page n'existe, pas après.
//
// Écrire puis recharger ne suffisait pas : le jeu charge sa sauvegarde au
// démarrage, la garde en mémoire, et la réécrit à la première occasion —
// écrasant l'étape imposée. Le test jouait alors l'étape 0 (une course) en
// croyant tester le convoi, et passait au vert en prêtant un HORNET.
await cmd('Page.addScriptToEvaluateOnNewDocument', {
  source: `localStorage.setItem('voidhauler.save.v1', JSON.stringify({
    version: 1, credits: 0, ship: 'scout', ownedShips: ['scout'],
    pret: null, campagne: ${ETAPE_CONVOI}, introSeen: true,
  }));`,
});
await cmd('Page.reload', {});
await new Promise((r) => setTimeout(r, 3000));
await ev("document.querySelector('[data-intro-skip]')?.click()");
await new Promise((r) => setTimeout(r, 800));

const avant = await ev(`(() => {
  const d = JSON.parse(localStorage.getItem('voidhauler.save.v1'));
  return { ship: d.ship, flotte: d.ownedShips, etape: d.campagne };
})()`);
verifier('un débutant, avec le seul SCOUT',
  avant?.ship === 'scout' && avant?.flotte.length === 1,
  `${avant?.ship}, flotte : ${avant?.flotte.join(', ')}`);
// Sans cette vérification, le test jouait l'étape 0 (une course) en croyant
// tester le convoi, et passait au vert en prêtant un HORNET.
verifier('l\'étape imposée a survécu au rechargement',
  avant?.etape === ETAPE_CONVOI,
  `étape ${avant?.etape} (attendu ${ETAPE_CONVOI} — le convoi)`);

// --- ouvrir l'histoire et partir -------------------------------------------
// HISTOIRE lance le chapitre DIRECTEMENT : récit animé, puis mission. Il
// ouvrait auparavant une page statique avec un bouton « Y ALLER » — celle
// que le joueur a rejetée, et que ce test attendait encore.
await ev("document.getElementById('btn-camp').click()");
await new Promise((r) => setTimeout(r, 1400));

const surCampagne = await ev("!!window.VH?.recit?.actif");
verifier('le chapitre démarre', surCampagne === true,
  surCampagne ? 'récit lancé' : 'rien ne se joue');

// Le récit se joue AVANT la mission : une scène animée dont le texte monte.
// On le passe, comme le ferait un joueur pressé — ce test porte sur le prêt
// de coque, pas sur le générique (voir recit-shot.mjs pour celui-là).
await ev("window.VH?.recit?.actif ? window.VH.recit.terminer() : null");
await new Promise((r) => setTimeout(r, 2000));

// --- LE POINT DE BASCULE ---------------------------------------------------
const apres = await ev(`(() => {
  const d = JSON.parse(localStorage.getItem('voidhauler.save.v1'));
  const ecran = [...document.querySelectorAll('.screen')]
    .filter((s) => !s.classList.contains('hidden')).map((s) => s.id);
  return {
    ship: d.ship, flotte: d.ownedShips, pret: d.pret,
    ecran, enVol: !document.getElementById('game-controls')?.classList.contains('hidden'),
  };
})()`);

verifier('le jeu part en vol, PAS au garage',
  apres?.enVol === true && !apres?.ecran.includes('garage'),
  `écrans visibles : ${apres?.ecran.join(', ') || 'aucun'}`);
verifier('le joueur pilote le MULE prêté', apres?.ship === 'mule',
  `ship = ${apres?.ship}`);
verifier('le prêt est tracé dans la sauvegarde', apres?.pret?.coque === 'mule',
  `pret = ${JSON.stringify(apres?.pret)}`);
verifier('le MULE n\'a PAS été donné',
  Array.isArray(apres?.flotte) && !apres.flotte.includes('mule'),
  `flotte : ${apres?.flotte?.join(', ')}`);

// --- abandonner : la coque doit revenir -------------------------------------
await ev("document.getElementById('btn-pause')?.click()");
await new Promise((r) => setTimeout(r, 500));
await ev("document.getElementById('btn-abandon')?.click()");
await new Promise((r) => setTimeout(r, 1200));

const rendu = await ev(`(() => {
  const d = JSON.parse(localStorage.getItem('voidhauler.save.v1'));
  return { ship: d.ship, flotte: d.ownedShips, pret: d.pret };
})()`);
verifier('abandonner rend le MULE', rendu?.ship === 'scout',
  `ship = ${rendu?.ship}`);
verifier('la trace du prêt est effacée', !rendu?.pret,
  `pret = ${JSON.stringify(rendu?.pret)}`);
verifier('la flotte est restée celle du débutant',
  Array.isArray(rendu?.flotte) && !rendu.flotte.includes('mule'),
  `flotte : ${rendu?.flotte?.join(', ')}`);

ws.close(); ch.kill();
console.log(echecs
  ? `\n${echecs} échec(s)`
  : '\nOK — l\'histoire prête la coque et la reprend.');
process.exit(echecs ? 1 : 0);
