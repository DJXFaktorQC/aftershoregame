// ---------------------------------------------------------------------------
// LE RÉCIT — des scènes animées, pas des pages à lire.
//
// Ce que remplaçait l'ancien écran : un titre, un cadre, un paragraphe, un
// bouton. Le joueur du jeu a nommé le défaut sans détour — « un texte, une
// image, un bouton pour continuer... c'est exactement ce que je n'aime pas ».
//
// Ici chaque chapitre est une SCÈNE qui bouge, avec le texte qui monte
// par-dessus, à la manière d'un générique. On ne lit pas l'histoire : elle
// se déroule pendant qu'on la regarde.
//
// Chaque décor est une fonction qui reçoit (ctx, view, t) et peint l'état du
// monde à cet instant. Tout est en mouvement lent : une dérive, une rotation,
// un scintillement — jamais une image fixe.
// ---------------------------------------------------------------------------

import { COLORS } from '../config/balance.js';
import { TAU, mulberry32 } from '../core/util.js';

/** Un « #rrggbb » en rgba() avec l'alpha voulu. */
function rgba(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/**
 * Le fond commun : des étoiles qui dérivent.
 *
 * Présent sous TOUTES les scènes. C'est lui qui donne le mouvement de base —
 * sans lui, un décor dont rien ne bouge redevient une illustration.
 */
function etoiles(ctx, view, t, vitesse = 14, teinte = '#d7f9ff') {
  const rng = mulberry32(9182);
  ctx.save();
  for (let i = 0; i < 90; i++) {
    const x = rng() * view.w;
    const base = rng() * view.h;
    // Elles descendent et se replient en haut : un défilement sans fin.
    const y = (base + t * vitesse * (0.4 + rng() * 1.2)) % (view.h + 40) - 20;
    const s = 0.6 + rng() * 1.8;
    ctx.globalAlpha = (0.18 + rng() * 0.5) * (0.6 + 0.4 * Math.sin(t * 2 + i));
    ctx.fillStyle = teinte;
    ctx.fillRect(x, y, s, s);
  }
  ctx.restore();
}

/** Une nébuleuse de fond, pour poser l'ambiance colorée du chapitre. */
function voile(ctx, view, t, teinte, cx, cy, r, alpha = 0.22) {
  const x = cx * view.w + Math.sin(t * 0.08) * 24;
  const y = cy * view.h + Math.cos(t * 0.06) * 18;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(teinte, alpha));
  g.addColorStop(0.55, rgba(teinte, alpha * 0.45));
  g.addColorStop(1, rgba(teinte, 0));
  ctx.save();
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, view.w, view.h);
  ctx.restore();
}

/** Un débris qui tourne lentement sur lui-même, à la dérive. */
function debris(ctx, x, y, r, rot, teinte, alpha = 0.5) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = teinte;
  ctx.beginPath();
  // Silhouette irrégulière : un polygone régulier se lit comme une icône.
  const n = 6;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * TAU;
    const rr = r * (0.55 + ((k * 37) % 10) / 18);
    const px = Math.cos(a) * rr, py = Math.sin(a) * rr;
    if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = alpha * 0.8;
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
}

/** Une planète, vue de loin, avec son limbe éclairé. */
function planete(ctx, x, y, r, corps, halo, vie = 1) {
  ctx.save();
  ctx.translate(x, y);

  const air = ctx.createRadialGradient(0, 0, r * 0.93, 0, 0, r * 1.16);
  air.addColorStop(0, rgba(halo, 0.30 * vie));
  air.addColorStop(1, rgba(halo, 0));
  ctx.fillStyle = air;
  ctx.beginPath(); ctx.arc(0, 0, r * 1.16, 0, TAU); ctx.fill();

  ctx.fillStyle = corps;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();

  const jour = ctx.createRadialGradient(-r * 0.4, -r * 0.4, r * 0.05, 0, 0, r * 1.2);
  jour.addColorStop(0, rgba(halo, 0.42 * vie));
  jour.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = jour;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();

  ctx.globalAlpha = 0.55 * vie;
  ctx.strokeStyle = halo;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(0, 0, r, Math.PI * 0.78, Math.PI * 1.92);
  ctx.stroke();
  ctx.restore();
}

