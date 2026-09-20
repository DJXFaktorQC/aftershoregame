// Silhouettes vectorielles rétro (§20.3) : lisibilité avant réalisme.

import { TAU } from '../core/util.js';
import { drawSprite } from './sprites.js';

const DARK = 'rgba(4,16,31,0.82)';

function poly(ctx, pts, r) {
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) {
    const x = pts[i][0] * r, y = pts[i][1] * r;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function line(ctx, x1, y1, x2, y2, r) {
  ctx.beginPath();
  ctx.moveTo(x1 * r, y1 * r);
  ctx.lineTo(x2 * r, y2 * r);
  ctx.stroke();
}

const DEBRIS_SHAPES = {
  box(ctx, r) {
    poly(ctx, [[-0.9, -0.7], [0.9, -0.7], [0.9, 0.7], [-0.9, 0.7]], r);
    ctx.fill(); ctx.stroke();
    line(ctx, -0.9, -0.25, 0.9, -0.25, r);
    line(ctx, 0, -0.7, 0, 0.7, r);
  },
  bigbox(ctx, r) {
    poly(ctx, [[-1, -0.62], [1, -0.62], [1, 0.62], [-1, 0.62]], r);
    ctx.fill(); ctx.stroke();
    line(ctx, -0.45, -0.62, -0.45, 0.62, r);
    line(ctx, 0.1, -0.62, 0.1, 0.62, r);
    line(ctx, 0.6, -0.62, 0.6, 0.62, r);
  },
  battery(ctx, r) {
    poly(ctx, [[-0.55, -0.95], [0.55, -0.95], [0.55, 0.95], [-0.55, 0.95]], r);
    ctx.fill(); ctx.stroke();
    poly(ctx, [[-0.22, -1.15], [0.22, -1.15], [0.22, -0.95], [-0.22, -0.95]], r);
    ctx.stroke();
    line(ctx, -0.55, 0.2, 0.55, 0.2, r);
    line(ctx, -0.55, -0.3, 0.55, -0.3, r);
  },
  panel(ctx, r) {
    poly(ctx, [[-1, -0.34], [1, -0.34], [1, 0.34], [-1, 0.34]], r);
    ctx.fill(); ctx.stroke();
    for (let i = -2; i <= 2; i++) line(ctx, i * 0.36, -0.34, i * 0.36, 0.34, r);
    line(ctx, -1, 0, 1, 0, r);
  },
  antenna(ctx, r) {
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.85, -1.9, 1.9);
    ctx.fill(); ctx.stroke();
    line(ctx, 0, 0, -0.95, 0, r);
    ctx.beginPath();
    ctx.arc(-r * 0.95, 0, r * 0.16, 0, TAU);
    ctx.stroke();
  },
  hull(ctx, r) {
    poly(ctx, [[-1, -0.5], [-0.2, -0.92], [0.9, -0.45], [1, 0.35], [0.1, 0.95], [-0.78, 0.6]], r);
    ctx.fill(); ctx.stroke();
    line(ctx, -0.5, -0.6, -0.35, 0.7, r);
    line(ctx, 0.3, -0.7, 0.45, 0.6, r);
  },
  pod(ctx, r) {
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.95, r * 0.72, 0, 0, TAU);
    ctx.fill(); ctx.stroke();
    ctx.beginPath();
    ctx.arc(r * 0.32, 0, r * 0.28, 0, TAU);
    ctx.stroke();
    line(ctx, -0.9, -0.35, -0.5, -0.35, r);
  },
  engine(ctx, r) {
    poly(ctx, [[-0.48, -0.9], [0.48, -0.9], [0.92, 0.9], [-0.92, 0.9]], r);
    ctx.fill(); ctx.stroke();
    line(ctx, -0.62, 0.35, 0.62, 0.35, r);
    line(ctx, -0.52, -0.2, 0.52, -0.2, r);
    ctx.beginPath();
    ctx.arc(0, 0.9 * r, r * 0.5, Math.PI, TAU);
    ctx.stroke();
  },
  drone(ctx, r) {
    poly(ctx, [[-0.45, -0.45], [0.45, -0.45], [0.45, 0.45], [-0.45, 0.45]], r);
    ctx.fill(); ctx.stroke();
    line(ctx, -0.45, -0.45, -1, -1, r);
    line(ctx, 0.45, -0.45, 1, -1, r);
    line(ctx, -0.45, 0.45, -1, 0.95, r);
    line(ctx, 0.45, 0.45, 1, 0.95, r);
  },
  sat(ctx, r) {
    poly(ctx, [[-0.32, -0.55], [0.32, -0.55], [0.32, 0.55], [-0.32, 0.55]], r);
    ctx.fill(); ctx.stroke();
    poly(ctx, [[-1, -0.4], [-0.36, -0.4], [-0.36, 0.4], [-1, 0.4]], r);
    ctx.stroke();
    poly(ctx, [[0.36, -0.4], [1, -0.4], [1, 0.4], [0.36, 0.4]], r);
    ctx.stroke();
    line(ctx, -0.75, -0.4, -0.75, 0.4, r);
    line(ctx, 0.75, -0.4, 0.75, 0.4, r);
  },
  sci(ctx, r) {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      const x = Math.cos(a) * r, y = Math.sin(a) * r;
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.42, 0, TAU);
    ctx.stroke();
  },
  // Coffre militaire : coins renforcés, deux sangles et un cadenas central.
  // La grille régulière d'avant en faisait un jumeau de la caisse ordinaire.
  mil(ctx, r) {
    poly(ctx, [[-0.85, -0.7], [0.85, -0.7], [0.85, 0.7], [-0.85, 0.7]], r);
    ctx.fill(); ctx.stroke();
    line(ctx, -0.45, -0.7, -0.45, 0.7, r);
    line(ctx, 0.45, -0.7, 0.45, 0.7, r);
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        poly(ctx, [[sx * 0.85, sy * 0.7], [sx * 0.55, sy * 0.7],
                   [sx * 0.85, sy * 0.4]], r);
        ctx.fill(); ctx.stroke();
      }
    }
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.2, 0, TAU);
    ctx.fill(); ctx.stroke();
  },
  // Vue de profil : la cuvette penchée en avant et le réservoir dressé
  // derrière. De face elle passait pour un champignon.
  toilet(ctx, r) {
    // Le pied d'abord, puis la cuvette par-dessus : dessiné dans l'autre
    // ordre, les contours se chevauchaient et brouillaient la silhouette.
    poly(ctx, [[-0.34, 0.05], [0.3, 0.05], [0.42, 1], [-0.46, 1]], r);
    ctx.fill(); ctx.stroke();
    // Réservoir dressé à l'arrière
    poly(ctx, [[0.34, -1], [0.95, -1], [0.95, -0.1], [0.34, -0.1]], r);
    ctx.fill(); ctx.stroke();
    // Cuvette : large ovale penché vers l'avant
    ctx.beginPath();
    ctx.ellipse(-0.18 * r, -0.28 * r, r * 0.66, r * 0.4, -0.12, 0, TAU);
    ctx.fill(); ctx.stroke();
    // Lunette
    ctx.beginPath();
    ctx.ellipse(-0.18 * r, -0.28 * r, r * 0.36, r * 0.2, -0.12, 0, TAU);
    ctx.stroke();
  },

  // Borne-fontaine : corps trapu, chapeau bombé et les deux bouches
  // latérales. C'est le chapeau et les bras qui la distinguent d'une pile.
  hydrant(ctx, r) {
    poly(ctx, [[-0.42, -0.45], [0.42, -0.45], [0.5, 0.95], [-0.5, 0.95]], r);
    ctx.fill(); ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -r * 0.45, r * 0.44, Math.PI, TAU);
    ctx.fill(); ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -r * 0.88, r * 0.15, 0, TAU);
    ctx.stroke();
    // Bouches latérales
    poly(ctx, [[-0.85, -0.2], [-0.42, -0.2], [-0.42, 0.16], [-0.85, 0.16]], r);
    ctx.fill(); ctx.stroke();
    poly(ctx, [[0.42, -0.2], [0.85, -0.2], [0.85, 0.16], [0.42, 0.16]], r);
    ctx.fill(); ctx.stroke();
    line(ctx, -0.5, 0.55, 0.5, 0.55, r);
  },

  // Décapotable vue de dessus : capot long, habitacle ouvert, quatre roues
  // qui débordent. Elle partageait la forme du cargo perdu.
  car(ctx, r) {
    poly(ctx, [[-1, -0.36], [-0.72, -0.46], [0.7, -0.46], [1, -0.28],
               [1, 0.28], [0.7, 0.46], [-0.72, 0.46], [-1, 0.36]], r);
    ctx.fill(); ctx.stroke();
    // Habitacle ouvert : le creux qui dit « décapotable ».
    poly(ctx, [[-0.5, -0.3], [0.16, -0.3], [0.16, 0.3], [-0.5, 0.3]], r);
    ctx.stroke();
    // Pare-brise couché vers l'avant
    line(ctx, 0.16, -0.3, 0.38, -0.2, r);
    line(ctx, 0.16, 0.3, 0.38, 0.2, r);
    for (const [x, y] of [[-0.62, -0.56], [0.52, -0.56], [-0.62, 0.42], [0.52, 0.42]]) {
      poly(ctx, [[x, y], [x + 0.26, y], [x + 0.26, y + 0.14], [x, y + 0.14]], r);
      ctx.fill(); ctx.stroke();
    }
  },
};

