// Vérifie que le cap de visée souris (aim) oriente le vaisseau SANS casser le
// freinage actif.
//
//   node tools/souris-visee-test.mjs
//
// Issue de revue : tenir le clic droit (viser/tirer) alors qu'on arrive lancé
// posait aim != null, ce qui court-circuitait le freinage actif — le vaisseau
// dérivait au lieu de ralentir. On veut : le vaisseau s'oriente vers le cap
// de visée ET continue de freiner quand on n'avance pas.

import { Player, computeStats } from '../src/entities/Player.js';
import { UPGRADES, FUEL } from '../src/config/balance.js';

let echecs = 0;
const check = (nom, ok, detail = '') => {
  console.log(`  ${ok ? 'ok  ' : 'ÉCHEC'} ${nom}${detail ? ' — ' + detail : ''}`);
  if (!ok) echecs++;
};

const cargoVide = { mass: 0, loadRatio: 0 };
const maxUpgrades = Object.fromEntries(UPGRADES.map((u) => [u.id, u.max]));
const stats = computeStats('ranger', maxUpgrades, { owned: [], equipped: [] });
const dt = 1 / 60;

// --- 1. viser (aim) sans avancer freine quand même --------------------------
{
  const p = new Player();
  p.spawn(stats, 0, 0, FUEL.capacity, 1);
  // Lancer à fond vers +x.
  for (let i = 0; i < 600 && p.speed < p.effMax * 0.995; i++) p.update(dt, 1, 0, cargoVide, null);
  const v0 = p.speed;
  // Clic droit tenu : on NE POUSSE PLUS (power 0) mais on vise un cap (ici +y).
  // Le freinage doit continuer d'agir malgré aim fourni.
  const aim = Math.PI / 2;
  let t = 0;
  while (p.speed > 5 && t < 20) { p.update(dt, 0, 0, cargoVide, null, aim); t += dt; }
  check('viser sans avancer : le vaisseau freine quand même',
    p.speed <= 5 && t < 2, `${v0.toFixed(0)} u/s → arrêt en ${t.toFixed(2)} s`);
  // Et il s'est bien orienté vers le cap de visée.
  const ecart = Math.abs(Math.atan2(Math.sin(p.heading - aim), Math.cos(p.heading - aim)));
  check('viser oriente le vaisseau vers le cap', ecart < 0.2, `écart ${ecart.toFixed(2)} rad`);
}

// --- 2. aim prime sur la poussée quand on avance ----------------------------
{
  const p = new Player();
  p.spawn(stats, 0, 0, FUEL.capacity, 1);
  // On pousse vers +x mais on vise +y (curseur à 90°). Le vaisseau doit
  // regarder le curseur, pas le vecteur de poussée.
  const aim = Math.PI / 2;
  for (let i = 0; i < 60; i++) p.update(dt, 1, 0, cargoVide, null, aim);
  const ecart = Math.abs(Math.atan2(Math.sin(p.heading - aim), Math.cos(p.heading - aim)));
  check('en avançant, le cap suit la visée (pas la poussée)', ecart < 0.2, `écart ${ecart.toFixed(2)} rad`);
}

// --- 3. sans aim (clavier/tactile), le comportement d'origine tient ---------
{
  const p = new Player();
  p.spawn(stats, 0, 0, FUEL.capacity, 1);
  for (let i = 0; i < 600 && p.speed < p.effMax * 0.995; i++) p.update(dt, 1, 0, cargoVide, null);
  let t = 0;
  while (p.speed > 5 && t < 20) { p.update(dt, 0, 0, cargoVide, null); t += dt; } // aim omis = null
  check('sans visée (clavier) : freinage inchangé', p.speed <= 5 && t < 2, `arrêt en ${t.toFixed(2)} s`);
}

console.log('');
console.log(echecs ? '  *** PROBLEME ***' : '  VISÉE SOURIS OK');
process.exitCode = echecs ? 1 : 0;
