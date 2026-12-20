/**
 * L'histoire s'enchaîne-t-elle sans retour au menu ?
 *
 *   node tools/continuite-test.mjs
 *
 * Le reproche du joueur, mot pour mot : « quand tu finis une étape, il n'y a
 * pas de continuité ! J'ai dû deviner que je devais retourner au menu et
 * encore aller dans Histoire ! Je ne sais pas si j'ai réussi ma mission, à
 * quoi elle servait. »
 *
 * Ce test suit le chemin complet : on termine une mission, l'épilogue doit
 * apparaître, dire le verdict, et proposer la suivante d'un seul geste.
 *
 * Ce qu'il surveille en particulier :
 *   - l'épilogue ne s'en va PAS tout seul : il attend une décision, sinon le
 *     joueur retombe devant le menu ;
 *   - le bouton principal NOMME la suite, au lieu de dire « suivant » ;
 *   - un échec propose de reprendre la mission, pas de continuer ;
 *   - l'écran de résultat ordinaire ne s'empile pas par-dessus.
 */
import { spawn } from 'node:child_process';
import { writeFileSync, rmSync } from 'node:fs';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const CDP = 9427;
const PROFIL = 'D:/DEV/Void Hauler Game/.chrome-continuite';
try { rmSync(PROFIL, { recursive: true, force: true }); } catch { /* absent */ }

