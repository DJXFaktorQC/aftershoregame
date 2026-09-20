// Test headless : fait tourner la vraie boucle de jeu sans navigateur.
// Sert à (1) détecter les erreurs d'exécution, (2) sortir des chiffres
// d'équilibrage avant même de jouer (§55, §45).
//
//   node tools/smoke-test.mjs [runs] [secondesParRun]

globalThis.localStorage = {
  _d: {},
  getItem(k) { return this._d[k] ?? null; },
  setItem(k, v) { this._d[k] = String(v); },
  removeItem(k) { delete this._d[k]; },
};

const { SaveManager } = await import('../src/core/SaveManager.js');
const { EconomyManager } = await import('../src/systems/EconomyManager.js');
const { GameManager, STATE } = await import('../src/core/GameManager.js');
const { Camera } = await import('../src/core/Camera.js');
const { WORLD, FUEL } = await import('../src/config/balance.js');

const noop = () => {};
const audioStub = new Proxy({}, { get: () => noop });
const hudStub = { flash: noop, draw: noop };

const RUNS = Number(process.argv[2]) || 8;
const MAX_SECONDS = Number(process.argv[3]) || 150;
// 4e argument : vaisseau à tester (scout | mule | hornet).
const SHIP = process.argv[4] || 'scout';
// 5e : niveau d'amélioration appliqué partout, pour comparer à armes égales.
const UP = Number(process.argv[5]) || 0;
const DT = 1 / 60;

function makeInput() {
  return { x: 0, y: 0, power: 0, update() {}, stick: null };
}

/**
 * Pilote automatique : vise le butin le plus rentable, esquive les dangers
 * proches, et rentre quand il est chargé, blessé ou poursuivi.
 * Approximation grossière d'un joueur correct — les chiffres qui sortent d'ici
 * sont un ordre de grandeur, pas une vérité.
 */
function autopilot(g, input, t) {
  const p = g.player;
  // Temps de réaction : le bot ne redécide que ~8 fois par seconde.
  if (t < (autopilot._next || 0)) return;
  autopilot._next = t + 0.12;

  // Cupide, comme un vrai joueur : il pousse sa chance.
  // Le carburant nécessaire pour rentrer, avec une marge : le pilote serpente
  // et esquive, il ne rentre jamais en ligne droite. Sans ce calcul il jouait
  // comme si la jauge n'existait pas et mourait en panne sèche.
  const distStation = Math.hypot(p.x, p.y);
  // Facteur 2.6 : mesuré, le trajet réel vaut ~2,6× la distance à vol
  // d'oiseau parce qu'on serpente pour ramasser et esquiver.
  const carburantRetour = distStation * 2.6 * FUEL.perUnit;
  const panneImminente = p.fuel < carburantRetour;

  const goHome =
    panneImminente ||
    g.cargo.loadRatio > 0.95 ||
    p.hpRatio < 0.35 ||
    (g.chasedBy >= 2 && g.cargo.loadRatio > 0.7) ||
    t > MAX_SECONDS * 0.75;

  let tx, ty;
  if (goHome) {
    tx = 0; ty = 0;
  } else {
    let best = null, bestScore = -Infinity;
    for (const it of g.loot) {
      const d = Math.hypot(it.x - p.x, it.y - p.y);
      if (d > 900) continue;
      if (!g.cargo.canFit(it)) continue;
      const score = it.value / (1 + d * 0.02);
      if (score > bestScore) { bestScore = score; best = it; }
    }
    if (best) { tx = best.x; ty = best.y; }
    else { tx = Math.cos(t * 0.3) * 700; ty = Math.sin(t * 0.37) * 700; }
    if (Math.hypot(p.x, p.y) > WORLD.softLimit - 200) { tx = 0; ty = 0; }
  }

  const dx = tx - p.x, dy = ty - p.y;
  const d = Math.hypot(dx, dy) || 1;

  // Dans le cercle d'amarrage : freiner puis se laisser porter.
  if (goHome && d < WORLD.stationRadius) {
    const s = p.speed || 1;
    if (p.speed > WORLD.dockSpeed * 0.7) {
      input.x = -p.vx / s; input.y = -p.vy / s; input.power = 1;
    } else {
      input.x = 0; input.y = 0; input.power = 0;
    }
    return;
  }

  let sx = dx / d;
  let sy = dy / d;

  // Esquive imparfaite : il ne surveille que les deux menaces les plus proches.
  const threats = [];
  const consider = (o, reach, weight) => {
    const od = Math.hypot(p.x - o.x, p.y - o.y) || 1;
    const range = reach + (o.r || 0);
    if (od < range) threats.push({ o, od, range, weight });
  };
  for (const a of g.asteroids) consider(a, 110, 1);
  for (const m of g.mines) consider(m, 170, 1.6);
  for (const b of g.bullets) consider(b, 70, 1.2);
  threats.sort((a, b) => a.od / a.range - b.od / b.range);

  let ax = 0, ay = 0;
  for (const th of threats.slice(0, 2)) {
    const f = (1 - th.od / th.range) * th.weight;
    ax += ((p.x - th.o.x) / th.od) * f;
    ay += ((p.y - th.o.y) / th.od) * f;
  }

  sx += ax * 1.9;
  sy += ay * 1.9;
  const sl = Math.hypot(sx, sy) || 1;
  input.x = sx / sl;
  input.y = sy / sl;
  input.power = 1;
}

const results = [];
let errors = 0;