export function drawDebris(ctx, item, fx) {
  ctx.save();
  ctx.translate(item.x, item.y);

  // Sprite s'il existe, tracé vectoriel sinon. Le halo coloré est conservé
  // dans les deux cas : le dessin dit QUOI c'est, la couleur dit ce que ça
  // vaut — c'est elle qui porte la lisibilité de la ressource.
  if (fx) {
    ctx.shadowBlur = item.beamed > 0 ? 16 : 7;
    ctx.shadowColor = item.color;
  }
  // Le sprite tourne par changement de case, pas par rotation du canvas :
  // c'est ce qui fait glisser la lumière sur le volume. Le tracé vectoriel,
  // lui, a besoin de la rotation du contexte.
  if (item.debrisId && drawSprite(ctx, item.debrisId, item.r, item.rot)) {
    ctx.shadowBlur = 0;
    ctx.restore();
    drawLootGlow(ctx, item);
    return;
  }

  ctx.rotate(item.rot);
  ctx.lineWidth = 2;
  ctx.strokeStyle = item.color;
  ctx.fillStyle = DARK;
  (DEBRIS_SHAPES[item.shape] || DEBRIS_SHAPES.box)(ctx, item.r);
  ctx.shadowBlur = 0;
  ctx.restore();
  drawLootGlow(ctx, item);
}

