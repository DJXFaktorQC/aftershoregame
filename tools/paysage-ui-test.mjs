/**
 * L'interface HORS-JEU exploite-t-elle la largeur en paysage PC ?
 *
 *   node tools/paysage-ui-test.mjs      (serveur de dev lancé : npm run dev)
 *
 * Le jeu (canvas) remplit déjà l'écran paysage, mais les menus HTML étaient
 * restés en colonne portrait 380px centrée dans du noir. Ce test ouvre Chrome
 * en 1280×720, va sur le menu puis le garage, et vérifie que chaque bloc
 * d'interface occupe la largeur sans déborder. Il capture une image pour l'œil.
 *
 * On s'appuie sur les mécanismes de debug réels : window.VH.screens et les
 * crochets d'URL de DEV (?screen=garage, ?credits=...).
 */
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const CDP = 9421;
const W = 1280, H = 720;

const ch = spawn(CHROME, ['--headless=new', '--disable-gpu-sandbox', '--use-gl=swiftshader',
  `--window-size=${W},${H}`, `--remote-debugging-port=${CDP}`,
  '--user-data-dir=D:/DEV/Void Hauler Game/.chrome-paysage-ui',
  'http://localhost:5173/index.html'], { stdio: 'ignore' });

let cible = null;
for (let i = 0; i < 40 && !cible; i++) {
  await new Promise((r) => setTimeout(r, 500));
  try {
    const l = await fetch(`http://127.0.0.1:${CDP}/json/list`).then((r) => r.json());
    cible = l.find((x) => x.type === 'page' && x.url.includes('index'));
  } catch { /* pas prêt */ }
}
if (!cible) { console.error('Chrome ne répond pas — serveur de dev lancé ?'); process.exit(1); }

