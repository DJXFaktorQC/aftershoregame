/**
 * L'écran des avis de recherche est-il câblé, dans un vrai navigateur ?
 *
 *   node tools/chasse-ui-test.mjs
 *
 * chasse-jeu-test.mjs fait tourner la traque sans navigateur. Il ne dit rien
 * de la chaîne réelle — bouton du menu, écran, affiche, handler de main.js.
 * Chacun de ces maillons peut manquer sans qu'aucun test unitaire ne bronche :
 * c'est déjà arrivé deux fois sur ce projet (une méthode appelée mais jamais
 * écrite, un rendu défini mais jamais appelé).
 *
 * Nécessite le serveur de dev : npm run dev
 */
import { spawn } from 'node:child_process';
import { rmSync } from 'node:fs';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const CDP = 9421;
const PROFIL = 'D:/DEV/Void Hauler Game/.chrome-chasse';
try { rmSync(PROFIL, { recursive: true, force: true }); } catch { /* absent */ }

const ch = spawn(CHROME, ['--headless=new', '--disable-gpu-sandbox', '--use-gl=swiftshader',
  `--remote-debugging-port=${CDP}`, `--user-data-dir=${PROFIL}`,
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
      || m.params.exceptionDetails.text || 'exception');
  }
});
const cmd = (m, p) => new Promise((res) => {
  const n = ++id; att.set(n, res);
  ws.send(JSON.stringify({ id: n, method: m, params: p }));
});
const ev = async (x) => (await cmd('Runtime.evaluate',
  { expression: x, returnByValue: true, awaitPromise: true })).result?.result?.value;
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

await new Promise((r) => ws.addEventListener('open', r));
await cmd('Runtime.enable');
// Sans Page.enable, addScriptToEvaluateOnNewDocument est accepté puis ignoré
// en silence — la sauvegarde ne serait jamais posée.
await cmd('Page.enable');
await cmd('Emulation.setDeviceMetricsOverride',
  { width: 420, height: 900, deviceScaleFactor: 1, mobile: true });
await pause(2800);

let echecs = 0;
const verifier = (nom, ok, detail) => {
  if (ok) { console.log(`  ok   ${nom} — ${detail}`); return; }
  console.error(`  ÉCHEC ${nom} — ${detail}`);
  echecs++;
};

await ev(`(()=>{const b=[...document.querySelectorAll('button')]
  .find(x=>/PASSER|SKIP/i.test(x.textContent)); if(b)b.click();})()`);
await pause(1000);

console.log('le verrou de niveau');
{
  // Un débutant n'a pas accès : on ne lance pas un novice aux trousses d'un
  // pillard. Sauvegarde neuve = niveau 1.
  // La sauvegarde du débutant est posée AVANT que la page n'existe.
  //
  // Effacer puis recharger ne suffit pas : le jeu garde sa sauvegarde en
  // mémoire et la réécrit au démarrage. Doubler l'effacement masquait le
  // problème sans le régler — et il est réapparu dès que l'ordre des tests
  // a changé.
  await cmd('Page.addScriptToEvaluateOnNewDocument', {
    source: `localStorage.setItem('voidhauler.save.v1', JSON.stringify({
      version: 1, credits: 0, ship: 'scout', ownedShips: ['scout'],
      xp: 0, introSeen: true,
    }));`,
  });
  // `Page.reload` et non `location.reload()` : évalué par Runtime, le second
  // rend la main avant que la page ne soit repartie, et la suite du test
  // interrogeait un document vide.
  await cmd('Page.reload', {});
  await pause(3500);
  await ev(`(()=>{const b=[...document.querySelectorAll('button')]
    .find(x=>/PASSER|SKIP/i.test(x.textContent)); if(b)b.click();})()`);
  await pause(900);

  verifier('le bouton est au menu',
    await ev("!!document.getElementById('btn-chasse')"), 'présent');

  await ev("document.getElementById('btn-chasse').click()");
  await pause(700);
  const v = await ev(`(()=>{const b=document.getElementById('chasse-body');
    return { bloque: !b.querySelector('[data-chasse]'),
             parleNiveau: /niveau|level/i.test(b.textContent) };})()`);
  verifier('verrouillé au niveau 1', v.bloque === true, 'aucun contrat proposé');
  verifier('et il dit ce qu\'il faut', v.parleNiveau === true, 'le niveau est annoncé');
}

console.log('\nl\'affiche');
{
  await ev(`(()=>{const V=window.VH;
    V.save.data.xp = 999999; V.save.save();
    V.screens.renderChasse();})()`);
  await pause(600);

  const a = await ev(`(()=>{const b=document.getElementById('chasse-body');
    const t = b.textContent.replace(/\\s+/g,' ');
    return { nom: (b.querySelector('.wanted-nom')||{}).textContent || '',
             prime: !!b.querySelector('.wanted-prime'),
             bouton: !!b.querySelector('[data-chasse="accepter"]'),
             brut: /chasse\\./.test(t) };})()`);
  verifier('un pirate est nommé', a.nom.length > 2, a.nom);
  verifier('la prime est affichée', a.prime === true, 'bloc prime présent');
  verifier('on peut accepter', a.bouton === true, 'bouton ACCEPTER');
  verifier('les textes sont traduits', a.brut === false, 'aucune clé brute');
}

