/**
 * L'écran des contrats de fret est-il câblé, dans un vrai navigateur ?
 *
 *   node tools/convoi-ui-test.mjs
 *
 * convoi-jeu-test.mjs fait tourner le mode sans navigateur : la route se
 * peuple, le fret s'abîme, l'arrivée paie. Il ne dit RIEN de la chaîne
 * réelle — bouton du menu, écran, carte de contrat, handler de main.js.
 * Chacun de ces maillons peut manquer sans qu'aucun test unitaire ne bronche.
 *
 * Nécessite le serveur de dev : npm run dev
 */
import { spawn } from 'node:child_process';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const CDP = 9399;

const ch = spawn(CHROME, ['--headless=new', '--disable-gpu-sandbox', '--use-gl=swiftshader',
  `--remote-debugging-port=${CDP}`,
  '--user-data-dir=D:/DEV/Void Hauler Game/.chrome-convoi',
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
let id = 0; const att = new Map(); const erreurs = [];
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id && att.has(m.id)) { att.get(m.id)(m); att.delete(m.id); }
  if (m.method === 'Runtime.exceptionThrown') {
    erreurs.push(m.params.exceptionDetails.exception?.description
      || m.params.exceptionDetails.text);
  }
});
const cmd = (m, p) => new Promise((res) => {
  const n = ++id; att.set(n, res);
  ws.send(JSON.stringify({ id: n, method: m, params: p }));
});
const ev = async (x) => {
  const r = await cmd('Runtime.evaluate',
    { expression: x, returnByValue: true, awaitPromise: true });
  if (r.result?.exceptionDetails) {
    return { __erreur: String(r.result.exceptionDetails.exception?.description || '').slice(0, 200) };
  }
  return r.result?.result?.value;
};
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

await new Promise((r) => ws.addEventListener('open', r));
await cmd('Runtime.enable'); await cmd('Page.enable');
await cmd('Emulation.setDeviceMetricsOverride',
  { width: 420, height: 900, deviceScaleFactor: 1, mobile: true });
await pause(2800);

let echecs = 0;
const verifier = (nom, ok, detail) => {
  if (ok) { console.log(`  ok   ${nom} — ${detail}`); return; }
  console.error(`  ÉCHEC ${nom} — ${detail}`);
  echecs++;
};

// Passer l'intro.
await ev(`(()=>{const b=[...document.querySelectorAll('button')]
  .find(x=>/PASSER|SKIP/i.test(x.textContent)); if(b)b.click();})()`);
await pause(1000);

// --- le verrou : sans le MULE, pas de contrat -------------------------------
console.log('le verrou');
{
  // La sauvegarde du débutant est posée AVANT que la page n'existe.
  //
  // Effacer puis recharger ne suffit pas : le jeu garde sa sauvegarde en
  // mémoire et la réécrit au démarrage — le MULE ajouté par le bloc suivant
  // revenait donc après l'effacement, et le verrou ne se déclenchait plus.
  // Doubler l'effacement masquait le problème sans le régler.
  await cmd('Page.addScriptToEvaluateOnNewDocument', {
    source: `localStorage.setItem('voidhauler.save.v1', JSON.stringify({
      version: 1, credits: 0, ship: 'scout', ownedShips: ['scout'],
      introSeen: true,
    }));`,
  });
  await ev('location.reload()');
  await pause(3500);
  await ev(`(()=>{const b=[...document.querySelectorAll('button')]
    .find(x=>/PASSER|SKIP/i.test(x.textContent)); if(b)b.click();})()`);
  await pause(900);

  const btn = await ev("!!document.getElementById('btn-convoi')");
  verifier('le bouton CONVOI est au menu', btn === true, 'présent');

  await ev("document.getElementById('btn-convoi').click()");
  await pause(700);
  const v = await ev(`(()=>{const b=document.getElementById('convoi-body');
    return { bloque: !b.querySelector('[data-convoi]'),
             montreMule: /MULE/.test(b.textContent) };})()`);
  verifier('verrouillé sans le MULE', v.bloque === true, 'aucun contrat proposé');
  verifier('et il dit quelle coque il faut', v.montreMule === true, 'le MULE est montré');
}

// --- avec le MULE : les contrats s'affichent --------------------------------
console.log('\nles contrats');
{
  await ev(`(()=>{const V=window.VH;
    V.save.data.ownedShips.push('mule');
    V.save.data.ship = 'mule';
    V.economy.credits = 5000;
    V.save.save();
    V.screens.renderConvoi();})()`);
  await pause(600);

  const c = await ev(`(()=>{
    const cartes = [...document.querySelectorAll('#convoi-body [data-convoi]')];
    const grille = document.querySelector('#convoi-body .contract-grid');
    return { n: cartes.length,
             ids: cartes.map(b=>b.dataset.convoi).join(','),
             aGrille: !!grille,
             texte: document.getElementById('convoi-body').textContent.replace(/\\s+/g,' ').slice(0,80) };
  })()`);
  verifier('trois contrats sont proposés', c.n === 3, c.ids || 'aucun');
  verifier('chaque contrat montre ses chiffres', c.aGrille === true,
    'distance, fret, délai, menace');

  // Les libellés doivent être traduits, pas des clés brutes.
  verifier('les textes sont traduits', !/convoi\./.test(c.texte),
    c.texte.slice(0, 60) + '…');
}

