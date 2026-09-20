/**
 * Verifie le mode Gardian dans un vrai navigateur, de bout en bout.
 *
 *   node tools/gardian-jeu-test.mjs
 *
 * La logique est deja couverte par gardian-test.mjs. Ici on verifie le
 * cablage : le bouton du menu, le briefing, la vague qui se peuple, l'ecran
 * de decision, et les deux issues.
 */
import { spawn } from 'node:child_process';
import { rmSync } from 'node:fs';
import { writeFileSync } from 'node:fs';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const CDP = 9413;
// Profil NEUF a chaque execution. Le test purge bien localStorage, mais un
// profil reutilise ramenait la sauvegarde d une execution precedente : le
// verrou semblait casse alors qu il tenait — ownedShips valait deja
// [scout, aegis, aegis] avant meme la verification.
try { rmSync('D:/DEV/Void Hauler Game/.chrome-gard', { recursive: true, force: true }); } catch { /* absent */ }

const ch = spawn(CHROME, ['--headless=new', '--disable-gpu-sandbox', '--use-gl=swiftshader',
  '--window-size=420,900', `--remote-debugging-port=${CDP}`,
  '--user-data-dir=D:/DEV/Void Hauler Game/.chrome-gard',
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
    return 'EXCEPTION: ' + String(r.result.exceptionDetails.exception?.description || '').slice(0, 160);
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

// Passer l'intro.
await ev(`(()=>{const b=[...document.querySelectorAll('button')].find(x=>/PASSER|SKIP/i.test(x.textContent)); if(b)b.click();})()`);
await new Promise((r) => setTimeout(r, 1200));

// --- 0. le verrou : sans l'AEGIS, pas de patrouille -------------------------
// Partir d'une sauvegarde neuve : le profil Chrome est reutilise entre les
// executions, et une coque offerte par un test precedent masquerait le
// verrou qu'on vient justement verifier.
// Purger AVANT le rechargement ne suffisait PAS : l'instance encore en
// mémoire réécrit la sauvegarde en se fermant, et la coque offerte par une
// exécution précédente revenait — le verrou semblait cassé alors qu'il
// fonctionnait. Mesuré : ownedShips valait ["scout","aegis","aegis"] à ce
// point, l'AEGIS ayant survécu deux fois à la purge.
//
// On purge donc, on recharge, puis on repurge sur la page fraîche : c'est le
// seul ordre qui laisse un profil réellement neuf.
await ev(`(()=>{ localStorage.removeItem('voidhauler.save.v1'); })()`);
await ev('location.reload()');
await new Promise((r) => setTimeout(r, 4000));
await ev(`(()=>{ localStorage.removeItem('voidhauler.save.v1'); })()`);
await ev('location.reload()');
await new Promise((r) => setTimeout(r, 4000));
await ev(`(()=>{const b=[...document.querySelectorAll('button')].find(x=>/PASSER|SKIP/i.test(x.textContent)); if(b)b.click();})()`);
await new Promise((r) => setTimeout(r, 1200));
// La patrouille exige sa coque, comme la course exige le HORNET. Sans ce
// controle, on pourrait tenir un secteur avec un vaisseau de collecte et la
// lignee de police n'aurait plus de raison d'exister.
await ev("document.getElementById('btn-gardian').click()");
await new Promise((r) => setTimeout(r, 800));
const verrou = await ev(`(()=>{const b=document.getElementById('gardian-body');
  return { bloque: !b.querySelector('[data-gardian-start]'),
           montreAegis: /AEGIS/.test(b.textContent) };})()`);
verif('verrouille sans l AEGIS', verrou.bloque && verrou.montreAegis);

// On offre la coque pour la suite des verifications.
await ev(`(()=>{const V=window.VH;
  V.save.data.ownedShips.push('aegis'); V.save.data.xp = 999999; V.save.save();
  V.screens.renderGardian();})()`);
await new Promise((r) => setTimeout(r, 600));

// 1) Le bouton existe au menu.
const btn = await ev("!!document.getElementById('btn-gardian')");
verif('bouton GARDIAN au menu', btn === true);

// 2) Le briefing s'affiche.
await ev("document.getElementById('btn-gardian').click()");
await new Promise((r) => setTimeout(r, 900));
const brief = await ev(`(()=>{const b=document.getElementById('gardian-body');
  return { visible: !document.getElementById('screen-gardian').classList.contains('hidden'),
           depart: !!b.querySelector('[data-gardian-start]'),
           len: b.innerHTML.length };})()`);
verif('briefing affiche', brief.visible && brief.depart, `${brief.len} car.`);

// 3) La patrouille demarre et la vague 1 se peuple.
await ev("document.querySelector('[data-gardian-start]').click()");
await new Promise((r) => setTimeout(r, 4200));   // annonce + spawn
const v1 = await ev(`(()=>{const g=window.VH.game;
  return { actif: g.gardian.actif, vague: g.gardian.vague, phase: g.gardian.phase,
           hostiles: g.mines.length + g.drones.length };})()`);
verif('vague 1 peuplee', v1.actif && v1.vague === 1 && v1.hostiles > 0,
  `phase=${v1.phase} hostiles=${v1.hostiles}`);

// 4) Nettoyer la vague : l'ecran de decision doit apparaitre.
await ev(`(()=>{const g=window.VH.game;
  for(const m of g.mines) g.gardian.compterKill('mine');
  for(const d of g.drones) g.gardian.compterKill('drone');
  g.mines.length = 0; g.drones.length = 0;})()`);
await new Promise((r) => setTimeout(r, 3200));   // accalmie puis decision
const dec = await ev(`(()=>{const e=document.getElementById('screen-gardian-choice');
  const b=document.getElementById('gardian-choice-body');
  return { visible: !e.classList.contains('hidden'),
           rentrer: !!b.querySelector('[data-choix="rentrer"]'),
           continuer: !!b.querySelector('[data-choix="continuer"]'),
           texte: b.textContent.replace(/\s+/g,' ').trim().slice(0,90) };})()`);
verif('ecran de decision', dec.visible && dec.rentrer && dec.continuer, dec.texte);

// 5) Continuer : vague 2.
await ev(`document.querySelector('[data-choix="continuer"]').click()`);
await new Promise((r) => setTimeout(r, 4200));
const v2 = await ev(`(()=>{const g=window.VH.game;
  return { vague: g.gardian.vague, hostiles: g.mines.length + g.drones.length,
           xp: Math.round(g.gardian.xpSession) };})()`);
verif('vague 2 lancee', v2.vague === 2 && v2.hostiles > 0,
  `hostiles=${v2.hostiles} xp en jeu=${v2.xp}`);
verif('plus d hostiles qu en vague 1', v2.hostiles > v1.hostiles,
  `${v1.hostiles} -> ${v2.hostiles}`);

// 6) Mourir : 80 % de l'XP part.
const avant = await ev("window.VH.xp.total");
const enJeu = await ev("Math.round(window.VH.game.gardian.xpSession)");
await ev(`(()=>{const g=window.VH.game; g.xp.grant(g.gardian.xpSession,'test');})()`);
const apresGain = await ev("window.VH.xp.total");
await ev("window.VH.game._die()");
await new Promise((r) => setTimeout(r, 1500));
const bilan = await ev(`(()=>{const b=document.getElementById('result-body');
  return { visible: !document.getElementById('screen-result').classList.contains('hidden'),
           texte: b.textContent.replace(/\s+/g,' ').trim().slice(0,110),
           reprendre: !!b.querySelector('[data-act="gardian"]') };})()`);
verif('bilan de mort affiche', bilan.visible && bilan.reprendre, bilan.texte);
const apresMort = await ev("window.VH.xp.total");
const perdu = apresGain - apresMort;
verif('80 % de l xp perdue', Math.abs(perdu - Math.round(enJeu * 0.8)) <= 2,
  `en jeu=${enJeu} perdu=${perdu}`);

// --- 7. l'État paie : ni carburant brûlé ni coque à réparer ------------------
// C'est une promesse faite au joueur dans le briefing. Une patrouille
// désastreuse ne doit laisser AUCUNE facture au garage — sinon Gardian
// deviendrait un gouffre financier au lieu d'un service public.
const facture = await ev(`(() => {
  const V = window.VH;
  // État du vaisseau AVANT : on l'abîme et on le vide volontairement.
  V.economy.setHullRatio(0.55, 'aegis');
  V.economy.fuel = 300;
  V.save.save();
  const avant = { coque: V.economy.hullRatio('aegis'), essence: V.economy.fuel };

  // Une patrouille où tout va mal : coque à 4 %, réservoir presque vide.
  V.screens.on.gardian();
  V.game.player.hp = V.game.player.stats.hullMax * 0.04;
  V.game.player.fuel = 12;
  V.game.gardian.xpSession = 200;
  V.game._die();

  return JSON.stringify({
    avant,
    apres: { coque: V.economy.hullRatio('aegis'), essence: V.economy.fuel },
    epave: !!V.save.data.wrecked,
  });
})()`);
const f = JSON.parse(facture);
verif('coque intacte au retour',
  Math.abs(f.apres.coque - f.avant.coque) < 0.01,
  `${Math.round(f.avant.coque * 100)}% -> ${Math.round(f.apres.coque * 100)}%`);
verif('carburant intact au retour',
  Math.abs(f.apres.essence - f.avant.essence) < 1,
  `${Math.round(f.avant.essence)} -> ${Math.round(f.apres.essence)}`);
verif('pas marque comme épave', f.epave === false);

err.slice(0, 4).forEach((e) => console.log('  ERREUR', String(e).slice(0, 130)));
if (err.length) soucis++;

await cmd('Page.captureScreenshot', { format: 'png' });
await new Promise((r) => setTimeout(r, 250));
const sh = await cmd('Page.captureScreenshot', { format: 'png' });
writeFileSync('tools/_gard.png', Buffer.from(sh.result.data, 'base64'));
ws.close(); ch.kill();

console.log('');
if (soucis) { console.error(`${soucis} probleme(s).`); process.exit(1); }
console.log('OK — le mode Gardian fonctionne de bout en bout.');
