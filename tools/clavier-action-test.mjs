// Vérifie les "edges" de touche d'action pour le jeu web PC.
//
//   node tools/clavier-action-test.mjs
//
// Le pilotage clavier (WASD/flèches) existait déjà. Les ACTIONS (souffle,
// coupe-rayon, pause) doivent se déclencher UNE fois par appui : une touche
// tenue ne doit pas rejouer l'action à chaque frame. input.pressed(touche)
// renvoie vrai une seule fois par pression, puis false tant qu'on la tient,
// et de nouveau vrai au prochain appui.

const { Input } = await import('../src/core/Input.js');

// DOM factice : on capture les écouteurs clavier posés sur window pour pouvoir
// simuler keydown/keyup.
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

let echecs = 0;
const check = (nom, ok) => {
  console.log(`  ${ok ? 'ok  ' : 'ÉCHEC'} ${nom}`);
  if (!ok) echecs++;
};

// 1er appui : un edge.
keydown(' ');
check('un appui produit un edge', input.pressed(' ') === true);
// Touche toujours tenue : plus d'edge.
check('tenue, plus d\'edge', input.pressed(' ') === false);
check('tenue, toujours pas d\'edge', input.pressed(' ') === false);
// Relâchée puis re-pressée : un nouvel edge.
keyup(' ');
keydown(' ');
check('re-pressée produit un nouvel edge', input.pressed(' ') === true);
keyup(' ');

// Une touche jamais pressée n'a pas d'edge.
check('touche non pressée : pas d\'edge', input.pressed('k') === false);

// Deux touches indépendantes.
keydown('p');
keydown('escape');
check('p a un edge', input.pressed('p') === true);
check('escape a un edge', input.pressed('escape') === true);
check('p consommée', input.pressed('p') === false);

console.log('');
console.log(echecs ? '  *** PROBLEME ***' : '  EDGES CLAVIER CORRECTS');
process.exitCode = echecs ? 1 : 0;
