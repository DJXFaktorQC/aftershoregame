/**
 * Capture les quatre comptoirs du garage dans un vrai navigateur.
 *
 *   node tools/garage-shot.mjs
 *
 * boot-test verifie que chaque onglet porte ses commandes, mais pas qu'il
 * tient a l'ecran. Ici on mesure la hauteur reelle de chaque comptoir : le
 * garage a ete decoupe justement parce qu'une colonne unique devenait
 * interminable sur un telephone.
 */
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const CDP = 9389;
const H = 900;   // hauteur d'un S25 en gros

const ch = spawn(CHROME, ['--headless=new', '--disable-gpu-sandbox', '--use-gl=swiftshader',
  `--window-size=420,${H}`, `--remote-debugging-port=${CDP}`,
  '--user-data-dir=D:/DEV/Void Hauler Game/.chrome-garage',
  'http://localhost:5173/index.html'], { stdio: 'ignore' });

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
let id = 0; const att = new Map();
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id && att.has(m.id)) { att.get(m.id)(m); att.delete(m.id); }
});
const cmd = (methode, params) => new Promise((res) => {
  const n = ++id; att.set(n, res);
  ws.send(JSON.stringify({ id: n, method: methode, params }));
});
const ev = async (expr) => {
  const r = await cmd('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  return r.result?.result?.value;
};
await new Promise((r) => ws.addEventListener('open', r));
await cmd('Runtime.enable'); await cmd('Page.enable');
await new Promise((r) => setTimeout(r, 2500));

// Entrer dans le garage.
await ev("document.getElementById('btn-garage').click()");
await new Promise((r) => setTimeout(r, 600));

// Les libelles doivent tenir dans leur quart de barre. Un mot coupe ou qui
// deborde ne se verrait pas dans un test de structure.
const debord = await ev(`(() => {
  return [...document.querySelectorAll('.gtab')].map((b) => {
    const s = b.querySelector('span');
    return { t: s.textContent, deborde: s.scrollWidth > s.clientWidth + 1 };
  });
})()`);
const coupes = debord.filter((d) => d.deborde);
console.log('  libelles :', debord.map((d) => d.t).join(' · '),
  coupes.length ? `— COUPE: ${coupes.map((c) => c.t).join(', ')}` : '— tiennent');

const COMPTOIRS = ['dealer', 'parts', 'fuel', 'workshop'];
let souci = coupes.length;
for (const tab of COMPTOIRS) {
  await ev(`document.querySelector('[data-tab="${tab}"]').click()`);
  await new Promise((r) => setTimeout(r, 450));
  const m = await ev(`(() => {
    const b = document.getElementById('garage-body');
    const t = document.querySelector('[data-tab="${tab}"]');
    return { contenu: b.scrollHeight, cadre: b.clientHeight,
             actif: t.classList.contains('on'),
             titre: t.textContent.trim() };
  })()`);
  // Combien d'ecrans pour tout voir. Au-dela de 2, on a juste deplace le
  // probleme au lieu de le resoudre.
  const ecrans = (m.contenu / m.cadre).toFixed(2);
  const verdict = m.contenu <= m.cadre ? 'tient a l\'ecran'
    : ecrans <= 2 ? `${ecrans} ecrans` : `${ecrans} ECRANS — trop long`;
  console.log(`  ${m.titre.padEnd(12)} ${verdict}${m.actif ? '' : '  ONGLET NON ACTIF'}`);
  if (ecrans > 2 || !m.actif) souci++;
  await cmd('Page.captureScreenshot', { format: 'png' });   // premier rendu jete
  await new Promise((r) => setTimeout(r, 250));
  const s = await cmd('Page.captureScreenshot', { format: 'png' });
  writeFileSync(`tools/_garage-${tab}.png`, Buffer.from(s.result.data, 'base64'));
}
ws.close(); ch.kill();
if (souci) { console.error(`${souci} comptoir(s) a revoir.`); process.exit(1); }
console.log('Les quatre comptoirs tiennent.');
