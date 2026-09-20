/**
 * Les bulles de bonus sont-elles atteignables au pouce, sans rien recouvrir ?
 *
 *   node tools/bulles-shot.mjs
 *
 * Mesure les positions réelles dans un vrai navigateur, en portrait, avec les
 * trois consommables en stock. Deux choses qu'un test de structure ne dit
 * pas : la distance pouce-bulle, et les chevauchements entre boutons du HUD.
 *
 * Nécessite le serveur de dev : npm run dev
 */
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const CDP = 9393;
const W = 420, H = 900;

const ch = spawn(CHROME, ['--headless=new', '--disable-gpu-sandbox', '--use-gl=swiftshader',
  `--remote-debugging-port=${CDP}`,
  '--user-data-dir=D:/DEV/Void Hauler Game/.chrome-bulles',
  'http://localhost:5173/index.html'], { stdio: 'ignore' });
const fin = (c) => { try { ch.kill(); } catch { /* déjà mort */ } process.exit(c); };

let cible = null;
for (let i = 0; i < 40 && !cible; i++) {
  await new Promise((r) => setTimeout(r, 500));
  try {
    const l = await fetch(`http://127.0.0.1:${CDP}/json/list`).then((r) => r.json());
    cible = l.find((x) => x.type === 'page' && x.url.includes('index'));
  } catch { /* pas prêt */ }
}
if (!cible) { console.error('Chrome ne répond pas — serveur de dev lancé ?'); fin(1); }