/**
 * Cœur lumineux pulsant, commun au sprite et au tracé vectoriel : c'est le
 * signe universel « ça se ramasse ». Les obstacles et les hostiles n'en ont
 * jamais — c'est ce qui les distingue au premier coup d'œil.
 */
function drawLootGlow(ctx, item) {
  ctx.save();
  ctx.translate(item.x, item.y);
  ctx.fillStyle = item.color;
  ctx.globalAlpha = 0.45 + Math.sin(performance.now() * 0.006 + item.r) * 0.22
    + Math.min(0.25, item.tier * 0.07);
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(2.2, item.r * (0.14 + item.tier * 0.02)), 0, TAU);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.restore();
}

// --- vaisseaux -------------------------------------------------------------
const SHIP_SHAPES = {
  scout: [[1, 0], [-0.55, -0.75], [-0.25, 0], [-0.55, 0.75]],
  mule: [[1, -0.35], [1, 0.35], [0.2, 0.95], [-0.85, 0.85], [-0.6, 0], [-0.85, -0.85], [0.2, -0.95]],
  hornet: [[1.25, 0], [-0.35, -0.55], [-0.7, -0.25], [-0.45, 0], [-0.7, 0.25], [-0.35, 0.55]],
};

/**
 * Gyrophares des vaisseaux de police.
 *
 * Deux feux sur les flancs, bleu et rouge, qui alternent — jamais allumés
 * ensemble. C'est cette alternance qui fait lire « police » : deux points
 * fixes bicolores passeraient pour de simples feux de position.
 *
 * Dessiné par-dessus la coque et non intégré à l'image du vaisseau : ça vit,
 * et ça marche quelle que soit la coque pilotée en patrouille.
 */
