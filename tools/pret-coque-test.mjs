/**
 * L'histoire prête-t-elle le vaisseau du métier ?
 *
 *   node tools/pret-coque-test.mjs
 *
 * Le problème : la campagne envoie le joueur en convoi, mais le convoi exige
 * une coque de transport. Un débutant ne possède que le SCOUT — la campagne
 * le renvoyait donc au garage réclamer 50 000 crédits, et s'arrêtait là.
 * Pour celui-là même à qui elle est destinée.
 *
 * Le prêt règle ça et sert de démonstration : on pilote le MULE pendant une
 * livraison, et l'envie de l'acheter vient d'avoir volé avec.
 *
 * Ce qu'un prêt ne doit JAMAIS faire : donner le vaisseau. Ni l'ajouter à la
 * flotte, ni rester en place après l'étape, ni survivre à une fermeture
 * brutale. C'est l'essentiel de ce que ce test surveille.
 */
import { GameManager, coqueDeBase } from '../src/core/GameManager.js';
import { SaveManager } from '../src/core/SaveManager.js';
import { EconomyManager } from '../src/systems/EconomyManager.js';
import { XpSystem } from '../src/systems/XpSystem.js';
import { SHIPS } from '../src/config/balance.js';
import { computeStats } from '../src/entities/Player.js';
import { offresConvoi } from '../src/systems/ConvoiSystem.js';
import { LIGNEE_DU_MODE } from '../src/config/campagne.js';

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

const muet = new Proxy({}, { get: () => () => {} });
/** Un joueur qui débute : le SCOUT, rien d'autre. */
function nouveauJeu(ships = ['scout'], actif = 'scout') {
  const save = new SaveManager();
  save.data.ownedShips = [...ships];
  save.data.ship = actif;
  save.data.pret = null;
  save.data.xp = 0;
  const economy = new EconomyManager(save);
  return new GameManager({
    save, economy, xp: new XpSystem(save),
    audio: muet, hud: muet, stats: muet,
    input: { update() {}, x: 0, y: 0, power: 0, setAnchor() {}, stop() {} },
    cam: new Proxy({ zoom: 1 }, { get: (o, k) => (k in o ? o[k] : () => {}) }),
    view: { w: 420, h: 900 },
  });
}

console.log('la coque d\'essai de chaque lignée');
{
  // La MOINS chère, pas la meilleure : c'est celle qu'on veut vendre ensuite.
  // Prêter le MAMMOTH tuerait l'envie du MULE.
  for (const [lignee, attendu] of [
    ['collecte', 'scout'], ['course', 'hornet'],
    ['transport', 'mule'], ['police', 'aegis'],
  ]) {
    const c = coqueDeBase(lignee);
    verifier(`${lignee} prête le ${attendu.toUpperCase()}`, c === attendu,
      `${c} (${SHIPS[c]?.cost} cr)`);
  }

  // Et c'est bien la moins chère des deux, quoi qu'on ajoute au catalogue.
  const pires = Object.values(SHIPS).filter((s) => {
    const base = coqueDeBase(s.lignee);
    return SHIPS[base].cost > s.cost;
  });
  verifier('aucune coque moins chère n\'est ignorée', pires.length === 0,
    pires.length ? pires.map((s) => s.id).join(', ') : 'la moins chère gagne');
}

console.log('\nle prêt quand le joueur n\'a rien');
{
  const g = nouveauJeu();
  verifier('sans prêt, le convoi est verrouillé', g.coqueDuMode('transport') === null,
    'aucune coque de transport possédée');

  const coque = g.preterCoque('transport');
  verifier('l\'histoire prête le MULE', coque === 'mule', `prêté : ${coque}`);
  verifier('le vaisseau actif devient le MULE', g.save.data.ship === 'mule',
    `ship = ${g.save.data.ship}`);
  verifier('le convoi accepte maintenant', g.coqueDuMode('transport') === 'mule',
    'coqueDuMode → mule');

  // LE POINT CRITIQUE : prêter n'est pas donner.
  verifier('le MULE n\'entre PAS dans la flotte',
    !g.save.data.ownedShips.includes('mule'),
    `flotte : ${g.save.data.ownedShips.join(', ')}`);

  const rendu = g.rendreCoque();
  verifier('le prêt se rend', rendu?.coque === 'mule', `rendu : ${rendu?.coque}`);
  verifier('le SCOUT revient', g.save.data.ship === 'scout',
    `ship = ${g.save.data.ship}`);
  verifier('la flotte est intacte',
    g.save.data.ownedShips.length === 1 && g.save.data.ownedShips[0] === 'scout',
    `flotte : ${g.save.data.ownedShips.join(', ')}`);
}

