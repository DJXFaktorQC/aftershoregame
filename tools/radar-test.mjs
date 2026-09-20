/**
 * Verifie le radar de patrouille, sans navigateur.
 *
 *   node tools/radar-test.mjs
 *
 * Ce qui doit tenir :
 *  - aucun radar sans l'amelioration SCANNER ;
 *  - le nombre de secteurs suit le niveau : 2, 4, 6, 8 ;
 *  - une menace DEVANT allume le secteur 0, quelle que soit l'orientation du
 *    vaisseau — le radar tourne avec lui ;
 *  - au-dela de la portee, rien ne s'allume ;
 *  - l'intensite dit la distance.
 */
import { GardianSystem } from '../src/systems/GardianSystem.js';
import { GARDIAN } from '../src/config/balance.js';

let soucis = 0;
const verif = (nom, ok, detail = '') => {
  console.log(`  ${ok ? 'ok   ' : 'ECHEC'} ${nom}${detail ? ' : ' + detail : ''}`);
  if (!ok) soucis++;
};

const g = new GardianSystem();
const mine = (x, y) => ({ x, y, kind: 'mine' });
const drone = (x, y) => ({ x, y, kind: 'drone' });

// --- sans amelioration : aucun radar ----------------------------------------
verif('aucun radar au niveau 0',
  g.radar(0, 0, 0, [mine(100, 0)], [], 0, 0.016) === null);

// --- nombre de secteurs ------------------------------------------------------
for (const [niv, attendu] of [[1, 2], [2, 4], [3, 6], [4, 8]]) {
  const z = g.radar(0, 0, 0, [], [], niv, 0.016);
  verif(`niveau ${niv} : ${attendu} secteurs`, z && z.length === attendu,
    z ? String(z.length) : 'aucun');
}

// --- une menace DEVANT allume le secteur 0 -----------------------------------
// Le radar tourne avec le vaisseau : on teste plusieurs caps, la menace
// toujours placee droit devant.
for (const cap of [0, Math.PI / 2, Math.PI, -Math.PI / 3]) {
  g._radar = null;                       // memoire remise a zero
  const d = 200;
  const cible = mine(Math.cos(cap) * d, Math.sin(cap) * d);
  const z = g.radar(0, 0, cap, [cible], [], 4, 0.016);
  const allumes = z.map((s, i) => (s.f > 0.02 ? i : -1)).filter((i) => i >= 0);
  verif(`menace devant (cap ${(cap * 57.3).toFixed(0)}°) -> secteur 0`,
    allumes.length === 1 && allumes[0] === 0, `secteurs ${allumes.join(',') || 'aucun'}`);
}

// --- hors de portee ----------------------------------------------------------
g._radar = null;
const loin = GARDIAN.radar.portee[1] + 100;
const zLoin = g.radar(0, 0, 0, [mine(loin, 0)], [], 1, 0.016);
verif('hors de portee : rien', zLoin.every((s) => s.f <= 0.02));

// --- l'intensite suit la distance --------------------------------------------
g._radar = null;
const pres = g.radar(0, 0, 0, [mine(60, 0)], [], 4, 0.016)[0].f;
g._radar = null;
const moyen = g.radar(0, 0, 0, [mine(800, 0)], [], 4, 0.016)[0].f;
verif('plus proche = plus intense', pres > moyen,
  `${pres.toFixed(2)} contre ${moyen.toFixed(2)}`);

// --- un drone prime sur une mine ---------------------------------------------
g._radar = null;
const z2 = g.radar(0, 0, 0, [mine(200, 0)], [drone(210, 0)], 4, 0.016);
verif('le drone prime sur la mine', z2[0].kind === 'drone', z2[0].kind);

// --- remanence ----------------------------------------------------------------
// Le secteur reste brievement allume apres le depart de la menace, sinon une
// cible qui traverse une frontiere ferait clignoter deux zones.
g._radar = null;
g.radar(0, 0, 0, [mine(100, 0)], [], 4, 0.016);
const apres = g.radar(0, 0, 0, [], [], 4, 0.1)[0].f;
verif('remanence apres disparition', apres > 0, apres.toFixed(2));
const bienApres = g.radar(0, 0, 0, [], [], 4, GARDIAN.radar.remanence)[0].f;
verif('puis extinction', bienApres <= 0.02, bienApres.toFixed(2));

console.log('');
if (soucis) { console.error(`${soucis} probleme(s).`); process.exit(1); }
console.log('OK — le radar de patrouille fonctionne.');
