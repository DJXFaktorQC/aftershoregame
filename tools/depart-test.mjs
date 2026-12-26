/**
 * Le vaisseau part-il bien du centre de la station ?
 *
 *   node tools/depart-test.mjs
 *
 * L'expédition faisait apparaître le vaisseau à 60 unités du centre, dans une
 * direction tirée au hasard : il surgissait décentré dans l'anneau
 * d'amarrage. La course et la patrouille démarraient déjà en (0,0) —
 * l'expédition était la seule exception, sans raison notée dans le code.
 *
 * Le test vérifie aussi le risque que ce recentrage introduit : démarrer À
 * L'ARRÊT au milieu de la zone d'amarrage pourrait déclencher l'extraction
 * immédiate et terminer la run avant qu'elle commence. Un garde-fou existe
 * (`canDock`), et c'est exactement le genre de protection qu'on casse sans
 * s'en apercevoir.
 */
import { GameManager, STATE } from '../src/core/GameManager.js';
import { SaveManager } from '../src/core/SaveManager.js';
import { EconomyManager } from '../src/systems/EconomyManager.js';
import { XpSystem } from '../src/systems/XpSystem.js';
import { WORLD, UPGRADES, SHIPS } from '../src/config/balance.js';

// Hors navigateur : la sauvegarde n a nulle part ou ecrire et le jeu s en
// plaint a chaque extraction. Un stockage en memoire suffit et garde la
// sortie du test lisible.
if (typeof localStorage === 'undefined') {
  const m = new Map();
  globalThis.localStorage = {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
  };
}

let echecs = 0;
const verifier = (nom, ok, detail) => {
  if (ok) { console.log(`  ok   ${nom} — ${detail}`); return; }
  console.error(`  ÉCHEC ${nom} — ${detail}`);
  echecs++;
};

// Environnement minimal : ni son, ni rendu, ni entrées.
const muet = new Proxy({}, { get: () => () => {} });
function nouveauJeu() {
  const save = new SaveManager();
  save.data.ownedShips = ['scout', 'hornet', 'aegis'];
  save.data.xp = 999999;
  // Leçons neutralisées par défaut : elles se déclenchent sur un dégât, une
  // mine ou un drone du champ (semé AU HASARD à chaque run) et mettent le jeu
  // en PAUSED. Un test d'amarrage qui traverse le champ plein gaz tombait
  // alors par intermittence — le RAPTOR, le plus rapide, percutait un
  // astéroïde, « damage » se déclenchait, et la run ne finissait jamais en
  // RESULT. Les deux blocs qui testent EXPRÈS les leçons les réarment.
  // Même convention que kaboom-test et smoke-test.
  save.data.lessonsSeen = {
    mine: 1, drone: 1, signal: 1, cargoFull: 1, damage: 1, garage: 1, minetow: 1,
  };
  const economy = new EconomyManager(save);
  const xp = new XpSystem(save);
  return new GameManager({
    save, economy, xp,
    audio: muet, hud: muet, stats: muet,
    input: { update() {}, x: 0, y: 0, power: 0, setAnchor() {}, stop() {} },
    // Caméra factice permissive : tout appel inconnu ne fait rien. Une
    // doublure limitée à quelques méthodes cassait des que le jeu en
    // appelait une autre (addShake, a l extraction).
    cam: new Proxy({ zoom: 1 }, {
      get: (o, k) => (k in o ? o[k] : () => {}),
    }),
    view: { w: 420, h: 900 },
  });
}

console.log(`zone d'amarrage : rayon ${WORLD.stationRadius} u`
  + ` · ${WORLD.dockTime}s dans le cercle pour s'amarrer\n`);

console.log('position de départ');
{
  // Vingt départs : la position était TIRÉE AU HASARD, un seul essai pouvait
  // tomber juste par chance.
  let pire = 0;
  for (let i = 0; i < 20; i++) {
    const g = nouveauJeu();
    g.startRun();
    pire = Math.max(pire, Math.hypot(g.player.x, g.player.y));
  }
  verifier('l\'expédition démarre au centre exact', pire < 0.001,
    `écart maximum sur 20 départs : ${pire.toFixed(3)} u`);

  const c = nouveauJeu(); c.startRace('daily');
  verifier('la course aussi', Math.hypot(c.player.x, c.player.y) < 0.001,
    `${Math.hypot(c.player.x, c.player.y).toFixed(3)} u du centre`);

  const p = nouveauJeu(); p.startGardian();
  verifier('la patrouille aussi', Math.hypot(p.player.x, p.player.y) < 0.001,
    `${Math.hypot(p.player.x, p.player.y).toFixed(3)} u du centre`);
}

