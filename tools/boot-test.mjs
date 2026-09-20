// Test d'intégration : démarre main.js avec un DOM simulé et fait tourner
// des vraies frames de rendu. Vérifie que la couche navigateur (canvas, HUD,
// écrans DOM) ne plante pas et que les id du HTML correspondent au code.
//
//   node tools/boot-test.mjs

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

// --- ids réellement présents dans index.html --------------------------------
const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
const htmlIds = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
const requested = new Set();
const missing = new Set();

// --- DOM minimal ------------------------------------------------------------
function makeClassList() {
  const s = new Set();
  return {
    add: (c) => s.add(c),
    remove: (c) => s.delete(c),
    contains: (c) => s.has(c),
    toggle(c, f) { if (f === undefined) { s.has(c) ? s.delete(c) : s.add(c); } else { f ? s.add(c) : s.delete(c); } },
  };
}

function makeEl(id) {
  return {
    id,
    _h: {},
    _html: '',
    textContent: '',
    style: {},
    classList: makeClassList(),
    addEventListener(t, fn) { (this._h[t] || (this._h[t] = [])).push(fn); },
    removeEventListener() {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 420, height: 820 }),
    set innerHTML(v) { this._html = v; },
    get innerHTML() { return this._html; },
    fire(type, ev = {}) {
      const e = { target: { closest: () => null }, preventDefault() {}, ...ev };
      (this._h[type] || []).forEach((fn) => fn(e));
    },
  };
}

const els = new Map();
function getEl(id) {
  requested.add(id);
  if (!htmlIds.has(id)) missing.add(id);
  if (!els.has(id)) els.set(id, makeEl(id));
  return els.get(id);
}

// --- éléments traduisibles, lus dans le vrai index.html ---------------------
// Permet à applyDom() de s'exécuter pour de bon et de révéler les clés
// manquantes, au lieu de le court-circuiter.
function i18nStubs(attr) {
  const re = new RegExp(`${attr}="([^"]+)"`, 'g');
  return [...html.matchAll(re)].map((m) => {
    const el = makeEl('i18n:' + m[1]);
    el._attr = { [attr]: m[1] };
    el.getAttribute = (a) => el._attr[a] ?? null;
    return el;
  });
}
const I18N_TEXT = i18nStubs('data-i18n');
const I18N_HTML = i18nStubs('data-i18n-html');

// --- canvas 2D simulé -------------------------------------------------------
const calls = { count: 0 };
function makeCtx() {
  const store = {};
  return new Proxy(store, {
    get(t, k) {
      if (k in t) return t[k];
      if (k === 'createLinearGradient' || k === 'createRadialGradient') {
        return () => ({ addColorStop() {} });
      }
      if (k === 'measureText') return () => ({ width: 42 });
      if (k === 'getImageData') return () => ({ data: new Uint8ClampedArray(4) });
      return (...args) => { calls.count++; return undefined; };
    },
    set(t, k, v) { t[k] = v; return true; },
  });
}

const canvas = makeEl('game');
canvas.clientWidth = 420;
canvas.clientHeight = 820;
canvas.getContext = () => makeCtx();
els.set('game', canvas);

globalThis.document = {
  getElementById: getEl,
  addEventListener() {},
  hidden: false,
  createElement: () => makeEl('tmp'),
  documentElement: { lang: 'fr', style: {} },
  querySelectorAll(sel) {
    if (sel.includes('data-i18n-html')) return I18N_HTML;
    if (sel.includes('data-i18n')) return I18N_TEXT;
    return [];
  },
};
globalThis.getComputedStyle = () => ({ getPropertyValue: () => '0px' });
globalThis.location = { search: '', href: 'http://localhost/' };
// Vrai petit bus d'évènements plutôt qu'un stub muet : le jeu s'appuie
// dessus (dispatchEvent('resize') après un changement de mise en page), et
// des fonctions vides masquaient ces chemins au test.
const winHandlers = new Map();
globalThis.window = {
  addEventListener(type, fn) {
    if (!winHandlers.has(type)) winHandlers.set(type, new Set());
    winHandlers.get(type).add(fn);
  },
  removeEventListener(type, fn) {
    const s = winHandlers.get(type);
    if (s) s.delete(fn);
  },
  dispatchEvent(ev) {
    const s = winHandlers.get(ev && ev.type);
    if (s) for (const fn of [...s]) fn(ev);
    return true;
  },
  devicePixelRatio: 2,
  innerWidth: 420,
  innerHeight: 820,
};
globalThis.Event = class { constructor(type) { this.type = type; } };
globalThis.localStorage = {
  _d: {},
  getItem(k) { return this._d[k] ?? null; },
  setItem(k, v) { this._d[k] = String(v); },
  removeItem(k) { delete this._d[k]; },
};
// navigator existe déjà (Node 21+) et est en lecture seule.
globalThis.confirm = () => false;
globalThis.AudioContext = undefined;   // pas d'audio en headless
globalThis.webkitAudioContext = undefined;

// --- boucle : on contrôle requestAnimationFrame -----------------------------
const FRAMES = 420;          // ~7 s de jeu à 60 fps
let frame = 0;
let pending = null;
globalThis.requestAnimationFrame = (cb) => { pending = cb; return 1; };

let failure = null;
process.on('uncaughtException', (e) => { failure = e; });

// Un throw pendant l'évaluation du module rejette la promesse : sans ce catch,
// le processus se terminait en silence avec le code 0 — un test toujours vert
// alors que l'application ne démarrait plus.
try {
  await import('../src/main.js');
} catch (e) {
  console.error('ÉCHEC — main.js n’a pas pu être chargé :\n', e && e.stack ? e.stack : e);
  process.exit(1);
}
if (failure) {
  console.error('ÉCHEC au chargement de main.js :\n', failure.stack || failure);
  process.exit(1);
}