console.log('\naccepter engage la chasse');
{
  await ev(`document.querySelector('[data-chasse="accepter"]').click()`);
  await pause(600);
  verifier('le contrat est pris',
    await ev('!!window.VH.game.chasse.avis'),
    await ev('window.VH.game.chasse.avis?.nom || "aucun"'));
  verifier('l\'écran le confirme',
    await ev(`!!document.querySelector('[data-chasse="annuler"]')`),
    'bouton RENONCER affiché');

  // Et renoncer libère l'avis : il reste disponible aujourd'hui.
  await ev(`document.querySelector('[data-chasse="annuler"]').click()`);
  await pause(500);
  verifier('renoncer relâche le contrat',
    (await ev('window.VH.game.chasse.avis')) === null, 'avis annulé');
  verifier('sans le consommer',
    (await ev('window.VH.game.chasse.dejaFaite()')) === false,
    'toujours disponible aujourd\'hui');
}

console.log('\nla cible arrive en expédition');
{
  await ev(`document.querySelector('[data-chasse="accepter"]').click()`);
  await pause(500);
  await ev("document.getElementById('btn-chasse-back').click()");
  await pause(400);
  await ev("document.getElementById('btn-play').click()");
  await pause(2000);
  await ev("document.querySelector('#screen-lesson button, .lesson-ok')?.click()");
  await pause(500);

  const r = await ev(`(async()=>{
    const g = window.VH.game, a = g.chasse.avis;
    // Se rendre dans la zone signalée.
    g.player.x = a.x; g.player.y = a.y + 400;
    await new Promise(r => setTimeout(r, 300));
    const pirate = g.drones.find(d => d.chasse);
    return { pose: !!g.chasse.cible, nom: pirate?.nom || '',
             hp: pirate?.hp || 0, hostiles: g.drones.length };
  })()`);
  verifier('le pirate se pose', r.pose === true, r.nom || 'absent');
  verifier('avec son escorte', r.hostiles >= 2, `${r.hostiles} hostiles`);
  verifier('et il est coriace', r.hp > 10, `${r.hp} points de structure`);
}

console.log('\nle joueur sait où aller');
{
  // Le défaut signalé par le joueur : « j'ai pas trop compris dans quelle
  // mission je dois faire ça ». Accepter un avis ne changeait RIEN à l'écran
  // — ni au menu, ni en vol. On repartait en expédition ordinaire sans
  // savoir qu'on avait un contrat.
  const menu = await ev(`(() => {
    window.VH.screens.refreshMenu();
    const b = document.getElementById('btn-chasse');
    return { texte: b.textContent.trim(), misEnAvant: b.classList.contains('primary') };
  })()`);
  verifier('le menu nomme la cible', /ODESSA|CHASSE|HUNT/i.test(menu.texte),
    menu.texte);
  verifier('et le met en avant', menu.misEnAvant === true,
    'bouton en couleur principale');

  // En vol : la zone se dessine et le HUD porte le nom de la cible.
  const dessine = await ev(`(() => {
    const V = window.VH;
    let vus = 0;
    const vrai = V.renderer.chasseZone;
    if (typeof vrai !== 'function') return null;
    V.renderer.chasseZone = function (...a) { vus++; return vrai.apply(this, a); };
    return new Promise((res) => {
      requestAnimationFrame(() => requestAnimationFrame(() => {
        V.renderer.chasseZone = vrai;
        res(vus);
      }));
    });
  })()`);
  verifier('la zone de recherche est dessinée', dessine > 0,
    `${dessine} appel(s) sur 2 images`);

  // Le texte d'acceptation doit dire DANS QUEL MODE chercher.
  await ev("window.VH.screens.renderChasse()");
  const note = await ev(`document.getElementById('chasse-body').textContent`);
  verifier('l\'écran dit quel mode lancer',
    /EXPÉDITION|EXPEDITION/i.test(note),
    'le mot EXPÉDITION apparaît en toutes lettres');
}

console.log('\npas d\'erreur');
{
  const vraies = erreurs.filter((e) => !/favicon|extension|ERR_/.test(String(e)));
  verifier('aucune exception levée', vraies.length === 0,
    vraies.length ? String(vraies[0]).slice(0, 140) : 'console propre');
}

console.log();
try { ch.kill(); } catch { /* déjà mort */ }
if (echecs) { console.error(`${echecs} vérification(s) en échec.`); process.exit(1); }
console.log('OK — l\'avis de recherche est câblé de bout en bout.');
process.exit(0);
