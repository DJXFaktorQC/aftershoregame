// Vérifie les alertes du HUD sans navigateur, avec un contexte espion.
//
//   node tools/hud-test.mjs
//
// Le cas qui compte : une soute pleine doit se voir même quand le joueur ne
// vise rien. L'avertissement ne s'affichait qu'en cas de rayon bloqué — une
// joueuse a donc continué à voler en cherchant du butin qu'elle ne pouvait
// plus prendre, sans savoir pourquoi.

const appels = [];
const ctx = new Proxy({}, {
  get(t, k) {
    if (k === 'canvas') return { width: 400, height: 800 };
    if (k === 'measureText') return () => ({ width: 40 });
    if (k === 'createLinearGradient') return () => ({ addColorStop() {} });
    if (typeof k === 'symbol') return undefined;
    return (...a) => { if (k === 'fillText') appels.push(String(a[0])); return undefined; };
  },
  set() { return true; },
});
const { Hud } = await import('../src/render/Hud.js');
const view = { w: 400, h: 800, safeTop: 0, safeBottom: 0, safeLeft: 0, safeRight: 0 };
const hud = new Hud(ctx, view);

const faux = (loadRatio, full, fuelRatio, hpRatio) => ({
  player: { hpRatio, fuelRatio, stranded: false, speed: 100, stats: { r: 13 } },
  cargo: { loadRatio, isFull: full, usedVolume: full ? 280 : 100, capacity: 280, count: 9, value: 1200 },
  tractor: { blockedFull: false, targets: [], pullingMine: false },
  spawn: { signal: null }, drones: [], mines: [], chasedBy: 0,
  dockPrompt: false, run: { maxDist: 300 }, decoyTime: 0, heatNow: 1,
  tutorialText: null, tutorialAlpha: 0, demo: false, race: null,
  cam: { toScreen: () => ({ x: 200, y: 400 }), x: 0, y: 0, zoom: 1 },
  input: { stick: null, x: 0, y: 0, power: 0 },
  asteroids: [], loot: [], bullets: [], particles: { list: [] },
  state: 'playing', runTime: 30, movedDist: 500, valuePulse: 0,
});

const cas = [
  ['soute pleine, rien d\'autre', faux(1, true, 0.8, 1), '⚠ SOUTE PLEINE'],
  ['soute normale',              faux(0.4, false, 0.8, 1), 'SOUTE'],
];

// --- patrouille : aucune fausse alerte ---------------------------------------
// Les coques de police n'ont PAS de soute. Une capacite nulle se lisait comme
// une soute pleine — le jeu affichait « SOUTE PLEINE » et faisait clignoter
// un cadre d'alerte pendant toute la patrouille, reservoir plein.
{
  const { CargoSystem } = await import('../src/systems/CargoSystem.js');
  const soute = new CargoSystem();
  soute.reset(0);                       // vaisseau sans soute
  if (soute.isFull) {
    console.error('  ECHEC une soute de capacite nulle se declare pleine');
    process.exit(1);
  }
  console.log('  soute de capacite nulle : pas « pleine »');

  // Dans le HUD complet, reservoir plein et coque intacte : rien ne clignote.
  appels.length = 0;
  const g = faux(0, false, 1, 1);
  g.cargo.capacity = 0;
  g.cargo.isFull = soute.isFull;
  g.gardian = { actif: true, vague: 1, xpSession: 40 };
  g.canonChaleur = 0; g.canonBloque = 0; g.canonChaleurMax = 14;
  hud.draw(g, 1 / 60, 1.0);
  const alerte = appels.find((t) => /PLEINE/i.test(t));
  if (alerte) {
    console.error(`  ECHEC alerte de soute en patrouille : « ${alerte} »`);
    process.exit(1);
  }
  console.log('  patrouille, reservoir plein : aucune alerte');
}

let ok = true;
for (const [nom, g, attendu] of cas) {
  appels.length = 0;
  hud.draw(g, 1/60, 1.0);
  const trouve = appels.some((a) => a.includes(attendu.replace('⚠ ', '')));
  console.log('  ' + nom.padEnd(28) + (trouve ? 'OK' : '*** ' + attendu + ' ABSENT ***'));
  if (!trouve) ok = false;
}
// Le message central doit apparaitre sans que le rayon soit bloque.
appels.length = 0;
hud.draw(faux(1, true, 0.8, 1), 1/60, 1.0);
const central = appels.some((a) => a.includes('RENTRE') || a.includes('RETURN'));
console.log('  message central sans rayon  ' + (central ? 'OK' : '*** ABSENT ***'));
if (!central) ok = false;
console.log(ok ? '\n  ALERTES CORRECTES' : '\n  *** PROBLEME ***');
process.exitCode = ok ? 0 : 1;
