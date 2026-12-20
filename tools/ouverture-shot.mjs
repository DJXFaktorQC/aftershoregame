/**
 * À quoi ressemble la dernière course ?
 *
 *   node tools/ouverture-shot.mjs
 *
 * ouverture-test.mjs prouve que la machine à états tourne. Il ne dit RIEN de
 * ce que le joueur voit — et « ça devrait vraiment être magnifique » est
 * justement une exigence d'image, pas de logique.
 *
 * On capture donc les quatre temps de la scène : la fête, le silence, les
 * vagues, le blanc. Et on mesure la couleur à l'écran, parce que « je trouve
 * ça beau » n'est pas une vérification.
 */
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const CDP = 9417;

const ch = spawn(CHROME, ['--headless=new', '--disable-gpu-sandbox', '--use-gl=swiftshader',
  '--window-size=420,900', `--remote-debugging-port=${CDP}`,
  '--user-data-dir=D:/DEV/Void Hauler Game/.chrome-ouv',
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

// Un joueur à l'étape 1, avec le HORNET prêté par l'histoire.
await cmd('Page.addScriptToEvaluateOnNewDocument', {
  source: `localStorage.setItem('voidhauler.save.v1', JSON.stringify({
    version: 1, credits: 0, ship: 'scout', ownedShips: ['scout'],
    pret: null, campagne: 0, introSeen: true,
  }));`,
});
await cmd('Page.reload', {});
await pause(3200);
await ev("document.querySelector('[data-intro-skip]')?.click()");
await pause(700);

let echecs = 0;
const verifier = (nom, ok, detail) => {
  if (ok) { console.log(`  ok   ${nom} — ${detail}`); return; }
  console.error(`  ÉCHEC ${nom} — ${detail}`);
  echecs++;
};

// Lancer l'étape 1 par le vrai chemin : l'écran d'histoire, « Y ALLER ».
await ev("document.getElementById('btn-camp').click()");
await pause(700);
await pause(1200);
// Passer le récit : ce test porte sur la scène d'ouverture jouée, pas sur
// le générique qui la précède (voir recit-shot.mjs).
await ev("window.VH?.recit?.actif ? window.VH.recit.terminer() : null");
await pause(2500);

const depart = await ev(`(() => {
  const g = window.VH?.game;
  return { ouverture: !!g?.ouverture?.active, phase: g?.ouverture?.phase,
           course: !!g?.race, coque: window.VH?.save?.data?.ship };
})()`);
verifier('la scène d\'ouverture est lancée', depart?.ouverture === true,
  `phase ${depart?.phase}, coque ${depart?.coque}`);
verifier('c\'est bien une course', depart?.course === true, 'parcours actif');

/**
 * Combien de couleur à l'écran, hors interface ?
 *
 * Le décor de fête doit se VOIR. On mesure l'écart au vide sur le haut de
 * l'écran, comme pour les nébuleuses : un ciel nu donne ~0, une planète
 * éclairée et une station allumée donnent beaucoup plus.
 */
const MESURE = `(() => {
  const cv = document.getElementById('game');
  const c = cv.getContext('2d');
  const d = c.getImageData(0, 0, cv.width, Math.floor(cv.height * 0.55)).data;
  const VIDE = [4, 16, 31];
  let n = 0, somme = 0, vifs = 0, pic = 0;
  for (let i = 0; i < d.length; i += 4) {
    const p = [d[i], d[i+1], d[i+2]];
    n++;
    const dist = Math.hypot(p[0]-VIDE[0], p[1]-VIDE[1], p[2]-VIDE[2]);
    somme += dist;
    if (dist > pic) pic = dist;
    if (dist >= 40) vifs++;
  }
  return { moyen: somme / n, pic, part: vifs / n };
})()`;

const capture = async (nom, titre) => {
  await cmd('Page.captureScreenshot', { format: 'png' });
  await pause(180);
  const s = await cmd('Page.captureScreenshot', { format: 'png' });
  writeFileSync(`tools/_ouv-${nom}.png`, Buffer.from(s.result.data, 'base64'));
  const m = await ev(MESURE);
  console.log(`  ${titre.padEnd(22)} écart moyen ${m.moyen.toFixed(1).padStart(6)}` +
    ` · pic ${String(Math.round(m.pic)).padStart(3)} · vif ${(m.part * 100).toFixed(1)} %`);
  return m;
};

console.log('\nles quatre temps de la scène');

// On capture la fête EN COURSE, pas à l'arrêt sur la ligne : le décompte
// masque l'écran et le décor n'a pas encore défilé. Deux portes suffisent
// pour être dans le vif, et le déclencheur est à la quatrième.
await ev("(() => { window.VH.game.race.countdown = 0; return true; })()");
await pause(300);
for (let i = 0; i < 2; i++) {
  await ev(`(() => {
    const g = window.VH.game, r = g.race;
    const p = r.course.gates[r.gate];
    if (p) { g.player.x = p.x; g.player.y = p.y; }
    return r.gate;
  })()`);
  await pause(420);
}
const fete = await capture('1-fete', 'LA FÊTE');

// Franchir les portes restantes jusqu'au déclencheur.
for (let i = 0; i <= 2; i++) {
  await ev(`(() => {
    const g = window.VH.game, r = g.race;
    const p = r.course.gates[r.gate];
    if (p) { g.player.x = p.x; g.player.y = p.y; }
    return r.gate;
  })()`);
  await pause(420);
}

const apresPorte = await ev("window.VH.game.ouverture.phase");
verifier('la porte du scénario a déclenché',
  apresPorte === 'silence' || apresPorte === 'onde', `phase ${apresPorte}`);
const silence = await capture('2-silence', 'LE SILENCE');

// Laisser venir les vagues.
await pause(2200);
const v1 = await capture('3-vague1', 'PREMIÈRE VAGUE');
await pause(2600);
const v2 = await capture('4-vague2', 'DEUXIÈME VAGUE');
await pause(2800);
const v3 = await capture('5-vague3', 'TROISIÈME VAGUE');

const etat = await ev(`(() => {
  const o = window.VH.game.ouverture;
  return { phase: o.phase, degats: o.degats(), fronts: o.fronts().length };
})()`);
console.log(`\n  état : ${etat?.phase} · dégâts ${etat?.degats} · ${etat?.fronts} front(s)`);

// Le blanc final.
await pause(9000);
const fin = await ev("window.VH.game.ouverture.phase");
const blanc = await capture('6-blanc', 'L\'ONDE LE PREND');
// Ce qui prend le relais : la VIDÉO de l'explosion, immédiatement. La scène
// d'ouverture ne laisse plus le joueur devant un écran blanc sans suite.
const releve = await ev(`(() => {
  const r = window.VH?.recit;
  return { bilan: !!r?.bilan, actif: !!r?.actif, etape: r?.etape?.id,
           video: !!r?._video, bouton: (r?.boutons() || [])[0]?.texte || '' };
})()`);
console.log(`  fin : phase ${fin}`);

ws.close(); ch.kill();

console.log('\nce que la mesure dit');
// La fête doit être NETTEMENT plus colorée qu'un ciel nu — c'est ce qu'on
// perd, il faut d'abord y croire.
verifier('la fête est riche en couleur', fete.moyen > 25,
  `écart moyen ${fete.moyen.toFixed(1)} (> 25 attendu)`);

// Mais pas un APLAT. Le premier jet couvrait 100 % de l'écran d'un seul
// bleu : la planète était si proche qu'on ne voyait plus qu'elle, et la
// mesure « riche en couleur » passait au vert sur une image illisible.
// Il faut du vide autour — c'est lui qui donne l'échelle.
verifier('mais ce n\'est pas un aplat', fete.part < 0.85,
  `${(fete.part * 100).toFixed(1)} % de l'écran en couleur vive (< 85 attendu)`);
// Et le décor doit mourir. On le lit sur les DÉGÂTS et non sur la couleur de
// l'écran : les vagues sont elles-mêmes colorées, si bien qu'au plus fort de
// la catastrophe l'image est plus vive que pendant la fête. Mesurer la
// couleur ici revenait à conclure que le monde s'illumine en mourant.
verifier('le décor est entièrement éteint à la fin', etat?.degats === 1,
  `dégâts ${etat?.degats} après la troisième vague`);
// Le blanc final saturait l'écran ; il enchaîne désormais sur la VIDÉO de
// l'explosion. La continuité voulue : la course balayée ne laisse plus le
// joueur devant un écran blanc sans suite. On vérifie donc que la scène est
// allée au bout et que quelque chose a pris le relais.
verifier('la scène va jusqu\'au bout', fin === 'fini' || fin === 'prise',
  `phase finale ${fin}`);
// Et le relais est pris : sans lui, le joueur reste devant un écran blanc
// sans savoir quoi faire.
verifier('quelque chose prend le relais', releve?.actif === true,
  releve?.actif ? `étape « ${releve.etape} »` : 'rien après l\'onde');
// Mais PAS un bilan. Un écran « OBJECTIF ATTEINT » s'intercalait ici et
// cassait net la catastrophe : on passait d'une fin du monde en cours à un
// tableau de résultats avec un bouton. « Quand ça explose et devient blanc,
// passe tout de suite à la vidéo. »
verifier('sans écran de bilan par-dessus', releve?.bilan === false,
  releve?.bilan ? `un bilan « ${releve.bouton} » coupe la scène` : 'aucun');
verifier('c\'est la vidéo de l\'explosion',
  releve?.etape === 'silence' && releve?.video === true,
  `étape « ${releve?.etape} », vidéo ${releve?.video}`);
verifier('aucune exception JavaScript', erreurs.length === 0,
  erreurs[0] || 'console propre');

console.log('\n  captures : tools/_ouv-1-fete.png … _ouv-6-blanc.png');
process.exit(echecs ? 1 : 0);
