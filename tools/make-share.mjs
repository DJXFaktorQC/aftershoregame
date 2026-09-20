/**
 * Fabrique l'image de partage social : web/_lp/public/share.jpg
 *
 *   node tools/make-share.mjs
 *
 * 1200 x 630 exactement — Facebook, LinkedIn et Twitter redimensionnent mal
 * tout autre format, et une image hors norme ressort floue ou rognee.
 *
 * L'illustration porte le vaisseau et son rayon a gauche ; la moitie droite a
 * ete laissee vide expres, c'est la que se pose le logo. Un degrade sombre
 * par-dessus garantit que le titre reste lisible quelle que soit la zone.
 */
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const CDP = 9405;
const ch = spawn(CHROME, ['--headless=new', '--disable-gpu-sandbox', '--use-gl=swiftshader',
  '--window-size=1200,630', '--hide-scrollbars', `--remote-debugging-port=${CDP}`,
  '--user-data-dir=D:/DEV/Void Hauler Game/.chrome-share',
  'http://localhost:5173/tools/_share.html'], { stdio: 'ignore' });

let cible = null;
for (let i = 0; i < 40 && !cible; i++) {
  await new Promise((r) => setTimeout(r, 500));
  try {
    const l = await fetch(`http://127.0.0.1:${CDP}/json/list`).then((r) => r.json());
    cible = l.find((x) => x.type === 'page' && x.url.includes('_share'));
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
await new Promise((r) => ws.addEventListener('open', r));
await cmd('Runtime.enable'); await cmd('Page.enable');
// Chrome headless retire les decorations : --window-size=1200,630 ne donne
// qu'un viewport de 1184x479, et tout ce qui depasse n'est pas rendu.
// On impose donc les dimensions exactes cote page.
await cmd('Emulation.setDeviceMetricsOverride', {
  width: 1200, height: 630, deviceScaleFactor: 1, mobile: false,
});
await new Promise((r) => setTimeout(r, 3000));
const ev=async x=>(await cmd('Runtime.evaluate',{expression:x,returnByValue:true})).result?.result?.value;
console.log('  fenetre :', await ev("innerWidth+'x'+innerHeight"));
console.log('  cadre   :', await ev("(()=>{const d=document.querySelector('div');const r=d.getBoundingClientRect();return Math.round(r.width)+'x'+Math.round(r.height)+' @ '+Math.round(r.top);})()"));
console.log('  accroche:', await ev("(()=>{const e=[...document.querySelectorAll('div')].pop();const r=e.getBoundingClientRect();return Math.round(r.top)+'..'+Math.round(r.bottom);})()"));
await cmd('Page.captureScreenshot', { format: 'png' });   // premier rendu jete
await new Promise((r) => setTimeout(r, 400));
const s = await cmd('Page.captureScreenshot', {
  format: 'png',
  clip: { x: 0, y: 0, width: 1200, height: 630, scale: 1 },
});
writeFileSync('tools/_share.png', Buffer.from(s.result.data, 'base64'));
ws.close(); ch.kill();

// JPEG et non PNG : l'illustration est photographique, le PNG pesait 2 Mo
// pour un rendu identique. La limite pratique de Facebook est de 1 Mo.
execFileSync('C:/ffmpeg/bin/ffmpeg.exe', ['-hide_banner', '-loglevel', 'error', '-y',
  '-i', 'tools/_share.png', '-q:v', '3', 'web/_lp/public/share.jpg']);
console.log('web/_lp/public/share.jpg ecrit (1200x630).');
