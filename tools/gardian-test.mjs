/**
 * Verifie la logique du mode Gardian, sans navigateur.
 *
 *   node tools/gardian-test.mjs
 *
 * Ce qui doit tenir :
 *  - une vague ne se termine que quand le secteur est vide ;
 *  - la prime est versee au nettoyage, jamais avant ;
 *  - rentrer garde tout, mourir coute 80 % ;
 *  - l'XP acquise avant la session n'est jamais entamee.
 */
import { GardianSystem, PHASE } from '../src/systems/GardianSystem.js';
import { GARDIAN } from '../src/config/balance.js';

let soucis = 0;
const verif = (nom, obtenu, attendu) => {
  const ok = obtenu === attendu;
  console.log(`  ${ok ? 'ok  ' : 'ECHEC'} ${nom} : ${obtenu}${ok ? '' : ` (attendu ${attendu})`}`);
  if (!ok) soucis++;
};

const g = new GardianSystem();
g.demarrer();
verif('phase au demarrage', g.phase, PHASE.ANNONCE);
verif('premiere vague', g.vague, 1);

// L'annonce s'ecoule, puis il faut peupler.
let action = g.update(GARDIAN.annonceVague + 0.1, 0);
verif('apres annonce', action, 'spawn');
verif('phase de combat', g.phase, PHASE.COMBAT);

// Tant qu'il reste des hostiles, rien ne bouge et rien n'est verse.
g.update(1, 3);
verif('xp pendant le combat', g.xpSession, 0);
verif('toujours en combat', g.phase, PHASE.COMBAT);

// Des kills : comptes immediatement.
g.compterKill('mine');
g.compterKill('drone');
verif('xp apres 1 mine + 1 drone', g.xpSession,
  GARDIAN.xpParMine + GARDIAN.xpParDrone);

// Secteur vide : la prime tombe.
g.update(0.1, 0);
verif('phase apres nettoyage', g.phase, PHASE.ACCALMIE);
verif('prime versee', g.xpSession,
  GARDIAN.xpParMine + GARDIAN.xpParDrone + GARDIAN.primeBase);

// L'accalmie s'ecoule, la decision arrive.
action = g.update(GARDIAN.pauseEntreVagues + 0.1, 0);
verif('apres accalmie', action, 'decision');
verif('phase de decision', g.phase, PHASE.DECISION);

// L'apercu doit annoncer la vague SUIVANTE.
const a = g.apercu();
verif('apercu = vague 2', a.vague, 2);
verif('drones annonces', a.drones, GARDIAN.dronesVague(2));

// Continuer : nouvelle vague, l'xp reste en jeu.
const avant = g.xpSession;
g.continuer();
verif('vague apres continuer', g.vague, 2);
verif('xp conservee en jeu', g.xpSession, avant);

// --- rentrer garde tout -------------------------------------------------------
const g2 = new GardianSystem();
g2.demarrer();
g2.xpSession = 500;
g2.vague = 4;
const r = g2.rentrer();
verif('rentrer : xp gardee', r.xp, 500);
verif('rentrer : vagues', r.vagues, 4);
verif('session close', g2.actif, false);

// --- mourir coute 80 % --------------------------------------------------------
const g3 = new GardianSystem();
g3.demarrer();
g3.xpSession = 500;
g3.vague = 4;
const m = g3.mourir();
verif('mourir : perdu', m.perdu, 400);
verif('mourir : reste', m.xp, 100);
verif('mourir : aucun credit', m.credits, 0);

// --- le plancher de niveau tient ---------------------------------------------
// forfeit() ne doit jamais faire redescendre sous le niveau atteint.
const { XpSystem } = await import('../src/systems/XpSystem.js');
const save = { data: { xp: 0, xpBySource: {} }, save() {} };
const xp = new XpSystem(save);
xp.grant(2000, 'test');
const niveauAvant = xp.level;
xp.forfeit(99999);
console.log(`  ok   niveau avant ${niveauAvant}, apres forfeit massif ${xp.level}`);
if (xp.level < niveauAvant) {
  console.log('  ECHEC le niveau a regresse');
  soucis++;
}

console.log('');
if (soucis) { console.error(`${soucis} probleme(s).`); process.exit(1); }
console.log('OK — la logique Gardian tient.');
