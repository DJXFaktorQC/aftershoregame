/**
 * Verifie que les huit coques sont saines et jouables.
 *
 *   node tools/flotte-test.mjs
 *
 * Le piege principal : les vaisseaux de police ont une soute et un rayon a
 * ZERO. Toute division par ces valeurs produit NaN, et un NaN dans la
 * position du vaisseau le fait disparaitre de l'ecran sans message d'erreur.
 */
import { SHIPS, UPGRADES } from '../src/config/balance.js';
import { computeStats } from '../src/entities/Player.js';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
let soucis = 0;
const ko = (m) => { console.log('  ECHEC ' + m); soucis++; };

const AU_MAX = Object.fromEntries(UPGRADES.map((u) => [u.id, u.max]));
const A_ZERO = Object.fromEntries(UPGRADES.map((u) => [u.id, 0]));

console.log('  vaisseau   prix     niv  structure  soute  vitesse  portrait');
console.log('  ' + '-'.repeat(62));

for (const s of Object.values(SHIPS)) {
  // Portrait present : une carte sans image casse le carrousel du garage.
  const img = join(ROOT, 'assets', 'ships', s.id + '.webp');
  const aImg = existsSync(img);

  // Les statistiques doivent tenir, sans amelioration comme au maximum.
  let sain = true;
  for (const up of [A_ZERO, AU_MAX]) {
    const st = computeStats(s.id, up, { owned: [], equipped: [] });
    for (const [k, v] of Object.entries(st)) {
      if (typeof v === 'number' && !Number.isFinite(v)) {
        ko(`${s.name} : ${k} vaut ${v}`);
        sain = false;
      }
    }
  }

  console.log(`  ${s.name.padEnd(10)} ${String(s.cost).padStart(6)}`
    + `  ${String(s.minLevel || '—').padStart(3)}`
    + `  ${String(s.hull).padStart(9)}  ${String(s.cargo).padStart(5)}`
    + `  ${String(s.maxSpeed).padStart(7)}  ${aImg ? 'ok' : 'ABSENT'}`);

  if (!aImg) ko(`${s.name} : portrait manquant (assets/ships/${s.id}.webp)`);
  if (!sain) continue;

  // Champs indispensables : un oubli passerait inapercu jusqu'au vol.
  for (const champ of ['id', 'name', 'tag', 'r', 'mass', 'maxSpeed', 'accel',
    'drag', 'turn', 'hull', 'cargo', 'massPenalty', 'heat']) {
    if (s[champ] === undefined) ko(`${s.name} : champ « ${champ} » absent`);
  }
  if (s.hull <= 0) ko(`${s.name} : structure nulle, mort instantanee`);
  if (s.maxSpeed <= 0) ko(`${s.name} : immobile`);
}

// --- coherence des lignees ---------------------------------------------------
// Le niveau 2 doit dominer son aine dans SA specialite, sinon il n'a pas de
// raison d'exister.
const paires = [
  ['scout', 'ranger', 'beamRange', 'portee du rayon'],
  ['hornet', 'raptor', 'maxSpeed', 'vitesse'],
  ['mule', 'mammoth', 'cargo', 'soute'],
  ['aegis', 'titan', 'hull', 'structure'],
];
console.log('');
for (const [a, b, champ, quoi] of paires) {
  const av = SHIPS[a][champ], bv = SHIPS[b][champ];
  const ok = bv > av;
  console.log(`  ${ok ? 'ok   ' : 'ECHEC'} ${SHIPS[b].name} depasse ${SHIPS[a].name}`
    + ` en ${quoi} : ${av} -> ${bv}`);
  if (!ok) soucis++;
}

// La police ne collecte pas : soute et rayon a zero, c'est son identite.
for (const id of ['aegis', 'titan']) {
  const s = SHIPS[id];
  if (s.cargo !== 0 || s.beamPower !== 0) {
    ko(`${s.name} : la police ne doit avoir ni soute ni rayon`);
  }
}

console.log('');
if (soucis) { console.error(`${soucis} probleme(s) dans la flotte.`); process.exit(1); }
console.log('OK — les huit coques sont saines.');
