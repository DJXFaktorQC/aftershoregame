/**
 * Regarder un vaisseau coûte-t-il encore 40 000 crédits ?
 *
 *   node tools/fiche-vaisseau-test.mjs
 *
 * Cliquer une carte au concessionnaire appelait buyShip() directement : pas de
 * question, pas de fiche, pas de confirmation. Un joueur curieux qui voulait
 * simplement regarder le RANGER perdait 40 000 crédits — 44 expéditions.
 *
 * Le test vérifie les deux moitiés de la correction : regarder est gratuit, et
 * acheter reste possible.
 *
 * Nécessite le serveur de dev : npm run dev
 */
import { spawn } from 'node:child_process';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const CDP = 9405;

const ch = spawn(CHROME, ['--headless=new', '--disable-gpu-sandbox', '--use-gl=swiftshader',
  `--remote-debugging-port=${CDP}`,
  '--user-data-dir=D:/DEV/Void Hauler Game/.chrome-fiche',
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
const cmd = (m, p) => new Promise((res) => {
  const n = ++id; att.set(n, res);
  ws.send(JSON.stringify({ id: n, method: m, params: p }));
});
const ev = async (x) => (await cmd('Runtime.evaluate',
  { expression: x, returnByValue: true, awaitPromise: true })).result?.result?.value;
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

await new Promise((r) => ws.addEventListener('open', r));
await cmd('Runtime.enable'); await cmd('Page.enable');
await cmd('Emulation.setDeviceMetricsOverride',
  { width: 420, height: 900, deviceScaleFactor: 1, mobile: true });
await pause(2800);

let echecs = 0;
const verifier = (nom, ok, detail) => {
  if (ok) { console.log(`  ok   ${nom} — ${detail}`); return; }
  console.error(`  ÉCHEC ${nom} — ${detail}`);
  echecs++;
};

await ev(`(()=>{const b=[...document.querySelectorAll('button')]
  .find(x=>/PASSER|SKIP/i.test(x.textContent)); if(b)b.click();})()`);
await pause(900);

// Un joueur riche et curieux : il a de quoi acheter, donc rien ne le protège.
await ev(`(()=>{const V=window.VH;
  V.economy.credits = 100000;
  V.save.data.ownedShips = ['scout'];
  V.save.data.ship = 'scout';
  V.save.data.xp = 999999;
  V.save.save();
  V.screens.garageTab='dealer'; V.screens.renderGarage(); V.screens.show('garage');})()`);
await pause(800);

console.log('regarder est gratuit');
{
  const avant = await ev('window.VH.economy.credits');
  // Le geste du joueur curieux : il clique la carte du RANGER pour voir.
  await ev(`document.querySelector('[data-ship="ranger"]').click()`);
  await pause(700);

  const apres = await ev('window.VH.economy.credits');
  verifier('cliquer une carte ne débite RIEN', apres === avant,
    `${avant} -> ${apres} crédits`);
  verifier('et ne l\'ajoute pas au hangar',
    (await ev("JSON.stringify(window.VH.save.data.ownedShips)")) === '["scout"]',
    'hangar inchangé');

  const ouvert = await ev("!document.getElementById('screen-sheet').classList.contains('hidden')");
  verifier('la fiche s\'ouvre', ouvert === true, 'écran de fiche affiché');
}

console.log('\nla fiche explique le vaisseau');
{
  const f = await ev(`(()=>{const b=document.getElementById('sheet-body');
    const txt = b.textContent.replace(/\\s+/g,' ');
    return { nom: /RANGER/.test(txt),
             lignee: /COLLECTE/i.test(txt),
             stats: b.querySelectorAll('.sheet-row').length,
             barres: b.querySelectorAll('.sheet-bar').length,
             brut: /sheet\\./.test(txt) };})()`);
  verifier('elle nomme le vaisseau', f.nom === true, 'RANGER');
  verifier('elle donne sa lignée', f.lignee === true, 'COLLECTE');
  verifier('elle détaille ses caractéristiques', f.stats >= 6,
    `${f.stats} lignes de statistiques`);
  verifier('avec des barres comparatives', f.barres >= 5,
    `${f.barres} barres — un chiffre seul ne dit rien`);
  verifier('les textes sont traduits', f.brut === false, 'aucune clé brute');
}

console.log('\nacheter demande une confirmation');
{
  const avant = await ev('window.VH.economy.credits');
  await ev(`document.querySelector('[data-sheet-act="ask"]').click()`);
  await pause(500);

  const pendant = await ev('window.VH.economy.credits');
  verifier('le premier appui ne débite pas', pendant === avant,
    `${avant} crédits, inchangés`);

  const c = await ev(`(()=>{const b=document.getElementById('sheet-body');
    return { confirme: !!b.querySelector('[data-sheet-act="buy"]'),
             annule: !!b.querySelector('[data-sheet-act="cancel"]'),
             solde: /\\d/.test(b.querySelector('.sheet-warn')?.textContent || '') };})()`);
  verifier('un bouton de confirmation apparaît', c.confirme === true, 'CONFIRMER');
  verifier('avec un moyen de reculer', c.annule === true, 'RETOUR');
  verifier('et le solde restant annoncé', c.solde === true,
    'le joueur mesure la dépense avant de valider');

  // Reculer doit vraiment reculer.
  await ev(`document.querySelector('[data-sheet-act="cancel"]').click()`);
  await pause(500);
  verifier('annuler ne débite rien',
    (await ev('window.VH.economy.credits')) === avant, `${avant} crédits`);
}

console.log('\nmais acheter reste possible');
{
  const avant = await ev('window.VH.economy.credits');
  await ev(`document.querySelector('[data-sheet-act="ask"]').click()`);
  await pause(400);
  await ev(`document.querySelector('[data-sheet-act="buy"]').click()`);
  await pause(700);

  const apres = await ev('window.VH.economy.credits');
  verifier('confirmer débite bien', apres < avant,
    `${avant} -> ${apres} crédits`);
  verifier('le vaisseau entre au hangar',
    (await ev("window.VH.save.data.ownedShips.includes('ranger')")) === true,
    'RANGER acquis');
  verifier('et devient le vaisseau actif',
    (await ev('window.VH.save.data.ship')) === 'ranger', 'RANGER actif');
}

console.log();
try { ch.kill(); } catch { /* déjà mort */ }
if (echecs) { console.error(`${echecs} vérification(s) en échec.`); process.exit(1); }
console.log('OK — regarder est gratuit, acheter se confirme.');
process.exit(0);
