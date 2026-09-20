/**
 * Verifie que le renommage MOSQUITO -> HORNET ne fait rien perdre.
 *
 *   node tools/migration-test.mjs
 *
 * Un joueur a pu payer 30 000 credits pour cette coque et y investir des
 * milliers d'ameliorations. L'identifiant sert de cle partout dans la
 * sauvegarde : sans migration, tout disparait au premier lancement.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

// Sauvegarde d'avant le renommage, telle qu'elle existe chez un joueur.
const AVANT = {
  version: 1, credits: 4200, ship: 'mosquito',
  ownedShips: ['scout', 'mosquito'],
  upgrades: {
    scout: { engine: 2, hull: 1, cargo: 0, beam: 3, handling: 0, scanner: 0 },
    mosquito: { engine: 5, hull: 4, cargo: 2, beam: 1, handling: 3, scanner: 1 },
  },
  fuels: { scout: 400, mosquito: 155 },
  hull: { scout: 1, mosquito: 0.42 },
  xp: 3300,
};

// Le module lit localStorage a l'import : on le simule avant.
globalThis.localStorage = {
  _d: { 'voidhauler.save.v1': JSON.stringify(AVANT) },
  getItem(k) { return this._d[k] ?? null; },
  setItem(k, v) { this._d[k] = String(v); },
  removeItem(k) { delete this._d[k]; },
};

const { SaveManager } = await import('../src/core/SaveManager.js');
const save = new SaveManager();
const d = save.data;

let soucis = 0;
const verif = (nom, ok, detail = '') => {
  console.log(`  ${ok ? 'ok   ' : 'ECHEC'} ${nom}${detail ? ' : ' + detail : ''}`);
  if (!ok) soucis++;
};

verif('vaisseau actif migre', d.ship === 'hornet', d.ship);
verif('coque toujours possedee', d.ownedShips.includes('hornet'),
  d.ownedShips.join(','));
verif('ancien nom disparu', !d.ownedShips.includes('mosquito'));
verif('aucun doublon', d.ownedShips.length === new Set(d.ownedShips).size);

const up = d.upgrades.hornet;
verif('ameliorations conservees',
  up && up.engine === 5 && up.hull === 4 && up.handling === 3,
  up ? `moteur ${up.engine} blindage ${up.hull} maniabilite ${up.handling}` : 'ABSENTES');
verif('ameliorations du scout intactes',
  d.upgrades.scout.engine === 2 && d.upgrades.scout.beam === 3);
verif('table sans ancien nom', !('mosquito' in d.upgrades));

verif('carburant conserve', d.fuels.hornet === 155, String(d.fuels.hornet));
verif('structure conservee', d.hull.hornet === 0.42, String(d.hull.hornet));
verif('credits intacts', d.credits === 4200, String(d.credits));
verif('xp intacte', d.xp === 3300, String(d.xp));

// La migration doit pouvoir tourner deux fois sans degat.
const save2 = new SaveManager();
verif('migration idempotente',
  save2.data.ownedShips.filter((s) => s === 'hornet').length === 1
  && save2.data.upgrades.hornet.engine === 5);

// Une sauvegarde neuve ne doit rien contenir d'ancien.
globalThis.localStorage._d = {};
const neuf = new SaveManager();
verif('sauvegarde neuve propre',
  !('mosquito' in neuf.data.upgrades) && 'hornet' in neuf.data.upgrades);

console.log('');
if (soucis) { console.error(`${soucis} probleme(s) — des joueurs perdraient leur vaisseau.`); process.exit(1); }
console.log('OK — le renommage ne fait rien perdre.');
