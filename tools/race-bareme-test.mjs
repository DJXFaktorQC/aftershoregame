/**
 * Les paliers de la course sont-ils encore ATTEIGNABLES ?
 *
 *   node tools/race-bareme-test.mjs
 *
 * race-test.mjs vérifie la mécanique — franchir, chronométrer, payer une
 * seule fois. Celui-ci vérifie tout autre chose : que les temps demandés
 * correspondent encore à la vitesse réelle du vaisseau.
 *
 * Il existe parce que le piège s'est refermé une fois. Les paliers avaient
 * été calibrés sur un HORNET à 345 u/s ; le ralentissement de la course
 * (RACE.speedMul, ajouté pour rendre les astéroïdes évitables) l'a ramené à
 * 258 u/s sans que personne ne les recalcule. L'or est resté à 54 s alors
 * qu'une ligne PARFAITE en demandait 56 : il était devenu impossible, et rien
 * ne le signalait — le joueur aurait simplement conclu qu'il était mauvais.
 *
 * Toucher à speedMul, à la vitesse du HORNET, au nombre de portes ou à leur
 * espacement fera tomber ce test. C'est le but : ces quatre valeurs décident
 * ensemble de ce qu'un temps veut dire.
 */
import { RACE, SHIPS, VIEW } from '../src/config/balance.js';

const hornet = SHIPS[RACE.ship];
const vitesse = hornet.maxSpeed * RACE.speedMul;
const trace = RACE.gates * RACE.spacing;

// Facteur de serpentage : le rapport entre la distance réellement parcourue
// et la distance à vol d'oiseau. On ne vole jamais droit d'une porte à
// l'autre — il faut contourner les astéroïdes et se réaligner.
//
// Les trois repères correspondent à trois niveaux de jeu observables :
const LIGNE_PARFAITE = 1.05;   // trajectoire idéale, quasi inatteignable
const BON_PILOTAGE = 1.25;     // portes propres, peu de corrections
const PILOTAGE_MOYEN = 1.50;   // on hésite, on se réaligne souvent

const tempsPour = (facteur) => (trace * facteur) / vitesse;
const facteurExige = (temps) => (temps * vitesse) / trace;

let echecs = 0;
const verifier = (nom, condition, detail) => {
  if (condition) { console.log(`  ok   ${nom} — ${detail}`); return; }
  console.error(`  ÉCHEC ${nom} — ${detail}`);
  echecs++;
};

console.log(`${RACE.ship.toUpperCase()} ${hornet.maxSpeed} u/s → ${vitesse.toFixed(0)} u/s en course`);
console.log(`tracé ${RACE.gates} portes × ${RACE.spacing} u = ${trace} u`);
console.log(`ligne parfaite ${tempsPour(LIGNE_PARFAITE).toFixed(0)}s · `
  + `bon pilotage ${tempsPour(BON_PILOTAGE).toFixed(0)}s · `
  + `moyen ${tempsPour(PILOTAGE_MOYEN).toFixed(0)}s\n`);

const [bronze, argent, or] = RACE.tiers;

console.log('atteignabilité');
{
  // L'or doit rester possible, sinon le palier n'est pas un objectif mais un
  // mensonge. On exige une marge au-delà de la ligne parfaite : personne ne
  // vole parfaitement à travers 26 astéroïdes.
  const f = facteurExige(or.time);
  verifier('l\'or est atteignable', f > LIGNE_PARFAITE,
    `exige un serpentage ≤ ${f.toFixed(2)} (ligne parfaite = ${LIGNE_PARFAITE})`);
  verifier('l\'or reste un exploit', f < BON_PILOTAGE,
    `${f.toFixed(2)} : un bon pilotage (${BON_PILOTAGE}) ne suffit pas`);

  // Le bronze doit tomber dès la première course terminée. Un joueur qui
  // franchit toutes les portes sans rien gagner ne recommence pas.
  const fb = facteurExige(bronze.time);
  verifier('le bronze tombe dès la première course', fb >= PILOTAGE_MOYEN,
    `exige ${fb.toFixed(2)}, un pilotage moyen vaut ${PILOTAGE_MOYEN}`);

  // L'argent est le palier de progression : hors de portée au début, il
  // récompense l'apprentissage du tracé.
  const fa = facteurExige(argent.time);
  verifier('l\'argent demande de progresser', fa > BON_PILOTAGE && fa < PILOTAGE_MOYEN,
    `exige ${fa.toFixed(2)}, entre bon (${BON_PILOTAGE}) et moyen (${PILOTAGE_MOYEN})`);
}

console.log('\ncohérence du barème');
{
  verifier('les paliers vont du plus lent au plus rapide',
    bronze.time > argent.time && argent.time > or.time,
    `${bronze.time}s > ${argent.time}s > ${or.time}s`);
  verifier('et paient de mieux en mieux',
    bronze.credits < argent.credits && argent.credits < or.credits,
    `${bronze.credits} < ${argent.credits} < ${or.credits} cr`);

  // La limite de temps est un filet, pas une difficulté. Si elle mordait, un
  // joueur lent perdrait sa course au lieu de gagner son bronze.
  verifier('la limite de temps ne mord jamais',
    RACE.timeLimit > bronze.time * 1.5,
    `${RACE.timeLimit}s contre un bronze à ${bronze.time}s`);
}

console.log('\nlisibilité en course');
{
  // Le ralentissement et le recul de caméra forment un couple : c'est leur
  // COMBINAISON qui donne le temps de réaction. Reculer seul rendait le
  // vaisseau illisible (14 px), ralentir seul ne montrait pas plus loin.
  verifier('la caméra recule en course',
    VIEW.raceWorldHeight > VIEW.targetWorldHeight,
    `${VIEW.raceWorldHeight} u contre ${VIEW.targetWorldHeight} en expédition`);
  verifier('sans rendre le vaisseau illisible',
    VIEW.raceWorldHeight <= 1300,
    `${VIEW.raceWorldHeight} u — à 1640 le vaisseau tombait à 14 px`);
  verifier('la course est ralentie', RACE.speedMul < 1,
    `×${RACE.speedMul} — la vue seule ne suffisait pas`);
  verifier('sans devenir molle', RACE.speedMul >= 0.65,
    `×${RACE.speedMul} : le chrono doit rester tendu`);
}

console.log();
if (echecs) {
  console.error(`${echecs} vérification(s) en échec — les paliers ne correspondent`);
  console.error('plus à la vitesse réelle. Recalculer avec la longueur du tracé.');
  process.exit(1);
}
console.log('OK — les trois paliers correspondent à trois niveaux de jeu.');
