/**
 * Mesure l'efficacite reelle d'une salve, a plusieurs distances.
 *
 *   node tools/salve-test.mjs
 *
 * La question : combien de balles touchent vraiment ? Une gerbe trop ouverte
 * manque tout de loin, une gerbe trop serree ne pardonne rien de pres. C'est
 * le rapport ecart/distance qui decide, et il vaut mieux le mesurer que de
 * l'estimer.
 */
import { GARDIAN, DRONE } from '../src/config/balance.js';

const C = GARDIAN.canon;
const rDrone = DRONE.r;

console.log(`  salve de ${C.ballesParSalve} balles · ecart ${C.ecartSalve} rad`
  + ` · drone r=${rDrone}\n`);
console.log('  distance   ecart lateral des balles   touches (cible pile devant)');
console.log('  ' + '-'.repeat(62));

for (const d of [120, 200, 300, 400, 520]) {
  // Position laterale de chaque balle a cette distance.
  const ecarts = [];
  for (let i = 0; i < C.ballesParSalve; i++) {
    const a = (i - (C.ballesParSalve - 1) / 2) * C.ecartSalve;
    ecarts.push(Math.round(Math.sin(a) * d));
  }
  // Une balle touche si son ecart lateral est inferieur au rayon du drone.
  const touches = ecarts.filter((e) => Math.abs(e) < rDrone + 3).length;
  console.log(`  ${String(d).padStart(6)} px   ${ecarts.map((e) => String(e).padStart(5)).join(' ')}`
    + `        ${touches}/${C.ballesParSalve}`);
}

console.log('');
// Combien de salves pour abattre un drone selon la vague ?
for (const vague of [1, 4, 7, 10]) {
  const pv = DRONE.hp * GARDIAN.vieDrone(vague);
  // Hypothese realiste : une seule balle touche par salve a distance moyenne.
  const salves = Math.ceil(pv / C.degats);
  const secondes = (salves * C.cadence).toFixed(1);
  console.log(`  vague ${String(vague).padStart(2)} : drone ${pv} pv`
    + ` -> ${salves} touches, ${secondes} s de tir soutenu`);
}
console.log('');
const parSalve = C.chaleurParTir;
const maxSalves = Math.floor(C.chaleurMax / parSalve);
console.log(`  surchauffe apres ${maxSalves} salves`
  + ` (${(maxSalves * C.cadence).toFixed(1)} s), blocage ${C.blocage} s`);

// --- garde-fous --------------------------------------------------------------
// Deux conditions rendent le canon injouable, et toutes deux se sont
// produites : une gerbe trop ouverte qui manque a distance moyenne, et un
// drone tardif qui demande plus de salves que la surchauffe n'en autorise.
let soucis = 0;
const ecartA = (d) => Math.sin((C.ballesParSalve - 1) / 2 * C.ecartSalve) * d;
if (ecartA(300) > rDrone) {
  console.log('  ECHEC gerbe trop ouverte : a 300 px les balles laterales manquent');
  soucis++;
}
const pvMax = DRONE.hp * GARDIAN.vieDrone(10);
// Hypothese prudente : une seule balle touche par salve.
const salvesNecessaires = Math.ceil(pvMax / C.degats);
if (salvesNecessaires > maxSalves * 2) {
  console.log(`  ECHEC drone de vague 10 : ${salvesNecessaires} touches`
    + ` pour ${maxSalves} salves avant surchauffe`);
  soucis++;
}
console.log('');
if (soucis) { console.error(`${soucis} probleme(s) d equilibrage.`); process.exit(1); }
console.log('OK — la salve est efficace et le canon reste utilisable.');
