// Convertit des PNG en WebP à la taille dont l'écran a réellement besoin.
// Les sources pleine résolution restent hors du dossier de build.
//
//   node tools/make-webp.mjs source.png=dest.webp:largeur [...]
//
// Sans argument, traite la liste par défaut ci-dessous.

import { spawn } from 'node:child_process';
import { writeFileSync, readFileSync, mkdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/usr/bin/google-chrome',
].find((p) => existsSync(p));

// [source, destination, largeur cible]. La largeur suit la taille d'affichage
// réelle, doublée pour les écrans haute densité.
const DEFAUT = [
  ['assets/scout.png', 'assets/ships/scout.webp', 400],
  ['assets/mule.png', 'assets/ships/mule.webp', 400],
  ['assets/hornet.png', 'assets/ships/hornet.webp', 400],
];

const args = process.argv.slice(2);
const JOBS = args.length
  ? args.map((a) => {
      const [paire, w] = a.split(':');
      const [src, dest] = paire.split('=');
      // Suffixe « :opaque » sur la largeur : aplatit sur le fond du jeu.
      // Par defaut la transparence est CONSERVEE — les portraits de vaisseaux
      // en dependent, et les aplatir en silence les casserait.
      const opaque = /opaque/i.test(w || '');
      return [src, dest, Number(String(w || 400).replace(/[^0-9]/g, '') || 400), opaque];
    })
  : DEFAUT;

const manquants = JOBS.filter(([s]) => !existsSync(join(ROOT, s)));
if (manquants.length) {
  console.error('Sources absentes :', manquants.map(([s]) => s).join(', '));
  process.exit(1);
}

const PORT = 5202;
const serveur = spawn('node', [join(ROOT, 'tools', 'serve.cjs')], {
  env: { ...process.env, PORT: String(PORT) }, stdio: 'ignore',
});
await new Promise((r) => setTimeout(r, 1200));

const src = JOBS.map(([s, , w, opaque]) => ({
  b64: readFileSync(join(ROOT, s)).toString('base64'), w, opaque: !!opaque,
  q: opaque ? 0.8 : 0.94,
}));
writeFileSync(join(ROOT, 'tools', '_webp.html'), `<body><script>
const SRC=${JSON.stringify(src)};
window.OUT=[];
(async()=>{
  for (const s of SRC) {
    const im=new Image();
    await new Promise(r=>{im.onload=r;im.src='data:image/png;base64,'+s.b64;});
    const c=document.createElement('canvas');
    c.width=s.w; c.height=Math.round(im.naturalHeight*(s.w/im.naturalWidth));
    document.body.appendChild(c);
    // { alpha: false } et non un simple remplissage : peindre un fond opaque
    // ne suffit pas, le canevas garde son canal alpha et le fichier reste
    // gonfle (mesure : 216 Ko malgre le fond).
    const x=c.getContext('2d',{alpha:!s.opaque});
    x.imageSmoothingEnabled=true; x.imageSmoothingQuality='high';
    // Fond OPAQUE quand la source n en a pas besoin : un decor plein cadre
    // garde sinon un canal alpha inutile, qui pesait ici 217 Ko contre 121
    // pour le garage. Les portraits de vaisseaux, eux, passent --alpha.
    if (s.opaque) { x.fillStyle='#04101f'; x.fillRect(0,0,c.width,c.height); }
    x.drawImage(im,0,0,c.width,c.height);
        // Qualite reglable : un decor plein cadre passe sous un voile sombre et
    // supporte 0,80 ; un portrait de vaisseau garde 0,94.
    window.OUT.push(c.toDataURL('image/webp', s.q || 0.94));
  }
  window.DONE=true;
})();
</script></body>`);

const CDP = 9363;
const profil = join(ROOT, '.chrome-webp');
const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu-sandbox',
  '--use-gl=swiftshader', `--remote-debugging-port=${CDP}`,
  `--user-data-dir=${profil}`,
  `http://localhost:${PORT}/tools/_webp.html`], { stdio: 'ignore' });

const fin = () => { try { chrome.kill(); } catch (e) {} try { serveur.kill(); } catch (e) {} };

try {
  let cible = null;
  for (let i = 0; i < 40 && !cible; i++) {
    await new Promise((r) => setTimeout(r, 500));
    try {
      const l = await fetch(`http://127.0.0.1:${CDP}/json/list`).then((r) => r.json());
      cible = l.find((x) => x.type === 'page' && x.url.includes('_webp'));
    } catch (e) { /* Chrome pas encore prêt */ }
  }
  if (!cible) throw new Error('Chrome n’a pas ouvert la page de conversion.');

  const ws = new WebSocket(cible.webSocketDebuggerUrl);
  let id = 0; const attente = new Map();
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data);
    if (m.id && attente.has(m.id)) { attente.get(m.id)(m); attente.delete(m.id); }
  });
  const envoyer = (method, params) => new Promise((res) => {
    const n = ++id; attente.set(n, res);
    ws.send(JSON.stringify({ id: n, method, params }));
  });
  await new Promise((r) => ws.addEventListener('open', r));
  await envoyer('Runtime.enable');

  let pret = false;
  for (let i = 0; i < 60; i++) {
    const r = await envoyer('Runtime.evaluate', { expression: 'window.DONE===true', returnByValue: true });
    if (r.result?.result?.value === true) { pret = true; break; }
    await new Promise((r2) => setTimeout(r2, 400));
  }
  if (!pret) throw new Error('La conversion ne s’est jamais terminée.');

  // Lecture par tranches : une seule évaluation tronque sans le signaler.
  const CHUNK = 8000;
  for (let i = 0; i < JOBS.length; i++) {
    const [s, dest, w] = JOBS[i];
    const lr = await envoyer('Runtime.evaluate', { expression: `window.OUT[${i}].length`, returnByValue: true });
    const n = lr.result?.result?.value || 0;
    let str = '';
    for (let k = 0; k < n; k += CHUNK) {
      const p = await envoyer('Runtime.evaluate', {
        expression: `window.OUT[${i}].slice(${k},${k + CHUNK})`, returnByValue: true,
      });
      str += p.result?.result?.value || '';
    }
    const buf = Buffer.from(str.slice(str.indexOf(',') + 1), 'base64');
    mkdirSync(dirname(join(ROOT, dest)), { recursive: true });
    writeFileSync(join(ROOT, dest), buf);
    const avant = readFileSync(join(ROOT, s)).length;
    console.log(`  ${dest.padEnd(28)} ${(avant / 1024).toFixed(0)} -> ${(buf.length / 1024).toFixed(0)} Ko`
      + `  (${w}px, alpha ${buf.toString('latin1', 12, 16) === 'VP8X' ? 'OUI' : 'non'})`);
  }
  ws.close();
} catch (e) {
  console.error('Échec :', e.message);
  process.exitCode = 1;
} finally {
  fin();
}
