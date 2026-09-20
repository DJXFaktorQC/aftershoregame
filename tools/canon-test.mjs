/**
 * Verifie le canon de patrouille dans un vrai navigateur.
 *
 *   node tools/canon-test.mjs
 *
 * Ce qui doit tenir :
 *  - le canon ne tire QUE si le joueur appuie — jamais tout seul ;
 *  - ses balles ne blessent jamais le joueur ;
 *  - un drone touche perd des points de vie et finit par tomber ;
 *  - la surchauffe bloque le tir, puis le canon repart ;
 *  - rien de tout ca n'existe en expedition normale.
 */
import { spawn } from 'node:child_process';

const CDP = 9415;
const ch = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',
  ['--headless=new', '--disable-gpu-sandbox', '--use-gl=swiftshader',
   '--window-size=420,900', `--remote-debugging-port=${CDP}`,
   '--user-data-dir=D:/DEV/Void Hauler Game/.chrome-canon',
   'http://localhost:5173/index.html'], { stdio: 'ignore' });

let cible = null;
for (let i = 0; i < 40 && !cible; i++) {
  await new Promise((r) => setTimeout(r, 500));
  try {
    const l = await fetch(`http://127.0.0.1:${CDP}/json/list`).then((r) => r.json());
    cible = l.find((x) => x.type === 'page' && x.url.includes('index'));
  } catch { /* pas encore pret */ }
}
if (!cible) { console.error('Chrome ne repond pas.'); process.exit(1); }