function gyrophares(ctx, r, time, fx) {
  // ~1,4 cycle par seconde : assez lent pour qu'on distingue les deux
  // couleurs, assez rapide pour l'urgence.
  const bleu = Math.sin(time * 9) > 0;
  // Bien écartés et posés en arrière des ailes : collés au fuselage, les deux
  // feux se chevauchaient avec le cockpit et on ne lisait qu'un point.
  const feux = [
    { dx: -r * 0.45, dy: -r * 0.95, on: bleu, c: '#3399ff' },
    { dx: -r * 0.45, dy: r * 0.95, on: !bleu, c: '#ff2020' },
  ];
  for (const f of feux) {
    ctx.globalAlpha = f.on ? 1 : 0.18;
    if (fx && f.on) { ctx.shadowBlur = 16; ctx.shadowColor = f.c; }
    ctx.fillStyle = f.c;
    ctx.beginPath();
    ctx.arc(f.dx, f.dy, r * 0.26, 0, TAU);
    ctx.fill();
    // Halo large sur le feu allumé : à la taille où le vaisseau est vu, le
    // point seul se perdait dans le décor. C'est le halo qui porte le signal.
    if (f.on) {
      ctx.globalAlpha = 0.3;
      ctx.beginPath();
      ctx.arc(f.dx, f.dy, r * 0.62, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.shadowBlur = 0;
  }
  ctx.globalAlpha = 1;
}

/**
 * Traînée de réacteur, à la couleur de la lignée.
 *
 * Sa longueur suit la poussée réelle : à l'arrêt il ne reste qu'une lueur aux
 * tuyères, à pleine accélération le trait s'étire loin derrière. C'est ce lien
 * avec le pilotage qui la rend lisible — une traînée de longueur fixe ne
 * dirait rien de ce que fait le vaisseau.
 *
 * Dessinée AVANT la coque pour passer dessous, et en « lighter » pour que les
 * traînées se cumulent au lieu de se masquer.
 */
function trainee(ctx, r, poussee, teinte, fx) {
  if (!(poussee > 0.02)) return;
  // Deux tuyères, écartées comme sur les portraits.
  const long = r * (1.1 + poussee * 2.6);
  const larg = r * 0.26;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  if (fx) { ctx.shadowBlur = 12; ctx.shadowColor = teinte; }
  for (const dy of [-r * 0.42, r * 0.42]) {
    const g = ctx.createLinearGradient(-r * 0.55, 0, -r * 0.55 - long, 0);
    g.addColorStop(0, teinte);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.globalAlpha = 0.34 + poussee * 0.4;
    ctx.beginPath();
    ctx.moveTo(-r * 0.55, dy - larg);
    ctx.lineTo(-r * 0.55 - long, dy);
    ctx.lineTo(-r * 0.55, dy + larg);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Radar de patrouille : un anneau de secteurs autour du vaisseau.
 *
 * Dessiné dans le repère du VAISSEAU, donc il tourne avec lui : le secteur du
 * haut est toujours « devant ». Sans ça, le joueur devrait convertir
 * mentalement une direction absolue en direction relative, en plein combat.
 *
 * Les secteurs vides ne sont pas dessinés du tout. Un anneau complet en
 * permanence deviendrait un élément de décor qu'on cesse de voir ; ici, le
 * moindre arc allumé attire l'œil parce qu'il est l'exception.
 */
function radar(ctx, r, zones, fx) {
  const n = zones.length;
  const pas = TAU / n;
  const rInt = r * 2.1;
  const rExt = r * 2.75;
  ctx.save();
  for (let i = 0; i < n; i++) {
    const z = zones[i];
    if (z.f <= 0.02) continue;
    // Le secteur 0 est centré sur l'avant : on recule d'un demi-secteur.
    const debut = i * pas - pas / 2;
    const fin = debut + pas;
    const teinte = z.kind === 'drone' ? '#ff7a3d' : '#ff2020';
    // L'opacité porte la distance : à peine visible au loin, franc au
    // contact. C'est ce qui dit « ça approche » sans chiffre ni jauge.
    ctx.globalAlpha = 0.18 + z.f * 0.62;
    ctx.strokeStyle = teinte;
    ctx.lineWidth = r * 0.3;
    if (fx) { ctx.shadowBlur = 10 * z.f; ctx.shadowColor = teinte; }
    ctx.beginPath();
    // Léger retrait de chaque côté : des secteurs jointifs formeraient un
    // anneau continu où l'on ne distinguerait plus les directions.
    ctx.arc(0, 0, (rInt + rExt) / 2, debut + 0.06, fin - 0.06);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawShip(ctx, x, y, heading, r, shipId, color, fx, flash,
  police, time, poussee, teinte, zonesRadar) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(heading);

  if (teinte) trainee(ctx, r, poussee || 0, teinte, fx);
  if (zonesRadar) radar(ctx, r, zonesRadar, fx);

  if (drawSprite(ctx, 'ship-' + shipId, r * 1.5)) {
    // Voile rouge sur le sprite au moment de l'impact : sans elle, les dégâts
    // ne se verraient plus une fois le vectoriel remplacé.
    if (flash > 0) {
      ctx.globalAlpha = Math.min(0.55, flash * 2.2);
      ctx.fillStyle = '#ff4d6d';
      ctx.beginPath(); ctx.arc(0, 0, r * 1.15, 0, TAU); ctx.fill();
      ctx.globalAlpha = 1;
    }
    if (police) gyrophares(ctx, r, time || 0, fx);
    ctx.restore();
    return;
  }

  ctx.lineWidth = 2.4;
  ctx.strokeStyle = flash > 0 ? '#ffffff' : color;
  ctx.fillStyle = flash > 0 ? 'rgba(255,90,120,0.65)' : 'rgba(6,22,44,0.9)';
  if (fx) { ctx.shadowBlur = 14; ctx.shadowColor = flash > 0 ? '#ff4d6d' : color; }
  poly(ctx, SHIP_SHAPES[shipId] || SHIP_SHAPES.scout, r);
  ctx.fill(); ctx.stroke();
  ctx.shadowBlur = 0;
  // cockpit
  ctx.fillStyle = '#49e8ff';
  ctx.globalAlpha = 0.85;
  ctx.beginPath();
  ctx.arc(r * 0.25, 0, r * 0.17, 0, TAU);
  ctx.fill();
  ctx.globalAlpha = 1;
  if (police) gyrophares(ctx, r, time || 0, fx);
  ctx.restore();
}

// Obstacle : masse minérale brune, mate, SANS lueur ni cœur. Doit se lire
// comme du décor solide — jamais comme quelque chose à ramasser.
export function drawAsteroid(ctx, a, fx) {
  ctx.save();
  ctx.translate(a.x, a.y);
  ctx.rotate(a.rot);
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = a.hitFlash > 0 ? '#ffffff' : '#96785c';
  ctx.fillStyle = 'rgba(38,29,22,0.94)';
  ctx.beginPath();
  const n = a.pts.length;
  for (let i = 0; i < n; i++) {
    const ang = (i / n) * TAU;
    const rr = a.r * a.pts[i];
    const x = Math.cos(ang) * rr, y = Math.sin(ang) * rr;
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  }
  ctx.closePath();
  ctx.fill(); ctx.stroke();

  // Cratères : texture rocheuse, renforce la lecture « masse solide ».
  ctx.globalAlpha = 0.4;
  ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(-a.r * 0.3, -a.r * 0.25, a.r * 0.2, 0, TAU); ctx.stroke();
  ctx.beginPath(); ctx.arc(a.r * 0.34, a.r * 0.18, a.r * 0.13, 0, TAU); ctx.stroke();
  ctx.beginPath(); ctx.arc(a.r * 0.05, -a.r * 0.45, a.r * 0.09, 0, TAU); ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.restore();
}

/** Anneau d'alerte commun à tous les hostiles : le signal « ça te tue ». */
function hostileRing(ctx, r, pulse, fx) {
  ctx.save();
  ctx.strokeStyle = '#ff2020';
  ctx.globalAlpha = 0.30 + pulse * 0.45;
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 5]);
  if (fx) { ctx.shadowBlur = 12; ctx.shadowColor = '#ff2020'; }
  ctx.beginPath();
  ctx.arc(0, 0, r * (1.85 + pulse * 0.22), 0, TAU);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

export function drawMine(ctx, m, fx) {
  // Une mine neutralisée par une contre-mesure perd son rouge et son anneau :
  // le joueur doit voir d'un coup d'œil qu'il peut passer.
  const off = m.armed > 0;
  const blink = off ? 0.15 : 0.5 + 0.5 * Math.sin(m.blink * 7);
  const col = off ? '#4a6b86' : '#ff2020';
  ctx.save();
  ctx.translate(m.x, m.y);
  if (!off) hostileRing(ctx, m.r, blink, fx);
  ctx.rotate(m.rot);
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = col;
  ctx.fillStyle = off ? 'rgba(14,24,36,0.9)' : 'rgba(46,6,6,0.92)';
  if (fx && !off) { ctx.shadowBlur = 8 + blink * 14; ctx.shadowColor = col; }
  ctx.beginPath();
  ctx.arc(0, 0, m.r, 0, TAU);
  ctx.fill(); ctx.stroke();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * m.r, Math.sin(a) * m.r);
    ctx.lineTo(Math.cos(a) * m.r * 1.55, Math.sin(a) * m.r * 1.55);
    ctx.stroke();
  }
  ctx.shadowBlur = 0;
  ctx.fillStyle = off
    ? 'rgba(74,107,134,0.55)'
    : `rgba(255,${Math.round(30 + blink * 90)},${Math.round(30 + blink * 60)},${0.55 + blink * 0.45})`;
  ctx.beginPath();
  ctx.arc(0, 0, m.r * 0.38, 0, TAU);
  ctx.fill();
  ctx.restore();
}

export function drawDrone(ctx, d, fx) {
  const chasing = d.state === 'chase';
  const t = performance.now() * 0.006;
  ctx.save();
  ctx.translate(d.x, d.y);
  // Anneau permanent : un drone reste hostile même en patrouille, il ne faut
  // jamais le confondre avec un débris récupérable.
  hostileRing(ctx, d.r, chasing ? 0.5 + 0.5 * Math.sin(t * 2.2) : 0.12, fx);
  ctx.rotate(d.heading);
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = d.hitFlash > 0 ? '#ffffff' : (chasing ? '#ff2020' : '#ff7a3d');
  ctx.fillStyle = 'rgba(38,8,8,0.92)';
  if (fx) { ctx.shadowBlur = chasing ? 16 : 8; ctx.shadowColor = ctx.strokeStyle; }
  poly(ctx, [[1, 0], [0.1, -0.8], [-0.85, -0.5], [-0.5, 0], [-0.85, 0.5], [0.1, 0.8]], d.r);
  ctx.fill(); ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.fillStyle = chasing ? '#ff2020' : '#ff7a3d';
  ctx.beginPath();
  ctx.arc(d.r * 0.35, 0, d.r * 0.22, 0, TAU);
  ctx.fill();
  ctx.restore();
}

export function drawStation(ctx, t, fx) {
  const R = 150;
  ctx.save();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#49e8ff';
  if (fx) { ctx.shadowBlur = 18; ctx.shadowColor = '#49e8ff'; }

  // anneau d'amarrage
  ctx.globalAlpha = 0.35;
  ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.stroke();
  ctx.globalAlpha = 0.15;
  ctx.beginPath(); ctx.arc(0, 0, R * 0.72, 0, TAU); ctx.stroke();
  ctx.globalAlpha = 1;

  // structure
  ctx.rotate(t * 0.16);
  ctx.lineWidth = 3;
  ctx.fillStyle = 'rgba(6,26,48,0.95)';
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    const x = Math.cos(a) * R * 0.42, y = Math.sin(a) * R * 0.42;
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  }
  ctx.closePath(); ctx.fill(); ctx.stroke();

  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + t * 0.05;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * R * 0.42, Math.sin(a) * R * 0.42);
    ctx.lineTo(Math.cos(a) * R * 0.74, Math.sin(a) * R * 0.74);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(Math.cos(a) * R * 0.74, Math.sin(a) * R * 0.74, 9, 0, TAU);
    ctx.fill(); ctx.stroke();
  }

  ctx.rotate(-t * 0.16);
  ctx.shadowBlur = 0;
  // feux d'approche
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    const on = (Math.floor(t * 3) + i) % 12 < 3;
    ctx.fillStyle = on ? '#ffcc00' : 'rgba(255,204,0,0.18)';
    ctx.beginPath();
    ctx.arc(Math.cos(a) * R, Math.sin(a) * R, 3.2, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}
