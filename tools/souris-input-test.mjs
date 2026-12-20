// Vérifie le pilotage SOURIS dans Input (orientation, avancer, tir clic droit),
// et la NON-RÉGRESSION du tactile.
//
//   node tools/souris-input-test.mjs
//
// Sur navigateur PC, la souris dirige le vaisseau vers le curseur : clic
// gauche maintenu = avancer (dosé par la distance), clic droit = tir. La
// souris contourne ENTIÈREMENT le chemin du stick tactile : un événement
// tactile doit continuer d'activer le stick comme avant.

const { Input } = await import('../src/core/Input.js');

// DOM factice : les écouteurs pointer sont posés sur `el`, les écouteurs
// clavier/blur sur `window`. On capture les deux.
const elHandlers = {};
const winHandlers = {};
globalThis.window = {
  addEventListener(t, f) { (winHandlers[t] || (winHandlers[t] = [])).push(f); },
  removeEventListener() {},
};
const el = {
  addEventListener(t, f) { (elHandlers[t] || (elHandlers[t] = [])).push(f); },
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 720 }),
  setPointerCapture() {},
  releasePointerCapture() {},
};
const input = new Input(el);

const fire = (handlers, type, ev) =>
  (handlers[type] || []).forEach((f) => f({ preventDefault() {}, stopPropagation() {}, ...ev }));
const pointerdown = (ev) => fire(elHandlers, 'pointerdown', ev);
const pointermove = (ev) => fire(elHandlers, 'pointermove', ev);
const pointerup = (ev) => fire(elHandlers, 'pointerup', ev);
const windowPointerup = (ev) => fire(winHandlers, 'pointerup', ev);

const ship = { x: 640, y: 360 };

let echecs = 0;
const check = (nom, ok) => {
  console.log(`  ${ok ? 'ok  ' : 'ÉCHEC'} ${nom}`);
  if (!ok) echecs++;
};

// Clic gauche maintenu + curseur loin à droite → pousse vers +x.
pointerdown({ button: 0, pointerType: 'mouse', clientX: 900, clientY: 360, buttons: 1 });
input.update(0.016, ship);
check('clic gauche : pousse vers le curseur (droite)', input.x > 0.5 && Math.abs(input.y) < 0.2);

// Curseur dans la zone morte (près du vaisseau) → pas de poussée.
pointermove({ pointerType: 'mouse', clientX: 650, clientY: 360, buttons: 1 });
input.update(0.016, ship);
check('zone morte : pas de poussée', input.power < 0.05);

// Relâché clic gauche → plus de poussée.
pointerup({ button: 0, pointerType: 'mouse', buttons: 0 });
input.update(0.016, ship);
check('relâché : plus de poussée souris', input.power < 0.05);

// Relâché HORS canvas (pointerup sur window) coupe aussi.
pointerdown({ button: 0, pointerType: 'mouse', clientX: 900, clientY: 360, buttons: 1 });
input.update(0.016, ship);
windowPointerup({ button: 0, buttons: 0 });
input.update(0.016, ship);
check('pointerup hors canvas : coupe la poussée', input.power < 0.05);

// Clic droit = fireMouse, sans couper le clic gauche (deux boutons, un pointerId).
pointerdown({ button: 0, pointerType: 'mouse', clientX: 900, clientY: 360, buttons: 1 });
pointerdown({ button: 2, pointerType: 'mouse', clientX: 900, clientY: 360, buttons: 3 });
check('clic droit : fireMouse vrai', input.fireMouse === true);
input.update(0.016, ship);
check('clic droit n\'a pas coupé l\'avance', input.power > 0.3);
pointerup({ button: 2, pointerType: 'mouse', buttons: 1 }); // relâche droit, garde gauche
check('relâché droit : fireMouse faux', input.fireMouse === false);
input.update(0.016, ship);
check('avance toujours active', input.power > 0.3);

// mouseAim suit le curseur.
pointermove({ pointerType: 'mouse', clientX: 300, clientY: 100, buttons: 1 });
check('mouseAim suit le curseur', input.mouseAimX === 300 && input.mouseAimY === 100);

// NON-RÉGRESSION TACTILE : un pointerdown touch suit le chemin stick.
pointerdown({ button: 0, pointerType: 'touch', pointerId: 7, clientX: 200, clientY: 200 });
check('tactile : stick actif', input.active === true && input.pointerId === 7);

console.log('');
console.log(echecs ? '  *** PROBLEME ***' : '  SOURIS OK');
process.exitCode = echecs ? 1 : 0;
