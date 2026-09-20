/**
 * Le rayon tracteur et les mines.
 *
 *   node tools/rayon-mines-test.mjs
 *
 * Deux défauts corrigés ici, tous deux signalés en jouant :
 *
 *   1. AUCUN PLAFOND. Le butin était limité à `beamTargets` cibles, mais la
 *      boucle des mines parcourait toutes celles à portée. Cinq mines dans le
 *      rayon, cinq mines tractées vers la coque en même temps — le joueur
 *      n'avait aucune manœuvre à jouer, seulement à regarder.
 *
 *   2. AUCUN GESTE POUR S'EN SORTIR. Le rayon est automatique et sa force est
 *      ce qu'on améliore : monter son rayon happait les mines de PLUS LOIN et
 *      PLUS FORT. On payait pour aggraver son problème. N'importe quel pilote
 *      couperait l'alimentation — c'est maintenant possible.
 *
 * Le test travaille sur le vrai TractorSystem, pas sur une imitation.
 */
import { TractorSystem } from '../src/systems/TractorSystem.js';
import { MINE, SHIPS } from '../src/config/balance.js';

let echecs = 0;
const verifier = (nom, condition, detail) => {
  if (condition) { console.log(`  ok   ${nom} — ${detail}`); return; }
  console.error(`  ÉCHEC ${nom} — ${detail}`);
  echecs++;
};

// --- doublures minimales ----------------------------------------------------
// Juste ce que TractorSystem touche. Un faux objet trop riche masquerait un
// champ manquant au lieu de le révéler.
const faireJoueur = (ship = 'scout') => {
  const s = SHIPS[ship];
  return {
    x: 0, y: 0, vx: 0, vy: 0, mass: s.mass,
    stats: {
      r: s.r, beamRange: s.beamRange, beamPower: s.beamPower,
      beamTargets: s.beamTargets, dangerPull: 1,
    },
  };
};
const faireMine = (x, y) => ({ x, y, vx: 0, vy: 0, mass: 3, r: MINE.r, armed: 0, beamed: 0 });
const cargoVide = { canFit: () => true };

// --- 1. le plafond ----------------------------------------------------------
console.log('plafond de mines');
{
  const t = new TractorSystem();
  const p = faireJoueur();
  // Six mines bien à portée : l'ancienne boucle les prenait toutes.
  const mines = [60, 80, 100, 120, 140, 160].map((d) => faireMine(d, 0));
  t.update(0.016, p, cargoVide, [], mines, null);

  const tractees = mines.filter((m) => m.vx !== 0 || m.vy !== 0);
  verifier('le rayon ne happe pas toutes les mines à portée',
    tractees.length <= MINE.maxTractees,
    `${tractees.length} tractée(s) sur ${mines.length} à portée (plafond ${MINE.maxTractees})`);

  // Les plus PROCHES d'abord : happer une mine lointaine en laissant filer
  // celle qui touche la coque serait absurde.
  const distances = tractees.map((m) => Math.hypot(m.x, m.y)).sort((a, b) => a - b);
  verifier('ce sont les plus proches qui sont happées',
    distances.length > 0 && Math.max(...distances) <= 80,
    `mines happées à ${distances.map((d) => d.toFixed(0)).join(', ')} u`);
}

// --- 2. améliorer son rayon ne doit pas empirer les choses -----------------
console.log('\nprogression du rayon');
{
  // Le RANGER a un rayon nettement plus puissant et plus long que le SCOUT.
  // Avant le plafond, il happait mécaniquement plus de mines à la fois.
  const mines = () => [60, 90, 120, 150, 180, 210].map((d) => faireMine(d, 0));
  const compter = (ship) => {
    const t = new TractorSystem();
    const ms = mines();
    t.update(0.016, faireJoueur(ship), cargoVide, [], ms, null);
    return ms.filter((m) => m.vx !== 0 || m.vy !== 0).length;
  };
  const scout = compter('scout');
  const ranger = compter('ranger');
  verifier('un meilleur rayon ne happe pas plus de mines',
    ranger <= MINE.maxTractees && scout <= MINE.maxTractees,
    `scout ${scout}, ranger ${ranger} — plafond ${MINE.maxTractees}`);
}