const ws = new WebSocket(cible.webSocketDebuggerUrl);
let id = 0; const att = new Map();
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id && att.has(m.id)) { att.get(m.id)(m); att.delete(m.id); }
});
const cmd = (m, p) => new Promise((res) => { const n = ++id; att.set(n, res); ws.send(JSON.stringify({ id: n, method: m, params: p })); });
const ev = async (x) => (await cmd('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true })).result?.result?.value;
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

await new Promise((r) => ws.addEventListener('open', r));
await cmd('Runtime.enable'); await cmd('Page.enable');
await cmd('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 2, mobile: true });
await pause(2500);

let echecs = 0;
const verifier = (nom, ok, detail) => {
  if (ok) { console.log(`  ok   ${nom} — ${detail}`); return; }
  console.error(`  ÉCHEC ${nom} — ${detail}`);
  echecs++;
};

// Doter le joueur des trois consommables : sans stock, aucune bulle n'existe.
await ev(`(() => {
  const s = window.VH.game.save.data;
  s.consumables = { nitro: 3, decoy: 3, repulse: 3 };
  return true;
})()`);
await ev("document.getElementById('btn-play')?.click()");
await pause(1800);
await ev("document.querySelector('#screen-lesson button, .lesson-ok')?.click()");
await pause(500);
await ev('window.VH.screens.refreshConsumables(true)');
await pause(400);

const etat = await ev('window.VH.game.state');
if (etat !== 'playing') { console.error(`Pas en jeu (state=${etat}).`); fin(1); }

// --- géométrie ---------------------------------------------------------------
const g = await ev(`(() => {
  const bulles = [...document.querySelectorAll('#consumables .item-btn')].map((b) => {
    const r = b.getBoundingClientRect();
    return { id: b.dataset.use, x: r.left + r.width / 2, y: r.top + r.height / 2,
             w: r.width, h: r.height, l: r.left, t: r.top, r: r.right, b: r.bottom };
  });
  const autres = ['beam-module', 'btn-fire', 'btn-pause']
    .map((id) => { const e = document.getElementById(id); if (!e || e.classList.contains('hidden')) return null;
      const r = e.getBoundingClientRect();
      return { id, l: r.left, t: r.top, r: r.right, b: r.bottom }; })
    .filter(Boolean);
  return { bulles, autres, W: innerWidth, H: innerHeight,
           gaucher: document.getElementById('frame').classList.contains('left-hand') };
})()`);

console.log(`écran ${g.W}×${g.H} · ${g.bulles.length} bulle(s)\n`);
let pouce = null;
console.log('atteignabilité');
{
  verifier('les trois bonus sont affichés', g.bulles.length === 3,
    g.bulles.map((b) => b.id).join(', ') || 'aucune');

  // Repos du pouce, du côté où le joueur pilote réellement. Le stick est fixe
  // à GAUCHE par défaut (Screens.applyStickMode) — coder « à droite » en dur
  // mesurerait la distance depuis un pouce qui n'existe pas.
  pouce = g.gaucher
    ? { x: 70, y: g.H - 90 }
    : { x: g.W - 70, y: g.H - 90 };
  console.log(`  (pouce ${g.gaucher ? 'gauche' : 'droit'}, repos en ${pouce.x},${pouce.y})`);
  // Le geste ne part PAS du bas de l'écran : quand le joueur veut un bonus, il
  // est en train de piloter, donc son pouce est déjà sur le stick. C'est de
  // cette position que la distance compte — mesurer depuis un pouce au repos
  // surestimait le trajet d'une centaine de pixels et condamnait des bulles
  // parfaitement atteignables.
  const depart = await ev(`(() => {
    const a = window.VH.game.input.anchor;
    return a ? { x: a.x, y: a.y } : null;
  })()`) || pouce;
  console.log(`  (geste mesuré depuis le stick en ${depart.x.toFixed(0)},${depart.y.toFixed(0)})`);
  for (const b of g.bulles) {
    const d = Math.hypot(b.x - depart.x, b.y - depart.y);
    // ~230 px : l'amplitude confortable d'un pouce depuis le stick, sur un
    // téléphone tenu à une main. Au-delà, il faut déplacer la paume.
    verifier(`bulle ${b.id} à portée du pouce`, d <= 230, `${d.toFixed(0)} px du stick`);
  }

  for (const b of g.bulles) {
    verifier(`bulle ${b.id} entièrement à l'écran`,
      b.l >= 0 && b.r <= g.W && b.t >= 0 && b.b <= g.H,
      `${b.l.toFixed(0)},${b.t.toFixed(0)} → ${b.r.toFixed(0)},${b.b.toFixed(0)}`);
    verifier(`bulle ${b.id} assez grosse`, b.w >= 44 && b.h >= 44,
      `${b.w.toFixed(0)}×${b.h.toFixed(0)} px`);
  }
}

// --- les bulles suivent-elles le CERCLE du stick ? --------------------------
// La disposition demandée (croquis du joueur) : un arc concentrique autour du
// joystick, les bulles à distance constante de son centre. Le pouce pivote
// autour de son articulation — c'est son geste naturel.
//
// Une colonne droite avait été essayée entre-temps : elle longeait le stick
// sans suivre sa courbure, ce n'était pas la bonne lecture du croquis.
console.log('\nl\'arc suit le cercle du stick');
{
  const st = await ev(`(() => {
    const a = window.VH.game.input.anchor;
    return a ? { x: a.x, y: a.y } : null;
  })()`);
  if (!st) {
    console.log('  (stick flottant : pas de cercle à suivre)');
  } else {
    const rayons = g.bulles.map((b) => Math.hypot(b.x - st.x, b.y - st.y));
    const ecart = Math.max(...rayons) - Math.min(...rayons);
    // Sur un cercle, toutes les bulles sont à la même distance du centre.
    verifier('toutes à la même distance du centre', ecart <= 2,
      `rayons ${rayons.map((r) => r.toFixed(0)).join(', ')} px (écart ${ecart.toFixed(1)})`);

    // Angles réguliers : c'est ce qui distingue un arc d'un placement
    // approximatif, et ce qui rend la série lisible au pouce.
    const angles = g.bulles.map((b) => Math.atan2(-(b.y - st.y), Math.abs(b.x - st.x)) * 180 / Math.PI);
    const pas = angles.slice(1).map((a, i) => Math.abs(a - angles[i]));
    verifier('les angles progressent régulièrement',
      pas.every((p) => Math.abs(p - pas[0]) < 3),
      `angles ${angles.map((a) => a.toFixed(0) + '°').join(', ')}`);

    // L'arc peut descendre SOUS le centre du stick — il a été tourné de 45°
    // en sens horaire pour dégager la station, qui se dessine en bas de
    // l'écran et se retrouvait recouverte.
    //
    // Ce qui compte n'est pas la hauteur mais la DISTANCE : une bulle hors du
    // cercle du stick n'est jamais sous le pouce qui pilote, où qu'elle soit
    // sur l'arc. C'est vérifié plus bas, avec la zone du stick.
    //
    // En revanche elles doivent rester dans le cadre : l'arc descendu, la
    // première bulle frôle le bas de l'écran.
    for (const b of g.bulles) {
      verifier(`bulle ${b.id} ne sort pas par le bas`, b.b <= g.H,
        `bas à ${b.b.toFixed(0)} sur ${g.H}`);
    }

    // Et l'arc s'ouvre vers l'intérieur de l'écran, jamais contre le châssis.
    const versInterieur = g.bulles.every((b) => (st.x < g.W / 2 ? b.x > st.x : b.x < st.x));
    verifier('l\'arc s\'ouvre vers l\'intérieur', versInterieur,
      `stick en ${st.x.toFixed(0)} sur ${g.W}`);
  }
}

// --- la zone du stick doit rester libre -------------------------------------
// Le piège que les seules distances ne montraient pas : des bulles bien
// placées « près du pouce » peuvent tomber DANS l'aire du stick. On déclenche
// alors un bonus en posant simplement le doigt pour manœuvrer.
console.log('\nla zone du stick reste libre');
{
  const st = await ev(`(() => {
    const a = window.VH.game.input.anchor;
    const st = window.VH.game.input.stick;
    return a ? { x: a.x, y: a.y, max: st ? st.max : 83 } : null;
  })()`);
  if (!st) {
    console.log('  (stick flottant : aucune zone réservée)');
  } else {
    for (const b of g.bulles) {
      const d = Math.hypot(b.x - st.x, b.y - st.y);
      // Rayon du stick + demi-bulle : en deçà, elles se touchent.
      const mini = st.max + b.w / 2;
      verifier(`bulle ${b.id} hors de la zone du stick`, d >= mini,
        `${d.toFixed(0)} px du centre (minimum ${mini.toFixed(0)})`);
    }
    const beam = g.autres.find((o) => o.id === 'btn-beam');
    if (beam) {
      const cx = (beam.l + beam.r) / 2, cy = (beam.t + beam.b) / 2;
      const d = Math.hypot(cx - st.x, cy - st.y);
      verifier('le coupe-rayon aussi', d >= st.max + 41,
        `${d.toFixed(0)} px du centre du stick`);
      // Le coupe-rayon ne tient PAS du côté du pouce : l'écran ne permet pas
      // d'empiler trois bulles et ce bouton au-dessus du stick sans envoyer
      // les bulles hautes hors de portée (mesuré : 280 px).
      // Il vit donc en bas, à l'opposé du stick. Ce qui compte alors est qu'il
      // reste à HAUTEUR de pouce : on y va en glissant, sans monter la main.
      verifier('le coupe-rayon est à hauteur de pouce',
        cy >= g.H - 220, `y = ${cy.toFixed(0)} sur ${g.H}`);
      verifier('et ne déborde pas de l\'écran',
        beam.l >= 0 && beam.r <= g.W && beam.b <= g.H,
        `${beam.l.toFixed(0)},${beam.t.toFixed(0)} → ${beam.r.toFixed(0)},${beam.b.toFixed(0)}`);
    }
  }
}

console.log('\npas de chevauchement');
{
  const croise = (a, b) => !(a.r <= b.l || b.r <= a.l || a.b <= b.t || b.b <= a.t);
  for (let i = 0; i < g.bulles.length; i++) {
    for (let j = i + 1; j < g.bulles.length; j++) {
      verifier(`${g.bulles[i].id} et ${g.bulles[j].id} séparées`,
        !croise(g.bulles[i], g.bulles[j]), 'aucun recouvrement');
    }
  }
  for (const b of g.bulles) {
    for (const o of g.autres) {
      verifier(`${b.id} ne recouvre pas ${o.id}`, !croise(b, o),
        `${o.id} en ${o.l.toFixed(0)},${o.t.toFixed(0)}`);
    }
  }
}

// --- appuyer marche-t-il vraiment ? -----------------------------------------
console.log('\nle geste');
{
  const avant = await ev("window.VH.game.save.data.consumables.nitro");
  await ev(`(() => {
    const b = document.querySelector('#consumables .item-btn[data-use="nitro"]');
    const r = b.getBoundingClientRect();
    b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true,
      pointerId: 7, pointerType: 'touch', clientX: r.left + r.width/2, clientY: r.top + r.height/2 }));
    return true;
  })()`);
  await pause(200);
  const apres = await ev("window.VH.game.save.data.consumables.nitro");
  verifier('appuyer sur une bulle consomme le bonus', apres === avant - 1,
    `${avant} → ${apres}`);
}

// --- la rémanence de poussée -------------------------------------------------
console.log('\nrémanence : lâcher le stick ne coupe pas les moteurs');
{
  const mesure = await ev(`(async () => {
    const inp = window.VH.game.input;
    const c = document.querySelector('canvas');
    const env = (t, x, y, id) => c.dispatchEvent(new PointerEvent(t, {
      bubbles: true, cancelable: true, pointerId: id, pointerType: 'touch', clientX: x, clientY: y }));
    // Pousser le stick vers le haut, franchement.
    env('pointerdown', 300, 700, 11);
    env('pointermove', 300, 610, 11);
    inp.update(0.016);
    const pousse = inp.power;
    // Le doigt part vers la bulle.
    env('pointerup', 300, 610, 11);
    inp.update(0.016);
    const juste = inp.power;
    // Un quart de seconde plus tard — le temps du geste.
    for (let i = 0; i < 15; i++) inp.update(0.016);
    const pendant = inp.power;
    // Bien après la rémanence.
    for (let i = 0; i < 60; i++) inp.update(0.016);
    const apres = inp.power;
    return { pousse, juste, pendant, apres };
  })()`);
  verifier('le stick pousse', mesure.pousse > 0.3, `power = ${mesure.pousse.toFixed(2)}`);
  verifier('lâcher ne coupe pas net', mesure.juste > 0.3,
    `power = ${mesure.juste.toFixed(2)} juste après le relâchement`);
  verifier('la poussée tient le temps du geste', mesure.pendant > 0.3,
    `power = ${mesure.pendant.toFixed(2)} après 0,24 s`);
  verifier('mais finit par s\'éteindre', mesure.apres < 0.05,
    `power = ${mesure.apres.toFixed(2)} après 1,2 s`);
}

// --- capture -----------------------------------------------------------------
const png = await cmd('Page.captureScreenshot', { format: 'png' });
if (png.result?.data) {
  const chemin = process.argv[2] || 'bulles.png';
  writeFileSync(chemin, Buffer.from(png.result.data, 'base64'));
  console.log(`\ncapture : ${chemin}`);
}

console.log();
try { ch.kill(); } catch { /* déjà mort */ }
if (echecs) { console.error(`${echecs} vérification(s) en échec.`); process.exit(1); }
console.log('OK — les bulles sont sous le pouce, et lâcher le stick ne coûte plus sa vitesse.');
process.exit(0);
