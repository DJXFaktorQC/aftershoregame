// Vérifie le stick de pilotage, flottant et fixe.
//
//   node tools/stick-test.mjs
//
// En mode fixe, l'ancre ne doit PAS suivre le doigt : sinon elle dérive vers
// le haut de l'écran et le pouce se remet à masquer la piste — ce qui gêne
// surtout en course, où l'on va vite et où l'on regarde loin devant.

const { Input } = await import('../src/core/Input.js');
const el = {
  _h: {},
  addEventListener(t, f) { (this._h[t] || (this._h[t] = [])).push(f); },
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 420, height: 820 }),
};
globalThis.window = { addEventListener() {}, removeEventListener() {} };
const input = new Input(el);
const fire = (type, ev) => (el._h[type] || []).forEach((f) => f({
  preventDefault() {}, pointerId: 1, ...ev,
}));

console.log('=== mode flottant ===');
fire('pointerdown', { clientX: 200, clientY: 400 });
fire('pointermove', { clientX: 340, clientY: 400 });
console.log('  origine apres glissement :', Math.round(input.originX), ',', Math.round(input.originY));
console.log('  (elle suit le doigt — normal)');
fire('pointerup', {});

console.log('');
console.log('=== mode fixe : poser le doigt ne doit RIEN declencher ===');
// Le contact demarre au centre du stick, pas la ou le doigt se pose. Sans
// ca, poser le pouce au milieu de l'ecran produisait un vecteur maximal
// instantane : le vaisseau partait a fond dans une direction arbitraire.
input.setAnchor({ x: 324, y: 704 });
fire('pointerdown', { clientX: 200, clientY: 300 });
input.update();
const immobile = input.power < 0.01;
console.log('  puissance au contact     :', input.power.toFixed(2),
  immobile ? '(OK)' : '*** LE VAISSEAU PART SEUL ***');
fire('pointermove', { clientX: 200, clientY: 240 });
input.update();
const repond = input.power > 0.3 && input.y < 0;
console.log('  apres un geste vers haut :', 'y=' + input.y.toFixed(2),
  repond ? '(OK)' : '*** NE REPOND PAS ***');
fire('pointerup', {});

console.log('');
console.log('=== mode fixe, ancre en bas a droite ===');
fire('pointerdown', { clientX: 200, clientY: 400 });
console.log('  origine au contact       :', Math.round(input.originX), ',', Math.round(input.originY));
const ancree = input.originX === 324 && input.originY === 704;
fire('pointermove', { clientX: 60, clientY: 200 });
console.log('  origine apres glissement :', Math.round(input.originX), ',', Math.round(input.originY));
const stable = input.originX === 324 && input.originY === 704;
input.update();
console.log('  direction lue            : x=' + input.x.toFixed(2) + ' y=' + input.y.toFixed(2));
const dirige = Math.abs(input.power) > 0.5;
fire('pointerup', {});
const visible = !!(input.stick && input.stick.idle);
console.log('  visible au repos         :', visible ? 'oui' : 'NON');

const ok = ancree && stable && dirige && visible && immobile && repond;
console.log('');
console.log(ok ? '  STICK FIXE CORRECT' : '  *** PROBLEME ***');
process.exitCode = ok ? 0 : 1;
