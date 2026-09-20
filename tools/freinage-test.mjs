/**
 * Lever le pouce arrête-t-il vraiment le vaisseau ?
 *
 *   node tools/freinage-test.mjs
 *
 * Ce test existe parce que le contraire s'est produit. En ajoutant une
 * rémanence de poussée — pour que lâcher le stick le temps de toucher un
 * bonus ne coûte pas sa vitesse — le freinage a disparu : un RANGER moteur
 * au maximum parcourait 596 unités avant de s'arrêter, dans une zone
 * d'amarrage de 150. On traversait la station quatre fois de suite sans
 * pouvoir s'y poser.
 *
 * Les deux besoins tirent en sens opposés, et c'est tout l'intérêt de les
 * mesurer ensemble : assez d'élan pour le geste, assez de frein pour rentrer.
 *
 * Le test fait voler le VRAI Player, pas une simulation.
 */
import { Player, computeStats } from '../src/entities/Player.js';
import { SHIPS, WORLD, STICK, UPGRADES, FUEL } from '../src/config/balance.js';

let echecs = 0;
const verifier = (nom, ok, detail) => {
  if (ok) { console.log(`  ok   ${nom} — ${detail}`); return; }
  console.error(`  ÉCHEC ${nom} — ${detail}`);
  echecs++;
};

// Soute vide : le cas le plus rapide, donc le plus difficile à arrêter.
const cargoVide = { mass: 0, loadRatio: 0 };
const maxUpgrades = Object.fromEntries(UPGRADES.map((u) => [u.id, u.max]));

/**
 * Lance le vaisseau à fond, lâche le stick, et mesure ce qu'il parcourt
 * encore. `tenir` simule le doigt maintenu quelques instants de plus.
 */
function distanceArret(shipId, upgrades) {
  const stats = computeStats(shipId, upgrades, { owned: [], equipped: [] });
  const p = new Player();
  p.spawn(stats, 0, 0, FUEL.capacity, 1);
  const dt = 1 / 60;
  // Accélérer jusqu'à la vitesse maximale.
  for (let i = 0; i < 600 && p.speed < p.effMax * 0.995; i++) {
    p.update(dt, 1, 0, cargoVide, null);
  }
  const vDepart = p.speed;
  const x0 = p.x, y0 = p.y;
  // Doigt levé.
  let t = 0;
  while (p.speed > 5 && t < 20) { p.update(dt, 0, 0, cargoVide, null); t += dt; }
  return { v: vDepart, d: Math.hypot(p.x - x0, p.y - y0), t };
}

console.log(`zone d'amarrage : rayon ${WORLD.stationRadius} u`
  + ` · vitesse max pour s'amarrer ${WORLD.dockSpeed} u/s\n`);

console.log('freinage');
{
  // Le cas qui a révélé le défaut : RANGER, moteur et maniabilité au maximum.
  const r = distanceArret('ranger', maxUpgrades);
  console.log(`  RANGER équipé au maximum : ${r.v.toFixed(0)} u/s`);
  // Deux fois la zone : on doit pouvoir viser la station et s'y arrêter sans
  // manœuvre de rattrapage.
  const limite = WORLD.stationRadius * 2;
  verifier('s\'arrête dans le voisinage de la station',
    r.d <= limite, `${r.d.toFixed(0)} u parcourues (limite ${limite})`);
  verifier('et assez vite pour être jouable',
    r.t <= 1.6, `${r.t.toFixed(1)} s`);

  // Toutes les coques doivent rester manœuvrables, pas seulement celle-là.
  for (const id of Object.keys(SHIPS)) {
    const s = distanceArret(id, maxUpgrades);
    verifier(`${SHIPS[id].name} s'arrête proprement`,
      s.d <= WORLD.stationRadius * 2.6,
      `${s.d.toFixed(0)} u depuis ${s.v.toFixed(0)} u/s`);
  }
}

// --- mais l'inertie doit survivre ------------------------------------------
// Un vaisseau qui s'arrête net serait une voiture, pas un cargo. Et surtout,
// la rémanence de poussée doit continuer de couvrir le geste vers une bulle
// de bonus : c'est pour ça qu'elle existe.
console.log('\nl\'inertie reste');
{
  const stats = computeStats('scout', maxUpgrades, { owned: [], equipped: [] });
  const p = new Player();
  p.spawn(stats, 0, 0, FUEL.capacity, 1);
  const dt = 1 / 60;
  for (let i = 0; i < 600 && p.speed < p.effMax * 0.995; i++) {
    p.update(dt, 1, 0, cargoVide, null);
  }
  const v0 = p.speed;
  // Un quart de seconde doigt levé : le temps d'aller toucher une bulle.
  for (let i = 0; i < 15; i++) p.update(dt, 0, 0, cargoVide, null);
  const garde = p.speed / v0;
  verifier('il reste de la vitesse après un geste rapide',
    garde > 0.35, `${(garde * 100).toFixed(0)} % conservés après 0,25 s`);
  verifier('mais il ralentit vraiment',
    garde < 0.9, `${(garde * 100).toFixed(0)} % — il ne file pas tout droit`);
}

// --- la rémanence de l'entrée, elle, tient le cap ---------------------------
console.log('\nrémanence du stick');
{
  verifier('la poussée survit au doigt levé', STICK.remanence > 0.15,
    `${STICK.remanence}s à pleine poussée, puis ${STICK.fondu}s de fondu`);
  verifier('sans durer au point de gêner le freinage',
    STICK.remanence + STICK.fondu <= 0.55,
    `${(STICK.remanence + STICK.fondu).toFixed(2)}s au total`);
  verifier('le frein est actif', STICK.frein > 0,
    `×${STICK.frein} de l'accélération`);
}

console.log();
if (echecs) {
  console.error(`${echecs} vérification(s) en échec — le vaisseau ne s'arrête plus`);
  console.error('correctement, ou il a perdu son inertie.');
  process.exit(1);
}
console.log('OK — lever le pouce arrête le vaisseau, sans lui ôter son élan.');
