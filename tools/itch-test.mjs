/**
 * Verifie la version navigateur telle qu'itch.io la servira : depuis le zip
 * extrait, dans une page isolee, sans le serveur de developpement.
 *
 *   node tools/itch-test.mjs
 *
 * Ce que ce test attrape et qu'aucun autre ne voit : un chemin casse par la
 * mise a plat du zip, un module absent de dist/, ou le SDK publicitaire qui
 * tenterait de se charger alors que la page est publique.
 */
import { spawn, execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, extname } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ZIP = join(ROOT, 'build-itch', 'aftershore-web.zip');
const EXTRAIT = join(ROOT, 'build-itch', '_verif');
const PORT = 5199;

if (!existsSync(ZIP)) {
  console.error('Aucune archive. Lancer d\'abord : node tools/build-itch.mjs');
  process.exit(1);
}
execFileSync('powershell.exe', ['-NoProfile', '-Command',
  `Expand-Archive -Path '${ZIP}' -DestinationPath '${EXTRAIT}' -Force`]);

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg',
  '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
const demandes = [];
const srv = createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  const f = join(EXTRAIT, url === '/' ? 'index.html' : url);
  demandes.push({ url, ok: existsSync(f) && statSync(f).isFile() });
  if (!existsSync(f) || !statSync(f).isFile()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': TYPES[extname(f)] || 'application/octet-stream' });
  res.end(readFileSync(f));
});
await new Promise((r) => srv.listen(PORT, r));

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const CDP = 9392;
const ch = spawn(CHROME, ['--headless=new', '--disable-gpu-sandbox', '--use-gl=swiftshader',
  '--window-size=420,820', `--remote-debugging-port=${CDP}`,
  '--user-data-dir=' + join(ROOT, '.chrome-itch'),
  `http://localhost:${PORT}/index.html`], { stdio: 'ignore' });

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
let id = 0; const att = new Map(); const erreurs = [];
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id && att.has(m.id)) { att.get(m.id)(m); att.delete(m.id); }
  if (m.method === 'Runtime.exceptionThrown') {
    erreurs.push(m.params.exceptionDetails.exception?.description
      || m.params.exceptionDetails.text);
  }
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
    erreurs.push(m.params.args.map((a) => a.value ?? a.description).join(' '));
  }
});
const cmd = (me, p) => new Promise((r) => {
  const n = ++id; att.set(n, r); ws.send(JSON.stringify({ id: n, method: me, params: p }));
});
const ev = async (x) => (await cmd('Runtime.evaluate',
  { expression: x, returnByValue: true, awaitPromise: true })).result?.result?.value;
await new Promise((r) => ws.addEventListener('open', r));
await cmd('Runtime.enable'); await cmd('Page.enable');
await new Promise((r) => setTimeout(r, 3500));

// Le jeu doit avoir demarre : canvas dimensionne et menu visible.
const etat = await ev(`(() => {
  const c = document.getElementById('game');
  const m = document.getElementById('screen-menu');
  const visible = [...document.querySelectorAll('.screen')]
    .filter((s) => !s.classList.contains('hidden')).map((s) => s.id);
  return { canvas: c ? c.width + 'x' + c.height : 'absent',
           menu: m && !m.classList.contains('hidden'),
           visible: visible.join(', ') || 'aucun',
           titre: document.querySelector('.logo img')?.complete === true };
})()`);
// On entre dans le garage : c'est l'ecran le plus dependant des assets.
await ev("document.getElementById('btn-garage').click()");
await new Promise((r) => setTimeout(r, 800));
const garage = await ev("document.querySelectorAll('.gtab').length");

ws.close(); ch.kill(); srv.close();

const manquants = demandes.filter((d) => !d.ok);
console.log(`  canvas    : ${etat.canvas}`);
console.log(`  ecran     : ${etat.visible} · logo ${etat.titre ? 'charge' : 'MANQUANT'}`);
console.log(`  garage    : ${garage} comptoirs`);
console.log(`  requetes  : ${demandes.length} dont ${manquants.length} en echec`);
manquants.slice(0, 6).forEach((m) => console.log(`      404  ${m.url}`));
erreurs.slice(0, 6).forEach((e) => console.log(`      ERR  ${String(e).slice(0, 120)}`));

const ko = etat.visible === 'aucun' || !etat.titre || garage !== 4
  || manquants.length || erreurs.length;
if (ko) { console.error('\nLa version navigateur ne tourne pas correctement.'); process.exit(1); }
console.log('\nOK — la version itch.io demarre, charge ses assets et navigue.');