const VH = globalThis.window.VH || globalThis.VH;
const game = VH ? VH.game : null;
if (!game) {
  console.error('main.js n’a pas exposé window.VH — impossible de piloter le test.');
  process.exit(1);
}

function step(n) {
  for (let i = 0; i < n && pending && !failure; i++) {
    const cb = pending;
    pending = null;
    try { cb(performance.now() + frame * 16.7); } catch (e) { failure = e; }
    frame++;
    // Les leçons mettent le jeu en pause jusqu'à ce que le joueur les lise.
    // Le test joue ce rôle : sans ça, la première mine croisée gèlerait
    // toutes les vérifications qui suivent.
    const g = VH && VH.game;
    if (g && g.lesson) { lessonsVues.push(g.lesson.id); g.dismissLesson(); }
  }
}
const lessonsVues = [];

// 1) écran de menu
step(30);
console.log(`menu        : ${frame} frames, ${calls.count} appels canvas`);

// 2) lancer une expédition via le vrai bouton
els.get('btn-play').fire('click');
if (game.state !== 'playing') { console.error('Le bouton JOUER n’a pas démarré la run.'); process.exit(1); }

// 3) piloter avec de vrais événements pointeur (teste le stick virtuel)
const CX = 210, CY = 620;   // le pouce se pose en bas de l'écran
canvas.fire('pointerdown', { pointerId: 1, clientX: CX, clientY: CY });
let collected = 0;
let moved = 0;
for (let i = 0; i < FRAMES && !failure; i++) {
  const a = i * 0.006;
  canvas.fire('pointermove', {
    pointerId: 1,
    clientX: CX + Math.cos(a) * 90,
    clientY: CY + Math.sin(a) * 90,
  });
  step(1);
  if (game.run) { collected = game.run.itemsCollected; moved = game.movedDist; }
}
canvas.fire('pointerup', { pointerId: 1 });
console.log(`en jeu      : ${frame} frames · ${Math.round(moved)} u parcourues · ` +
  `${collected} objets ramassés · soute ${Math.round(game.cargo.loadRatio * 100)}% · ` +
  `vie ${Math.round(game.player.hpRatio * 100)}%`);
if (moved < 200) { console.error('Le stick virtuel ne fait pas bouger le vaisseau.'); process.exit(1); }

// 3b) jeu à deux doigts : un pouce pilote, l'autre déclenche un consommable.
// Le pouce de pilotage se relève un instant — le second doigt, déjà posé,
// doit reprendre le stick. Avant, le vaisseau restait planté.
{
  const avant = game.movedDist;
  canvas.fire('pointerdown', { pointerId: 1, clientX: CX, clientY: CY });
  canvas.fire('pointermove', { pointerId: 1, clientX: CX + 90, clientY: CY });
  // Le second doigt se pose pendant que le premier tient encore le stick.
  canvas.fire('pointerdown', { pointerId: 2, clientX: CX - 60, clientY: CY - 40 });
  canvas.fire('pointermove', { pointerId: 2, clientX: CX - 60, clientY: CY - 130 });
  // Le premier se relève : le doigt 2 doit piloter.
  canvas.fire('pointerup', { pointerId: 1 });
  for (let i = 0; i < 40; i++) {
    canvas.fire('pointermove', { pointerId: 2, clientX: CX - 60, clientY: CY - 130 });
    step(1);
  }
  canvas.fire('pointerup', { pointerId: 2 });
  const bouge = game.movedDist - avant;
  console.log(`deux doigts : ${Math.round(bouge)} u après relève du pouce`);
  if (bouge < 50) {
    console.error('Le second doigt ne reprend pas le pilotage.');
    process.exit(1);
  }
}

// 3c) un consommable part à l'appui, sans attendre le doigt levé : on utilise
// un nitro en pleine manœuvre, le pouce toujours sur le stick.
{
  const barre = els.get('consumables');
  if (!barre?._h?.pointerdown?.length) {
    console.error('La barre d’objets n’écoute pas le pointerdown.');
    process.exit(1);
  }
  const eco3c = VH.economy;
  // Stock donné directement : l'achat dépend des crédits du moment, et ce
  // test porte sur le déclenchement, pas sur l'économie.
  VH.save.data.consumables.nitro = 2;
  const avant = eco3c.consumableCount('nitro');
  // Tap réel sur le bouton nitro : l'évènement porte la cible que le
  // gestionnaire interroge avec closest().
  barre.fire('pointerdown', {
    pointerId: 4,
    target: { closest: (sel) => (sel === '[data-use]' ? { dataset: { use: 'nitro' } } : null) },
    stopPropagation() {},
  });
  step(2);
  const apres = eco3c.consumableCount('nitro');
  console.log(`objets      : appui OK · nitro ${avant} -> ${apres}`);
  if (apres >= avant) {
    console.error('Le consommable ne part pas dès l’appui du doigt.');
    process.exit(1);
  }
}

// 4) pause / reprise
els.get('btn-pause').fire('click');
step(5);
els.get('btn-resume').fire('click');
step(5);

