// Vérifie deux manœuvres que le joueur peut inventer de lui-même :
//
//   1. tracter une mine et la faire percuter un astéroïde
//   2. tuer des drones avec le souffle de cette explosion
//
//   node tools/kaboom-test.mjs
//
// Trois pièges rencontrés en écrivant ce test, tous côté test et non côté
// jeu : les entités trop loin du joueur sont supprimées par le SpawnManager,
// le vaisseau dérive entre le placement et la mesure, et un drone inventé à
// la main produit des positions NaN qui font échouer toute comparaison de
// distance en silence.

const store = {};
globalThis.localStorage = {
  getItem:(k)=>store[k]??null, setItem:(k,v)=>{store[k]=String(v);}, removeItem:(k)=>{delete store[k];},
};
const { SaveManager } = await import('../src/core/SaveManager.js');
const { EconomyManager } = await import('../src/systems/EconomyManager.js');
const { GameManager } = await import('../src/core/GameManager.js');
const { Camera } = await import('../src/core/Camera.js');
const { MINE, DRONE } = await import('../src/config/balance.js');
const muet = new Proxy({}, { get: () => () => {} });
const save = new SaveManager();
save.data.lessonsSeen = { mine:1, drone:1, signal:1, cargoFull:1, damage:1, garage:1 };
save.data.stats.runs = 5;
const g = new GameManager({
  save, economy: new EconomyManager(save), audio: muet,
  input: { update(){}, x:0, y:0, power:0 }, hud: muet,
  cam: new Camera(), view: { w:420, h:820 },
});
g.startRun();
const p = g.player;
// Le joueur derive : on le fige, sinon les objets places par rapport a lui
// se retrouvent hors de portee et le SpawnManager les supprime.
p.vx = 0; p.vy = 0;

// --- 1. mine contre asteroide ---
g.mines.length = 0; g.asteroids.length = 0; g.drones.length = 0;
const ax = p.x + 300, ay = p.y + 300;
g.asteroids.push({ x: ax, y: ay, r: 40, vx:0, vy:0, rot:0, vr:0, hp: 99 });
g.mines.push({ kind:'mine', x: ax + 45, y: ay, vx:0, vy:0, r: 12, armed: 0, fuse: 0 });
const avantM = g.mines.length;
p.vx = 0; p.vy = 0; g.update(1/60, 1);
console.log('  mine contre astéroïde :', avantM, '->', g.mines.length,
  g.mines.length === 0 ? '(explose — OK)' : '*** NE FAIT RIEN ***');

// --- 2. souffle contre drones ---
// On repart d'un monde propre : la premiere explosion a pu laisser des
// restes, et le joueur a derive entre-temps.
g.mines.length = 0; g.drones.length = 0; g.asteroids.length = 0;
g.pendingBlasts.length = 0;
const bx = p.x + 300, by = p.y - 300;
g.asteroids.push({ x: bx, y: by, r: 40, vx:0, vy:0, rot:0, vr:0, hp: 99 });
g.mines.push({ kind:'mine', x: bx + 45, y: by, vx:0, vy:0, r: 12, armed: 0, fuse: 0 });
// Vrais drones : inventer leur structure donnait des positions NaN, et
// toutes les comparaisons de distance echouaient en silence.
const { createDrone } = await import('../src/entities/Hazards.js');
const rng = () => 0.5;
for (let i = 0; i < 3; i++) {
  const dr = createDrone(rng, bx + 20 + i*15, by + 20);
  g.drones.push(dr);
}
const avantD = g.drones.length;
p.vx = 0; p.vy = 0; g.update(1/60, 2);
console.log('  drones dans le souffle:', avantD, '->', g.drones.length,
  g.drones.length < avantD ? '(détruits — OK)' : '*** SURVIVENT ***');

// --- 3. rayon de souffle reel ---
console.log('');
console.log('  portée du souffle     :', MINE.blastRadius, 'unités');
console.log('  drones tués jusqu\'à  :', Math.round(MINE.blastRadius * 0.8), 'unités');

const ok = g.mines.length === 0 && g.drones.length === 0;
console.log('');
console.log(ok ? '  MANOEUVRES FONCTIONNELLES' : '  *** PROBLEME ***');
process.exitCode = ok ? 0 : 1;
