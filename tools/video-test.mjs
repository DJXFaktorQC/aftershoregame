/**
 * La vidéo de récit se joue-t-elle, et le texte reste-t-il lisible ?
 *
 *   node tools/video-test.mjs
 *
 * L'étape d'ouverture a une vraie vidéo derrière son texte. Deux risques :
 *
 *   1. Qu'elle ne se joue pas — fichier absent du build, codec refusé,
 *      lecture automatique bloquée. L'écran serait alors noir, ou figé sur
 *      une seule image.
 *   2. Qu'elle se joue TROP BIEN : une vidéo est bien plus lumineuse qu'une
 *      scène peinte, et le texte du récit s'y noie. Mesuré, l'objectif
 *      disparaissait sur le disque éclairé de la planète.
 *
 * On vérifie donc les deux : que l'image CHANGE, et que le texte ressort.
 */
import { spawn } from 'node:child_process';
import { writeFileSync, rmSync, existsSync } from 'node:fs';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const CDP = 9439;
const PROFIL = 'D:/DEV/Void Hauler Game/.chrome-video';
try { rmSync(PROFIL, { recursive: true, force: true }); } catch { /* absent */ }

let echecs = 0;
const verifier = (nom, ok, detail) => {
  if (ok) { console.log(`  ok   ${nom} — ${detail}`); return; }
  console.error(`  ÉCHEC ${nom} — ${detail}`);
  echecs++;
};

// Les fichiers doivent exister AVANT de lancer quoi que ce soit : sans eux,
// le test mesurerait la scène de repli en croyant juger la vidéo.
//
// C'est bien `explosion.mp4` : la vidéo a été déplacée de l'étape « fete »
// vers « silence », pour qu'elle joue APRÈS la course. Ce test pointait
// encore une ancienne vidéo d'intro, depuis supprimée — il gardait donc un
// œil sur un fichier mort pendant que la vraie vidéo n'était surveillée par
// personne.
verifier('la vidéo est dans le dépôt',
  existsSync('assets/story/explosion.mp4'), 'assets/story/explosion.mp4');
// Le son est un fichier SÉPARÉ : la vidéo est muette de force (condition de
// l'autoplay mobile), donc l'explosion ne s'entend que par ce mp3.
verifier('le son de l\'explosion est dans le dépôt',
  existsSync('assets/story/explosion.mp3'), 'assets/story/explosion.mp3');