// --- le piège du recentrage -------------------------------------------------
// Immobile au milieu de la zone d'amarrage, le vaisseau remplit toutes les
// conditions d'extraction. Sans garde-fou, la run se terminerait toute seule
// au bout de dockTime — soit 0,35 s après le lancement.
console.log('\ndémarrer au centre ne termine pas la run');
{
  const g = nouveauJeu();
  g.startRun();
  verifier('on ne peut pas s\'amarrer sans être parti', g.canDock === false,
    'canDock = false au départ');

  // Deux secondes immobile, six fois le temps d'amarrage.
  const dt = 1 / 60;
  for (let i = 0; i < 120; i++) g.update(dt);
  verifier('la run tient après 2 s immobile au centre',
    g.state === STATE.PLAYING,
    `état = ${g.state}, chrono d'amarrage = ${g.dockTimer.toFixed(2)}s`);
  verifier('et le vaisseau n\'a pas dérivé', Math.hypot(g.player.x, g.player.y) < 5,
    `${Math.hypot(g.player.x, g.player.y).toFixed(1)} u du centre`);
}

// --- mais l'amarrage doit toujours fonctionner ------------------------------
// Le garde-fou ne doit pas empêcher de rentrer : c'est la seule façon de
// terminer une expédition avec son butin.
console.log('\nrentrer reste possible');
{
  const g = nouveauJeu();
  g.startRun();
  const dt = 1 / 60;
  // Sortir franchement de la zone.
  g.player.x = WORLD.stationRadius * 3;
  g.update(dt);
  verifier('quitter la zone réarme l\'amarrage', g.canDock === true,
    `canDock = ${g.canDock} à ${WORLD.stationRadius * 3} u`);

  // Revenir au centre, à l'arrêt.
  g.player.x = 0; g.player.y = 0;
  g.player.vx = 0; g.player.vy = 0;
  for (let i = 0; i < 60 && g.state === STATE.PLAYING; i++) g.update(dt);
  verifier('revenir au centre termine la run', g.state !== STATE.PLAYING,
    `état = ${g.state}`);
}

// --- rentrer EN PILOTANT, sans lâcher le stick ------------------------------
// Le cas que les tests précédents rataient. Ils téléportaient le vaisseau ou
// relâchaient la poussée en entrant dans la zone — deux gestes qu'un joueur ne
// fait pas. En arrivant doigt sur le stick, on TRAVERSAIT la station à 265 u/s
// sans jamais s'amarrer : moins d'une seconde de traversée pour 0,35 s
// d'immobilité exigée, et le message « RALENTIS » disparaissait avant d'être
// lu.
//
// Pire, le problème empirait avec les améliorations de moteur : plus on
// progressait, plus rentrer devenait difficile.
console.log('\nrentrer en poussant');
{
  const g = nouveauJeu();
  g.startRun();
  const dt = 1 / 60;

  // Sortir en volant, puis revenir SANS jamais relâcher.
  const piloter = (x, y) => { g.input.x = x; g.input.y = y; g.input.power = Math.hypot(x, y); };
  piloter(0, -1);
  let t = 0;
  while (Math.hypot(g.player.x, g.player.y) < 900 && t < 20) { g.update(dt); t += dt; }
  verifier('le vaisseau est bien sorti', Math.hypot(g.player.x, g.player.y) >= 900,
    `${Math.hypot(g.player.x, g.player.y).toFixed(0)} u`);
  verifier('l\'amarrage est réarmé', g.canDock === true, 'canDock = true');

  // Retour, plein gaz jusqu'au bout.
  piloter(0, 1);
  let t2 = 0;
  while (g.state === STATE.PLAYING && t2 < 25) { g.update(dt); t2 += dt; }

  verifier('la run se termine malgré la poussée', g.state === STATE.RESULT,
    `état = ${g.state} après ${t2.toFixed(1)}s`);
  verifier('sans exiger un arrêt complet', g.player.speed > 50,
    `${g.player.speed.toFixed(0)} u/s à l'amarrage`);

  // Et la vitesse d'arrivée ne doit pas dépendre du vaisseau : un moteur
  // amélioré ne doit pas rendre le retour plus difficile.
  const rentre = (shipId, up) => {
    const j = nouveauJeu();
    j.save.data.ownedShips = ['scout', 'ranger', 'hornet', 'raptor'];
    j.save.data.ship = shipId;
    if (up) j.save.data.upgrades = { [shipId]: up };
    j.startRun();
    const pil = (x, y) => { j.input.x = x; j.input.y = y; j.input.power = Math.hypot(x, y); };
    pil(0, -1);
    let a = 0;
    while (Math.hypot(j.player.x, j.player.y) < 900 && a < 20) { j.update(dt); a += dt; }
    pil(0, 1);
    let b = 0;
    while (j.state === STATE.PLAYING && b < 25) { j.update(dt); b += dt; }
    return j.state === STATE.RESULT;
  };
  const maxU = Object.fromEntries(UPGRADES.map((u) => [u.id, u.max]));
  verifier('un moteur amélioré rentre aussi', rentre('scout', maxU),
    'SCOUT équipé au maximum');
  verifier('le vaisseau le plus rapide aussi', rentre('raptor', maxU),
    'RAPTOR équipé au maximum');
}

