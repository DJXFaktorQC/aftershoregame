// Vérifie le mode course de bout en bout, sans navigateur.
//
//   node tools/race-test.mjs
//
// Le vaisseau est téléporté de porte en porte : on teste la logique de
// course — franchissement, chronomètre, palier, récompense — et non le
// pilotage. Les temps affichés ne sont donc pas représentatifs.
//
// Le point le plus important vérifié ici : rejouer une course déjà
// récompensée ne verse RIEN. Sans ça, la course deviendrait une machine à
// crédits et casserait toute l'économie.

const store = {};
globalThis.localStorage = {
  getItem:(k)=>store[k]??null, setItem:(k,v)=>{store[k]=String(v);}, removeItem:(k)=>{delete store[k];},
};
globalThis.performance = globalThis.performance || { now: () => 0 };
// navigator existe deja en Node 21+ et est en lecture seule.

const { SaveManager } = await import('../src/core/SaveManager.js');
const { EconomyManager } = await import('../src/systems/EconomyManager.js');
const { GameManager } = await import('../src/core/GameManager.js');

const muet = new Proxy({}, { get: () => () => {} });
const save = new SaveManager();
save.data.credits = 0;
save.data.ship = 'hornet';
save.data.ownedShips = ['scout','hornet'];
const economy = new EconomyManager(save);
const g = new GameManager({
  save, economy, audio: muet, input: { update(){}, x:0, y:0, power:0 },
  hud: muet, cam: new (await import('../src/core/Camera.js')).Camera(),
  view: { w:420, h:820 },
});

let resultat = null;
g.onRaceResult = (d) => { resultat = d; };
g.startRace('daily');
const c = g.race.course;
// Le rendu doit fonctionner : un obstacle mal construit faisait planter
// drawAsteroid, et l'écran de course restait vide — sans aucune erreur
// visible, puisque le rendu échoue en silence dans la boucle de jeu.
{
  const trace = [];
  const ctx = new Proxy({}, {
    get(t, k) {
      if (k === 'canvas') return { width: 420, height: 820 };
      if (k === 'measureText') return () => ({ width: 40 });
      if (k === 'createLinearGradient' || k === 'createRadialGradient') {
        return () => ({ addColorStop() {} });
      }
      if (typeof k === 'symbol') return undefined;
      return () => { trace.push(k); return undefined; };
    },
    set() { return true; },
  });
  const { Renderer } = await import('../src/render/Renderer.js');
  let erreur = null;
  try {
    new Renderer(ctx, { w: 420, h: 820 }).world(g, 1.0, true);
  } catch (e) { erreur = e.message; }
  console.log('  rendu du monde :', erreur ? '*** ' + erreur + ' ***'
    : trace.length + ' operations (OK)');
  if (erreur || trace.length < 200) {
    console.error('Le monde de course ne se dessine pas.');
    process.exitCode = 1;
  }
}

console.log('  portes         :', c.gates.length);
console.log('  obstacles      :', g.asteroids.length, 'asteroides ·', g.mines.length, 'mines');
console.log('  carburant      :', g.player.fuelMax === 0 ? 'illimite (OK)' : '*** consomme ***');
console.log('  butin genere   :', g.loot.length === 0 ? 'aucun (OK)' : '*** ' + g.loot.length + ' ***');
console.log('  drones         :', g.drones.length === 0 ? 'aucun (OK)' : '*** ' + g.drones.length + ' ***');

// Le décompte gèle le vaisseau au départ : on le laisse s'écouler, comme le
// ferait un joueur qui attend le signal.
const dt = 1/60;
const attendreDepart = () => {
  let n = 0;
  while (g.race && g.race.countdown > 0 && n < 400) { g.update(dt, n * dt); n++; }
  return n;
};
console.log('  decompte       :', (attendreDepart() / 60).toFixed(1), 's avant le depart');

let frames = 0;
for (const porte of c.gates) {
  g.player.x = porte.x; g.player.y = porte.y;
  for (let i = 0; i < 3 && !resultat; i++) { g.update(dt, frames * dt); frames++; }
  if (resultat) break;
}
console.log('');
console.log('  arrivee        :', resultat ? 'OUI' : '*** JAMAIS ***');
if (resultat) {
  console.log('  temps          :', resultat.time.toFixed(2), 's');
  console.log('  portes passees :', resultat.gateTimes.length, '/', resultat.gates);
  console.log('  palier         :', resultat.tier ? resultat.tier.name : 'aucun');
  console.log('  credits verses :', resultat.credits);
  console.log('  fantome        :', resultat.ghost.length, 'points');
  console.log('  record         :', resultat.record ? 'oui' : 'non');
}
// --- fantome ---------------------------------------------------------------
// Le trace du meilleur tour doit etre conserve, puis rejoue a la tentative
// suivante. C'est ce qui transforme une course solo en competition contre
// soi-meme, et c'est la brique commune au mode en ligne.
{
  const rec = save.data.races[resultat.id];
  console.log('');
  console.log('  fantome sauve  :', rec && rec.ghost ? rec.ghost.length + ' points' : '*** ABSENT ***');

  g.startRace('daily');
  attendreDepart();
  const gh = g.race.rival;
  console.log('  fantome charge :', gh ? gh.points.length + ' points' : '*** ABSENT ***');

  if (gh) {
    // Il doit avancer, et sans saccade : deux positions consecutives
    // doivent differer.
    const p0 = { x: gh.x, y: gh.y };
    for (let i = 0; i < 12; i++) g.update(1/60, i/60);
    const bouge = Math.hypot(gh.x - p0.x, gh.y - p0.y) > 1;
    console.log('  fantome avance :', bouge ? 'oui' : '*** FIGE ***');
    console.log('  visible        :', gh.visible ? 'oui' : 'non');
    if (!bouge) process.exitCode = 1;
  } else {
    process.exitCode = 1;
  }
}

// Rejouer : la recompense ne doit PAS etre versee une seconde fois.
const apres1 = economy.credits;
resultat = null;
g.startRace('daily');
attendreDepart();
frames = 0;
for (const porte of c.gates) {
  g.player.x = porte.x; g.player.y = porte.y;
  for (let i = 0; i < 3 && !resultat; i++) { g.update(dt, frames*dt); frames++; }
  if (resultat) break;
}
console.log('');
console.log('  rejeu credits  :', resultat.credits, resultat.credits === 0 ? '(OK, deja verse)' : '*** PAYE 2 FOIS ***');
console.log('  total credits  :', economy.credits);

const ok = resultat && economy.credits === apres1 && resultat.credits === 0;
console.log(ok ? '\n  MODE COURSE FONCTIONNEL' : '\n  *** PROBLEME ***');
process.exitCode = ok ? 0 : 1;