console.log('\nle prêt quand le joueur possède déjà la lignée');
{
  const g = nouveauJeu(['scout', 'mammoth'], 'scout');
  const coque = g.preterCoque('transport');
  verifier('on ne prête rien à qui possède', coque === null, `prêt : ${coque}`);
  // Le joueur garde SON vaisseau — et le meilleur, pas la coque d'essai.
  verifier('sa propre coque est retenue', g.coqueDuMode('transport') === 'mammoth',
    'le MAMMOTH plutôt qu\'un MULE prêté');
}

console.log('\nchaque mode de l\'histoire trouve une coque');
{
  // Le vrai risque : une étape dont personne ne peut lancer le mode. Un
  // débutant doit pouvoir jouer TOUTES les étapes de la campagne.
  for (const [mode, lignee] of Object.entries(LIGNEE_DU_MODE)) {
    const g = nouveauJeu();
    g.preterCoque(lignee);
    const c = g.coqueDuMode(lignee);
    verifier(`un débutant peut lancer « ${mode} »`, c !== null,
      `${lignee} → ${c}`);
  }
  // Collecte et chasse n'exigent aucune lignée : rien à prêter, et surtout
  // pas de plantage sur un appel avec undefined.
  const g = nouveauJeu();
  const rien = g.preterCoque(undefined);
  verifier('collecte ne demande aucun prêt', rien === null && g.save.data.ship === 'scout',
    'aucun prêt, SCOUT conservé');
}

console.log('\nle prêt ne survit pas à une fermeture brutale');
{
  // Les modes écrivent `ship` sur le disque en démarrant : sans trace du
  // prêt, rouvrir le jeu laissait le joueur aux commandes d'un MULE absent
  // de sa flotte. On simule la fermeture en reconstruisant tout depuis la
  // sauvegarde, comme au lancement.
  const g = nouveauJeu();
  g.preterCoque('transport');
  g.save.save();
  verifier('le prêt est noté dans la sauvegarde', g.save.data.pret?.coque === 'mule',
    `pret = ${JSON.stringify(g.save.data.pret)}`);

  const repris = new SaveManager();
  verifier('après fermeture, le disque porte encore le MULE',
    repris.data.ship === 'mule',
    `ship relu = ${repris.data.ship}`);

  const economy = new EconomyManager(repris);
  const g2 = new GameManager({
    save: repris, economy, xp: new XpSystem(repris),
    audio: muet, hud: muet, stats: muet,
    input: { update() {}, x: 0, y: 0, power: 0, setAnchor() {}, stop() {} },
    cam: new Proxy({ zoom: 1 }, { get: (o, k) => (k in o ? o[k] : () => {}) }),
    view: { w: 420, h: 900 },
  });
  verifier('le démarrage rend la coque', g2.save.data.ship === 'scout',
    `ship = ${g2.save.data.ship}`);
  verifier('et efface la trace du prêt', !g2.save.data.pret,
    `pret = ${JSON.stringify(g2.save.data.pret)}`);
  verifier('la flotte n\'a pas gagné de vaisseau',
    !g2.save.data.ownedShips.includes('mule'),
    `flotte : ${g2.save.data.ownedShips.join(', ')}`);
}

