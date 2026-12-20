// Vérifie le DOSAGE PROGRESSIF de la poussée clavier pour le jeu web PC.
//
//   node tools/clavier-dosage-test.mjs
//
// Au stick tactile, le pouce dose la puissance de 0 à 1. Au clavier, une
// flèche donnait 100 % instantanément — impossible d'ajuster finement. On
// ajoute une rampe : la poussée MONTE quand la touche est tenue (~0,35 s pour
// le plein) et REDESCEND en douceur au relâché. Un alt-tab (blur) remet tout
// à zéro pour ne pas relancer le vaisseau au retour.

const { Input } = await import('../src/core/Input.js');

// DOM factice : on capture les écouteurs clavier posés sur window.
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

// Au 1er appui, la puissance n'est PAS déjà à 1 (montée progressive).
keydown('arrowup'); input.update(0.016);
check('appui unique : puissance < 1', input.power > 0 && input.power < 1);

// Après ~0.4 s de frames, la puissance atteint ~1.
for (let i = 0; i < 30; i++) input.update(0.016);
check('tenue ~0.4 s : pleine puissance', input.power > 0.98);

// Direction maintenue : le vecteur reste normalisé × ramp (ici ramp≈1).
check('direction correcte vers le haut', input.y < -0.9 && Math.abs(input.x) < 0.05);

// Relâché : la puissance redescend (pas d'arrêt net ni de résidu permanent).
keyup('arrowup');
input.update(0.016);
const p1 = input.power; input.update(0.016);
check('relâché : la puissance décroît', input.power < p1);

// blur remet la rampe à zéro (alt-tab touche tenue).
keydown('arrowup'); for (let i = 0; i < 30; i++) input.update(0.016);
blur();
check('blur : rampe et vecteur à zéro', input.power === 0);

console.log('');
console.log(echecs ? '  *** PROBLEME ***' : '  DOSAGE CLAVIER CORRECT');
process.exitCode = echecs ? 1 : 0;