// --- une leçon ne doit pas annuler une fin de run ---------------------------
// La leçon « PASSE AU GARAGE » s'affiche sur l'écran de RÉSULTAT, donc après
// l'extraction. Elle écrasait STATE.RESULT par STATE.PAUSED, et la fermer
// renvoyait le joueur en PLAYING : il se retrouvait en vol, dans le cercle,
// avec une run déjà terminée et `canDock` consommé. Plus moyen de rentrer —
// il fallait abandonner la partie.
console.log('\nune leçon par-dessus le résultat');
{
  const g = nouveauJeu();
  // Ce bloc teste la leçon « garage » : on la réarme (nouveauJeu les neutralise).
  g.save.data.lessonsSeen = {};
  g.startRun();
  g._extract();
  verifier('la run se termine', g.state === STATE.RESULT, `état = ${g.state}`);

  g.showLesson('garage');
  verifier('la leçon n\'écrase pas la fin de run', g.state === STATE.RESULT,
    `état = ${g.state} pendant la leçon`);

  g.dismissLesson();
  verifier('la fermer ne renvoie pas en vol', g.state === STATE.RESULT,
    `état = ${g.state} après « J'AI COMPRIS »`);
}

// Mais une leçon EN VOL doit toujours arrêter le jeu : c'est sa raison d'être,
// expliquer un danger au moment où il apparaît.
console.log('\nune leçon en plein vol');
{
  const g = nouveauJeu();
  // Ce bloc teste la leçon « mine » : on la réarme (nouveauJeu les neutralise).
  g.save.data.lessonsSeen = {};
  g.startRun();
  verifier('la partie tourne', g.state === STATE.PLAYING, `état = ${g.state}`);

  g.showLesson('mine');
  verifier('la leçon met bien en pause', g.state === STATE.PAUSED,
    `état = ${g.state}`);

  g.dismissLesson();
  verifier('et la fermer reprend la partie', g.state === STATE.PLAYING,
    `état = ${g.state}`);
}

// --- le rayon ne sert que là où il y a du butin -----------------------------
// En COURSE comme en PATROUILLE, il n'y a rien à ramasser. Le rayon devenait
// alors un handicap pur : il attirait mines et astéroïdes vers le vaisseau,
// freinait le pilote et le tirait hors de sa trajectoire.
//
// La patrouille le coupait déjà. La course, non — alors qu'elle porte 26
// astéroïdes et 10 mines sur le parcours. Personne ne court avec un aimant à
// cailloux.
console.log('\nle rayon selon le mode');
{
  const dt = 1 / 60;

  const rayonActif = (preparer) => {
    const g = nouveauJeu();
    preparer(g);
    // Poser une mine juste devant : si le rayon travaille, elle bouge.
    const mine = { x: 60, y: 0, vx: 0, vy: 0, mass: 3, r: 13, armed: 0, beamed: 0 };
    g.mines.length = 0;
    g.mines.push(mine);
    g.update(dt);
    return mine.vx !== 0 || mine.vy !== 0;
  };

  verifier('en expédition le rayon travaille',
    rayonActif((g) => g.startRun()) === true,
    'il happe le butin — c\'est le cœur du mode');

  verifier('en course il est coupé',
    rayonActif((g) => g.startRace('daily')) === false,
    'aucun butin sur un parcours, rien à happer');

  verifier('en patrouille aussi',
    rayonActif((g) => {
      g.save.data.ownedShips.push('aegis');
      g.save.data.ship = 'aegis';
      g.startGardian();
    }) === false,
    'le gardien a son canon');

  // Et le bouton qui le coupe ne doit pas rester à l'écran quand le rayon
  // n'existe plus : un bouton qui ne commande rien est pire qu'absent.
  const g = nouveauJeu();
  g.startRace('daily');
  verifier('couperRayon ne fait rien en course',
    g.couperRayon() === false, 'la commande est refusée');
}

