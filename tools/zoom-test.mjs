/**
 * Verifie que la camera recule en course.
 *
 *   node tools/zoom-test.mjs
 *
 * A 345 u/s dans un cadre PORTRAIT, la vue normale ne montrait que 191 unites
 * de chaque cote du vaisseau : un asteroide entrant par le bord etait percute
 * en 0,55 s — moins que le temps de reaction humain. Le joueur ne pilotait
 * pas mal, il ne pouvait pas voir venir.
 */
import { spawn } from 'node:child_process';
const CDP = 9433;
const ch = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',
  ['--headless=new','--disable-gpu-sandbox','--use-gl=swiftshader','--window-size=420,900',
   `--remote-debugging-port=${CDP}`,'--user-data-dir=D:/DEV/Void Hauler Game/.chrome-zoom',
   'http://localhost:5173/index.html'], { stdio: 'ignore' });
let c = null;
for (let i = 0; i < 40 && !c; i++) {
  await new Promise((r) => setTimeout(r, 500));
  try {
    const l = await fetch(`http://127.0.0.1:${CDP}/json/list`).then((r) => r.json());
    c = l.find((x) => x.type === 'page' && x.url.includes('index'));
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
const ev = async (x) => {
  const r = await cmd('Runtime.evaluate',
    { expression: x, returnByValue: true, awaitPromise: true });
  if (r.result?.exceptionDetails) {
    console.error('  EXCEPTION :',
      String(r.result.exceptionDetails.exception?.description || '').slice(0, 160));
  }
  return r.result?.result?.value;
};
await new Promise((r) => ws.addEventListener('open', r));
await cmd('Runtime.enable');
await cmd('Emulation.setDeviceMetricsOverride', { width: 420, height: 900, deviceScaleFactor: 1, mobile: true });
// Attendre que le jeu soit reellement pret : une attente fixe suffisait
// parfois et parfois non, selon la charge de la machine.
for (let i = 0; i < 30; i++) {
  if (await ev('!!(window.VH && window.VH.cam)')) break;
  await new Promise((r) => setTimeout(r, 400));
}
await ev(`(()=>{const b=[...document.querySelectorAll('button')].find(x=>/PASSER|SKIP/i.test(x.textContent)); if(b)b.click();})()`);
await new Promise((r) => setTimeout(r, 1000));

let soucis = 0;
const mesure = async (nom) => {
  const m = await ev(`(() => {
    const V = window.VH;
    const z = V.cam.zoom;
    const vue = V.view;
    // Ce qu'on voit reellement, en unites de monde.
    const large = vue.w / z, haut = vue.h / z;
    // Le vaisseau n'a ses statistiques qu'une fois une run lancée : au menu,
    // stats est vide. On retombe sur la vitesse du Hornet, celle qui compte
    // pour la course.
    const vitesse = (V.game.player.stats && V.game.player.stats.maxSpeed) || 345;
    return JSON.stringify({
      zoom: Math.round(z * 100) / 100,
      large: Math.round(large), haut: Math.round(haut),
      lateral: +(large / 2 / vitesse).toFixed(2),
      vertical: +(haut / 2 / vitesse).toFixed(2),
    });
  })()`);
  const d = JSON.parse(m);
  console.log(`  ${nom.padEnd(12)} zoom ${String(d.zoom).padEnd(5)}`
    + ` vue ${d.large}x${d.haut}`
    + `  reaction lat. ${d.lateral}s  vert. ${d.vertical}s`);
  return d;
};

// Expedition : la vue serree est voulue, on ne fonce pas.
await ev("document.getElementById('btn-play').click()");
await new Promise((r) => setTimeout(r, 2000));
const expe = await mesure('expedition');

await ev("window.VH.game.abandonRun(); window.VH.screens.show('menu')");
await new Promise((r) => setTimeout(r, 600));

// Course : la camera doit reculer.
await ev(`(()=>{const V=window.VH;
  if(!V.save.data.ownedShips.includes('hornet')) V.save.data.ownedShips.push('hornet');
  V.save.save();})()`);
await ev("window.VH.screens.on.race('daily')");
await new Promise((r) => setTimeout(r, 2500));
const course = await mesure('course');

console.log('');
if (!(course.zoom < expe.zoom)) {
  console.log('  ECHEC la camera ne recule pas en course');
  soucis++;
}
// Le seuil : en dessous de 0,9 s, un joueur ne peut pas reagir de facon
// fiable a ce qui entre par le bord de l'ecran.
if (course.lateral < 0.9) {
  console.log(`  ECHEC reaction laterale de ${course.lateral}s — trop court`);
  soucis++;
}
// Et l'expedition ne doit PAS avoir change : sa vue serree est un choix.
if (Math.abs(expe.haut - 820) > 60) {
  console.log(`  ECHEC la vue d'expedition a change (${expe.haut} au lieu de ~820)`);
  soucis++;
}
ws.close(); ch.kill();
if (soucis) { console.error(`${soucis} probleme(s).`); process.exit(1); }
console.log('OK — la camera recule en course, le joueur voit venir.');
