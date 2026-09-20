/**
 * Verifie que /play demarre AVEC un bloqueur de publicite actif.
 *
 *   node tools/adblock-test.mjs
 *
 * Les bloqueurs coupent les fichiers dont le nom contient « ads » ou
 * « AdManager », avant meme d'en regarder le contenu. main.js les important
 * au demarrage, une requete bloquee suffit a empecher le jeu de se lancer :
 * ecran noir, aucune erreur parlante. Beaucoup de joueurs ont un bloqueur.
 *
 * On reproduit ici le filtre standard des listes EasyList.
 */
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';

// Racine testable au choix : le jeu du site, ou l'archive itch extraite.
//   node tools/adblock-test.mjs [chemin]
const RACINE = process.argv[2] || 'D:/DEV/Void Hauler Game/build-web/play';
const PORT = 5196, CDP = 9404;
const T = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css',
  '.png':'image/png', '.webp':'image/webp', '.jpg':'image/jpeg',
  '.json':'application/json', '.mp3':'audio/mpeg', '.webmanifest':'application/manifest+json' };

// Le filtre : ce que bloquerait uBlock Origin sur ces noms.
const FILTRE = /\bads?\b|admanager|admob|ad-slot|banner/i;
const bloques = [];

const srv = createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]);
  if (FILTRE.test(u)) { bloques.push(u); r.writeHead(403); r.end(); return; }
  const f = join(RACINE, u === '/' ? 'index.html' : u);
  if (!existsSync(f) || !statSync(f).isFile()) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'Content-Type': T[extname(f)] || 'application/octet-stream' });
  r.end(readFileSync(f));
});
await new Promise((r) => srv.listen(PORT, r));

const ch = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',
  ['--headless=new','--disable-gpu-sandbox','--use-gl=swiftshader','--window-size=420,900',
   `--remote-debugging-port=${CDP}`,'--user-data-dir=D:/DEV/Void Hauler Game/.chrome-ab',
   `http://localhost:${PORT}/`], { stdio: 'ignore' });

let c = null;
for (let i = 0; i < 40 && !c; i++) {
  await new Promise((r) => setTimeout(r, 500));
  try {
    const l = await fetch(`http://127.0.0.1:${CDP}/json/list`).then((r) => r.json());
    c = l.find((x) => x.type === 'page' && x.url.includes('localhost:' + PORT));
  } catch { /* pas encore pret */ }
}
if (!c) { console.error('Chrome ne repond pas.'); process.exit(1); }

const ws = new WebSocket(c.webSocketDebuggerUrl);
let id = 0; const a = new Map(); const err = [];
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id && a.has(m.id)) { a.get(m.id)(m); a.delete(m.id); }
  if (m.method === 'Runtime.exceptionThrown') {
    err.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
  }
});
const cmd = (me, p) => new Promise((r) => {
  const n = ++id; a.set(n, r); ws.send(JSON.stringify({ id: n, method: me, params: p }));
});
const ev = async (x) => (await cmd('Runtime.evaluate',
  { expression: x, returnByValue: true, awaitPromise: true })).result?.result?.value;
await new Promise((r) => ws.addEventListener('open', r));
await cmd('Runtime.enable'); await cmd('Page.enable');
await new Promise((r) => setTimeout(r, 3500));

// Aller jusqu'a une vraie partie : c'est la que se voit un demarrage rate.
await ev(`(()=>{const b=[...document.querySelectorAll('button')].find(x=>/PASSER|SKIP/i.test(x.textContent)); if(b)b.click();})()`);
await new Promise((r) => setTimeout(r, 1500));
const menu = await ev("!document.getElementById('screen-menu').classList.contains('hidden')");
await ev("(()=>{const b=document.getElementById('btn-play'); if(b)b.click();})()");
await new Promise((r) => setTimeout(r, 3500));

const sig = async () => await ev(`(()=>{const c=document.getElementById('game');
  if(!c) return 0; const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
  let s=0; for(let i=0;i<d.length;i+=4*397) s+=d[i]+d[i+1]*2+d[i+2]*3; return s;})()`);
const s1 = await sig();
await new Promise((r) => setTimeout(r, 900));
const s2 = await sig();

console.log(`  requetes bloquees : ${bloques.length}` + (bloques.length ? ' — ' + [...new Set(bloques)].slice(0,4).join(', ') : ''));
console.log(`  menu atteint      : ${menu ? 'oui' : 'NON'}`);
console.log(`  partie animee     : ${s1 !== s2 ? 'oui' : 'NON'}`);
err.slice(0, 4).forEach((e) => console.log('  ERREUR', String(e).slice(0, 130)));

ws.close(); ch.kill(); srv.close();
if (!menu || s1 === s2 || err.length) {
  console.error('\nLe jeu ne demarre pas sous un bloqueur de publicite.');
  process.exit(1);
}
console.log('\nOK — le jeu demarre et tourne malgre un bloqueur.');
