/**
 * Fabrique assets/icon-512.png a partir du logo transparent.
 *
 * Deux choix expliques :
 *  - fond opaque : le logo est transparent, et une icone transparente devient
 *    blanche ou noire selon le lanceur. Le degrade reprend les bleus du jeu.
 *  - marge de 8 % : Android masque les icones en cercle. Dans un carre, le
 *    cercle inscrit ne touche que le milieu des cotes, donc un logo pousse aux
 *    bords perd ses quatre coins — ici le « V » de VOID et le « R » de HAULER.
 *    8 % est le point ou le logo remplit le disque sans etre entame.
 */
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const CDP = 9388;
const PROFIL = 'D:/DEV/Void Hauler Game/.chrome-icon';

const ch = spawn(CHROME, ['--headless=new', '--disable-gpu-sandbox', '--use-gl=swiftshader',
  '--window-size=560,560', `--remote-debugging-port=${CDP}`,
  `--user-data-dir=${PROFIL}`, 'http://localhost:5173/tools/_icon.html'], { stdio: 'ignore' });

let cible = null;
for (let i = 0; i < 40 && !cible; i++) {
  await new Promise((r) => setTimeout(r, 500));
  try {
    const liste = await fetch(`http://127.0.0.1:${CDP}/json/list`).then((r) => r.json());
    cible = liste.find((x) => x.type === 'page' && x.url.includes('_icon'));
  } catch { /* Chrome pas encore pret */ }
}
if (!cible) { console.error('Chrome ne repond pas.'); process.exit(1); }

const ws = new WebSocket(cible.webSocketDebuggerUrl);
let id = 0; const attente = new Map();
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id && attente.has(m.id)) { attente.get(m.id)(m); attente.delete(m.id); }
});
const envoyer = (methode, params) => new Promise((res) => {
  const n = ++id; attente.set(n, res);
  ws.send(JSON.stringify({ id: n, method: methode, params }));
});
await new Promise((r) => ws.addEventListener('open', r));
await envoyer('Runtime.enable');

for (let i = 0; i < 40; i++) {
  const r = await envoyer('Runtime.evaluate', { expression: 'window.DONE===true', returnByValue: true });
  if (r.result?.result?.value === true) break;
  await new Promise((r2) => setTimeout(r2, 400));
}

const r = await envoyer('Runtime.evaluate', { expression: 'window.PNG', returnByValue: true });
const data = r.result?.result?.value;
if (!data) { console.error('Le rendu n\'a rien produit.'); ws.close(); ch.kill(); process.exit(1); }
writeFileSync('assets/icon-512.png', Buffer.from(data.split(',')[1], 'base64'));
console.log('assets/icon-512.png ecrit (512x512, marge 8 %).');
ws.close(); ch.kill();