const ch = spawn(CHROME, ['--headless=new', '--disable-gpu-sandbox', '--use-gl=swiftshader',
  // Sans ce drapeau, Chrome refuse la lecture sans geste de l'utilisateur et
  // le test mesurerait le repli — pas la vidéo.
  '--autoplay-policy=no-user-gesture-required',
  '--window-size=420,900', `--remote-debugging-port=${CDP}`,
  `--user-data-dir=${PROFIL}`,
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
      || m.params.exceptionDetails.text || 'exception');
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
await cmd('Page.addScriptToEvaluateOnNewDocument', {
  source: `localStorage.setItem('voidhauler.save.v1', JSON.stringify({
    version: 1, credits: 0, ship: 'scout', ownedShips: ['scout'],
    pret: null, campagne: 1, introSeen: true,
  }));`,
});
await cmd('Page.reload', {});
await pause(3200);
await ev("document.querySelector('[data-intro-skip]')?.click()");
await pause(800);

// Le serveur sert-il bien les fichiers ?
const servie = await ev(
  "fetch('./assets/story/explosion.mp4',{method:'HEAD'}).then(r=>r.status).catch(()=>0)");
verifier('le serveur la livre', servie === 200, `HTTP ${servie}`);
const servieSon = await ev(
  "fetch('./assets/story/explosion.mp3',{method:'HEAD'}).then(r=>r.status).catch(()=>0)");
verifier('le serveur livre le son', servieSon === 200, `HTTP ${servieSon}`);

// --- ouvrir le récit --------------------------------------------------------
await ev("document.getElementById('btn-camp').click()");
await pause(3500);

const etat = await ev(`(() => {
  const r = window.VH?.recit, v = r?._video;
  return { recit: !!r?.actif, aVideo: !!v, pret: v ? v.pret : null };
})()`);
verifier('le récit est lancé', etat?.recit === true, `actif ${etat?.recit}`);
verifier('une vidéo est attachée à l\'étape', etat?.aVideo === true,
  etat?.aVideo ? 'chargée' : 'aucune vidéo');
verifier('elle a décodé une image', etat?.pret === true,
  etat?.pret ? 'prête' : 'pas encore décodée — le repli serait affiché');

/**
 * Empreinte du HAUT de l'écran, là où le texte ne passe pas encore.
 *
 * On ne peut pas comparer l'image entière : le texte qui monte la fait
 * changer à lui seul, et une vidéo complètement figée passerait au vert.
 * C'est l'erreur commise sur recit-shot au premier jet.
 */
const EMPREINTE = `(() => {
  const cv = document.getElementById('game');
  const c = cv.getContext('2d');
  const d = c.getImageData(0, 0, cv.width, Math.floor(cv.height * 0.18)).data;
  let h = 0;
  for (let i = 0; i < d.length; i += 53 * 4) {
    h = (h * 31 + d[i] + d[i+1] * 7 + d[i+2] * 13) >>> 0;
  }
  return h;
})()`;

// --- la CINÉMATIQUE joue seule ----------------------------------------------
// Le reproche du joueur : « elle tourne en loop, c'est zéro crédible ». Une
// vidéo d'événement qui se rejoue sans fin derrière du texte n'est plus un
// événement, c'est un fond d'écran. Elle doit donc jouer SEULE — plein
// écran, sans texte, une seule fois — puis laisser la place au récit.
console.log('\nelle joue seule, en plein écran');
const cine = await ev(`(() => {
  const r = window.VH?.recit;
  return { cinema: r?.cinema === true, defile: r?.defile ?? -1 };
})()`);
verifier('la cinématique prend l\'écran', cine?.cinema === true,
  cine?.cinema ? 'aucun texte par-dessus' : 'le texte monte déjà');
verifier('le texte n\'a pas commencé', cine?.defile === 0,
  `défilement à ${cine?.defile}`);
// Et elle NE BOUCLE PAS. On le lit sur l'élément vidéo lui-même plutôt que
// d'attendre la fin de la lecture : `loop` à vrai est la cause exacte du
// défaut, et l'attribut ne ment pas.
const boucle = await ev(`(() => {
  const v = window.VH?.recit?._video?.element;
  return v ? v.loop : null;
})()`);
verifier('elle ne tourne pas en boucle', boucle === false,
  boucle === null ? 'aucun élément vidéo' : `loop = ${boucle}`);

// --- LE SON DE L'EXPLOSION ---------------------------------------------------
// La vidéo est muette par obligation : un navigateur mobile refuse de lancer
// seule une vidéo sonore, et c'est `muted` qui achète l'autoplay. Une
// explosion silencieuse ne vaut rien — le son vient donc d'un mp3 joué en
// parallèle. On vérifie qu'il existe, qu'il vise le bon fichier, et qu'il
// AVANCE : un élément audio créé mais refusé resterait à zéro.
console.log('\nle son de l\'explosion accompagne la vidéo');
const audio = await ev(`(() => {
  const s = window.VH?.recit?._video?.son;
  if (!s) return { existe: false };
  return { existe: true, src: s.src || '', muet: s.muted, boucle: s.loop,
           t: s.currentTime };
})()`);
verifier('un élément audio est attaché', audio?.existe === true,
  audio?.existe ? 'présent' : 'aucun son — la vidéo serait muette');
verifier('il pointe le bon fichier',
  typeof audio?.src === 'string' && audio.src.includes('explosion.mp3'),
  audio?.src ? audio.src.split('/').pop() : 'aucune source');
verifier('il n\'est pas muet', audio?.muet === false, `muted = ${audio?.muet}`);
verifier('il ne tourne pas en boucle', audio?.boucle === false,
  `loop = ${audio?.boucle}`);
// On mesure l'AVANCE, pas la position. Le récit a été lancé quelques
// secondes plus tôt, donc le curseur est déjà loin de zéro : un simple
// « > 0,15 » passerait au vert sur un son bloqué à 3 s qui ne bouge plus.
// C'est la différence entre deux relevés qui prouve la lecture.
const t0Son = Number(audio?.t ?? -1);
await pause(1000);
const t1Son = Number(await ev('window.VH?.recit?._video?.son?.currentTime ?? -1'));
const avance = t1Son - t0Son;
verifier('la lecture avance vraiment', avance > 0.5,
  `curseur ${t0Son.toFixed(2)} s → ${t1Son.toFixed(2)} s (+${avance.toFixed(2)} s)`);

console.log('\nla vidéo joue vraiment');
const e1 = await ev(EMPREINTE);
await pause(900);
const e2 = await ev(EMPREINTE);
await pause(900);
const e3 = await ev(EMPREINTE);
verifier('l\'image change au fil du temps', e1 !== e2 && e2 !== e3,
  `trois empreintes (${e1}, ${e2}, ${e3})`);

// --- la vidéo SE VOIT, et le texte reste lisible ----------------------------
// Deux exigences qui tirent en sens inverse. Un premier jet posait un voile
// à 82 % « pour protéger le texte » : la vidéo devenait une ambiance floue,
// et le joueur du jeu l'a dit sans détour — « pourquoi tu caches la vidéo
// derrière un voile à 80 % ». On mesure donc LES DEUX.
// Attendre la fin du TRANSIT avant de mesurer : pendant qu'il s'écoule, le
// texte n'est encore qu'à quelques pour cent d'opacité. Une première version
// mesurait 3 pixels de texte et accusait le rendu.
for (let i = 0; i < 40; i++) {
  const reste = await ev('window.VH?.recit?.transit ?? 0');
  if (!reste) break;
  await pause(150);
}
await pause(400);

console.log('\nla vidéo se voit et le texte reste lisible');
const lis = await ev(`(() => {
  const cv = document.getElementById('game');
  const c = cv.getContext('2d');
  const d = c.getImageData(0, 0, cv.width, cv.height).data;
  let clairs = 0, somme = 0, n = 0, pic = 0;
  for (let i = 0; i < d.length; i += 4) {
    const l = 0.2126*d[i] + 0.7152*d[i+1] + 0.0722*d[i+2];
    if (l > 185) clairs++;          // pixels de texte
    else { somme += l; n++; if (l > pic) pic = l; }   // l'image derrière
  }
  return { clairs, fond: n ? somme / n : 0, pic };
})()`);
verifier('du texte clair est peint', lis?.clairs > 400,
  `${lis?.clairs} pixels de texte`);
// L'image doit RESPIRER : un fond uniformément noir signifie qu'on l'a
// noyée. On demande des zones franchement éclairées — la planète, la
// station, les feux d'artifice.
verifier('la vidéo n\'est pas noyée sous un voile', lis?.pic > 110,
  `zone la plus claire à ${Math.round(lis?.pic)} de luminance (> 110 attendu)`);
// Et elle ne doit pas non plus tout envahir : au-delà, le texte se perd
// même avec son contour.
verifier('sans envahir l\'écran', lis?.fond < 120,
  `luminance moyenne ${Math.round(lis?.fond)} (< 120 attendu)`);

await cmd('Page.captureScreenshot', { format: 'png' });
await pause(250);
const s = await cmd('Page.captureScreenshot', { format: 'png' });
writeFileSync('tools/_video.png', Buffer.from(s.result.data, 'base64'));

// --- l'image prend le relais ------------------------------------------------
// La vidéo montre la catastrophe ; l'image montre ce qu'elle a laissé, et
// sert de décor au texte. Sans elle, le récit reprenait sur la dernière
// image de la vidéo — utilisable, mais on ne choisit pas ce qu'elle contient.
console.log('\nl\'image prend le relais après la cinématique');
const relais = await ev(`(() => {
  const r = window.VH?.recit;
  return { image: !!r?._image, prete: r?._image ? r._image.pret : null,
           cinemaFinie: r?.cinema === false, transit: r?.transit };
})()`);
verifier('une image de fond est chargée', relais?.image === true,
  relais?.image ? 'chargée' : 'aucune image');
verifier('elle est décodée', relais?.prete === true,
  relais?.prete ? 'prête' : 'pas encore');
verifier('la cinématique a rendu la main', relais?.cinemaFinie === true,
  relais?.cinemaFinie ? 'le texte peut monter' : 'toujours en cinématique');
// Le passage n'est pas une coupure franche : la vidéo tremble et s'efface
// pendant que l'image et le texte apparaissent dessous. Une bascule nette
// se lisait comme un changement d'écran, pas comme une suite.
verifier('le transit est consommé', relais?.transit === 0,
  `transit à ${relais?.transit}`);

// --- la vidéo s'arrête quand on quitte --------------------------------------
// Une vidéo qui continue de décoder en arrière-plan coûte de la batterie.
console.log('\nelle s\'arrête quand le récit se termine');
// On garde une prise sur l'élément audio AVANT de terminer : après, le récit
// ne le référence plus, et on ne pourrait pas vérifier qu'il s'est tu.
await ev('window.__son = window.VH?.recit?._video?.son || null');
await ev('window.VH.recit.terminer()');
await pause(600);
const apres = await ev('!!window.VH?.recit?._video');
verifier('la vidéo est libérée', apres === false,
  apres ? 'elle tourne encore' : 'libérée');
// Le son doit se taire avec elle : passer le récit pendant l'explosion
// laissait sinon la détonation courir sur l'écran suivant.
const sonCoupe = await ev('window.__son ? window.__son.paused : null');
verifier('le son est coupé', sonCoupe === true,
  sonCoupe === null ? 'aucun son à vérifier' : `paused = ${sonCoupe}`);

verifier('aucune exception JavaScript', erreurs.length === 0,
  erreurs[0] || 'console propre');

ws.close(); ch.kill();
console.log('\n  capture : tools/_video.png');
console.log(echecs ? `\n${echecs} échec(s)` : '\nOK — la vidéo joue et le texte reste lisible.');
process.exit(echecs ? 1 : 0);