// --- accepter un contrat lance vraiment le convoi ---------------------------
console.log('\naccepter part en livraison');
{
  await ev(`document.querySelector('#convoi-body [data-convoi=\"regional\"]').click()`);
  await pause(1200);

  const e = await ev(`(()=>{const g=window.VH.game;
    return { etat: g.state, actif: g.convoi.actif,
             contrat: g.convoi.contrat?.id,
             fret: g.cargo.usedVolume,
             hostiles: g.mines.length + g.drones.length + g.asteroids.length,
             ecranJeu: !document.getElementById('game-controls').classList.contains('hidden') };})()`);
  verifier('le convoi est en route', e.actif === true && e.etat === 'playing',
    `contrat ${e.contrat}, état ${e.etat}`);
  verifier('la soute part pleine', e.fret > 0, `${e.fret} de fret`);
  verifier('la route est peuplée', e.hostiles > 0, `${e.hostiles} objets`);
  verifier('le HUD de jeu est affiché', e.ecranJeu === true, 'commandes visibles');
}


// --- le joueur voit-il OÙ il va ? -------------------------------------------
// Sans repères, le convoi vole dans le noir vers un point invisible : ni
// destination, ni distance restante, ni état du fret. C'était le cas au
// premier jet — le mode tournait, mais on ne pouvait pas le jouer.
console.log('\nles repères de route');
{
  const r = await ev(`(() => {
    const g = window.VH.game, c = g.convoi;
    return {
      dest: c.destination,
      reste: Math.round(c.restant(g.player.x, g.player.y)),
      prog: c.progression(g.player.x, g.player.y),
      integrite: c.integrite,
      delai: c.contrat ? c.contrat.delai : 0,
    };
  })()`);
  verifier('une destination est fixée', !!r.dest && r.dest.y !== 0,
    `x=${r.dest.x} y=${r.dest.y}`);
  verifier('la distance restante se calcule', r.reste > 0, `${r.reste} u`);
  verifier('la progression démarre à zéro', r.prog < 0.01,
    `${(r.prog * 100).toFixed(1)} %`);
  verifier('le fret part intact', r.integrite === 1, 'intégrité 1.00');
  verifier('un délai est fixé', r.delai > 0, `${r.delai}s`);

  // Le HUD du convoi remplace celui de l'expédition : la soute est pleine
  // d'un fret imposé, l'afficher n'apprendrait rien au joueur.
  //
  // On vérifie que les deux fonctions sont APPELÉES, pas seulement qu'elles
  // existent. Une première version testait `typeof === 'function'` et passait
  // au vert alors que l'appel dans le dispatch avait été perdu : la route ne
  // se dessinait pas du tout, et rien ne le signalait.
  const appels = await ev(`(() => {
    const V = window.VH;
    let route = 0, hud = 0;
    const vraiRoute = V.renderer.convoiRoute;
    const vraiHud = V.hud.drawConvoi;
    if (typeof vraiRoute !== 'function' || typeof vraiHud !== 'function') return null;
    V.renderer.convoiRoute = function (...a) { route++; return vraiRoute.apply(this, a); };
    V.hud.drawConvoi = function (...a) { hud++; return vraiHud.apply(this, a); };
    return new Promise((res) => {
      // Deux images suffisent : la boucle de jeu tourne en continu.
      requestAnimationFrame(() => requestAnimationFrame(() => {
        V.renderer.convoiRoute = vraiRoute;
        V.hud.drawConvoi = vraiHud;
        res({ route, hud });
      }));
    });
  })()`);
  verifier('la route est réellement dessinée', !!appels && appels.route > 0,
    appels ? `${appels.route} appel(s) sur 2 images` : 'fonction absente');
  verifier('le HUD du convoi est réellement dessiné', !!appels && appels.hud > 0,
    appels ? `${appels.hud} appel(s) sur 2 images` : 'fonction absente');
}

// --- aucune erreur JavaScript en chemin -------------------------------------
console.log('\npas d\'erreur');
{
  const vraies = erreurs.filter((e) => !/favicon|ERR_/.test(String(e)));
  verifier('aucune exception levée', vraies.length === 0,
    vraies.length ? vraies[0].slice(0, 120) : 'console propre');
}

console.log();
try { ch.kill(); } catch { /* déjà mort */ }
if (echecs) { console.error(`${echecs} vérification(s) en échec.`); process.exit(1); }
console.log('OK — l\'écran des contrats est câblé de bout en bout.');
process.exit(0);
