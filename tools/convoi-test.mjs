/**
 * Équilibrage du mode CONVOI — les rapports qui font le mode.
 *
 *   node tools/convoi-test.mjs
 *
 * Ce test ne vérifie pas que le code marche : il vérifie que les CHIFFRES
 * disent encore ce qu'on voulait qu'ils disent. Chaque seuil ici correspond à
 * une décision de conception, pas à une valeur constatée. Modifier balance.js
 * et voir ce test tomber n'est pas un bug — c'est la question « es-tu sûr ? ».
 */
import { CONVOI, SHIPS, FUEL, GUILD } from '../src/config/balance.js';

// Expédition de référence, mesurée : 2000 de butin brut, moins la taxe de
// guilde et le carburant d'un trajet réel (~11 000 unités parcourues).
const EXPEDITION_CR = 2000 * (1 - GUILD.taxRate) - 11000 * FUEL.perUnit * FUEL.pricePerUnit;
const EXPEDITION_MIN = 3;
const COLLECTE_PAR_MIN = EXPEDITION_CR / EXPEDITION_MIN;

const vitesseChargee = (s) => s.maxSpeed * (1 - s.massPenalty * 0.8);
const prime = (volume) => CONVOI.primeBase + CONVOI.primeParVolume * volume;

let echecs = 0;
const verifier = (nom, condition, detail) => {
  if (condition) { console.log(`  ok   ${nom} — ${detail}`); return; }
  console.error(`  ÉCHEC ${nom} — ${detail}`);
  echecs++;
};

console.log(`référence : la collecte rapporte ${COLLECTE_PAR_MIN.toFixed(0)} cr/min\n`);

// --- 1. le convoi paie mieux que la collecte, sans l'écraser ----------------
// S'il paie moins, personne n'achète le MULE. S'il paie beaucoup plus, la
// collecte devient le mode qu'on subit en attendant — et c'est le cœur du jeu.
console.log('rémunération');
{
  const mule = SHIPS.mule;
  const contrat = CONVOI.contrats.find((c) => c.id === 'regional');
  const volume = mule.cargo * contrat.remplissage;
  const minutes = contrat.distance / vitesseChargee(mule) / 60;
  const parMin = prime(volume) / minutes;
  const ratio = parMin / COLLECTE_PAR_MIN;
  verifier('intact paie mieux que la collecte', ratio >= 1.3,
    `${parMin.toFixed(0)} cr/min = ${ratio.toFixed(2)}x`);
  verifier('sans écraser la collecte', ratio <= 2.0,
    `${ratio.toFixed(2)}x (plafond 2,0x)`);
}

// --- 2. l'écart entre bien et mal piloter ----------------------------------
// C'est LE rapport du mode. Sans écart, la conduite n'a pas d'importance et le
// convoi devient un trajet à vide de deux minutes.
console.log('\nétat du fret');
{
  const mule = SHIPS.mule;
  const volume = mule.cargo * 0.8;
  const intact = prime(volume);
  const epave = prime(volume) * CONVOI.fretMinimum;
  verifier('livrer intact vaut bien plus qu\'une épave', intact / epave >= 3,
    `${intact.toFixed(0)} cr contre ${epave.toFixed(0)} cr = ${(intact / epave).toFixed(1)}x`);

  // Un convoi saccagé doit tomber SOUS la collecte : mal piloter doit coûter
  // quelque chose de réel, sinon le risque n'en est pas un.
  const contrat = CONVOI.contrats.find((c) => c.id === 'regional');
  const minutes = contrat.distance / vitesseChargee(mule) / 60;
  const moitie = (prime(volume) * 0.5) / minutes;
  verifier('un fret à moitié perdu paie moins que la collecte',
    moitie < COLLECTE_PAR_MIN,
    `${moitie.toFixed(0)} cr/min contre ${COLLECTE_PAR_MIN.toFixed(0)}`);

  // On livre toujours quelque chose : rentrer les mains vides après deux
  // minutes de vol est la punition qui fait fermer le jeu.
  verifier('on n\'arrive jamais à zéro', CONVOI.fretMinimum > 0,
    `plancher à ${(CONVOI.fretMinimum * 100).toFixed(0)} % de la prime`);
}

// --- 3. les longs contrats ne doivent pas être déficitaires -----------------
// Sans défraiement du carburant, un contrat de 18 000 unités coûtait 1 377 cr
// de carburant pour 1 300 de prime. Le mode se serait réduit aux livraisons
// de proximité, et le MAMMOTH n'aurait jamais servi.
console.log('\ncarburant');
{
  verifier('le carburant est défrayé', CONVOI.defraiementCarburant === true,
    'sinon les longs contrats sont déficitaires');
  const plusLong = CONVOI.contrats[CONVOI.contrats.length - 1];
  const cout = plusLong.distance * FUEL.perUnit * FUEL.pricePerUnit;
  const volume = SHIPS.mule.cargo * plusLong.remplissage;
  verifier('le plus long contrat resterait déficitaire sans lui',
    cout > prime(volume) * 0.5,
    `carburant ${cout.toFixed(0)} cr contre prime ${prime(volume).toFixed(0)} cr`);
}

