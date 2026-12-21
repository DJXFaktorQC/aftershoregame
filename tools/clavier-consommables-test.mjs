// Vérifie les raccourcis clavier des consommables (jeu web PC).
//
//   node tools/clavier-consommables-test.mjs
//
// Les boutons Boost / Leurre / Repulse doivent aussi s'activer au clavier :
//   Z → nitro (boost)   X → decoy (leurre)   C → repulse
// Chaque touche déclenche l'action UNE fois par appui (edge), comme un clic,
// et appelle game.useConsumable(id). Espace reste le souffle de coque et n'est
// PAS réassigné ici.

import { TOUCHES_CONSOMMABLES, CONSUMABLE_BY_ID } from '../src/config/balance.js';

let echecs = 0;
const check = (nom, ok, detail) => {
  console.log(`  ${ok ? 'ok  ' : 'ÉCHEC'} ${nom}${ok ? '' : ' — ' + detail}`);
  if (!ok) echecs++;
};

// --- 1. la table de mapping existe et est correcte --------------------------
check('Z active le boost (nitro)', TOUCHES_CONSOMMABLES.z === 'nitro', `z=${TOUCHES_CONSOMMABLES.z}`);
check('X active le leurre (decoy)', TOUCHES_CONSOMMABLES.x === 'decoy', `x=${TOUCHES_CONSOMMABLES.x}`);
check('C active le repulse', TOUCHES_CONSOMMABLES.c === 'repulse', `c=${TOUCHES_CONSOMMABLES.c}`);

// --- 2. chaque id mappé est un vrai consommable -----------------------------
for (const [touche, id] of Object.entries(TOUCHES_CONSOMMABLES)) {
  check(`la touche "${touche}" vise un consommable réel`, !!CONSUMABLE_BY_ID[id], `id inconnu: ${id}`);
}

// --- 3. Espace n'est PAS dans la table (il reste le souffle de coque) -------
check("Espace n'est pas réassigné aux consommables",
  !(' ' in TOUCHES_CONSOMMABLES) && !('space' in TOUCHES_CONSOMMABLES),
  'Espace doit rester le souffle de coque');

// --- 4. comportement edge + branchement sur useConsumable -------------------
// On rejoue la logique de lireActionsClavier (main.js) avec un Input réel et un
// jeu factice : un appui sur Z doit appeler useConsumable('nitro') UNE fois.
const { Input } = await import('../src/core/Input.js');
const winHandlers = {};
globalThis.window = {
  addEventListener(t, f) { (winHandlers[t] || (winHandlers[t] = [])).push(f); },
  removeEventListener() {},
};
const el = {
  addEventListener() {},
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 720 }),
};
const input = new Input(el);
const keydown = (key) => (winHandlers.keydown || []).forEach((f) => f({ key, repeat: false }));
const keyup = (key) => (winHandlers.keyup || []).forEach((f) => f({ key }));

const utilises = [];
const game = { useConsumable: (id) => { utilises.push(id); return true; } };
// La même boucle que lireActionsClavier pour les consommables :
const lireConsommables = () => {
  for (const [touche, id] of Object.entries(TOUCHES_CONSOMMABLES)) {
    if (input.pressed(touche)) game.useConsumable(id);
  }
};

keydown('z'); lireConsommables();
check('un appui sur Z utilise nitro une fois', utilises.length === 1 && utilises[0] === 'nitro', utilises.join(','));
lireConsommables();
check('Z tenue ne rejoue pas (edge)', utilises.length === 1, utilises.join(','));
keyup('z'); keydown('z'); lireConsommables();
check('Z re-pressée rejoue', utilises.length === 2 && utilises[1] === 'nitro', utilises.join(','));

keydown('x'); keydown('c'); lireConsommables();
check('X puis C utilisent decoy et repulse', utilises.slice(2).join(',') === 'decoy,repulse', utilises.join(','));

console.log(echecs ? `\n${echecs} échec(s).` : '\nOK — raccourcis consommables Z/X/C câblés.');
process.exit(echecs ? 1 : 0);
