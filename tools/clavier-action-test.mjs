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
const blur = () => (winHandlers.blur || []).forEach((f) => f({}));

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

// Perte de focus (alt-tab) pendant qu'une touche est TENUE : le navigateur
// envoie 'blur' mais souvent aucun 'keyup' (il part sur l'autre fenêtre). Au
// retour, ré-appuyer doit redonner un edge — sinon l'action reste muette tant
// qu'on n'a pas relâché puis re-pressé. Cas limite réel sur PC.
keydown('k');
input.pressed('k');            // consommé une fois
blur();                        // alt-tab, PAS de keyup pour 'k'
keydown('k');                  // retour dans l'onglet, ré-appui
check('ré-appui après blur redonne un edge', input.pressed('k') === true);
keyup('k');

// Patrouille → sortie de patrouille en TENANT la touche : si on lit l'action en
// continu (keys.has) PUIS qu'on consomme l'edge, la frame suivante ne doit PAS
// voir d'edge pour cette même touche tenue. C'est ce qui empêche un souffle de
// coque fantôme au moment où la patrouille se termine.
keydown(' ');
const tenueEnPatrouille = input.keys.has(' ');   // lu en continu (= feu)
input.pressed(' ');                               // consommé comme dans main.js
check('en continu la touche est bien tenue', tenueEnPatrouille === true);
check('après consommation, pas d\'edge fantôme', input.pressed(' ') === false);
keyup(' ');

console.log('');
console.log(echecs ? '  *** PROBLEME ***' : '  EDGES CLAVIER CORRECTS');
process.exitCode = echecs ? 1 : 0;
