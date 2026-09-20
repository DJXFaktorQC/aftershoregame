/**
 * Verifie que les outils de developpement sont absents des builds livrees.
 *
 *   node tools/devtools-test.mjs
 *
 * Ce qui doit disparaitre d'une version publique :
 *  - le mode demo : le jeu se pilote seul, et un joueur qui l'active par
 *    curiosite croit que ses commandes ne repondent plus ;
 *  - la maquette de banniere : elle reserve un espace vide ;
 *  - les crochets d'URL : « ?credits=99999 » donnait une fortune a n'importe
 *    quel visiteur, « ?screen=... » ouvrait des ecrans hors contexte.
 *
 * On verifie le drapeau ET son effet reel dans un navigateur : un drapeau
 * bien positionne mais mal lu ne protegerait rien.
 */
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, extname } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const RACINE = process.argv[2] || join(ROOT, 'build-web', 'play');
const PORT = 5191, CDP = 9412;

if (!existsSync(RACINE)) {
  console.error(`Build absente : ${RACINE}`);
  process.exit(1);
}

let soucis = 0;

// --- 1. le drapeau -----------------------------------------------------------
const build = join(RACINE, 'src', 'config', 'build.js');
const drapeau = existsSync(build)
  ? readFileSync(build, 'utf8').match(/DEV_TOOLS = (true|false)/)?.[1] : '?';
console.log(`  DEV_TOOLS : ${drapeau}`);
if (drapeau !== 'false') { console.log('  ATTENDU false dans une build livree'); soucis++; }

// --- 2. l'effet reel ---------------------------------------------------------
const T = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css',
  '.png':'image/png', '.webp':'image/webp', '.jpg':'image/jpeg',
  '.json':'application/json', '.mp3':'audio/mpeg',
  '.webmanifest':'application/manifest+json' };
const srv = createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]);
  const f = join(RACINE, u === '/' ? 'index.html' : u);
  if (!existsSync(f) || !statSync(f).isFile()) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'Content-Type': T[extname(f)] || 'application/octet-stream' });
  r.end(readFileSync(f));
});
await new Promise((r) => srv.listen(PORT, r));

// On arrive AVEC les paramètres pièges : ils ne doivent rien faire.
const ch = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',
  ['--headless=new','--disable-gpu-sandbox','--use-gl=swiftshader','--window-size=420,900',
   `--remote-debugging-port=${CDP}`, '--user-data-dir=' + join(ROOT, '.chrome-dt'),
   `http://localhost:${PORT}/?credits=99999&ads=1`], { stdio: 'ignore' });

let cible = null;
for (let i = 0; i < 40 && !cible; i++) {
  await new Promise((r) => setTimeout(r, 500));
  try {
    const l = await fetch(`http://127.0.0.1:${CDP}/json/list`).then((r) => r.json());
    cible = l.find((x) => x.type === 'page' && x.url.includes('localhost:' + PORT));
  } catch { /* pas encore pret */ }
}
if (!cible) { console.error('Chrome ne repond pas.'); process.exit(1); }

const ws = new WebSocket(cible.webSocketDebuggerUrl);
let id = 0; const att = new Map();
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id && att.has(m.id)) { att.get(m.id)(m); att.delete(m.id); }
});
const cmd = (me, p) => new Promise((r) => {
  const n = ++id; att.set(n, r); ws.send(JSON.stringify({ id: n, method: me, params: p }));
});
const ev = async (x) => (await cmd('Runtime.evaluate',
  { expression: x, returnByValue: true, awaitPromise: true })).result?.result?.value;
await new Promise((r) => ws.addEventListener('open', r));
await cmd('Runtime.enable');
await new Promise((r) => setTimeout(r, 3500));

// Passer l'intro puis ouvrir les options.
await ev(`(()=>{const b=[...document.querySelectorAll('button')].find(x=>/PASSER|SKIP/i.test(x.textContent)); if(b)b.click();})()`);
await new Promise((r) => setTimeout(r, 1200));
await ev("document.getElementById('btn-settings')?.click()");
await new Promise((r) => setTimeout(r, 900));

const r = await ev(`(() => {
  const opts = document.getElementById('panel-settings');
  const html = opts ? opts.innerHTML : '';
  return {
    demo: /data-demo/.test(html),
    banniere: /data-tog="adSlot"|data-toggle="adSlot"|adSlot/.test(html),
    credits: Number(document.getElementById('menu-credits')?.textContent
      .replace(/[^0-9]/g, '') || 0),
    reglages: (html.match(/class="toggle"/g) || []).length,
  };
})()`);
console.log(`  mode demo dans les options    : ${r.demo ? 'PRESENT' : 'absent'}`);
console.log(`  maquette de banniere          : ${r.banniere ? 'PRESENTE' : 'absente'}`);
console.log(`  ?credits=99999 applique       : ${r.credits >= 99999 ? 'OUI' : 'non'} (credits=${r.credits})`);
console.log(`  reglages visibles             : ${r.reglages}`);
if (r.demo) soucis++;
if (r.banniere) soucis++;
if (r.credits >= 99999) soucis++;
if (r.reglages < 3) { console.log('  les options semblent vides — verifier'); soucis++; }

ws.close(); ch.kill(); srv.close();
console.log('');
if (soucis) { console.error(`${soucis} outil(s) de developpement encore exposes.`); process.exit(1); }
console.log('OK — aucun outil de developpement dans la build livree.');