console.log('\nabandonner rend la coque');
{
  // Abandonner ne passe pas par la vérification de campagne : c'est le
  // chemin par lequel on garderait le vaisseau sans le payer.
  const g = nouveauJeu();
  g.preterCoque('transport');
  verifier('en vol avec le MULE prêté', g.save.data.ship === 'mule', 'ship = mule');
  g.abandonRun();
  verifier('l\'abandon rend la coque', g.save.data.ship === 'scout',
    `ship = ${g.save.data.ship}`);
  verifier('rien n\'est resté dans la flotte',
    !g.save.data.ownedShips.includes('mule'),
    `flotte : ${g.save.data.ownedShips.join(', ')}`);
}

console.log('\nle prêt ignore le verrou de niveau');
{
  // AEGIS demande le niveau 8. Pendant l'histoire, c'est le récit qui décide
  // quand on pilote une coque de police — sinon l'étape serait injouable.
  const g = nouveauJeu();
  verifier('AEGIS est verrouillé au niveau 8', (SHIPS.aegis.minLevel || 0) > 0,
    `minLevel = ${SHIPS.aegis.minLevel}`);
  const c = g.preterCoque('police');
  verifier('l\'histoire le prête quand même', c === 'aegis',
    `niveau ${g.xp?.level ?? 0}, prêté : ${c}`);
}

console.log('\nla coque prêtée arrive TOUT ÉQUIPÉE');
{
  // Le joueur, mot pour mot : « sans aucun équipement ajouté, c'est longggg
  // et très difficile ! Je suis mort sur une seule route ! Mine, drone de
  // partout, aucun moyen de défense ou pour éviter. »
  //
  // Mesuré : un MULE nu tient 210 u/s avec un virage de 7, et doit traverser
  // quatre segments semant chacun 5 mines, 2 drones et 9 astéroïdes. Équipé,
  // c'est un autre vaisseau — et c'est celui-là qu'on veut faire essayer.
  const g = nouveauJeu();
  const avant = computeStats('mule', g.economy.shipUpgrades('mule'), g.save.data.modules);
  g.preterCoque('transport', 'mule');
  const pretee = computeStats('mule', g.economy.shipUpgrades('mule'), g.save.data.modules);

  verifier('elle va plus vite', pretee.maxSpeed > avant.maxSpeed * 1.2,
    `${Math.round(avant.maxSpeed)} → ${Math.round(pretee.maxSpeed)} u/s`);
  verifier('elle tourne mieux', pretee.turn > avant.turn * 1.2,
    `${avant.turn.toFixed(1)} → ${pretee.turn.toFixed(1)}`);

  // Mais elle ne DONNE rien : les coques du joueur restent nues, et rien
  // n'est écrit dans la sauvegarde.
  const scout = computeStats('scout', g.economy.shipUpgrades('scout'), g.save.data.modules);
  verifier('les coques du joueur restent nues',
    scout.maxSpeed === SHIPS.scout.maxSpeed,
    `SCOUT à ${Math.round(scout.maxSpeed)} u/s`);

  g.rendreCoque();
  const rendue = computeStats('mule', g.economy.shipUpgrades('mule'), g.save.data.modules);
  verifier('rendue, elle redevient nue', Math.round(rendue.maxSpeed) === Math.round(avant.maxSpeed),
    `${Math.round(rendue.maxSpeed)} u/s`);
  const ecrit = g.save.data.upgrades.mule || {};
  verifier('aucune amélioration offerte',
    Object.values(ecrit).every((v) => v === 0),
    JSON.stringify(ecrit));

  // Et l'objectif qui EXIGE le MAMMOTH le reste : les contrats se calent sur
  // la soute de BASE, pas sur celle qu'un prêt équiperait.
  const offres = offresConvoi('mule');
  const plafond = Math.max(...offres.map((o) => o.volume));
  verifier('le MULE équipé ne peut toujours pas porter 560', plafond < 560,
    `plafond ${plafond}`);
}

console.log(echecs ? `\n${echecs} échec(s)` : '\nle prêt de coque tient : on essaie, on ne reçoit pas.');
process.exit(echecs ? 1 : 0);