// --- 4. le MAMMOTH est une vraie promotion ---------------------------------
// Il ne va pas plus vite — il porte plus. Si sa prime à la minute n'était pas
// meilleure, ses 120 000 crédits n'achèteraient qu'une soute inutile, et on
// referait au MAMMOTH l'erreur qu'on répare pour le MULE.
console.log('\nprogression de la lignée');
{
  const contrat = CONVOI.contrats.find((c) => c.id === 'regional');
  const gain = (s) => prime(s.cargo * contrat.remplissage)
    / (contrat.distance / vitesseChargee(s) / 60);
  const m = gain(SHIPS.mule);
  const mm = gain(SHIPS.mammoth);
  verifier('le MAMMOTH gagne mieux sa vie que le MULE', mm > m * 1.15,
    `${mm.toFixed(0)} cr/min contre ${m.toFixed(0)}`);
  verifier('mais il est plus lent', SHIPS.mammoth.maxSpeed < SHIPS.mule.maxSpeed,
    `${SHIPS.mammoth.maxSpeed} u/s contre ${SHIPS.mule.maxSpeed}`);
  verifier('et bien plus voyant', SHIPS.mammoth.heat > SHIPS.mule.heat,
    `signature ${SHIPS.mammoth.heat} contre ${SHIPS.mule.heat}`);
}

// --- 5. le mode est un VOYAGE, pas une course d'épicerie -------------------
// À 24 secondes le trajet, choisir sa route n'aurait aucun sens : on verrait
// la destination depuis le départ.
console.log('\ndurée');
{
  for (const c of CONVOI.contrats) {
    const minutes = c.distance / vitesseChargee(SHIPS.mule) / 60;
    verifier(`contrat ${c.id} dure assez pour qu'une route se choisisse`,
      minutes >= 1.0, `${minutes.toFixed(1)} min au MULE`);
  }
  const plusLong = CONVOI.contrats[CONVOI.contrats.length - 1];
  const minutes = plusLong.distance / vitesseChargee(SHIPS.mule) / 60;
  verifier('sans devenir une corvée', minutes <= 4,
    `${minutes.toFixed(1)} min pour le plus long`);
}

// --- 6. le délai ne peut pas annuler le travail ----------------------------
// §14.2 : une mécanique de temps qui efface ce qui est accompli punit deux
// fois. Rater l'heure coûte un bonus, jamais le contrat.
console.log('\nponctualité');
{
  verifier('le bonus reste un bonus', CONVOI.bonusPonctualite > 0 && CONVOI.bonusPonctualite <= 0.4,
    `+${(CONVOI.bonusPonctualite * 100).toFixed(0)} % pour l'heure tenue`);
  for (const c of CONVOI.contrats) {
    const minimum = c.distance / vitesseChargee(SHIPS.mule);
    verifier(`délai ${c.id} tenable en pilotant bien`,
      c.delai > minimum * 1.15,
      `${c.delai}s pour un trajet direct de ${minimum.toFixed(0)}s`);
  }
}

// --- 7. le convoi ouvre bien la lignée transport ---------------------------
console.log('\ncohérence des lignées');
{
  verifier('le convoi exige un vaisseau de transport',
    SHIPS[CONVOI.ship]?.lignee === 'transport',
    `${CONVOI.ship} est de la lignée ${SHIPS[CONVOI.ship]?.lignee}`);
  verifier('c\'est le premier de sa lignée, pas l\'aboutissement',
    SHIPS[CONVOI.ship].cost < SHIPS.mammoth.cost,
    `${SHIPS[CONVOI.ship].cost} cr contre ${SHIPS.mammoth.cost} pour le MAMMOTH`);
}


// --- 8. on ne part pas dans un champ de mines -------------------------------
// Trois mines fonçaient sur le convoi avant même qu'il ait quitté la zone
// d'amarrage. Elles n'y naissaient pas — mesuré, le plus proche objet était à
// 525 unités — mais le convoi va DROIT dessus à 166 u/s : trois secondes de
// vol. Une livraison ne peut pas commencer en manœuvrant déjà.
console.log('\nle départ est dégagé');
{
  const mule = SHIPS.mule;
  const vitesse = vitesseChargee(mule);
  const secondes = CONVOI.departDegage / vitesse;
  verifier('le premier obstacle laisse le temps de partir', secondes >= 5,
    `${CONVOI.departDegage} u = ${secondes.toFixed(1)}s de vol`);
  verifier('sans rendre le début vide et long', secondes <= 15,
    `${secondes.toFixed(1)}s avant la première menace`);

  // Le corridor doit rester assez large pour qu'une ligne s'y trace. À 900,
  // les 16 objets d'un segment donnaient un croisement toutes les 1,7 s.
  const objets = CONVOI.minesParSegment + CONVOI.dronesParSegment
    + CONVOI.asteroidesParSegment;
  const contrat = CONVOI.contrats.find((c) => c.id === 'regional');
  const segment = contrat.distance / CONVOI.segmentsParContrat;
  const densite = objets / (segment * CONVOI.corridorLargeur / 1e6);

  // Référence : une expédition en bande 1 tourne autour de 6,6 objets par
  // million d'unités carrées — et on y contourne librement. Le convoi va tout
  // droit dans un couloir : il lui en faut MOINS pour rester jouable.
  verifier('le corridor est plus clairsemé qu\'une expédition', densite < 6,
    `${densite.toFixed(1)} objets/Mu² contre ~6,6 en expédition`);
  verifier('mais pas vide', densite > 1.2,
    `${densite.toFixed(1)} objets/Mu²`);

  // Et de la place pour esquiver : le vaisseau doit pouvoir passer à côté d'un
  // obstacle sans sortir du couloir.
  verifier('assez large pour contourner',
    CONVOI.corridorLargeur >= mule.r * 20,
    `${CONVOI.corridorLargeur} u pour un vaisseau de ${mule.r * 2} u`);
}

console.log();
if (echecs) {
  console.error(`${echecs} vérification(s) en échec — l'équilibrage du convoi a bougé.`);
  process.exit(1);
}
console.log('OK — le convoi paie le pilotage, pas la distance.');