// 5) garage
els.get('btn-abandon').fire('click');
els.get('btn-garage').fire('click');
step(5);
// Le garage est découpé en quatre comptoirs. On ouvre chacun et on vérifie
// qu'il porte bien ses commandes : un onglet vide, ou dont les boutons ont
// migré ailleurs, ne se verrait pas autrement — l'écran resterait plausible.
const tabsHtml = els.get('garage-tabs').innerHTML;
const nbTabs = (tabsHtml.match(/data-tab=/g) || []).length;
const COMPTOIRS = [
  ['dealer',   /class="ship-card/,  'vaisseaux'],
  ['parts',    /data-up=/,          'améliorations'],
  // Le ravitaillement porte les deux pleins : carburant ET coque. On exige
  // les deux jauges, sinon un panneau pourrait disparaître sans qu'on le voie.
  ['fuel',     /fuel-bar[\s\S]*fuel-bar/, 'les deux jauges'],
  ['workshop', /data-item=/,        'équipement'],
];
let garageProblems = 0;
const resume = [];
for (const [id, motif, quoi] of COMPTOIRS) {
  els.get('garage-tabs').fire('click', { target: { closest: () => ({ dataset: { tab: id } }) } });
  step(2);
  const h = els.get('garage-body').innerHTML;
  const ok = motif.test(h);
  resume.push(`${id} ${h.length}c ${ok ? '·' : 'SANS ' + quoi}`);
  if (!ok) garageProblems++;
}
console.log(`garage      : ${nbTabs} comptoirs — ${resume.join(' · ')}`);
if (nbTabs !== 4 || garageProblems) {
  console.error(`  ${nbTabs} onglets, ${garageProblems} comptoir(s) sans leurs commandes`);
  process.exit(1);
}
// Pastille d'alerte : un onglet fermé ne doit pas cacher un problème. Coque
// abîmée ou réservoir bas, le comptoir Ravitaillement doit le signaler depuis
// n'importe quel autre onglet — sinon le découpage aurait rendu le jeu moins
// lisible qu'avant, pas plus.
const dotAvant = els.get('garage-tabs').innerHTML.includes('class="dot"');
VH.economy.setHullRatio(0.2);
VH.screens.renderGarage();
step(2);
const dotApres = els.get('garage-tabs').innerHTML.includes('class="dot"');
console.log(`alerte      : coque intacte ${dotAvant ? 'pastille (faux positif)' : 'aucune pastille'}`
  + ` · coque à 20 % ${dotApres ? 'pastille OK' : 'AUCUNE PASTILLE'}`);
if (dotAvant || !dotApres) {
  console.error('  la pastille d\'alerte ne suit pas l\'état de la coque');
  process.exit(1);
}
VH.economy.setHullRatio(1);

// On repart de la concession pour la suite des tests.
els.get('garage-tabs').fire('click', { target: { closest: () => ({ dataset: { tab: 'dealer' } }) } });
step(2);
const garageHtml = els.get('garage-body').innerHTML;

// 6) records + options
els.get('btn-records').fire('click');
els.get('btn-settings').fire('click');
step(5);

// 7) écran de résultat (extraction simulée)
els.get('btn-play').fire('click');
step(2);
game.player.hp = 0;
game.player.alive = false;
step(3);
const resultHtml = els.get('result-body').innerHTML;
// Le titre dépend de la langue active (auto-détectée) : on accepte les deux.
const deathOk = resultHtml.includes('VAISSEAU DÉTRUIT') || resultHtml.includes('SHIP DESTROYED');
console.log(`résultat    : ${resultHtml.length} caractères, ` +
  `${deathOk ? 'écran de mort OK' : 'ÉCRAN DE MORT MANQUANT'}`);
if (!deathOk) { console.error('L’écran de mort ne s’affiche pas.'); process.exit(1); }

// 8) consommables : achat, plafond, usage, effet réel
{
  const eco = VH.economy;
  eco.credits = 9000;
  const bought = ['nitro', 'decoy', 'repulse'].map((id) => eco.buyConsumable(id));
  // Plafond : trois exemplaires, pas quatre.
  eco.buyConsumable('nitro'); eco.buyConsumable('nitro');
  const overflow = eco.buyConsumable('nitro');
  console.log(`consommables: achats ${bought.filter(Boolean).length}/3 · ` +
    `stock nitro ${eco.consumableCount('nitro')} · 4e achat refusé ${!overflow}`);
  if (bought.some((b) => !b) || overflow || eco.consumableCount('nitro') !== 3) {
    console.error('L’achat de consommables ne respecte pas ses règles.');
    process.exit(1);
  }

  els.get('btn-play').fire('click');
  step(4);
  const g = VH.game;
  // Une leçon a pu se déclencher et mettre le jeu en pause : c'est le
  // comportement voulu. On la lit comme le ferait un joueur, sinon les
  // consommables sont refusés — ils exigent l'état « playing ».
  if (g.lesson) g.dismissLesson();

  // NITRO — la vitesse de pointe doit réellement grimper.
  const before = g.player.effMax;
  g.useConsumable('nitro');
  step(2);
  const boosted = g.player.effMax;
  const nitroOk = g.player.boost > 0 && boosted > before * 1.5;

  // CONTRE-MESURE — les mines doivent être désarmées ET s'éloigner. Le
  // premier jet les désarmait seulement : le rayon les collectait sur la
  // coque et elles explosaient toutes à la fin de l'effet.
  g.mines.length = 0;
  const mine = { kind: 'mine', x: g.player.x + 40, y: g.player.y, vx: 0, vy: 0,
    r: 13, mass: 2.5, rot: 0, spin: 0, blink: 0, beamed: 0, armed: 0 };
  g.mines.push(mine);
  const dBefore = Math.hypot(mine.x - g.player.x, mine.y - g.player.y);
  g.useConsumable('decoy');
  const armedOk = g.mines.every((m) => m.armed > 0);
  step(90);   // 1,5 s de jeu : la mine doit avoir décollé
  const dAfter = Math.hypot(mine.x - g.player.x, mine.y - g.player.y);
  const decoyOk = armedOk && dAfter > dBefore * 1.8;

  // RÉPULSEUR — le butin proche doit partir vers l'extérieur.
  const target = { kind: 'loot', x: g.player.x + 60, y: g.player.y, vx: 0, vy: 0,
    r: 10, mass: 2, vol: 4, value: 10, res: 'scrap', color: '#fff', tier: 0,
    heat: 0, shape: 'box', name: 'test', label: 'test', rot: 0, spin: 0,
    beamed: 0, glow: 0 };
  g.loot.push(target);
  g.useConsumable('repulse');
  const repulseOk = target.vx > 50 && g.beamPause > 0;

  console.log(`  nitro ${nitroOk ? 'OK' : 'ÉCHEC'} (${Math.round(before)} -> ${Math.round(boosted)} u/s) · ` +
    `contre-mesure ${decoyOk ? 'OK' : 'ÉCHEC'} (mine ${Math.round(dBefore)} -> ${Math.round(dAfter)} u) · ` +
    `répulseur ${repulseOk ? 'OK' : 'ÉCHEC'}`);
  if (!nitroOk || !decoyOk || !repulseOk) {
    console.error('Un consommable n’a pas produit son effet.');
    process.exit(1);
  }
  // Les trois usages doivent avoir été décomptés.
  if (eco.consumableCount('decoy') !== 0 || eco.consumableCount('repulse') !== 0) {
    console.error('Un consommable n’a pas été décompté après usage.');
    process.exit(1);
  }
  g.abandonRun();
  screensShowMenu();
}

function screensShowMenu() { VH.screens.show('menu'); }

// 8b) améliorations par vaisseau, et migration des anciennes sauvegardes
try {
  const eco = VH.economy;
  const save = VH.save;

  // Migration : une sauvegarde à plat doit atterrir sur le vaisseau piloté.
  const ancien = JSON.stringify({
    version: 1, credits: 500, ship: 'mule', ownedShips: ['scout', 'mule'],
    upgrades: { engine: 3, hull: 6, cargo: 2, beam: 1, handling: 0, scanner: 0 },
  });
  globalThis.localStorage.setItem('voidhauler.save.v1', ancien);
  save.load();
  const migre = save.data.upgrades.mule && save.data.upgrades.mule.hull === 6
    && (!save.data.upgrades.scout || save.data.upgrades.scout.hull === 0);

  // Isolation : améliorer un vaisseau ne doit pas toucher les autres.
  save.data.ship = 'scout';
  eco.credits = 20000;
  eco.buyUpgrade('hull');
  eco.buyUpgrade('hull');
  const scoutHull = eco.upgradeLevel('hull', 'scout');
  const muleHull = eco.upgradeLevel('hull', 'mule');
  const isole = scoutHull === 2 && muleHull === 6;

  // Les stats en jeu doivent suivre le vaisseau actif.
  save.data.ship = 'mule';
  const statsMule = VH.game ? null : null;   // calculé au démarrage de run
  console.log(`améliorations: migration ${migre ? 'OK' : 'ÉCHEC'} · ` +
    `isolation ${isole ? 'OK' : 'ÉCHEC'} (scout ${scoutHull}, mule ${muleHull})`);
  if (!migre || !isole) {
    console.error('Les améliorations ne sont pas correctement séparées par vaisseau.');
    process.exit(1);
  }
  void statsMule;

  // On remet une sauvegarde neuve pour la suite des tests.
  globalThis.localStorage.removeItem('voidhauler.save.v1');
  save.load();
  save.data.tutorialDone = true;
} catch (e) {
  console.error('ÉCHEC pendant le test des améliorations :\n', e && e.stack ? e.stack : e);
  process.exit(1);
}

// 8c) carburant, panne sèche, solaire et remorqueur
try {
  const { computeStats: computeStatsRef } = await import('../src/entities/Player.js');
  const { FUEL, TOWING, REPAIR } = await import('../src/config/balance.js');
  const eco = VH.economy;
  const g = VH.game;

  // On ne doit JAMAIS être empêché de partir, même sans un crédit (§14.2).
  eco.fuel = 0;
  eco.credits = 0;
  const depart = eco.departureFuel();
  const jamaisBloque = depart >= FUEL.minStart;

  // Consommation à la distance : rester immobile ne doit presque rien coûter.
  els.get('btn-play').fire('click');
  step(4);
  const f0 = g.player.fuel;
  for (let i = 0; i < 120; i++) { canvas.fire('pointerup', { pointerId: 1 }); step(1); }
  const immobile = f0 - g.player.fuel;

  canvas.fire('pointerdown', { pointerId: 1, clientX: 210, clientY: 620 });
  canvas.fire('pointermove', { pointerId: 1, clientX: 210, clientY: 500 });
  const f1 = g.player.fuel;
  step(120);
  const enMouvement = f1 - g.player.fuel;
  canvas.fire('pointerup', { pointerId: 1 });
  const consoJuste = enMouvement > immobile * 3;

  // Panne sèche : on dérive, on ne s'arrête pas net.
  g.player.fuel = 0;
  step(6);
  const derive = g.player.stranded && g.player.effMax > 0;

  // Panne sèche : le jeu propose, il ne décide pas. Le remorquage ne part
  // plus tout seul — regarder une publicité ou dépenser son assurance est un
  // choix, et l'écran de panne sèche doit être proposé une fois.
  let propose = 0;
  // Le vrai gestionnaire met le jeu en pause et affiche l'écran ; ici on
  // compte seulement les propositions. On remet la partie en marche : le
  // step(6) ci-dessus a déjà déclenché la panne une première fois.
  g.onStranded = () => { propose++; };
  g.state = 'playing';
  VH.save.data.towing = false;
  g.towEta = null;
  g._towAsked = false;
  step(30);
  const ecranPropose = propose === 1;
  const sansAssurance = g.towEta === null && g.state === 'playing';

  // Une seule proposition, même si la panne dure : on ne harcèle pas.
  step(60);
  const uneSeuleFois = propose === 1;

  // Choix « remorqueur en réserve » : refusé sans assurance.
  const refuseSansAssurance = g.callTow({ sponsored: false }) === false;

  // Choix « publicité » : le remorquage part sans consommer l'assurance.
  const appele = g.callTow({ sponsored: true }) === true;
  step(Math.ceil(TOWING.delay * 60) + 10);
  const secouru = g.towDone === true;

  console.log(`carburant: depart garanti ${jamaisBloque ? 'OK' : 'ÉCHEC'} (${Math.round(depart)}) · ` +
    `conso distance ${consoJuste ? 'OK' : 'ÉCHEC'} (${immobile.toFixed(1)} immobile / ${enMouvement.toFixed(1)} en vol) · ` +
    `dérive ${derive ? 'OK' : 'ÉCHEC'}`);
  console.log(`remorqueur: écran proposé ${ecranPropose ? 'OK' : 'ÉCHEC'} · `
    + `une seule fois ${uneSeuleFois ? 'OK' : 'ÉCHEC'} · `
    + `sans assurance ${sansAssurance && refuseSansAssurance ? 'refusé' : 'ÉCHEC'} · `
    + `sponsorisé ${appele ? 'appelé' : 'ÉCHEC'} · sauvetage ${secouru ? 'OK' : 'ÉCHEC'}`);

  if (!jamaisBloque || !consoJuste || !derive || !sansAssurance || !appele || !secouru
      || !ecranPropose || !uneSeuleFois || !refuseSansAssurance) {
    console.error('Le système de carburant ne se comporte pas comme prévu.');
    process.exit(1);
  }

  // --- tutoriel et leçons ---------------------------------------------------
  // Le jeu doit expliquer AU MOMENT où ça se produit, pas une fois pour
  // toutes au départ. Chaque leçon met le jeu en pause et ne s'affiche
  // qu'une fois à vie.
  {
    const g2 = VH.game;
    const { LESSONS } = await import('../src/config/balance.js');

    // Le guidage couvre les DEUX premières expéditions, puis se tait. Un
    // plafond mal placé le faisait rejouer à chaque sortie.
    const avantRuns = VH.save.data.stats.runs;
    const parcours = [];
    for (let n = 1; n <= 4; n++) {
      VH.save.data.stats.runs = n - 1;
      g2.startRun();
      parcours.push(g2.tutorialStep >= 0);
    }
    VH.save.data.stats.runs = avantRuns;
    const guidageOk = parcours[0] && parcours[1] && !parcours[2] && !parcours[3];

    // Déclenchement : une mine proche doit arrêter le jeu.
    VH.save.data.lessonsSeen = {};
    g2.lesson = null;
    g2.state = 'playing';
    g2.mines.length = 0;
    g2.mines.push({ kind: 'mine', x: g2.player.x + 200, y: g2.player.y,
      vx: 0, vy: 0, r: 12, armed: 0, fuse: 0 });
    g2._lessons();
    const pause = g2.lesson && g2.lesson.id === 'mine' && g2.state === 'paused';

    // Lecture : le jeu repart et la leçon est mémorisée.
    g2.dismissLesson();
    const reprise = !g2.lesson && g2.state === 'playing'
      && VH.save.data.lessonsSeen.mine === true;

    // Jamais deux fois : la MÊME leçon ne doit plus se déclencher. Une autre
    // peut légitimement apparaître (un drone en chasse, une soute pleine) —
    // ce n'est pas un doublon, c'est le système qui fonctionne.
    g2._lessons();
    const uneSeuleFois = !g2.lesson || g2.lesson.id !== 'mine';
    const autre = g2.lesson ? g2.lesson.id : null;
    if (g2.lesson) g2.dismissLesson();

    // Chaque leçon a ses textes dans les deux langues.
    const { setLang: sl, t: tr } = await import('../src/config/i18n.js');
    const sansTexte = [];
    for (const lang of ['fr', 'en']) {
      sl(lang);
      for (const l of LESSONS) {
        for (const suffixe of ['title', 'body']) {
          const cle = `lesson.${l.id}.${suffixe}`;
          if (tr(cle) === cle) sansTexte.push(`${lang}:${cle}`);
        }
      }
    }
    sl('fr');

    console.log(`tutoriel  : guidage 2 runs ${guidageOk ? 'OK' : 'ÉCHEC'}`
      + ` · leçon déclenchée ${pause ? 'OK' : 'ÉCHEC'}`
      + ` · reprise ${reprise ? 'OK' : 'ÉCHEC'}`
      + ` · jamais deux fois ${uneSeuleFois ? 'OK' : 'ÉCHEC'}`
      + (autre ? ` (suivante : ${autre})` : '')
      + ` · ${LESSONS.length} leçons, textes ${sansTexte.length ? 'MANQUANTS' : 'OK'}`);

    if (!guidageOk || !pause || !reprise || !uneSeuleFois || sansTexte.length) {
      console.error('Le tutoriel ne se comporte pas comme prévu :',
        sansTexte.join(', '));
      process.exit(1);
    }
    VH.save.data.lessonsSeen = {};
  }

  // --- améliorations dupliquées : correction et remboursement ---------------
  // Une version antérieure partageait le même objet d'améliorations entre
  // tous les vaisseaux : améliorer le Scout améliorait le Mule gratuitement.
  {
    const { SaveManager: SM } = await import('../src/core/SaveManager.js');
    const { EconomyManager: EM } = await import('../src/systems/EconomyManager.js');
    const max = { engine: 6, hull: 6, cargo: 6, beam: 6, handling: 5, scanner: 4 };
    const zero = { engine: 0, hull: 0, cargo: 0, beam: 0, handling: 0, scanner: 0 };
    const brut = JSON.stringify({
      version: 1, credits: 13000, ship: 'scout', ownedShips: ['scout', 'mule'],
      upgrades: { scout: { ...max }, mule: { ...max }, hornet: { ...zero } },
    });
    globalThis.localStorage.setItem('voidhauler.save.v1', brut);
    const s2 = new SM();
    const e2 = new EM(s2);
    const som = (o) => Object.values(o || {}).reduce((a, b) => a + b, 0);
    const r = e2.claimUpgradeRefund();
    const rejoue = e2.claimUpgradeRefund();

    // Des niveaux DIFFÉRENTS ne doivent pas être touchés : c'est un joueur
    // qui a réellement investi dans deux vaisseaux.
    globalThis.localStorage.setItem('voidhauler.save.v1', JSON.stringify({
      version: 1, credits: 500, ship: 'scout', ownedShips: ['scout', 'mule'],
      upgrades: { scout: { ...max }, mule: { ...max, engine: 2 }, hornet: { ...zero } },
    }));
    const s3 = new SM();
    const legitime = som(s3.data.upgrades.mule) > 0;

    console.log(`doublons  : détecté ${r ? 'OK' : 'ÉCHEC'}`
      + ` · rendu ${r ? r.credits : 0} cr`
      + ` · mule remis à ${som(s2.data.upgrades.mule)}`
      + ` · rejeu ${rejoue ? 'ÉCHEC' : 'refusé'}`
      + ` · investissement réel ${legitime ? 'préservé' : 'ÉCHEC'}`);

    if (!r || r.credits !== 40750 || som(s2.data.upgrades.mule) !== 0
        || rejoue || !legitime) {
      console.error('La correction des améliorations dupliquées est fautive.');
      process.exit(1);
    }
    // On restaure la sauvegarde du test pour la suite.
    globalThis.localStorage.setItem('voidhauler.save.v1', brut);
  }

  // --- Supporter Pack (§26.3) ----------------------------------------------
  // Il retire la bannière et améliore la recharge solaire, sans jamais
  // toucher aux statistiques de jeu. Les publicités volontaires restent.
  {
    const { SUPPORTER } = await import('../src/config/balance.js');
    const avant = eco.hasSupporter;

    // Sans le pack : plafond à 75 %, vitesse normale.
    VH.save.data.supporter = false;
    eco.fuel = 0;
    VH.save.data.lastSeen = Date.now() - 6 * 3600000;
    const sans = eco.applySolar();
    const plafondSans = Math.round(FUEL.capacity * FUEL.solarCap);
    const okSans = Math.abs(eco.fuel - plafondSans) < 2;

    // Avec le pack : plafond à 100 %.
    VH.save.data.supporter = true;
    eco.fuel = 0;
    VH.save.data.lastSeen = Date.now() - 6 * 3600000;
    const avecSup = eco.applySolar();
    const okAvec = Math.abs(eco.fuel - FUEL.capacity) < 2;

    // Et plus vite : en 3 h il atteint ce que 6 h donnent sans le pack.
    eco.fuel = 0;
    VH.save.data.lastSeen = Date.now() - 3 * 3600000;
    eco.applySolar();
    const plusRapide = eco.fuel > plafondSans;

    // Les statistiques de jeu ne changent pas : pas de pay-to-win.
    const st = computeStatsRef(VH.save.data.ship, eco.shipUpgrades(), VH.save.data.modules);
    VH.save.data.supporter = false;
    const st2 = computeStatsRef(VH.save.data.ship, eco.shipUpgrades(), VH.save.data.modules);
    const pasDePayToWin = st.maxSpeed === st2.maxSpeed && st.cargo === st2.cargo
      && st.hullMax === st2.hullMax;

    console.log(`supporter : solaire 75 % ${okSans ? 'OK' : 'ÉCHEC'}`
      + ` · 100 % avec pack ${okAvec ? 'OK' : 'ÉCHEC'}`
      + ` · recharge ${plusRapide ? 'plus rapide' : 'ÉCHEC'}`
      + ` · aucun avantage de jeu ${pasDePayToWin ? 'OK' : 'ÉCHEC'}`);

    if (!okSans || !okAvec || !plusRapide || !pasDePayToWin) {
      console.error('Le Supporter Pack ne se comporte pas comme prévu.');
      process.exit(1);
    }
    VH.save.data.supporter = avant;
  }

  // --- carburant par vaisseau -----------------------------------------------
  // Le réservoir appartient au vaisseau. Une valeur unique faisait qu'un
  // plein payé pour le Hornet remplissait aussi le Scout resté au hangar.
  {
    const shipAvant = VH.save.data.ship;
    eco.setFuelOf(150, 'scout');
    eco.setFuelOf(150, 'hornet');
    VH.save.data.ship = 'hornet';
    const creditsAvant = eco.credits;
    eco.credits = 99999;
    eco.buyFuel();
    const isole = Math.round(eco.fuelOf('hornet')) === FUEL.capacity
      && Math.round(eco.fuelOf('scout')) === 150;
    console.log(`carburant : par vaisseau ${isole ? 'OK' : 'ÉCHEC'}`
      + ` (hornet ${Math.round(eco.fuelOf('hornet'))}`
      + ` · scout ${Math.round(eco.fuelOf('scout'))})`);
    eco.credits = creditsAvant;
    VH.save.data.ship = shipAvant;
    if (!isole) {
      console.error('Le carburant est encore partagé entre les vaisseaux.');
      process.exit(1);
    }
  }

  // --- structure : les avaries suivent le joueur ---------------------------
  {
    const ship = VH.save.data.ship;
    eco.setHullRatio(0.4, ship);
    // Reprise des dégâts au départ suivant.
    const departAbime = eco.departureHullRatio(ship);
    const suit = Math.abs(departAbime - 0.4) < 0.001;

    // Sans le sou, on repart quand même : le minimum est garanti.
    eco.setHullRatio(0.02, ship);
    eco.credits = 0;
    const mini = eco.departureHullRatio(ship) >= REPAIR.minStart;

    // La réparation coûte, et coûte plus après un naufrage.
    eco.setHullRatio(0.5, ship);
    VH.save.data.wrecked = false;
    const prixUsure = eco.repairCost(1, ship);
    VH.save.data.wrecked = true;
    const prixEpave = eco.repairCost(1, ship);
    const majore = prixEpave > prixUsure;

    // Payer remet à neuf, débite, et lève la majoration.
    eco.credits = prixEpave + 500;
    const avant = eco.credits;
    const paye = eco.repair(undefined, ship);
    const neuf = eco.hullRatio(ship) === 1 && eco.credits === avant - prixEpave
      && VH.save.data.wrecked === false;

    // Trop pauvre : refusé, rien n'est débité.
    eco.setHullRatio(0.3, ship);
    eco.credits = 1;
    const refuse = eco.repair(undefined, ship) === false && eco.credits === 1;

    // Une réparation partielle reste possible, elle, pour ne pas coincer.
    eco.credits = eco.repairCost(1, ship) / 3;
    const partiel = eco.affordableHullRatio(ship);
    const utile = partiel > 0.3 && partiel < 1;

    console.log(`structure : avaries reportées ${suit ? 'OK' : 'ÉCHEC'} · `
      + `minimum garanti ${mini ? 'OK' : 'ÉCHEC'} · `
      + `épave majorée ${majore ? 'OK' : 'ÉCHEC'} (${prixUsure} -> ${prixEpave}) · `
      + `remise à neuf ${paye && neuf ? 'OK' : 'ÉCHEC'} · `
      + `trop pauvre ${refuse ? 'refusé' : 'ÉCHEC'} · `
      + `partielle ${utile ? Math.round(partiel * 100) + ' %' : 'ÉCHEC'}`);

    if (!suit || !mini || !majore || !paye || !neuf || !refuse || !utile) {
      console.error('Les réparations ne se comportent pas comme prévu.');
      process.exit(1);
    }
    // On laisse le vaisseau intact pour la suite des tests.
    eco.setHullRatio(1, ship);
    VH.save.data.wrecked = false;
  }

  // Solaire : plafonné en niveau ET en durée.
  eco.fuel = 0;
  VH.save.data.lastSeen = Date.now() - 6 * 3600000;
  const s6 = eco.applySolar();
  eco.fuel = 0;
  VH.save.data.lastSeen = Date.now() - 72 * 3600000;
  const s72 = eco.applySolar();
  const plafonne = Math.abs(s6.gained - s72.gained) < 5
    && eco.fuel <= FUEL.capacity * FUEL.solarCap + 1;
  const pubDispo = eco.adTopUpAvailable();
  const pubGain = eco.claimAdTopUp();

  console.log(`solaire: 6 h -> ${s6.gained} · 72 h -> ${s72.gained} · ` +
    `plafond ${plafonne ? 'OK' : 'ÉCHEC'} · pub ${pubDispo ? '+' + pubGain : 'INDISPONIBLE'}`);
  if (!plafonne || !pubDispo || pubGain <= 0) {
    console.error('La recharge solaire ne respecte pas ses plafonds.');
    process.exit(1);
  }

  VH.screens.show('menu');
} catch (e) {
  console.error('ÉCHEC pendant le test du carburant :\n', e && e.stack ? e.stack : e);
  process.exit(1);
}

// 9) interrupteur du mode démo
try {
  const g = VH.game;
  const before = { runs: VH.save.data.stats.runs, credits: VH.economy.credits };
  const stored = globalThis.localStorage.getItem('voidhauler.save.v1');

  VH.screens.on.toggleDemo(true);
  const started = VH.screens.on.isDemo() && g.state === 'playing';
  const pilotOn = g.input.update !== Object.getPrototypeOf(g.input).update;

  // Le pilote doit vraiment piloter.
  const x0 = g.player.x, y0 = g.player.y;
  step(150);
  const moved = Math.hypot(g.player.x - x0, g.player.y - y0);

  // Et rien ne doit être écrit sur le disque pendant ce temps.
  const untouched = globalThis.localStorage.getItem('voidhauler.save.v1') === stored;

  VH.screens.on.toggleDemo(false);
  const stopped = !VH.screens.on.isDemo()
    && g.input.update === Object.getPrototypeOf(g.input).update;

  console.log(`démo: activation ${started ? 'OK' : 'ÉCHEC'} · pilote ${pilotOn ? 'branché' : 'ABSENT'} · ` +
    `déplacement ${Math.round(moved)} u · sauvegarde ${untouched ? 'intacte' : 'POLLUÉE'} · ` +
    `arrêt ${stopped ? 'OK' : 'ÉCHEC'}`);
  if (!started || !pilotOn || moved < 200 || !untouched || !stopped) {
    console.error('Le mode démo ne se comporte pas comme prévu.');
    process.exit(1);
  }
  if (VH.economy.credits !== before.credits) {
    console.error('La démo a modifié les crédits du joueur.');
    process.exit(1);
  }
  // Double activation puis arrêt : c'est ce cas qui laissait le pilote
  // branché à vie sur l'appareil, avec la sauvegarde bloquée en lecture
  // seule — le joueur perdait sa progression sans le moindre signe.
  VH.screens.on.toggleDemo(true);
  VH.screens.on.toggleDemo(true);      // deuxième fois : doit être sans effet
  VH.screens.on.toggleDemo(false);
  const clean = g.input.update === Object.getPrototypeOf(g.input).update
    && !VH.save.readOnly
    && !VH.screens.on.isDemo();
  step(60);
  const stillMenu = g.state !== 'playing';   // aucune relance fantôme
  console.log(`  double activation : ${clean ? 'défaite proprement' : 'PILOTE RESTÉ BRANCHÉ'} · ` +
    `relance fantôme ${stillMenu ? 'aucune' : 'DÉTECTÉE'}`);
  if (!clean || !stillMenu) {
    console.error('Le mode démo laisse le jeu dans un état corrompu.');
    process.exit(1);
  }

  VH.screens.show('menu');
} catch (e) {
  console.error('ÉCHEC pendant le test du mode démo :\n', e && e.stack ? e.stack : e);
  process.exit(1);
}

// 10) langues : parité des clés, et rendu réel des deux
const i18n = await import('../src/config/i18n.js');
let langProblems = 0;

// Les clés utilisées par index.html doivent exister.
for (const el of [...I18N_TEXT, ...I18N_HTML]) {
  const key = el.getAttribute('data-i18n') || el.getAttribute('data-i18n-html');
  for (const lang of i18n.LANGS) {
    i18n.setLang(lang);
    if (i18n.t(key) === key) {
      console.error(`  clé i18n manquante [${lang}] : ${key}`);
      langProblems++;
    }
  }
}

// Parité FR / EN : une clé traduite d'un côté doit l'être de l'autre.
i18n.setLang('fr');
const probe = ['menu.play', 'result.win', 'hud.mineInBeam', 'legend.host',
  'garage.upgrades', 'rec.best', 'set.lang', 'tut.move', 'res.artifact',
  'debris.lostcargo', 'up.engine.desc', 'mod.overdrive.con', 'ship.mule.tag'];
for (const key of probe) {
  i18n.setLang('fr'); const fr = i18n.t(key);
  i18n.setLang('en'); const en = i18n.t(key);
  if (fr === key || en === key) { console.error(`  clé absente : ${key}`); langProblems++; }
  else if (fr === en && !/^[A-Z]+$/.test(fr)) {
    console.error(`  non traduit en EN : ${key} = "${fr}"`);
    langProblems++;
  }
}

// Rendu complet dans les deux langues : on force le re-rendu du garage,
// sinon on relit simplement le HTML de la langue précédente.
const rendered = {};
for (const lang of i18n.LANGS) {
  i18n.setLang(lang);
  VH.screens.retranslate();
  VH.screens.renderGarage();
  const g = els.get('garage-body').innerHTML;
  rendered[lang] = g;
  console.log(`langue ${lang.toUpperCase()}  : "${i18n.t('menu.play')}" · garage ${g.length} car.`);
  if (g.length < 500) { console.error('  garage vide après changement de langue'); langProblems++; }
}
if (rendered.fr === rendered.en) {
  console.error('  le garage rend un texte identique en FR et EN — traduction non appliquée');
  langProblems++;
}
i18n.setLang('fr');

// --- verdict ----------------------------------------------------------------
console.log('');
if (missing.size) {
  console.error('id demandés par le code mais absents de index.html :', [...missing].join(', '));
}
const unused = [...htmlIds].filter((id) => !requested.has(id));
if (unused.length) console.log('id présents dans le HTML et non utilisés :', unused.join(', '));

// --- intro BD : les illustrations existent-elles vraiment ? -----------------
// Une case sans image retombe silencieusement sur son cadre de composition :
// un fichier renommé passerait donc inaperçu jusqu'à ce qu'un joueur le voie.
{
  const { PANELS, panelImages } = await import('../src/ui/introPanels.js');
  const { existsSync } = await import('node:fs');
  const manquantes = PANELS.filter((p) =>
    !panelImages(p).some((url) => existsSync(join(ROOT, url.replace('./', '')))));
  console.log(`intro     : ${PANELS.length - manquantes.length}/${PANELS.length} illustrations`
    + (manquantes.length ? ` · manquantes : ${manquantes.map((p) => p.image).join(', ')}` : ''));

  // Décor du garage : présent, et surtout déclaré sans casser la mise en page.
  // `position: relative` sur #screen-garage lui faisait perdre l'ancrage
  // absolu de `.screen` — l'écran prenait la hauteur de son contenu et le
  // garage ne défilait plus. Rien à l'écran ne le signalait.
  {
    const css = readFileSync(join(ROOT, 'styles.css'), 'utf8');
    const bloc = css.slice(css.indexOf('--- décor du garage'),
      css.indexOf('@keyframes fade'));
    const fond = existsSync(join(ROOT, 'assets/bg/garage.webp'));
    const ancrage = !/#screen-garage\s*\{[^}]*position:\s*relative/.test(css);
    console.log(`décor     : garage ${fond ? 'OK' : 'ABSENT'}`
      + ` · ancrage ${ancrage ? 'OK' : 'CASSÉ'}`);
    if (!fond || !ancrage || !bloc.includes('garage.webp')) {
      console.error('Le décor du garage est absent ou casse la mise en page.');
      process.exit(1);
    }
  }

  // Portraits de vaisseaux : une carte sans image ne montre rien du tout, et
  // rien dans le rendu ne le signale.
  const { SHIPS: NAVIRES } = await import('../src/config/balance.js');
  const sansPortrait = Object.keys(NAVIRES).filter((id) =>
    !existsSync(join(ROOT, `assets/ships/${id}.webp`)));
  console.log(`vaisseaux : ${Object.keys(NAVIRES).length - sansPortrait.length}`
    + `/${Object.keys(NAVIRES).length} portraits`
    + (sansPortrait.length ? ` · manquants : ${sansPortrait.join(', ')}` : ''));
  if (sansPortrait.length) {
    console.error('Vaisseaux sans portrait :', sansPortrait.join(', '));
    process.exit(1);
  }

  // Textes : chaque case doit avoir son texte principal dans les deux langues.
  const { setLang, t: tr } = await import('../src/config/i18n.js');
  const sansTexte = [];
  for (const lang of ['fr', 'en']) {
    setLang(lang);
    for (const p of PANELS) {
      const cle = `intro.${p.id}.a`;
      if (tr(cle) === cle) sansTexte.push(`${lang}:${p.id}`);
    }
  }
  setLang('fr');
  if (sansTexte.length) {
    console.error('Cases d’intro sans texte :', sansTexte.join(', '));
    process.exit(1);
  }
}

if (failure) {
  console.error('\nÉCHEC :', failure.stack || failure);
  process.exit(1);
}
if (missing.size || langProblems) process.exit(1);
console.log('OK — la couche navigateur démarre, rend, navigue et se traduit sans erreur.');
