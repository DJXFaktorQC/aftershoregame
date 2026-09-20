/**
 * Dote la sauvegarde du telephone pour les essais.
 *
 *   node tools/dote.mjs              155 000 credits + niveau 8
 *   node tools/dote.mjs 500000 20    montant et niveau au choix
 *
 * Outil de DEVELOPPEMENT : il ecrit dans la vraie sauvegarde du telephone.
 * Sert a essayer les vaisseaux et les modes sans avoir a jouer des heures
 * pour y arriver — ce qui serait le seul moyen autrement.
 *
 * L'application doit etre au premier plan, ecran deverrouille.
 */
import { execFileSync } from 'node:child_process';

const APPAREIL = '100.92.164.92:5555';
const PAQUET = 'com.if451.aftershore';
const credits = Number(process.argv[2]) || 155000;
const niveau = Number(process.argv[3]) || 8;

const pid = execFileSync('adb', ['-s', APPAREIL, 'shell', 'pidof', PAQUET],
  { encoding: 'utf8' }).trim();
if (!pid) {
  console.error("L'application ne tourne pas. La lancer, ecran deverrouille.");
  process.exit(1);
}
execFileSync('adb', ['-s', APPAREIL, 'forward', 'tcp:9222',
  `localabstract:webview_devtools_remote_${pid}`]);

let liste = [];
for (let i = 0; i < 12 && !liste.length; i++) {
  await new Promise((r) => setTimeout(r, 400));
  try {
    liste = (await fetch('http://127.0.0.1:9222/json/list').then((r) => r.json()))
      .filter((x) => x.type === 'page');
  } catch { /* pas encore pret */ }
}
if (!liste.length) { console.error('WebView injoignable.'); process.exit(1); }

const ws = new WebSocket(liste[0].webSocketDebuggerUrl);
let id = 0; const att = new Map();
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id && att.has(m.id)) { att.get(m.id)(m); att.delete(m.id); }
});
const cmd = (me, p) => new Promise((r) => {
  const n = ++id; att.set(n, r); ws.send(JSON.stringify({ id: n, method: me, params: p }));
});
const ev = async (x) => {
  const r = await cmd('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true });
  if (r.result?.exceptionDetails) {
    throw new Error(String(r.result.exceptionDetails.exception?.description || '').slice(0, 200));
  }
  return r.result?.result?.value;
};
await new Promise((r) => ws.addEventListener('open', r));
await cmd('Runtime.enable');

// On passe par l'API du jeu quand elle est la : elle applique les regles.
// Sinon on ecrit la sauvegarde directement et on recharge.
console.log(await ev(`(() => {
  const V = window.VH;
  const xpVoulue = ${niveau} > 1
    ? Math.round(120 * Math.pow(${niveau} - 1, 1.55)) + 10
    : 0;
  if (V && V.economy && V.save) {
    V.economy.credits = ${credits};
    V.save.data.xp = Math.max(V.save.data.xp || 0, xpVoulue);
    V.save.save();
    V.screens.refreshMenu();
    return 'credits ' + V.economy.credits + ' · niveau ' + V.xp.level;
  }
  const K = 'voidhauler.save.v1';
  const s = JSON.parse(localStorage.getItem(K) || '{}');
  s.credits = ${credits};
  s.xp = Math.max(s.xp || 0, xpVoulue);
  localStorage.setItem(K, JSON.stringify(s));
  location.reload();
  return 'sauvegarde ecrite, rechargement';
})()`));

ws.close();
execFileSync('adb', ['-s', APPAREIL, 'forward', '--remove', 'tcp:9222']);
