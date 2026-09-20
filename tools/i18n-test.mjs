/**
 * Verifie que le site bascule reellement entre francais et anglais, et que
 * le lien vers le jeu emporte la langue choisie.
 *
 *   node tools/i18n-test.mjs
 *
 * Le piege que ca attrape : un site en anglais qui renvoie vers un jeu en
 * francais parce que le lien ne porte pas ?lang=.
 */
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';

const RACINE = 'D:/DEV/Void Hauler Game/web/_lp/out';
const PORT = 5195, CDP = 9406;
const T = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css',
  '.png':'image/png', '.webp':'image/webp', '.jpg':'image/jpeg', '.xml':'text/xml',
  '.txt':'text/plain' };
const srv = createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]);
  const f = join(RACINE, u === '/' ? 'index.html' : u);
  if (!existsSync(f) || !statSync(f).isFile()) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'Content-Type': T[extname(f)] || 'application/octet-stream' });
  r.end(readFileSync(f));
});
await new Promise((r) => srv.listen(PORT, r));

const ch = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',
  ['--headless=new','--disable-gpu-sandbox','--use-gl=swiftshader','--window-size=1280,900',
   `--remote-debugging-port=${CDP}`,'--user-data-dir=D:/DEV/Void Hauler Game/.chrome-i18n',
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
let id = 0; const a = new Map();
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id && a.has(m.id)) { a.get(m.id)(m); a.delete(m.id); }
});
const cmd = (me, p) => new Promise((r) => {
  const n = ++id; a.set(n, r); ws.send(JSON.stringify({ id: n, method: me, params: p }));
});
const ev = async (x) => (await cmd('Runtime.evaluate',
  { expression: x, returnByValue: true, awaitPromise: true })).result?.result?.value;
await new Promise((r) => ws.addEventListener('open', r));
await cmd('Runtime.enable'); await cmd('Page.enable');

const releve = async () => await ev(`(() => {
  const norm = (t) => (t || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
  const play = [...document.querySelectorAll('a')]
    .find((x) => /PLAY NOW|JOUER/i.test(norm(x.textContent)));
  return {
    lang: document.documentElement.lang,
    bouton: norm(play?.textContent),
    lien: play?.getAttribute('href'),
    corps: norm(document.body.innerText).slice(0, 4000),
  };
})()`);

let soucis = 0;
// 1) ?lang=fr doit donner un site français.
await ev(`location.href='http://localhost:${PORT}/?lang=fr'`);
await new Promise((r) => setTimeout(r, 2500));
const fr = await releve();
console.log(`  ?lang=fr  html lang=${fr.lang} · bouton « ${fr.bouton} » · lien ${fr.lien}`);
if (fr.lang !== 'fr') { console.log('  ERREUR  la page ne passe pas en francais'); soucis++; }
if (!/JOUER/i.test(fr.bouton || '')) { console.log('  ERREUR  bouton non traduit'); soucis++; }
if (!/lang=fr/.test(fr.lien || '')) { console.log('  ERREUR  le lien du jeu ne porte pas lang=fr'); soucis++; }
if (!/VOIDBORN|ONDE|VAISSEAUX/i.test(fr.corps)) { console.log('  ERREUR  contenu non traduit'); soucis++; }
// Aucun texte anglais residuel dans les titres de section.
for (const mot of ['WHAT YOU DO', 'THE SHIPS', 'THE VOID IS WAITING']) {
  if (fr.corps.includes(mot)) { console.log(`  ERREUR  reste en anglais : « ${mot} »`); soucis++; }
}

// 2) ?lang=en doit donner un site anglais.
await ev(`location.href='http://localhost:${PORT}/?lang=en'`);
await new Promise((r) => setTimeout(r, 2500));
const en = await releve();
console.log(`  ?lang=en  html lang=${en.lang} · bouton « ${en.bouton} » · lien ${en.lien}`);
if (en.lang !== 'en') { console.log('  ERREUR  la page ne passe pas en anglais'); soucis++; }
if (!/PLAY NOW/i.test(en.bouton || '')) { console.log('  ERREUR  bouton non anglais'); soucis++; }
if (!/lang=en/.test(en.lien || '')) { console.log('  ERREUR  le lien du jeu ne porte pas lang=en'); soucis++; }

ws.close(); ch.kill(); srv.close();
console.log('');
if (soucis) { console.error(`${soucis} probleme(s) de traduction.`); process.exit(1); }
console.log('OK — les deux langues fonctionnent et le lien emporte la langue.');
