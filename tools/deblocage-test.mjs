/**
 * Verifie la double condition d'achat : credits ET niveau.
 *
 *   node tools/deblocage-test.mjs
 *
 * Les vaisseaux de police se debloquent aux deux monnaies : les credits
 * viennent des expeditions et des courses, l'XP surtout de Gardian. Il faut
 * donc avoir touche a plusieurs modes — c'est le but.
 *
 * Ce qui doit tenir : on ne peut pas acheter avec l'un sans l'autre, et le
 * blocage annonce toujours la BONNE raison.
 */
import { SHIPS, XP } from '../src/config/balance.js';

globalThis.localStorage = {
  _d: {},
  getItem(k) { return this._d[k] ?? null; },
  setItem(k, v) { this._d[k] = String(v); },
  removeItem(k) { delete this._d[k]; },
};

const { SaveManager } = await import('../src/core/SaveManager.js');
const { EconomyManager } = await import('../src/systems/EconomyManager.js');

let soucis = 0;
const verif = (nom, ok, detail = '') => {
  console.log(`  ${ok ? 'ok   ' : 'ECHEC'} ${nom}${detail ? ' : ' + detail : ''}`);
  if (!ok) soucis++;
};

// Vaisseau d'essai a double condition. On n'attend pas que l'AEGIS existe
// pour verifier le mecanisme.
SHIPS.__test = {
  id: '__test', name: 'TEST', cost: 5000, minLevel: 6,
  tag: '', r: 16, mass: 14, maxSpeed: 270, accel: 850, drag: 1.15, turn: 11,
  hull: 100, cargo: 0, beamRange: 0, beamPower: 0, beamTargets: 0,
  massPenalty: 0.38, heat: 1.0,
};

const neuf = () => {
  globalThis.localStorage._d = {};
  const s = new SaveManager();
  return { save: s, eco: new EconomyManager(s) };
};

// --- ni credits ni niveau ----------------------------------------------------
{
  const { eco } = neuf();
  const b = eco.shipBlocker('__test');
  verif('sans rien : bloque par le niveau', b && b.raison === 'niveau',
    b ? `${b.raison} (requis ${b.requis})` : 'aucun blocage');
  verif('achat refuse', eco.buyShip('__test') === false);
}

// --- credits mais pas le niveau ----------------------------------------------
{
  const { eco } = neuf();
  eco.credits = 50000;
  const b = eco.shipBlocker('__test');
  verif('riche mais debutant : bloque par le niveau', b && b.raison === 'niveau');
  verif('achat refuse malgre les credits', eco.buyShip('__test') === false);
}

// --- niveau mais pas les credits ---------------------------------------------
{
  const { save, eco } = neuf();
  save.data.xp = XP.totalFor(8);
  const b = eco.shipBlocker('__test');
  verif('niveau atteint, sans le sou : bloque par les credits',
    b && b.raison === 'credits', b ? `${b.raison} niveau=${eco.level}` : '?');
  verif('achat refuse sans credits', eco.buyShip('__test') === false);
}

// --- les deux -----------------------------------------------------------------
{
  const { save, eco } = neuf();
  save.data.xp = XP.totalFor(8);
  eco.credits = 5000;
  verif('aucun blocage', eco.shipBlocker('__test') === null);
  verif('achat accepte', eco.buyShip('__test') === true);
  verif('credits debites', eco.credits === 0, String(eco.credits));
  verif('coque possedee', save.data.ownedShips.includes('__test'));
  verif('achat non repetable', eco.buyShip('__test') === false);
}

// --- les vaisseaux sans minLevel ne changent pas de comportement --------------
{
  const { eco } = neuf();
  eco.credits = 999999;
  verif('vaisseau sans condition de niveau : achetable',
    eco.buyShip('mule') === true);
}

delete SHIPS.__test;
console.log('');
if (soucis) { console.error(`${soucis} probleme(s).`); process.exit(1); }
console.log('OK — la double condition credits + niveau fonctionne.');