// --- 3. la coupure ----------------------------------------------------------
console.log('\ncoupe-rayon');
{
  const t = new TractorSystem();
  const p = faireJoueur();
  const mines = [faireMine(70, 0)];
  t.update(0.016, p, cargoVide, [], mines, null);
  verifier('sans coupure, la mine est bien attirée',
    mines[0].vx !== 0, `vx = ${mines[0].vx.toFixed(2)}`);

  // Coupure : plus rien n'est tiré.
  t.couper();
  const avant = { vx: mines[0].vx, vy: mines[0].vy };
  t.update(0.016, p, cargoVide, [], mines, null);
  verifier('une fois coupé, le rayon ne tire plus rien',
    mines[0].vx === avant.vx && mines[0].vy === avant.vy,
    'la mine garde son inertie, elle n\'est plus accélérée');
  verifier('et le HUD sait que le rayon est coupé', t.coupe > 0,
    `${t.coupe.toFixed(2)}s restantes`);
  verifier('aucune mine n\'est signalée pendant la coupure',
    t.pullingMine === false, 'pullingMine = false');

  // Le rayon revient tout seul : pas de bouton à rappuyer pour se rallumer.
  let ecoule = 0;
  while (t.coupe > 0 && ecoule < 10) { t.update(0.1, p, cargoVide, [], mines, null); ecoule += 0.1; }
  verifier('il se rallume seul', t.coupe <= 0,
    `après ${ecoule.toFixed(1)}s (durée annoncée ${MINE.coupureDuree}s)`);

  const apres = { vx: mines[0].vx, vy: mines[0].vy };
  t.update(0.016, p, cargoVide, [], mines, null);
  verifier('et il retire de nouveau', mines[0].vx !== apres.vx,
    'la mine est reprise dans le rayon');
}

// --- 4. couper lâche AUSSI le butin ----------------------------------------
// C'est ce qui en fait une décision. Un bouton qui ne coûterait rien serait
// martelé en permanence, et la mine cesserait d'être une menace.
console.log('\nle prix du geste');
{
  const t = new TractorSystem();
  const p = faireJoueur();
  const butin = [{ x: 60, y: 0, vx: 0, vy: 0, mass: 2, r: 15, beamed: 0 }];
  t.couper();
  t.update(0.016, p, cargoVide, butin, [], null);
  verifier('couper lâche aussi le butin',
    butin[0].vx === 0 && butin[0].vy === 0,
    'le butin n\'est plus tiré non plus — le geste a un coût');

  const ramasses = t.update(0.016, p, cargoVide, butin, [], null);
  verifier('et on ne ramasse rien pendant la coupure',
    ramasses.length === 0, `${ramasses.length} objet(s) ramassé(s)`);
}

// --- 5. les mines désarmées restent ignorées -------------------------------
// Comportement existant, à ne pas casser : sans lui, la contre-mesure
// collectait toutes les mines sur la coque avant qu'elles se réarment.
console.log('\nrégressions');
{
  const t = new TractorSystem();
  const p = faireJoueur();
  const mines = [faireMine(60, 0), faireMine(70, 0)];
  mines[0].armed = 3;   // désarmée par une contre-mesure
  t.update(0.016, p, cargoVide, [], mines, null);
  verifier('une mine désarmée n\'est pas attirée',
    mines[0].vx === 0, 'elle reste où elle est');
  verifier('mais les autres le sont toujours',
    mines[1].vx !== 0, `vx = ${mines[1].vx.toFixed(2)}`);
}

console.log();
if (echecs) {
  console.error(`${echecs} vérification(s) en échec.`);
  process.exit(1);
}
console.log('OK — le rayon happe au plus ' + MINE.maxTractees
  + ' mines, et on peut couper.');
