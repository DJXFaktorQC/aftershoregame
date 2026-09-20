/**
 * Verifie qu'une run ne produit qu'UN seul evenement de fin.
 *
 *   node tools/runend-test.mjs
 *
 * Les vraies donnees du 31 aout portaient deux « run_end » identiques a une
 * seconde d'ecart pour la meme partie : _extract() est atteignable par
 * l'amarrage ET par le remorquage, et rien ne verrouillait le second appel.
 * Ca ne cassait rien, mais faussait le taux de survie et le compte des
 * extractions — exactement les chiffres qu'on regarde.
 *
 * On appelle donc les deux sorties plusieurs fois, comme le ferait le jeu
 * dans un cas limite, et on compte les evenements.
 */
import { GameManager } from '../src/core/GameManager.js';

// Espion de telemetrie : il ne fait que compter.
const envoyes = [];
const stats = { track: (nom, d) => envoyes.push({ nom, ...d }) };

// Doublures minimales : on teste le verrou, pas le jeu entier.
const save = {
  data: { ship: 'scout', stats: { runs: 0 }, wrecked: false, hull: {}, records: {} },
  records: {}, settings: {}, save() {},
};
const economy = {
  fuel: 100, credits: 0,
  setHullRatio() {}, score: () => 0, sell: () => 0, die() {},
  shipUpgrades: () => ({}),
};
const rien = new Proxy({}, {
  get: (t, k) => (k === 'then' ? undefined : (...a) => rien),
  apply: () => rien,
});

const g = Object.create(GameManager.prototype);
Object.assign(g, {
  save, economy, stats, xp: null,
  audio: rien, cam: rien, particles: rien, hud: rien, input: rien,
  player: { fuel: 80, hpRatio: 0.5, x: 0, y: 0, alive: true },
  cargo: { items: [1, 2, 3], value: 1500 },
  run: { maxDist: 900, items: [], cargoValue: 0 },
  runTime: 42, runFinie: false,
  // Le vrai GameManager porte toujours un GardianSystem : _die() consulte
  // son etat avant de solder la run. Une doublure sans lui masquerait une
  // erreur reelle.
  gardian: { actif: false },
  vibrate() {}, _finishRun() {}, _endRun() {},
});

let soucis = 0;

// --- extraction appelee deux fois -------------------------------------------
try { g._extract(); } catch { /* la doublure s'arrete plus loin, sans importance */ }
try { g._extract({ towed: true }); } catch { /* idem */ }
const fins = envoyes.filter((e) => e.nom === 'run_end');
console.log(`  extraction x2 -> ${fins.length} evenement(s) run_end`);
if (fins.length !== 1) { console.log('  ATTENDU 1'); soucis++; }

// --- mort apres extraction ---------------------------------------------------
envoyes.length = 0;
try { g._die(); } catch { /* idem */ }
console.log(`  mort apres extraction -> ${envoyes.filter((e) => e.nom === 'run_end').length} evenement(s)`);
if (envoyes.some((e) => e.nom === 'run_end')) { console.log('  ATTENDU 0 : la run etait deja finie'); soucis++; }

// --- nouvelle run : le verrou doit etre leve ---------------------------------
envoyes.length = 0;
g.runFinie = false;
try { g._die(); } catch { /* idem */ }
const morts = envoyes.filter((e) => e.nom === 'run_end');
console.log(`  nouvelle run, mort -> ${morts.length} evenement(s)`);
if (morts.length !== 1) { console.log('  ATTENDU 1 : le verrou doit se lever'); soucis++; }
if (morts.length && morts[0].ok !== 0) { console.log('  la mort doit porter ok=0'); soucis++; }

console.log('');
if (soucis) { console.error(`${soucis} probleme(s) de comptage.`); process.exit(1); }
console.log('OK — une run produit exactement un evenement de fin.');
