// Évalue du JavaScript dans la page ouverte sur le téléphone, via le
// protocole DevTools de Chrome relayé par adb. Sert à inspecter l'état du
// jeu sur l'appareil réel — le seul endroit où les vrais bugs se voient.
//
//   node tools/device-eval.mjs "VH.game.state"
//   node tools/device-eval.mjs --console          (dernier journal d'erreurs)
//
// Prérequis : débogage USB/Wi-Fi actif et page ouverte dans Chrome Android.

import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';

const ADB = [
  'C:/Android/platform-tools/adb.exe',
  process.env.LOCALAPPDATA + '/Android/Sdk/platform-tools/adb.exe',
  '/usr/bin/adb',
].find((p) => p && existsSync(p)) || 'adb';

const PORT = 9223;
const serial = process.env.VH_DEVICE || null;
const adb = (...args) =>
  execFileSync(ADB, serial ? ['-s', serial, ...args] : args, { encoding: 'utf8' });

// Relais du socket DevTools vers la machine de dev. On vise d'abord la WebView
// de l'application installée (VH_WEBVIEW=1), sinon Chrome.
let socket = 'chrome_devtools_remote';
if (process.env.VH_WEBVIEW) {
  const list = adb('shell', "cat /proc/net/unix | grep -o '@webview_devtools_remote_[0-9]*'");
  const found = [...new Set(list.split(/\s+/).filter(Boolean))];
  if (!found.length) {
    console.error('Aucune WebView déboguable — l’application est-elle lancée ?');
    process.exit(1);
  }
  socket = found[found.length - 1].replace(/^@/, '');
}

try {
  adb('forward', `tcp:${PORT}`, 'localabstract:' + socket);
} catch (e) {
  console.error('adb forward a échoué — le téléphone est-il connecté ?');
  process.exit(1);
}

const targets = await fetch(`http://127.0.0.1:${PORT}/json/list`).then((r) => r.json());
const page = targets.find((t) => t.type === 'page' && /5173|void/i.test(t.url + t.title))
  || targets.find((t) => t.type === 'page');

if (!page) {
  console.error('Aucune page ouverte. Pages vues :',
    targets.map((t) => `${t.type} ${t.url}`).join('\n  '));
  process.exit(1);
}
console.log(`page : ${page.title} — ${page.url}\n`);

const expr = process.argv.slice(2).join(' ') || 'VH.game.state';

const ws = new WebSocket(page.webSocketDebuggerUrl);
let id = 0;
const pending = new Map();

const send = (method, params) => new Promise((resolve) => {
  const msgId = ++id;
  pending.set(msgId, resolve);
  ws.send(JSON.stringify({ id: msgId, method, params }));
});

const logs = [];

ws.addEventListener('message', (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); return; }
  if (msg.method === 'Runtime.consoleAPICalled') {
    logs.push(`[${msg.params.type}] ` +
      msg.params.args.map((a) => a.value ?? a.description ?? a.type).join(' '));
  }
  if (msg.method === 'Runtime.exceptionThrown') {
    const d = msg.params.exceptionDetails;
    logs.push(`[EXCEPTION] ${d.text} ${d.exception?.description || ''}`);
  }
});

await new Promise((resolve, reject) => {
  ws.addEventListener('open', resolve);
  ws.addEventListener('error', reject);
});

await send('Runtime.enable');
await send('Log.enable');

if (expr === '--console') {
  // Laisse le temps aux messages différés d'arriver.
  await new Promise((r) => setTimeout(r, 2500));
  console.log(logs.length ? logs.join('\n') : '(aucun message console)');
  ws.close();
  process.exit(0);
}

const res = await send('Runtime.evaluate', {
  expression: expr,
  returnByValue: true,
  awaitPromise: true,
});

if (res.error) {
  console.error('Erreur du protocole DevTools :', JSON.stringify(res.error));
  ws.close();
  process.exit(1);
}
const r = res.result;
if (!r) {
  console.error('Réponse inattendue :', JSON.stringify(res).slice(0, 400));
  ws.close();
  process.exit(1);
}
if (r.exceptionDetails) {
  console.error('ERREUR :', r.exceptionDetails.text,
    r.exceptionDetails.exception?.description || '');
} else {
  const v = r.result.value;
  console.log(typeof v === 'object' ? JSON.stringify(v, null, 2) : String(v));
}

if (logs.length) console.log('\n--- console ---\n' + logs.join('\n'));
ws.close();
process.exit(0);
