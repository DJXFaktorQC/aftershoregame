/**
 * L'écran blanc survit-il à la scène d'ouverture ?
 *
 *   node tools/voile-blanc-test.mjs
 *
 * LE DÉFAUT, tel que le joueur l'a vu : « j'ai toujours l'écran blanc lorsque
 * je commence la première collecte ». Sur sa capture, le monde a disparu —
 * mais le HUD est là : le bouton de pause, le rayon tracteur, son étiquette.
 * C'est la signature d'un jeu qui tourne normalement derrière quelque chose
 * qui le recouvre, et non d'un plantage.
 *
 * LA CAUSE. La scène d'ouverture se termine en phase FINI, et dans cet état
 * `blanc()` renvoie 1 — un voile blanc OPAQUE, peint sur toute la vue à
 * chaque image, par-dessus le monde. C'est voulu PENDANT la scène : c'est
 * l'onde qui emporte tout. Mais `active` ne redevenait jamais faux tout seul,
 * et seul le démarrage d'une COURSE (`startRace`) réarmait la scène. Une
 * collecte passe par `startRun`, qui ne la touchait pas : elle héritait donc
 * du voile, indéfiniment.
 *
 * Ce test joue la vraie séquence — course d'ouverture, onde, puis collecte —
 * et regarde ce que le moteur de rendu recevrait.
 */
import { GameManager } from '../src/core/GameManager.js';
import { SaveManager } from '../src/core/SaveManager.js';
import { EconomyManager } from '../src/systems/EconomyManager.js';
import { XpSystem } from '../src/systems/XpSystem.js';

// Hors navigateur : la sauvegarde n'a nulle part où écrire.
if (typeof localStorage === 'undefined') {
  const m = new Map();
  globalThis.localStorage = {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
  };
}

let echecs = 0;
const verifier = (nom, ok, detail) => {
  if (ok) { console.log(`  ok   ${nom} — ${detail}`); return; }
  console.error(`  ÉCHEC ${nom} — ${detail}`);
  echecs++;
};

const muet = new Proxy({}, { get: () => () => {} });
function nouveauJeu() {
  const save = new SaveManager();
  save.data.ownedShips = ['scout', 'hornet', 'aegis'];
  save.data.xp = 999999;
  const economy = new EconomyManager(save);
  const xp = new XpSystem(save);
  return new GameManager({
    save, economy, xp,
    audio: muet, hud: muet, stats: muet,
    input: { update() {}, x: 0, y: 0, power: 0, setAnchor() {}, stop() {} },
    cam: new Proxy({ zoom: 1 }, { get: (o, k) => (k in o ? o[k] : () => {}) }),
    view: { w: 420, h: 900 },
  });
}

/**
 * Ce que `main.js` peindrait par-dessus le monde, à cet instant.
 *
 * C'est la ligne exacte de la boucle de rendu :
 *   if (game.ouverture?.active) renderer.blanc(view, game.ouverture.blanc());
 *
 * On la reproduit plutôt que de lire `blanc()` seul : c'est la CONJONCTION
 * des deux qui masque l'écran, et un test qui n'en regarderait qu'une moitié
 * pourrait passer au vert sur un jeu invisible.
 */
const voile = (g) => (g.ouverture?.active ? g.ouverture.blanc() : 0);

console.log('la scène d\'ouverture couvre bien l\'écran quand elle joue');
const g = nouveauJeu();
g.startRace('ouverture');
verifier('au départ, aucun voile', voile(g) === 0, `opacité ${voile(g)}`);

// On joue la course jusqu'à ce que l'onde ait tout pris. Les portes sont
// franchies de force : on teste le VOILE, pas le pilotage.
let tours = 0;
for (; tours < 60 * 240 && g.ouverture.phase !== 'fini'; tours++) {
  g.ouverture.porteFranchie(99);
  g.ouverture.update(1 / 60);
}
verifier('l\'onde va jusqu\'au bout', g.ouverture.phase === 'fini',
  `phase ${g.ouverture.phase} après ${(tours / 60).toFixed(1)} s`);
// Le blanc final EST voulu : c'est l'onde qui emporte tout.
verifier('elle finit sur un blanc total', voile(g) === 1,
  `opacité ${voile(g)}`);

console.log('\nmais il ne déborde pas sur la mission suivante');
// LA COLLECTE. C'est ici que le joueur tombait sur l'écran blanc.
g.startRun();
verifier('la scène est éteinte', g.ouverture.active === false,
  `active = ${g.ouverture.active}`);
verifier('plus aucun voile sur le monde', voile(g) === 0,
  `opacité ${voile(g)} (0 attendu — au-dessus, le monde est masqué)`);
// Et rien d'autre de la scène ne traîne : les fronts d'onde se peignent eux
// aussi par-dessus tout, interface comprise.
verifier('plus aucun front d\'onde', g.ouverture.fronts().length === 0,
  `${g.ouverture.fronts().length} front(s)`);

console.log('\nni sur une course ordinaire');
// `startRace` réarmait déjà la scène — on le verrouille pour que la
// correction d'aujourd'hui ne puisse pas être défaite d'un côté seulement.
const g2 = nouveauJeu();
g2.startRace('ouverture');
for (let i = 0; i < 60 * 240 && g2.ouverture.phase !== 'fini'; i++) {
  g2.ouverture.porteFranchie(99);
  g2.ouverture.update(1 / 60);
}
g2.startRace('daily');
verifier('la course du jour part d\'un écran net', voile(g2) === 0,
  `opacité ${voile(g2)}`);

console.log(echecs
  ? `\n${echecs} échec(s)`
  : '\nOK — le voile de l\'onde meurt avec la scène.');
process.exit(echecs ? 1 : 0);