const ws = new WebSocket(cible.webSocketDebuggerUrl);
let id = 0; const att = new Map(); const erreurs = [];
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id && att.has(m.id)) { att.get(m.id)(m); att.delete(m.id); }
  if (m.method === 'Runtime.exceptionThrown') {
    erreurs.push(m.params.exceptionDetails.exception?.description
      || m.params.exceptionDetails.text);
  }
});
const cmd = (me, p) => new Promise((res) => {
  const n = ++id; att.set(n, res);
  ws.send(JSON.stringify({ id: n, method: me, params: p }));
});
const ev = async (x) => {
  const r = await cmd('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true });
  if (r.result?.exceptionDetails) {
    return { __erreur: String(r.result.exceptionDetails.exception?.description || '').slice(0, 200) };
  }
  return r.result?.result?.value;
};
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

await new Promise((r) => ws.addEventListener('open', r));
await cmd('Runtime.enable'); await cmd('Page.enable');

// Un joueur qui a déjà vu l'intro et possède de quoi acheter : droit au menu.
await cmd('Page.addScriptToEvaluateOnNewDocument', {
  source: `localStorage.setItem('voidhauler.save.v1', JSON.stringify({
    version: 1, credits: 9000, ship: 'scout', ownedShips: ['scout'],
    pret: null, campagne: 0, introSeen: true,
  }));`,
});
await cmd('Page.reload', {});
await pause(2600);
await ev("document.querySelector('[data-intro-skip]')?.click()");
await pause(600);

let echecs = 0;
const verifier = (nom, ok, detail) => {
  if (ok) { console.log(`  ok   ${nom} — ${detail}`); return; }
  console.error(`  ÉCHEC ${nom} — ${detail}`);
  echecs++;
};

// === MENU ===================================================================
console.log('\n  — menu —');
const m = await ev(`(() => {
  const st = document.querySelector('#screen-menu > .stack');
  const r = st.getBoundingClientRect();
  const cs = getComputedStyle(st);
  const cols = cs.gridTemplateColumns === 'none'
    ? 1 : cs.gridTemplateColumns.trim().split(/\\s+/).length;
  return { blocW: r.width, iw: window.innerWidth,
           grille: cs.display === 'grid', cols,
           deborde: st.scrollHeight > st.clientHeight + 2 };
})()`);
verifier('le menu exploite la largeur', m.blocW / m.iw > 0.6, `ratio ${(m.blocW / m.iw).toFixed(2)}`);
verifier('le menu est en grille multi-colonnes', m.grille && m.cols >= 2, `display grid:${m.grille}, ${m.cols} colonnes`);
verifier('le menu ne déborde pas en hauteur', !m.deborde, `déborde:${m.deborde}`);

// Capture du menu.
{
  await cmd('Page.captureScreenshot', { format: 'png' });
  await pause(150);
  const s = await cmd('Page.captureScreenshot', { format: 'png' });
  writeFileSync('tools/_paysage-ui.png', Buffer.from(s.result.data, 'base64'));
}

// === GARAGE =================================================================
console.log('\n  — garage —');
await ev("window.VH.screens.renderGarage(); window.VH.screens.show('garage')");
await pause(300);

// Structure : chaque onglet est enveloppé dans un wrapper de classe `g-<tab>`,
// pour que le CSS puisse cibler chaque comptoir séparément (Task 3).
const g = await ev(`(() => {
  const body = document.getElementById('garage-body');
  const wrap = body.firstElementChild;
  return { classe: wrap ? wrap.className : null,
           aRuban: !!body.querySelector('.ships') };
})()`);
verifier('le corps du garage est enveloppé par onglet', /g-dealer/.test(g.classe || ''), `classe "${g.classe}"`);

// Toute la flotte est visible d'un coup (grille, plus de carrousel) : les 8
// vaisseaux sont tous présents, et le restent après un re-render (achat).
const flotte = await ev(`(() => {
  const n1 = document.querySelectorAll('#garage-body .ships .ship-card').length;
  window.VH.screens.renderGarage();
  const n2 = document.querySelectorAll('#garage-body .ships .ship-card').length;
  return { avant: n1, apres: n2 };
})()`);
verifier('toute la flotte est visible (8 vaisseaux, avant et après re-render)',
  flotte.avant === 8 && flotte.apres === 8, `${flotte.avant} → ${flotte.apres} cartes`);

// Mise en page de la concession : les VAISSEAUX en haut (ruban sur la largeur),
// la FICHE technique EN DESSOUS. Les deux blocs sont donc EMPILÉS (le 2e sous
// le bas du 1er), pas côte à côte. Le ruban doit exploiter la largeur.
const lay = await ev(`(() => {
  const body = document.getElementById('garage-body');
  const r = body.getBoundingClientRect();
  const blocs = body.querySelectorAll('.g-dealer > div');
  // Empilé = le 2e bloc (fiche) commence SOUS le bas du 1er (ruban).
  let empile = false;
  if (blocs.length >= 2) {
    const a = blocs[0].getBoundingClientRect(), b = blocs[1].getBoundingClientRect();
    empile = b.top >= a.bottom - 4;
  }
  // Le ruban (1er bloc) s'étale sur (presque) toute la largeur du corps.
  const ruban = blocs[0] ? blocs[0].getBoundingClientRect() : null;
  const rubanLarge = ruban ? ruban.width / r.width > 0.85 : false;
  const pic = body.querySelector('.ship-card .pic');
  const card = pic ? pic.closest('.ship-card') : null;
  const picR = pic && pic.getBoundingClientRect();
  const cardR = card && card.getBoundingClientRect();
  return { blocW: r.width, iw: window.innerWidth,
           deborde: body.scrollWidth > body.clientWidth + 2,
           empile, rubanLarge,
           nezDepasse: picR && cardR ? picR.top < cardR.top : false };
})()`);
verifier('le garage exploite la largeur', lay.blocW / lay.iw > 0.6, `ratio ${(lay.blocW / lay.iw).toFixed(2)}`);
verifier('la concession empile vaisseaux (haut) puis fiche (dessous)', lay.empile, `empilé:${lay.empile}`);
verifier('le ruban de vaisseaux occupe la largeur', lay.rubanLarge, `ruban large:${lay.rubanLarge}`);
verifier('le garage ne déborde pas en largeur', !lay.deborde, `déborde X:${lay.deborde}`);
verifier('le nez du vaisseau déborde toujours de sa carte', lay.nezDepasse, `pic.top<card.top:${lay.nezDepasse}`);

// Capture du garage.
{
  await cmd('Page.captureScreenshot', { format: 'png' });
  await pause(150);
  const s = await cmd('Page.captureScreenshot', { format: 'png' });
  writeFileSync('tools/_paysage-ui-garage.png', Buffer.from(s.result.data, 'base64'));
}

// Non-débordement VERTICAL à 720px sur l'onglet le plus chargé (PIÈCES :
// améliorations + modules). Le Review Focus du plan le désigne comme le cas à
// risque. #garage-body défile (overflow-y:auto), donc un léger dépassement ne
// coupe rien, mais la grille 2 colonnes doit tenir dans la hauteur sans forcer
// un ascenseur déraisonnable.
const vert = await ev(`(() => {
  const s = window.VH.screens;
  s.garageTab = 'parts';
  s.renderGarage();
  const body = document.getElementById('garage-body');
  const cs = getComputedStyle(body);
  const blocs = body.querySelectorAll('.g-parts > div');
  let cote = false;
  if (blocs.length >= 2) {
    const a = blocs[0].getBoundingClientRect(), b = blocs[1].getBoundingClientRect();
    cote = b.left > a.left + 40 && b.top < a.bottom;
  }
  const r = { scrollH: body.scrollHeight, clientH: body.clientHeight,
              coteACote: cote, overflowY: cs.overflowY };
  s.garageTab = 'dealer';  // on remet l'onglet par défaut pour la suite
  s.renderGarage();
  return r;
})()`);
// Le vrai garde-fou du Review Focus : la grille 2 colonnes TIENT (blocs côte à
// côte, donc pas de retour à une colonne unique géante), et le contenu reste
// ATTEIGNABLE — un corps de garage est `overflow-y:auto`, il DOIT défiler quand
// un onglet est chargé, il ne coupe jamais. On vérifie donc la mise en page et
// le défilement, pas l'absence de tout dépassement (qui nierait le rôle du
// conteneur défilant). Une explosion verticale (> 2× la zone) signalerait une
// mise en page cassée, pas un simple défilement.
verifier('PIÈCES répartit ses deux blocs côte à côte', vert.coteACote, `côte à côte:${vert.coteACote}`);
verifier('le corps du garage défile (contenu chargé jamais coupé)',
  vert.overflowY === 'auto' || vert.overflowY === 'scroll', `overflow-y:${vert.overflowY}`);
verifier('PIÈCES garde une mise en page saine (pas de colonne géante)',
  vert.scrollH <= vert.clientH * 2, `scroll ${vert.scrollH} / visible ${vert.clientH}`);

// === AUTRES ÉCRANS ==========================================================
// On vérifie le dé-bridage sur #screen-pause : son `.stack` a des boutons
// statiques en HTML (REPRENDRE/ABANDONNER), donc mesurable sans jouer une run,
// contrairement à #screen-result rempli en JS. Les écrans à liste (chasse,
// convoi) sont couverts en non-régression par leurs propres tests.
console.log('\n  — autres écrans —');
const pause2 = await ev(`(() => {
  const sc = document.getElementById('screen-pause');
  const st = sc.querySelector('.stack');
  const cs = getComputedStyle(st);
  const wasHidden = sc.classList.contains('hidden');
  sc.classList.remove('hidden');
  const r = st.getBoundingClientRect();
  const btn = st.querySelector('.btn');
  const bR = btn && btn.getBoundingClientRect();
  if (wasHidden) sc.classList.add('hidden');
  return { maxW: cs.maxWidth, blocW: r.width,
           btnPleineLargeur: bR && r.width ? bR.width / r.width > 0.95 : false };
})()`);
verifier("la pause n'est plus bridée à 380px", pause2.maxW !== '380px', `max-width ${pause2.maxW}`);
verifier("les boutons de pause ne s'étirent pas sur tout", !pause2.btnPleineLargeur,
  `btn pleine largeur:${pause2.btnPleineLargeur}`);

// === GRAND ÉCRAN ============================================================
// Sur un moniteur large (1600×900), le menu doit rester BORNÉ : ni étiré sur
// toute la largeur (illisible), ni resté en colonne étroite (du vide noir).
// On redimensionne la vue via CDP et on re-mesure sans relancer Chrome.
console.log('\n  — grand écran (1600×900) —');
await cmd('Emulation.setDeviceMetricsOverride', {
  width: 1600, height: 900, deviceScaleFactor: 1, mobile: false,
});
await ev("window.VH.screens.show('menu'); window.dispatchEvent(new Event('resize'))");
await pause(400);
const large = await ev(`(() => {
  const st = document.querySelector('#screen-menu > .stack');
  const r = st.getBoundingClientRect();
  return { ratio: r.width / window.innerWidth, iw: window.innerWidth };
})()`);
verifier('le menu reste borné sur grand écran',
  large.ratio >= 0.4 && large.ratio <= 0.95,
  `ratio ${large.ratio.toFixed(2)} (écran ${large.iw}px)`);
{
  await cmd('Page.captureScreenshot', { format: 'png' });
  await pause(150);
  const s = await cmd('Page.captureScreenshot', { format: 'png' });
  writeFileSync('tools/_paysage-ui-large.png', Buffer.from(s.result.data, 'base64'));
}
await cmd('Emulation.clearDeviceMetricsOverride', {});

// === MONDE VIVANT SOUS LES ÉCRANS DE FIN ====================================
// On reste dans le jeu : les écrans de fin de run (résultat, panne sèche,
// accueil) ne couvrent plus le monde — l'ATTRACT (station qui tourne) se
// dessine derrière, comme au menu. coversWorld ne doit donc PLUS les couvrir,
// et showsAttract doit être vrai pour eux. Seule l'intro reste couvrante.
console.log('\n  — monde vivant sous les écrans de fin —');
const monde = await ev(`(() => {
  const s = window.VH.screens;
  const etat = (ecran) => { s.show(ecran); return {
    coversWorld: s.coversWorld, showsAttract: s.showsAttract,
    canvasVisible: getComputedStyle(document.querySelector('canvas')).visibility !== 'hidden',
  }; };
  const out = {
    result: etat('result'), stranded: etat('stranded'), welcome: etat('welcome'),
    intro: etat('intro'), menu: etat('menu'),
  };
  s.show('menu');
  return out;
})()`);
verifier('résultat : attract derrière, canvas visible, non couvert',
  !monde.result.coversWorld && monde.result.showsAttract && monde.result.canvasVisible,
  JSON.stringify(monde.result));
verifier('panne sèche : attract derrière, canvas visible, non couvert',
  !monde.stranded.coversWorld && monde.stranded.showsAttract && monde.stranded.canvasVisible,
  JSON.stringify(monde.stranded));
verifier('accueil : attract derrière, canvas visible, non couvert',
  !monde.welcome.coversWorld && monde.welcome.showsAttract && monde.welcome.canvasVisible,
  JSON.stringify(monde.welcome));
verifier("l'intro reste couvrante (scène plein écran)",
  monde.intro.coversWorld && !monde.intro.showsAttract,
  JSON.stringify(monde.intro));

verifier('aucune exception JavaScript', erreurs.length === 0, erreurs[0] || 'console propre');

ws.close(); ch.kill();
console.log('\n  captures : tools/_paysage-ui.png · tools/_paysage-ui-garage.png · tools/_paysage-ui-large.png');
process.exit(echecs ? 1 : 0);