const ch = spawn(CHROME, ['--headless=new', '--disable-gpu-sandbox', '--use-gl=swiftshader',
  '--window-size=420,900', `--remote-debugging-port=${CDP}`,
  `--user-data-dir=${PROFIL}`,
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
      || m.params.exceptionDetails.text || 'exception');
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

let echecs = 0;
const verifier = (nom, ok, detail) => {
  if (ok) { console.log(`  ok   ${nom} — ${detail}`); return; }
  console.error(`  ÉCHEC ${nom} — ${detail}`);
  echecs++;
};

// Un joueur à l'étape « survie » (index 2) : une collecte à seuil, la
// première vraie mission de l'histoire.
const ETAPE = 2;
await cmd('Page.addScriptToEvaluateOnNewDocument', {
  source: `localStorage.setItem('voidhauler.save.v1', JSON.stringify({
    version: 1, credits: 0, ship: 'scout', ownedShips: ['scout'],
    pret: null, campagne: ${ETAPE}, introSeen: true,
  }));`,
});
await cmd('Page.reload', {});
await pause(3200);
await ev("document.querySelector('[data-intro-skip]')?.click()");
await pause(800);

// --- lancer la mission par le vrai chemin -----------------------------------
// HISTOIRE doit lancer le RÉCIT, pas la page statique. Le bouton ouvrait
// encore « un texte, une image, un bouton pour continuer » — le joueur
// traversait donc cette page avant chaque mission, malgré le générique.
console.log('HISTOIRE lance le chapitre');
await ev("document.getElementById('btn-camp').click()");
await pause(1400);
const ouverture = await ev(`(() => {
  const g = window.VH?.game;
  return { etat: g?.state, recit: !!window.VH?.recit?.actif,
    ecrans: [...document.querySelectorAll('.screen')]
      .filter((s) => !s.classList.contains('hidden')).map((s) => s.id) };
})()`);
verifier('le récit démarre directement', ouverture?.recit === true,
  `état ${ouverture?.etat}, récit ${ouverture?.recit}`);
verifier('sans passer par la page statique',
  !ouverture?.ecrans?.includes('screen-camp'),
  `écrans : ${ouverture?.ecrans?.join(', ') || 'aucun'}`);
await pause(600);
await ev("window.VH?.recit?.actif ? window.VH.recit.terminer() : null");
await pause(2200);

const enVol = await ev(`(() => {
  const g = window.VH?.game;
  return { etat: g?.state, etape: window.VH.save.data.campagne };
})()`);
verifier('la mission démarre', enVol?.etat === 'playing',
  `état ${enVol?.etat}, étape ${enVol?.etape}`);

// --- RÉUSSIR la mission -----------------------------------------------------
// On termine la run avec un bilan qui satisfait l'objectif, par le vrai
// chemin de fin de course/expédition.
console.log('\nune mission réussie');
await ev(`(() => {
  const g = window.VH.game;
  g.onResult && g.onResult({ success: true, gross: 9999, credits: 900,
    breakdown: [], newRecords: [], items: [], score: 900, maxDist: 500,
    time: 40, xp: 50, dmg: {}, fuelUsed: 20, tax: 0, towFee: 0 });
  return true;
})()`);
await pause(1200);

const epi = await ev(`(() => {
  const g = window.VH?.game, r = window.VH?.recit;
  const ecrans = [...document.querySelectorAll('.screen')]
    .filter((s) => !s.classList.contains('hidden')).map((s) => s.id);
  return {
    etat: g?.state, bilan: !!r?.bilan, reussi: r?.bilan?.reussi,
    boutons: (r?.boutons() || []).map((b) => ({ a: b.action, t: b.texte })),
    ecrans,
  };
})()`);
verifier('l\'épilogue prend la main', epi?.etat === 'recit' && epi?.bilan === true,
  `état ${epi?.etat}, bilan ${epi?.bilan}`);
// Rien du vol ne doit flotter par-dessus : pause, canon et rayon tracteur
// s'y affichaient sans rien commander.
const volCache = await ev(`(() => {
  const h = (id) => document.getElementById(id)?.classList.contains('hidden');
  return h('game-controls') !== false && h('btn-fire') !== false
    && h('beam-module') !== false;
})()`);
verifier('aucune commande de vol par-dessus', volCache === true,
  volCache ? 'écran net' : 'des boutons flottent sur l\'épilogue');
verifier('il annonce la réussite', epi?.reussi === true, `réussi = ${epi?.reussi}`);
// L'écran de résultat ordinaire ne doit PAS s'empiler par-dessus : deux
// bilans noieraient le fil de l'histoire.
verifier('aucun écran de résultat par-dessus',
  !epi?.ecrans?.includes('screen-result'),
  `écrans : ${epi?.ecrans?.join(', ') || 'aucun'}`);

// Le bouton principal doit NOMMER la suite. « suivant » obligerait encore le
// joueur à deviner où il va.
const principal = epi?.boutons?.[0];
verifier('le premier bouton mène à la suite', principal?.a === 'suite',
  `action « ${principal?.a} »`);
verifier('et il nomme le chapitre',
  typeof principal?.t === 'string' && principal.t.length > 14
  && !/suivant|next/i.test(principal.t),
  principal?.t || 'aucun');
verifier('on peut aussi s\'arrêter',
  (epi?.boutons || []).some((b) => b.a === 'stop'), 'bouton ARRÊTER ICI');

// --- l'épilogue ATTEND ------------------------------------------------------
// S'il s'en allait tout seul, le joueur retomberait devant le menu : c'est
// précisément le défaut qu'on corrige.
console.log('\nl\'épilogue attend une décision');
await pause(3000);
const apres = await ev("window.VH?.game?.state");
verifier('il est toujours là après 3 s', apres === 'recit', `état ${apres}`);

await cmd('Page.captureScreenshot', { format: 'png' });
await pause(200);
const s1 = await cmd('Page.captureScreenshot', { format: 'png' });
writeFileSync('tools/_suite-1-epilogue.png', Buffer.from(s1.result.data, 'base64'));

// --- CONTINUER enchaîne sans passer par le menu -----------------------------
console.log('\ncontinuer enchaîne directement');
const clic = await ev(`(() => {
  const r = window.VH.recit, b = r.boutons()[0];
  const cv = document.getElementById('game').getBoundingClientRect();
  return { x: Math.round(cv.left + b.x + b.w / 2), y: Math.round(cv.top + b.y + b.h / 2) };
})()`);
await cmd('Input.dispatchMouseEvent', { type: 'mousePressed', x: clic.x, y: clic.y, button: 'left', clickCount: 1 });
await cmd('Input.dispatchMouseEvent', { type: 'mouseReleased', x: clic.x, y: clic.y, button: 'left', clickCount: 1 });
await pause(2500);

const suite = await ev(`(() => {
  const g = window.VH?.game;
  const ecrans = [...document.querySelectorAll('.screen')]
    .filter((s) => !s.classList.contains('hidden')).map((s) => s.id);
  return { etat: g?.state, etape: window.VH.save.data.campagne, ecrans };
})()`);
verifier('l\'histoire a avancé', suite?.etape > ETAPE,
  `étape ${ETAPE} → ${suite?.etape}`);
verifier('sans repasser par le menu',
  !suite?.ecrans?.includes('screen-menu'),
  `écrans : ${suite?.ecrans?.join(', ') || 'aucun'}`);
await cmd('Page.captureScreenshot', { format: 'png' });
await pause(200);
const s2 = await cmd('Page.captureScreenshot', { format: 'png' });
writeFileSync('tools/_suite-2-apres.png', Buffer.from(s2.result.data, 'base64'));

// --- un ÉCHEC propose de reprendre ------------------------------------------
console.log('\nun échec dit ce qui manquait');
await ev(`(() => {
  const V = window.VH;
  V.save.data.campagne = ${ETAPE};
  V.save.save();
  V.game.campagne.enCours = false;
  return true;
})()`);
await ev("document.getElementById('btn-camp')?.click()");
await pause(800);
await ev("document.querySelector('[data-camp=\"lu\"]')?.click()");
await pause(900);
await ev("window.VH?.recit?.actif ? window.VH.recit.terminer() : null");
await pause(2000);
await ev(`(() => {
  const g = window.VH.game;
  // Un bilan qui RATE l'objectif : 120 ¤ au lieu des 400 demandés.
  g.onResult && g.onResult({ success: true, gross: 120, credits: 100,
    breakdown: [], newRecords: [], items: [], score: 100, maxDist: 300,
    time: 30, xp: 10, dmg: {}, fuelUsed: 15, tax: 0, towFee: 0 });
  return true;
})()`);
await pause(1200);

const rate = await ev(`(() => {
  const r = window.VH?.recit;
  return { bilan: !!r?.bilan, reussi: r?.bilan?.reussi, detail: r?.bilan?.detail,
           boutons: (r?.boutons() || []).map((b) => b.action) };
})()`);
verifier('l\'épilogue s\'affiche aussi sur un échec', rate?.bilan === true,
  `bilan ${rate?.bilan}`);
verifier('il annonce l\'échec', rate?.reussi === false, `réussi = ${rate?.reussi}`);
// « Réessaie » sans dire ce qui manquait est une impasse.
verifier('et il dit CE QUI manquait',
  typeof rate?.detail === 'string' && /120/.test(rate.detail) && /400/.test(rate.detail),
  rate?.detail || 'aucun détail');
verifier('il propose de reprendre la mission',
  (rate?.boutons || []).includes('reessayer'),
  (rate?.boutons || []).join(', '));
verifier('et pas de continuer',
  !(rate?.boutons || []).includes('suite'), 'aucun saut par-dessus l\'échec');

await cmd('Page.captureScreenshot', { format: 'png' });
await pause(200);
const s3 = await cmd('Page.captureScreenshot', { format: 'png' });
writeFileSync('tools/_suite-3-echec.png', Buffer.from(s3.result.data, 'base64'));

// --- L'OUVERTURE NE S'INTERROMPT PAS ----------------------------------------
// L'onde blanchit l'écran, et la suite doit être la vidéo de l'explosion —
// tout de suite. Un écran « OBJECTIF ATTEINT » s'intercalait là : on passait
// d'une fin du monde en cours à un tableau de résultats avec un bouton, et la
// catastrophe retombait. Le joueur l'a dit en voyant la capture : « ne mets
// pas cette image, quand ça explose et devient blanc, passe tout de suite à
// la vidéo ».
//
// C'est la SEULE étape concernée. Toutes les autres gardent leur épilogue —
// les blocs précédents de ce fichier l'exigent.
console.log('\nl\'ouverture passe directement à la vidéo');
await ev(`(() => {
  window.VH.save.data.campagne = 0;
  window.VH.save.save();
  window.VH.game.campagne.enCours = true;
  return true;
})()`);
await pause(200);
// Le bilan exact que produit _raceFinish quand l'onde interrompt la course.
await ev(`(() => {
  const g = window.VH.game;
  g.onRaceResult && g.onRaceResult({
    kind: 'ouverture', id: 'ouverture', time: 31.5, timeout: false, xp: 0,
    finished: false, ouverture: true, tier: null, credits: 0, record: false,
    previous: null, gateTimes: [], gates: 8, maxSpeed: 300, collisions: 0,
    ghost: null,
  });
  return true;
})()`);
await pause(1800);

const apresOnde = await ev(`(() => {
  const g = window.VH?.game, r = window.VH?.recit;
  const ecrans = [...document.querySelectorAll('.screen')]
    .filter((s) => !s.classList.contains('hidden')).map((s) => s.id);
  return {
    etat: g?.state, recit: !!r?.actif, etape: r?.etape?.id,
    bilan: !!r?.bilan, cinema: r?.cinema === true, video: !!r?._video,
    ecrans,
  };
})()`);
// Aucun bilan, ni celui du récit ni l'écran de résultat de course.
verifier('aucun épilogue ne s\'intercale', apresOnde?.bilan === false,
  apresOnde?.bilan ? 'un bilan « OBJECTIF ATTEINT » coupe la scène' : 'aucun');
verifier('aucun écran de résultat de course',
  !apresOnde?.ecrans?.includes('screen-result')
  && !apresOnde?.ecrans?.includes('screen-camp'),
  `écrans : ${apresOnde?.ecrans?.join(', ') || 'aucun'}`);
// Et on est bien dans le chapitre SUIVANT, celui qui porte la vidéo.
verifier('le récit du silence prend la main',
  apresOnde?.recit === true && apresOnde?.etape === 'silence',
  `récit ${apresOnde?.recit}, étape « ${apresOnde?.etape} »`);
verifier('la vidéo de l\'explosion joue', apresOnde?.video === true,
  apresOnde?.video ? 'chargée' : 'aucune vidéo');
verifier('en cinématique plein écran', apresOnde?.cinema === true,
  apresOnde?.cinema ? 'sans texte par-dessus' : 'le texte monte déjà');

await cmd('Page.captureScreenshot', { format: 'png' });
await pause(200);
const s4 = await cmd('Page.captureScreenshot', { format: 'png' });
writeFileSync('tools/_suite-4-ouverture.png', Buffer.from(s4.result.data, 'base64'));

verifier('aucune exception JavaScript', erreurs.length === 0,
  erreurs[0] || 'console propre');

ws.close(); ch.kill();
console.log('\n  captures : tools/_suite-1-epilogue.png … _suite-4-ouverture.png');
console.log(echecs
  ? `\n${echecs} échec(s)`
  : '\nOK — l\'histoire s\'enchaîne sans passer par le menu.');
process.exit(echecs ? 1 : 0);
