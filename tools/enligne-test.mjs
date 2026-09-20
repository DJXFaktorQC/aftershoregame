/**
 * Le jeu EN LIGNE démarre-t-il vraiment ?
 *
 *   node tools/enligne-test.mjs
 *   node tools/enligne-test.mjs https://autre-adresse/play/
 *
 * Le déploiement dit « 90 fichiers envoyés » et les URL répondent 200 — ça ne
 * prouve rien. Un import cassé, un fichier oublié ou un module bloqué par le
 * cache de l'hébergeur donnent un écran noir avec des 200 partout.
 *
 * Ici on ouvre la vraie adresse dans un vrai navigateur et on regarde si le
 * jeu tourne. C'est le seul contrôle qui compte après un déploiement.
 */
import { spawn } from 'node:child_process';
import { rmSync } from 'node:fs';

const CIBLE = process.argv[2] || 'https://aftershoregame.com/play/';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const CDP = 9409;
const PROFIL = 'D:/DEV/Void Hauler Game/.chrome-enligne';

// Profil neuf : un cache local masquerait justement ce qu'on veut vérifier,
// à savoir ce que reçoit un visiteur qui arrive pour la première fois.
try { rmSync(PROFIL, { recursive: true, force: true }); } catch { /* absent */ }

const ch = spawn(CHROME, ['--headless=new', '--disable-gpu-sandbox', '--use-gl=swiftshader',
  `--remote-debugging-port=${CDP}`, `--user-data-dir=${PROFIL}`, CIBLE], { stdio: 'ignore' });
const fin = (c) => { try { ch.kill(); } catch { /* déjà mort */ } process.exit(c); };

let cible = null;
for (let i = 0; i < 40 && !cible; i++) {
  await new Promise((r) => setTimeout(r, 500));
  try {
    const l = await fetch(`http://127.0.0.1:${CDP}/json/list`).then((r) => r.json());
    cible = l.find((x) => x.type === 'page' && !x.url.startsWith('devtools'));
  } catch { /* pas prêt */ }
}
if (!cible) { console.error('Chrome ne répond pas.'); fin(1); }

const ws = new WebSocket(cible.webSocketDebuggerUrl);
let id = 0; const att = new Map();
const erreurs = []; const echecsReseau = [];
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id && att.has(m.id)) { att.get(m.id)(m); att.delete(m.id); }
  if (m.method === 'Runtime.exceptionThrown') {
    erreurs.push(m.params.exceptionDetails.exception?.description
      || m.params.exceptionDetails.text || 'exception');
  }
  if (m.method === 'Network.loadingFailed') {
    echecsReseau.push(m.params.errorText);
  }
});
const cmd = (m, p) => new Promise((res) => {
  const n = ++id; att.set(n, res);
  ws.send(JSON.stringify({ id: n, method: m, params: p }));
});
const ev = async (x) => (await cmd('Runtime.evaluate',
  { expression: x, returnByValue: true, awaitPromise: true })).result?.result?.value;
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

await new Promise((r) => ws.addEventListener('open', r));
await cmd('Runtime.enable');
await cmd('Network.enable');
await cmd('Emulation.setDeviceMetricsOverride',
  { width: 420, height: 900, deviceScaleFactor: 1, mobile: true });

let echecs = 0;
const verifier = (nom, ok, detail) => {
  if (ok) { console.log(`  ok   ${nom} — ${detail}`); return; }
  console.error(`  ÉCHEC ${nom} — ${detail}`);
  echecs++;
};

console.log(`${CIBLE}\n`);
// Laisser au jeu le temps de charger ses 26 Mo d'assets sur une vraie
// connexion — beaucoup plus lent qu'en local.
await pause(9000);

console.log('le jeu démarre');
{
  const pret = await ev('!!(window.VH && window.VH.game)');
  verifier('les modules se chargent', pret === true,
    pret ? 'window.VH est là' : 'le jeu n\'a pas démarré');
  if (!pret) {
    console.error('\nPremières erreurs :');
    for (const e of erreurs.slice(0, 3)) console.error('  ' + String(e).slice(0, 200));
    fin(1);
  }

  const v = await ev("document.querySelector('script[src*=\"main.js\"]')?.src || ''");
  verifier('la version est marquée', /\?v=/.test(v),
    v.split('/').pop() || '(aucune)');
}

console.log('\nles nouveautés sont en ligne');
{
  verifier('le mode Convoi', await ev('!!window.VH.game.convoi'), 'ConvoiSystem chargé');
  verifier('le bouton CONVOI au menu',
    await ev("!!document.getElementById('btn-convoi')"), 'présent');
  verifier('la fiche des vaisseaux',
    await ev("typeof window.VH.screens.renderShipSheet === 'function'"),
    'renderShipSheet');
  verifier('le coupe-rayon',
    await ev("typeof window.VH.game.couperRayon === 'function'"), 'couperRayon');
}

console.log('\nla publicité est coupée');
{
  // Le site est public : personne ne doit tomber sur un encart « Test Ad ».
  const mode = await ev('window.VH.ads?.mode || window.VH.ads?.MODE || "?"');
  verifier('aucune publicité active', mode === 'off' || mode === '?',
    `mode = ${mode}`);
}

console.log('\nrien n\'est cassé');
{
  // Les erreurs d'extension et de favicon ne concernent pas le jeu.
  const vraies = erreurs.filter((e) => !/favicon|extension/i.test(String(e)));
  verifier('aucune exception JavaScript', vraies.length === 0,
    vraies.length ? String(vraies[0]).slice(0, 140) : 'console propre');

  // Un fichier manquant se voit ici, pas dans un code HTTP isolé.
  const bloques = echecsReseau.filter((e) => !/aborted/i.test(e));
  verifier('aucun fichier introuvable', bloques.length === 0,
    bloques.length ? `${bloques.length} échec(s) : ${bloques[0]}` : 'tout est servi');
}

console.log();
try { ch.kill(); } catch { /* déjà mort */ }
if (echecs) { console.error(`${echecs} vérification(s) en échec.`); process.exit(1); }
console.log('OK — la version en ligne tourne.');
process.exit(0);