/** Un anneau de station, intact ou en morceaux. */
function anneau(ctx, x, y, r, rot, teinte, brise = 0, fenetres = 28) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.strokeStyle = teinte;
  ctx.lineWidth = Math.max(4, r * 0.16);

  if (brise <= 0) {
    ctx.globalAlpha = 0.55;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.stroke();
  } else {
    // Quatre arcs qui s'écartent : la structure a cédé.
    ctx.globalAlpha = 0.42;
    for (let k = 0; k < 4; k++) {
      const a0 = k * (TAU / 4) + brise * 0.14;
      const a1 = a0 + TAU / 4 - brise * 0.4;
      ctx.beginPath();
      ctx.arc(0, 0, r + brise * 18 * (k % 2 ? 1 : -1), a0, a1);
      ctx.stroke();
    }
  }

  // Les fenêtres : c'est ce qui fait « habitée » plutôt que « structure ».
  const rng = mulberry32(551);
  for (let i = 0; i < fenetres; i++) {
    const a = (i / fenetres) * TAU;
    if (rng() < brise * 0.28) continue;      // éteinte
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = '#eaf8ff';
    ctx.fillRect(Math.cos(a) * r - 1.5, Math.sin(a) * r - 1.5, 3, 3);
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------
// LES SCÈNES, une par chapitre.
//
// Chacune reçoit (ctx, view, t) où t est le temps écoulé depuis le début du
// récit, en secondes. Rien n'est jamais immobile.
// ---------------------------------------------------------------------------

export const SCENES = {
  /** LA DERNIÈRE COURSE — la fête : planète, station pleine, vaisseaux. */
  fete(ctx, view, t) {
    voile(ctx, view, t, '#1f3a7a', 0.3, 0.35, view.h * 0.8, 0.28);
    voile(ctx, view, t, '#4a2a5e', 0.8, 0.7, view.h * 0.6, 0.20);
    etoiles(ctx, view, t, 10);

    // La planète, en bas, qui dérive très lentement vers la gauche.
    planete(ctx, view.w * 0.62 - t * 2.2, view.h * 1.02, view.h * 0.42,
      '#1b3a6b', '#5fb0ff', 1);

    // La station-anneau, intacte, qui tourne.
    anneau(ctx, view.w * 0.28 + Math.sin(t * 0.12) * 10, view.h * 0.26,
      view.w * 0.15, t * 0.09, '#7fd4ff', 0, 30);

    // Les vaisseaux spectateurs : ils traversent lentement.
    const rng = mulberry32(4021);
    for (let i = 0; i < 12; i++) {
      const base = rng() * view.w;
      const y = view.h * (0.15 + rng() * 0.6);
      const x = (base + t * (6 + rng() * 10)) % (view.w + 60) - 30;
      ctx.save();
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = '#9fd8ff';
      ctx.fillRect(x, y, 9, 3.5);
      // Feu de position clignotant.
      ctx.globalAlpha = Math.sin(t * 3 + i * 2) > 0.6 ? 0.95 : 0.15;
      ctx.fillStyle = i % 2 ? '#ff5a6e' : '#7dff9a';
      ctx.fillRect(x + 9, y, 3, 3);
      ctx.restore();
    }
  },

  /** LE SILENCE — après l'onde : des débris, une station morte. */
  silence(ctx, view, t) {
    voile(ctx, view, t, '#2a1030', 0.5, 0.4, view.h * 0.9, 0.30);
    etoiles(ctx, view, t, 6, '#9fb4c8');

    // La planète, éteinte. Presque noire — c'est le même monde qu'au
    // chapitre 1, et le contraste porte tout le propos.
    planete(ctx, view.w * 0.5, view.h * 1.08, view.h * 0.40,
      '#0a1220', '#2a4256', 0.12);

    // L'anneau brisé, au loin, qui dérive.
    anneau(ctx, view.w * 0.7, view.h * 0.2 + Math.sin(t * 0.1) * 8,
      view.w * 0.13, -t * 0.05, '#4a6a80', 1, 26);

    // Le champ de débris : dense, lent, omniprésent.
    const rng = mulberry32(7731);
    for (let i = 0; i < 26; i++) {
      const base = rng() * view.h;
      const x = rng() * view.w;
      const y = (base + t * (4 + rng() * 9)) % (view.h + 80) - 40;
      debris(ctx, x, y, 5 + rng() * 16, t * (0.1 + rng() * 0.3) + i,
        '#33404f', 0.55);
    }
  },

  /** RAMASSER — la survie : le vide, et ce qu'on y récupère. */
  survie(ctx, view, t) {
    voile(ctx, view, t, '#1c4a5e', 0.4, 0.5, view.h * 0.85, 0.24);
    etoiles(ctx, view, t, 12);

    // Des débris qui passent, et parmi eux du métal qui brille : c'est ce
    // qu'on vient chercher.
    const rng = mulberry32(3310);
    for (let i = 0; i < 22; i++) {
      const base = rng() * view.h;
      const x = rng() * view.w;
      const y = (base + t * (7 + rng() * 14)) % (view.h + 80) - 40;
      const precieux = rng() < 0.25;
      debris(ctx, x, y, 4 + rng() * 13, t * 0.2 + i,
        precieux ? '#2f5a52' : '#2c3642', 0.6);
      if (precieux) {
        ctx.save();
        ctx.globalAlpha = 0.35 + 0.35 * Math.sin(t * 2.4 + i);
        ctx.fillStyle = COLORS.loot || '#49e8ff';
        ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
        ctx.restore();
      }
    }
  },

  /** LA STATION — un refuge qui tient encore, éclairé. */
  station(ctx, view, t) {
    voile(ctx, view, t, '#17324f', 0.5, 0.45, view.h * 0.9, 0.26);
    etoiles(ctx, view, t, 8);

    // La station, grande et centrale : c'est le lieu du chapitre.
    anneau(ctx, view.w * 0.5, view.h * 0.42 + Math.sin(t * 0.14) * 12,
      view.w * 0.26, t * 0.07, '#49e8ff', 0, 40);

    // Halo d'accueil : elle est vivante.
    const g = ctx.createRadialGradient(
      view.w * 0.5, view.h * 0.42, 0, view.w * 0.5, view.h * 0.42, view.w * 0.5);
    g.addColorStop(0, rgba('#49e8ff', 0.12 + 0.04 * Math.sin(t * 1.1)));
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save(); ctx.fillStyle = g;
    ctx.fillRect(0, 0, view.w, view.h); ctx.restore();

    // Quelques vaisseaux qui rentrent au port.
    const rng = mulberry32(8890);
    for (let i = 0; i < 7; i++) {
      const p = ((t * 0.06) + rng()) % 1;
      const a = rng() * TAU;
      const d = view.w * (0.62 - p * 0.38);
      ctx.save();
      ctx.globalAlpha = 0.65;
      ctx.fillStyle = '#9fd8ff';
      ctx.fillRect(view.w * 0.5 + Math.cos(a) * d,
        view.h * 0.42 + Math.sin(a) * d * 0.75, 6, 2.5);
      ctx.restore();
    }
  },

  /** L'ABRI — le convoi : le fret qu'on emmène loin. */
  abri(ctx, view, t) {
    voile(ctx, view, t, '#2e4a1e', 0.35, 0.5, view.h * 0.85, 0.20);
    voile(ctx, view, t, '#1f3a7a', 0.75, 0.3, view.h * 0.6, 0.18);
    etoiles(ctx, view, t, 26);      // on file plus vite : c'est un transport

    // Le convoi : des cargos en file, vus de profil, qui traversent.
    for (let i = 0; i < 4; i++) {
      const x = ((t * 26 + i * 120) % (view.w + 260)) - 130;
      const y = view.h * (0.34 + i * 0.11);
      ctx.save();
      ctx.globalAlpha = 0.75 - i * 0.12;
      // Coque.
      ctx.fillStyle = '#4a5a3e';
      ctx.fillRect(x, y, 54, 17);
      // Conteneurs.
      ctx.fillStyle = '#9ad64a';
      for (let k = 0; k < 3; k++) ctx.fillRect(x + 6 + k * 15, y + 3, 11, 11);
      // Moteur.
      ctx.globalAlpha = 0.5 + 0.3 * Math.sin(t * 6 + i);
      ctx.fillStyle = '#ffb347';
      ctx.fillRect(x - 8, y + 6, 8, 5);
      ctx.restore();
    }
  },

  /** LE SIGNAL — quelque chose émet, au loin, dans les débris. */
  signal(ctx, view, t) {
    voile(ctx, view, t, '#3a1030', 0.55, 0.42, view.h * 0.9, 0.28);
    etoiles(ctx, view, t, 9, '#c8b4d0');

    const cx = view.w * 0.5, cy = view.h * 0.4;

    // Les ondes du signal : des anneaux qui s'ouvrent, sans fin. C'est
    // l'élément qui donne son nom au chapitre, il doit pulser.
    ctx.save();
    for (let k = 0; k < 4; k++) {
      const p = ((t * 0.42) + k * 0.25) % 1;
      ctx.globalAlpha = (1 - p) * 0.42;
      ctx.strokeStyle = COLORS.hot || '#ff3b9d';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, p * view.w * 0.62, 0, TAU);
      ctx.stroke();
    }
    // La source.
    ctx.globalAlpha = 0.6 + 0.4 * Math.sin(t * 4);
    ctx.fillStyle = COLORS.hot || '#ff3b9d';
    ctx.beginPath(); ctx.arc(cx, cy, 5, 0, TAU); ctx.fill();
    ctx.restore();

    // Des débris tout autour : le signal vient de nulle part.
    const rng = mulberry32(6612);
    for (let i = 0; i < 18; i++) {
      const base = rng() * view.h;
      const x = rng() * view.w;
      const y = (base + t * (3 + rng() * 7)) % (view.h + 80) - 40;
      debris(ctx, x, y, 5 + rng() * 14, t * 0.15 + i, '#2e2836', 0.5);
    }
  },
};

/** La scène d'un chapitre, ou un fond neutre si elle n'existe pas. */
export function scene(id) {
  return SCENES[id] || ((ctx, view, t) => {
    voile(ctx, view, t, '#1f3a7a', 0.5, 0.45, view.h * 0.8, 0.22);
    etoiles(ctx, view, t, 10);
  });
}
