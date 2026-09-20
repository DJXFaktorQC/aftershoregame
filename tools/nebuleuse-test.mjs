// Les nébuleuses du plan profond sont-elles réellement peintes ?
//
// Le fond n'avait que des galaxies bleu-gris et l'univers paraissait terne.
// La configuration seule (COSMOS.fond.couleurs, .nebuleuses) ne prouve rien :
// tant que makeCouche ne la LIT pas, l'écran ne change pas d'un pixel. Ce
// test compte donc les dégradés réellement posés et vérifie leur couleur.

import { COSMOS } from '../src/config/balance.js';

// --- canevas espion ---------------------------------------------------------
// On enregistre les dégradés et leurs arrêts de couleur : c'est la seule
// trace observable d'une nébuleuse peinte.
const degrades = [];
let ellipses = 0;

function makeCtx() {
  const c = {
    _alpha: 1,
    save() {}, restore() {}, translate() {}, rotate() {},
    beginPath() {}, moveTo() {}, lineTo() {}, stroke() {}, arc() {},
    fillRect() {},
    fill() {},
    ellipse(x, y, rx, ry) { ellipses++; c._last = { x, y, rx, ry }; },
    createRadialGradient(x0, y0, r0, x1, y1, r1) {
      const d = { x: x1, y: y1, r: r1, couleurs: [], alpha: c._alpha };
      degrades.push(d);
      return { addColorStop(_, col) { d.couleurs.push(col); } };
    },
    createLinearGradient() { return { addColorStop() {} }; },
  };
  Object.defineProperty(c, 'globalAlpha', {
    get() { return c._alpha; },
    set(v) { c._alpha = v; },
  });
  return c;
}

const T = COSMOS.fond.tuile;
globalThis.document = {
  createElement: () => ({
    width: 0, height: 0,
    getContext: () => makeCtx(),
  }),
};
globalThis.window = { devicePixelRatio: 1, addEventListener() {} };

// Le module peint ses tuiles au chargement de la classe : on l'importe une
// fois le faux document en place.
const { Renderer } = await import('../src/render/Renderer.js');

const cv = { clientWidth: 420, clientHeight: 820, getContext: () => makeCtx(), style: {} };
new Renderer(cv);

// --- vérifications ----------------------------------------------------------
let ko = 0;
const ok = (cond, msg) => {
  console.log(`${cond ? 'ok  ' : 'ÉCHEC'} ${msg}`);
  if (!cond) ko++;
};

const palette = COSMOS.fond.couleurs.map((s) => s.toLowerCase());
const attendu = COSMOS.fond.nebuleuses;

// Un voile = 3 taches, chacune reportée sur les tuiles voisines qu'elle
// touche. Donc au moins 3 dégradés par nébuleuse, jamais moins.
const voiles = degrades.filter((d) => d.r > T * 0.2);
ok(voiles.length >= attendu * 3,
  `voiles peints : ${voiles.length} dégradés larges (≥ ${attendu * 3} attendus)`);

const teintes = new Set(
  voiles.flatMap((d) => d.couleurs.filter((s) => s.startsWith('#')).map((s) => s.toLowerCase())));
const horsPalette = [...teintes].filter((t) => !palette.includes(t));
ok(teintes.size > 0 && horsPalette.length === 0,
  `teintes issues de la palette : ${[...teintes].join(' ') || 'aucune'}`);

// Le voile doit s'éteindre sur le fond, sinon il laisse un bord net.
// `every` sur une liste vide répond vrai : on exige donc aussi des voiles,
// sans quoi l'absence totale de rendu passerait pour un succès.
const fondus = voiles.filter((d) => d.couleurs[d.couleurs.length - 1].includes('0)'));
ok(voiles.length > 0 && fondus.length === voiles.length,
  `voiles fondus dans le noir : ${fondus.length}/${voiles.length}`);

// Deux bornes, et la basse compte autant que la haute : un premier jet à
// 0,05 posait bien ses dégradés — le test passait — mais ne déplaçait le
// pixel que de 3 niveaux sur 255. Invisible. Sous 0,15 un voile ne se voit
// pas ; au-delà de 0,40 il rivalise avec le butin et les hostiles (§20.3).
const alphaMax = voiles.length ? Math.max(...voiles.map((d) => d.alpha)) : NaN;
const alphaMin = voiles.length ? Math.min(...voiles.map((d) => d.alpha)) : NaN;
ok(alphaMin >= 0.15 && alphaMax <= 0.40,
  `opacité : ${alphaMin.toFixed(3)} à ${alphaMax.toFixed(3)} (0.15 ≤ a ≤ 0.40)`);

// Le report aux bords : sans lui, la jointure des tuiles se lit comme une
// grille. Un voile large déborde forcément, donc des taches doivent être
// peintes CENTRÉES HORS de la tuile — c'est ça qu'on mesure, pas un simple
// décompte, qu'un doublement quelconque suffirait à satisfaire.
const dehors = voiles.filter((d) => d.x < 0 || d.x > T || d.y < 0 || d.y > T);
ok(dehors.length >= attendu * 2,
  `taches peintes hors tuile : ${dehors.length} (≥ ${attendu * 2}, débordement traité)`);

ok(ellipses > 0, `ellipses tracées : ${ellipses}`);

console.log(ko ? `\n${ko} échec(s)` : '\nnébuleuses : rendu vérifié');
process.exit(ko ? 1 : 0);