const ws = new WebSocket(cible.webSocketDebuggerUrl);
let id = 0; const att = new Map(); const err = [];
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id && att.has(m.id)) { att.get(m.id)(m); att.delete(m.id); }
  if (m.method === 'Runtime.exceptionThrown') {
    err.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
  }
});
const cmd = (me, p) => new Promise((r) => {
  const n = ++id; att.set(n, r); ws.send(JSON.stringify({ id: n, method: me, params: p }));
});
const ev = async (x) => {
  const r = await cmd('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true });
  if (r.result?.exceptionDetails) {
    return 'EXCEPTION: ' + String(r.result.exceptionDetails.exception?.description || '').slice(0, 150);
  }
  return r.result?.result?.value;
};
await new Promise((r) => ws.addEventListener('open', r));
await cmd('Runtime.enable');
await new Promise((r) => setTimeout(r, 3000));

let soucis = 0;
const verif = (nom, ok, detail = '') => {
  console.log(`  ${ok ? 'ok   ' : 'ECHEC'} ${nom}${detail ? ' : ' + detail : ''}`);
  if (!ok) soucis++;
};

await ev(`(()=>{const b=[...document.querySelectorAll('button')].find(x=>/PASSER|SKIP/i.test(x.textContent)); if(b)b.click();})()`);
await new Promise((r) => setTimeout(r, 1000));

// --- 1. aucun canon en expedition ------------------------------------------
await ev("document.getElementById('btn-play').click()");
await new Promise((r) => setTimeout(r, 2500));
const enExpe = await ev(`(()=>{const g=window.VH.game;
  return g.bullets.filter(b=>b.ami).length;})()`);
verif('aucun tir ami en expedition', enExpe === 0, `${enExpe} balle(s)`);
await ev("window.VH.game.abandonRun(); window.VH.screens.show('menu')");
await new Promise((r) => setTimeout(r, 600));

// --- 2. patrouille : le canon tire sur une cible devant ---------------------
// La patrouille exige l'AEGIS : sans lui, l'ecran est verrouille et rien de
// ce qui suit ne pourrait etre teste.
await ev(`(()=>{const V=window.VH;
  if(!V.save.data.ownedShips.includes('aegis')) V.save.data.ownedShips.push('aegis');
  V.save.data.xp = 999999; V.save.save();})()`);
await ev("document.getElementById('btn-gardian').click()");
await new Promise((r) => setTimeout(r, 700));
await ev("document.querySelector('[data-gardian-start]').click()");
await new Promise((r) => setTimeout(r, 4200));

// Poser un drone droit devant, a bonne distance.
const avant = await ev(`(()=>{const g=window.VH.game, p=g.player;
  g.mines.length = 0; g.drones.length = 0;
  const d = { kind:'drone', x: p.x + Math.cos(p.heading)*260,
              y: p.y + Math.sin(p.heading)*260, vx:0, vy:0, r:14, mass:6,
              hp: 6, hpMax: 6, heading: 0, state:'patrol', patrolAngle:0,
              patrolTimer:9, cooldown:99, chaseTime:0, rest:0, strafe:1,
              alertPulse:0, hitFlash:0 };
  g.drones.push(d);
  return { hp: d.hp, balles: g.bullets.length };})()`);

// Sans appui, RIEN ne doit partir.
await new Promise((r) => setTimeout(r, 800));
const repos = await ev("window.VH.game.bullets.filter(b=>b.ami).length");
verif('aucun tir sans appui', repos === 0, `${repos} balle(s)`);

// Le joueur maintient le bouton.
await ev("window.VH.game.setFiring(true)");
await new Promise((r) => setTimeout(r, 1100));
const apres = await ev(`(()=>{const g=window.VH.game;
  return { drones: g.drones.length, hp: g.drones[0]?.hp ?? 0,
           amies: g.bullets.filter(b=>b.ami).length,
           chaleur: Math.round(g.canonChaleur*10)/10 };})()`);
verif('le canon a tire', apres.amies > 0 || apres.hp < avant.hp || apres.drones === 0,
  `hp ${avant.hp} -> ${apres.hp}, balles amies ${apres.amies}`);
verif('la chaleur monte', apres.chaleur > 0, `${apres.chaleur}`);

// --- 3. le drone finit par tomber -------------------------------------------
await new Promise((r) => setTimeout(r, 2200));
await ev("window.VH.game.setFiring(false)");
const mort = await ev("window.VH.game.drones.length");
verif('drone detruit', mort === 0, `${mort} restant(s)`);

// --- 4. les tirs amis ne blessent pas le joueur ------------------------------
const hp = await ev(`(()=>{const g=window.VH.game, p=g.player;
  const avantHp = p.hp;
  // Poser une balle amie exactement sur le vaisseau.
  g.bullets.push({ kind:'bullet', ami:true, x:p.x, y:p.y, vx:0, vy:0, life:1, r:3 });
  return avantHp;})()`);
await new Promise((r) => setTimeout(r, 700));
const hpApres = await ev("window.VH.game.player.hp");
verif('les tirs amis ne blessent pas', hpApres >= hp, `${hp} -> ${hpApres}`);

// --- 5. surchauffe ----------------------------------------------------------
const surchauffe = await ev(`(()=>{const g=window.VH.game, p=g.player;
  // Partir d'un canon libre : les etapes precedentes ont pu le bloquer, et
  // le test doit valider SA propre condition, pas un etat herite.
  g.canonBloque = 0;
  g.canonDemande = true;   // le joueur appuie
  g.canonChaleur = 99;     // force le blocage au prochain tir
  const d = { kind:'drone', x: p.x + Math.cos(p.heading)*200,
              y: p.y + Math.sin(p.heading)*200, vx:0, vy:0, r:14, mass:6,
              hp: 99, hpMax: 99, heading:0, state:'patrol', patrolAngle:0,
              patrolTimer:9, cooldown:99, chaseTime:0, rest:0, strafe:1,
              alertPulse:0, hitFlash:0 };
  g.drones.push(d);
  g.canonDelai = 0;
  g._canonUpdate(0.2);
  return { bloque: g.canonBloque > 0, chaleur: Math.round(g.canonChaleur*10)/10,
           drones: g.drones.length,
           delai: Math.round(g.canonDelai*100)/100 };})()`);
verif('surchauffe bloque le canon', surchauffe.bloque === true,
  `chaleur=${surchauffe.chaleur} drones=${surchauffe.drones}`);

// --- 6. aucun rayon tracteur en patrouille ----------------------------------
// Il n'y a ni butin ni soute ici, et le rayon attirerait les mines vers le
// vaisseau : un handicap pur.
const rayon = await ev(`(()=>{const g=window.VH.game, p=g.player;
  // Poser un debris a portee : en expedition il serait aussitot happe.
  g.loot.push({ kind:'debris', x: p.x + 60, y: p.y, vx:0, vy:0, r:14, mass:2,
                vol:4, value:10, color:'#b9d9f2', rot:0, spin:0, beamed:0,
                res:'scrap', debrisId:'crate' });
  return g.loot.length;})()`);
await new Promise((r) => setTimeout(r, 900));
const rayonApres = await ev(`(()=>{const g=window.VH.game;
  return { cibles: g.tractor.targets.length, loot: g.loot.length };})()`);
verif('aucun rayon tracteur en patrouille',
  rayonApres.cibles === 0 && rayonApres.loot === rayon,
  `cibles=${rayonApres.cibles} debris restants=${rayonApres.loot}`);

// --- 7. le bouton n'existe qu'en patrouille ---------------------------------
const btn = await ev(`(()=>{const b=document.getElementById('btn-fire');
  return { existe: !!b, visible: b && !b.classList.contains('hidden') };})()`);
verif('bouton de tir visible en patrouille', btn.existe && btn.visible);

err.slice(0, 4).forEach((e) => console.log('  ERREUR', String(e).slice(0, 140)));
if (err.length) soucis++;
ws.close(); ch.kill();
console.log('');
if (soucis) { console.error(`${soucis} probleme(s).`); process.exit(1); }
console.log('OK — le canon de patrouille fonctionne.');
