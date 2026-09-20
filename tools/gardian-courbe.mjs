/**
 * Affiche la courbe du mode Gardian : ce qu'on gagne, ce qu'on risque.
 *
 *   node tools/gardian-courbe.mjs
 *
 * Sert à juger l'équilibrage AVANT de coder le mode. La question à laquelle
 * ce tableau répond : à partir de quelle vague continuer devient-il un vrai
 * pari ? Si la réponse est « jamais » ou « dès la deuxième », les courbes
 * sont mauvaises.
 */
import { GARDIAN, XP } from '../src/config/balance.js';

console.log('  vague  drones  mines  vie  prime   cumul   perte si mort   solde');
console.log('  ' + '-'.repeat(58));

let cumul = 0;
for (let n = 1; n <= 14; n++) {
  const p = GARDIAN.primeBase + GARDIAN.primePas * (n - 1);
  cumul += p;
  const perte = Math.round(cumul * GARDIAN.perteMort);
  console.log(
    `  ${String(n).padStart(4)}  ${String(GARDIAN.dronesVague(n)).padStart(6)}`
    + `  ${String(GARDIAN.minesVague(n)).padStart(5)}`
    + `  ${String(GARDIAN.vieDrone(n)).padStart(3)}`
    + `  ${String(p).padStart(5)}  ${String(cumul).padStart(6)}`
    + `  ${String(perte).padStart(9)}`
    + `  ${String(GARDIAN.creditsVague(n)).padStart(6)}`,
  );
}

// Repères : combien vaut une session Gardian face au reste du jeu ?
console.log('');
const niveau = (total) => {
  let n = 1;
  while (XP.totalFor(n + 1) <= total) n++;
  return n;
};
for (const v of [3, 6, 9, 12]) {
  let c = 0;
  for (let n = 1; n <= v; n++) c += GARDIAN.primeBase + GARDIAN.primePas * (n - 1);
  // Une extraction correcte rapporte environ 30 + 0.004 × 2000 ≈ 38 XP.
  // Crédits cumulés : Gardian ne doit pas détrôner la collecte comme source
  // de revenu, sinon plus personne ne ramasse.
  let cr = 0;
  for (let n = 1; n <= v; n++) cr += GARDIAN.creditsVague(n);
  console.log(`  survivre ${String(v).padStart(2)} vagues = ${String(c).padStart(5)} XP`
    + `  ≈ ${String(Math.round(c / 38)).padStart(3)} expéditions`
    + `  · niveau ${niveau(c)}`
    + `  · ¤ ${String(cr).padStart(5)}`);
}
