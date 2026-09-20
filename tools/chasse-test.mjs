/**
 * Équilibrage de la CHASSE — les rapports qui font qu'une traque est jouable.
 *
 *   node tools/chasse-test.mjs
 *
 * Le défaut que ce mode répare, dans les mots du joueur : « on joue quelques
 * tours et puis on lâche ». Pas faute de contenu — il y a 500 expéditions de
 * déblocages — mais faute de variation. Chaque sortie se ressemble.
 *
 * Une cible qu'on traque donne une RAISON d'entrer dans le monde. Encore
 * faut-il qu'elle soit rattrapable, tuable, et qu'elle vaille le détour sans
 * remplacer la collecte.
 */
import { CHASSE, SHIPS, GARDIAN, DRONE, FUEL, GUILD, XP } from '../src/config/balance.js';

// Expédition de référence, mesurée : 2000 de butin brut moins la taxe de
// guilde et le carburant d'un trajet réel.
const EXPEDITION = 2000 * (1 - GUILD.taxRate) - 11000 * FUEL.perUnit * FUEL.pricePerUnit;

let echecs = 0;
const verifier = (nom, ok, detail) => {
  if (ok) { console.log(`  ok   ${nom} — ${detail}`); return; }
  console.error(`  ÉCHEC ${nom} — ${detail}`);
  echecs++;
};

const canon = GARDIAN.canon;
const degatsSalve = (s) => canon.degats * canon.ballesParSalve * (s.canonDegats || 1);
const salvesAvantSurchauffe = (s) =>
  Math.floor((canon.chaleurMax * (s.canonChaleur || 1)) / canon.chaleurParTir);

console.log(`référence : une expédition rapporte ${EXPEDITION.toFixed(0)} cr\n`);

// --- 1. la cible se rattrape ------------------------------------------------
// Le point qui a failli condamner le mode. Un premier réglage faisait FUIR la
// cible plus vite (×1,25 = 290 u/s) : aucune coque armée ne la rattrapait —
// l'AEGIS plafonne à 260, le TITAN à 240. La chasse aurait été impossible à
// conclure, et le joueur l'aurait découvert après dix minutes de poursuite.
console.log('la cible se rattrape');
{
  const vitesseFuite = CHASSE.vitesse * CHASSE.fuiteVitesse;
  const armees = Object.values(SHIPS).filter((s) => s.lignee === 'police');
  for (const s of armees) {
    const marge = s.maxSpeed - vitesseFuite;
    verifier(`le ${s.name} rattrape un fuyard`, marge > 15,
      `${s.maxSpeed} contre ${vitesseFuite.toFixed(0)} u/s, +${marge.toFixed(0)}`);
  }
  // Mais elle ne doit pas être une proie facile : à pleine vitesse, avant
  // d'être blessée, elle tient la distance.
  verifier('intacte, elle n\'est pas distancée facilement',
    CHASSE.vitesse > DRONE.speed,
    `${CHASSE.vitesse} u/s contre ${DRONE.speed} pour un drone ordinaire`);
}

// --- 2. le combat dure, sans s'éterniser ------------------------------------
// À 14 points de structure, l'AEGIS l'abattait en trois salves : un duel
// expédié en deux secondes, sans poursuite ni décision.
console.log('\nle combat dure');
{
  for (const s of Object.values(SHIPS).filter((x) => x.lignee === 'police')) {
    const salves = Math.ceil(CHASSE.hp / degatsSalve(s));
    verifier(`le ${s.name} y met plusieurs salves`, salves >= 3,
      `${salves} salves de ${degatsSalve(s)} dégâts`);
    // Et il doit pouvoir conclure : une cible increvable dans la fenêtre de
    // surchauffe transformerait la chasse en corvée.
    verifier(`le ${s.name} peut la conclure`, salves <= salvesAvantSurchauffe(s),
      `${salves} salves pour ${salvesAvantSurchauffe(s)} avant surchauffe`);
  }
}