for (let run = 0; run < RUNS; run++) {
  const save = new SaveManager();
  save.data.tutorialDone = true;
  // Les leçons mettent le jeu en pause jusqu'à ce qu'un joueur les lise. Le
  // bot n'en est pas un : on les marque vues, sinon il reste figé à la
  // première mine et ne mesure plus rien.
  save.data.lessonsSeen = {
    mine: true, drone: true, signal: true,
    cargoFull: true, damage: true, garage: true,
  };
  save.data.ship = SHIP;
  if (!save.data.ownedShips.includes(SHIP)) save.data.ownedShips.push(SHIP);
  // Améliorations du vaisseau testé uniquement : elles sont par coque depuis
  // qu'un vaisseau neuf ne doit plus arriver déjà au maximum.
  if (UP > 0) {
    const u = save.data.upgrades[SHIP] || (save.data.upgrades[SHIP] = {});
    for (const k of ['engine', 'hull', 'cargo', 'beam', 'handling', 'scanner']) u[k] = UP;
  }
  const economy = new EconomyManager(save);
  const input = makeInput();
  const game = new GameManager({
    save, economy, audio: audioStub, input, hud: hudStub, cam: new Camera(),
    view: { w: 420, h: 820 },
  });

  // Le joueur fait le plein entre deux expéditions quand il en a les moyens.
  // Simuler des runs à sec mesurerait un cas particulier, pas le jeu normal.
  economy.credits = 999999;
  economy.buyFuel();

  let result = null;
  game.onResult = (d) => { result = d; };
  autopilot._next = 0;   // le temps de réaction ne doit pas fuir d'une run à l'autre

  try {
    game.startRun();
    let t = 0;
    let peakValue = 0;
    let peakLoad = 0;
    while (game.state === STATE.PLAYING && t < MAX_SECONDS) {
      autopilot(game, input, t);
      game.update(DT, t);
      t += DT;
      peakValue = Math.max(peakValue, game.cargo.value);
      peakLoad = Math.max(peakLoad, game.cargo.loadRatio);
    }
    results.push({
      run: run + 1,
      outcome: result ? (result.success ? 'EXTRACTION' : 'MORT') : 'TIMEOUT',
      value: result ? Math.round(result.credits || result.lost || 0) : Math.round(game.cargo.value),
      peakValue: Math.round(peakValue),
      load: Math.round(peakLoad * 100),
      items: result ? result.items.length : game.cargo.count,
      dist: Math.round(result ? result.maxDist : game.run.maxDist),
      hp: Math.round(game.player.hpRatio * 100),
      time: Math.round(result ? result.time : t),
      parcouru: Math.round(game.movedDist),
      carbUtilise: Math.round(FUEL.capacity - game.player.fuel),
      loot: game.loot.length,
      ast: game.asteroids.length,
      mines: game.mines.length,
      drones: game.drones.length,
      signals: game.spawn.signalsFound,
      cause: game.cause(),
      dmg: { ...game.run.dmg },
    });
  } catch (e) {
    errors++;
    console.error(`\n[RUN ${run + 1}] ERREUR :`, e && e.stack ? e.stack : e);
  }
}

console.log('\nVOID HAULER — test headless');
console.log('='.repeat(78));
console.log(
  'run'.padEnd(4) + 'issue'.padEnd(12) + 'valeur'.padEnd(9) + 'soute'.padEnd(7) +
  'obj'.padEnd(5) + 'dist'.padEnd(7) + 'vie'.padEnd(6) + 'temps'.padEnd(7) +
  'cause'.padEnd(10) + 'ast/mine/drone/bullet');
console.log('-'.repeat(78));
for (const r of results) {
  const d = r.dmg;
  console.log(
    String(r.run).padEnd(4) + r.outcome.padEnd(12) +
    String(r.value).padEnd(9) + (r.load + '%').padEnd(7) +
    String(r.items).padEnd(5) + (r.dist + 'm').padEnd(7) +
    (r.hp + '%').padEnd(6) + (r.time + 's').padEnd(7) +
    r.cause.padEnd(10) +
    `${Math.round(d.asteroid)}/${Math.round(d.mine)}/${Math.round(d.drone)}/${Math.round(d.bullet)}`);
}

const totalDmg = { asteroid: 0, mine: 0, drone: 0, bullet: 0, oob: 0 };
for (const r of results) for (const k of Object.keys(totalDmg)) totalDmg[k] += r.dmg[k];
const sum = Object.values(totalDmg).reduce((a, b) => a + b, 0) || 1;
console.log('-'.repeat(78));
console.log('dégâts subis : ' + Object.entries(totalDmg)
  .sort((a, b) => b[1] - a[1])
  .map(([k, v]) => `${k} ${Math.round((v / sum) * 100)}%`)
  .join('  ·  '));

const ex = results.filter((r) => r.outcome === 'EXTRACTION').length;
const dead = results.filter((r) => r.outcome === 'MORT').length;
const avg = (k) => Math.round(results.reduce((s, r) => s + r[k], 0) / Math.max(1, results.length));
console.log('-'.repeat(78));
console.log(`extractions ${ex}/${results.length} (${Math.round((ex / Math.max(1, results.length)) * 100)} %)  ·  morts ${dead}  ·  erreurs ${errors}`);
console.log(`moyennes : valeur ${avg('value')}  soute ${avg('load')}%  objets ${avg('items')}  distance ${avg('dist')}m  durée ${avg('time')}s`);
console.log(`carburant : ${avg('parcouru')} u parcourues  ·  ${avg('carbUtilise')}/${FUEL.capacity} consommé`);
console.log('cible §45 : 65-80 % d’extractions, 20-35 % de morts.\n');

process.exit(errors ? 1 : 0);