// --- chaque mode se joue avec SA lignée -------------------------------------
// Quatre modes, quatre lignées, deux vaisseaux chacune. Il n'y a aucune raison
// de convoyer avec un vaisseau de course ou de patrouiller avec un collecteur.
//
// Le jeu punissait déjà le mauvais choix — mesuré : un MAMMOTH en course
// n'atteint même pas le bronze (124 s pour 95 s), un RAPTOR en convoi gagne
// 394 cr contre 758 au MULE — mais le joueur ne le découvrait qu'APRÈS avoir
// perdu sa partie. Le mode bascule maintenant sur la bonne coque au départ.
console.log('\nchaque mode prend sa lignée');
{
  const tousLesVaisseaux = (g) => {
    g.save.data.ownedShips = Object.keys(SHIPS);
    g.save.data.xp = 999999;
  };

  const essai = (nom, depart, lignee, lancer) => {
    const g = nouveauJeu();
    tousLesVaisseaux(g);
    g.save.data.ship = depart;
    lancer(g);
    const pris = g.save.data.ship;
    verifier(`${nom} : ${depart} → une coque de ${lignee}`,
      SHIPS[pris]?.lignee === lignee,
      `pilote ${pris} (lignée ${SHIPS[pris]?.lignee})`);
  };

  essai('course', 'mammoth', 'course', (g) => g.startRace('daily'));
  essai('patrouille', 'scout', 'police', (g) => g.startGardian());
  essai('convoi', 'raptor', 'transport', (g) => g.startConvoi('local'));

  // Et si le joueur pilote DÉJÀ une coque de la bonne lignée, on n'y touche
  // pas : il a choisi entre le HORNET et le RAPTOR, ce choix lui appartient.
  const g = nouveauJeu();
  tousLesVaisseaux(g);
  g.save.data.ship = 'hornet';
  g.startRace('daily');
  verifier('un choix déjà valide est respecté', g.save.data.ship === 'hornet',
    'le HORNET n\'est pas remplacé par le RAPTOR');

  // Sans aucune coque de la lignée, le mode refuse de démarrer.
  const h = nouveauJeu();
  h.save.data.ownedShips = ['scout'];
  h.save.data.ship = 'scout';
  const parti = h.startRace('daily');
  verifier('sans coque de course, la course refuse', parti === false,
    'startRace retourne false');
  verifier('et le joueur garde son vaisseau', h.save.data.ship === 'scout',
    'aucune bascule forcée');
}

// --- chaque vaisseau garde SES améliorations --------------------------------
// Un garage par coque, pas un garage pour tous : améliorer son SCOUT ne doit
// rien donner au HORNET. C'est ce qui rend chaque achat de vaisseau réel —
// sinon la deuxième coque arriverait déjà équipée.
console.log('\nun garage par vaisseau');
{
  const g = nouveauJeu();
  g.save.data.ownedShips = ['scout', 'hornet'];
  g.save.data.ship = 'scout';
  g.economy.credits = 99999;

  g.economy.buyUpgrade('engine');
  g.economy.buyUpgrade('engine');
  verifier('le SCOUT monte son moteur',
    g.economy.upgradeLevel('engine', 'scout') === 2, 'niveau 2');
  verifier('le HORNET n\'en profite pas',
    g.economy.upgradeLevel('engine', 'hornet') === 0, 'niveau 0');

  g.save.data.ship = 'hornet';
  g.economy.buyUpgrade('handling');
  verifier('et l\'inverse est vrai aussi',
    g.economy.upgradeLevel('handling', 'scout') === 0
    && g.economy.upgradeLevel('handling', 'hornet') === 1,
    'SCOUT 0, HORNET 1');

  // Le carburant aussi : chaque coque a son réservoir.
  const reservoirs = g.save.data.fuels || {};
  verifier('chaque coque a son réservoir',
    Object.keys(reservoirs).length >= 2,
    Object.keys(reservoirs).join(', ') || 'aucun');
}

console.log();
if (echecs) {
  console.error(`${echecs} vérification(s) en échec.`);
  process.exit(1);
}
console.log('OK — le départ est centré, et rentrer fonctionne toujours.');