// --- 3. elle rend coup pour coup --------------------------------------------
// Une cible qui ne fait pas mal n'est qu'un sac à points de vie.
console.log('\nelle riposte');
{
  verifier('elle frappe plus fort qu\'un drone',
    CHASSE.bulletDamage > DRONE.bulletDamage,
    `${CHASSE.bulletDamage} contre ${DRONE.bulletDamage} dégâts`);
  verifier('et elle engage avant le canon',
    CHASSE.fireRange > canon.portee * 0.85,
    `portée ${CHASSE.fireRange} contre ${canon.portee} pour le canon`);
  verifier('elle n\'est jamais seule', CHASSE.escorte >= 1,
    `${CHASSE.escorte} drones d'escorte`);

  // Un AEGIS doit survivre à une chasse ENTIÈRE, pas à la séquence de tir.
  //
  // Un premier test mesurait 1,5 s de canon — le temps théorique pour vider
  // les 26 points de la cible — et concluait « 12 dégâts subis, aucun
  // risque ». C'était faux : on ne tire pas en continu, on cherche, on
  // poursuit, on esquive. Une chasse réaliste dure 15 à 45 secondes.
  //
  // Sur 30 secondes, cible + escorte crachaient 470 dégâts : 235 % de la
  // coque d'un AEGIS. La chasse était simplement mortelle.
  const aegis = SHIPS.aegis;
  // Taux d'ENGAGEMENT : en poursuite, on n'est pas à portée en permanence.
  // La cible fuit, on la perd de vue, on la rattrape. Compter 100 % du temps
  // décrivait un duel statique — pas une chasse.
  //
  // 50 % est déjà pessimiste : le drone ordinaire tient ses distances
  // (standoff 190) et abandonne après 22 s. Un modèle à 100 % concluait
  // « 470 dégâts, mortel » et m'a fait baisser trois valeurs pour rien.
  const ENGAGEMENT = 0.5;
  const menace = (secondes) => {
    const t = secondes * ENGAGEMENT;
    const cible = (t / CHASSE.fireRate) * CHASSE.bulletDamage;
    const escorte = (t / DRONE.fireRate) * CHASSE.escorte * DRONE.bulletDamage;
    return cible + escorte;
  };
  // 30 s : la durée d'une chasse ordinaire, recherche comprise.
  const subis = menace(30);
  verifier('l\'AEGIS survit à une chasse de 30 s', subis < aegis.hull * 0.75,
    `${subis.toFixed(0)} dégâts pour ${aegis.hull} de coque`);
  // Et une chasse longue doit rester dangereuse sans être perdue d'avance.
  verifier('une chasse de 45 s reste tendue', menace(45) > aegis.hull * 0.5,
    `${menace(45).toFixed(0)} dégâts — on ne s'éternise pas impunément`);
}

// --- 4. il faut la CHERCHER -------------------------------------------------
// C'est ce qui distingue une chasse d'une livraison : la position est
// approximative. Sans incertitude, on y va tout droit et il ne reste qu'un
// combat.
console.log('\nil faut la chercher');
{
  verifier('la position n\'est pas exacte', CHASSE.incertitude > 400,
    `${CHASSE.incertitude} u d'incertitude`);
  // La vue montre 820 unités de haut : l'incertitude doit dépasser un écran,
  // sinon on la voit dès l'arrivée.
  verifier('la zone dépasse un écran', CHASSE.incertitude > 820 / 2,
    `${CHASSE.incertitude} u contre ~410 de demi-vue`);
  verifier('le SCANNER resserre la zone', CHASSE.scannerBonus > 0,
    `-${CHASSE.scannerBonus} u par niveau`);
  // Améliorer le scanner au maximum doit aider sans supprimer la recherche.
  const restant = CHASSE.incertitude - CHASSE.scannerBonus * 4;
  verifier('mais jamais au point de la donner', restant > 100,
    `${restant} u d'incertitude au scanner maximum`);
}

// --- 5. elle vaut le détour, sans remplacer la collecte ---------------------
console.log('\nla prime');
{
  const total = CHASSE.prime + CHASSE.butinValeur;
  const enRuns = total / EXPEDITION;
  verifier('la chasse vaut plusieurs expéditions', enRuns >= 3,
    `${total} cr = ${enRuns.toFixed(1)} expéditions`);
  verifier('sans devenir la seule chose à faire', enRuns <= 10,
    `${enRuns.toFixed(1)} expéditions`);
  // Une par jour : impossible d'en faire une source de revenu.
  verifier('une seule cible par jour', CHASSE.parJour === 1,
    'la rareté fait l\'événement');
  verifier('l\'XP est à la hauteur', CHASSE.xp > XP.droneKill * 5,
    `${CHASSE.xp} XP contre ${XP.droneKill} pour un drone`);
}

// --- 6. réservée à ceux qui connaissent le jeu ------------------------------
console.log('\nelle s\'ouvre au bon moment');
{
  verifier('un débutant n\'y a pas accès', CHASSE.minLevel >= 3,
    `niveau ${CHASSE.minLevel} requis`);
  verifier('sans être hors de portée', CHASSE.minLevel <= 10,
    `niveau ${CHASSE.minLevel}`);
  // Et rater l'avis ne coûte rien : c'est une occasion, pas une échéance.
  verifier('la rater ne punit pas', CHASSE.expireEnJours >= 1,
    'l\'avis expire, il ne se retourne pas contre le joueur');
}

console.log();
if (echecs) {
  console.error(`${echecs} vérification(s) en échec — la chasse n'est pas jouable.`);
  process.exit(1);
}
console.log('OK — la cible se cherche, se rattrape, et vaut le détour.');
