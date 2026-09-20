// Courses — parcours d'obstacles chronométré (événements).
//
// Le circuit est produit par une graine dérivée de la DATE : tous les joueurs
// affrontent le même tracé le même jour, sans serveur ni synchronisation. Deux
// tentatives le même jour donnent exactement les mêmes obstacles, ce qui rend
// les temps comparables et donne envie de recommencer pour améliorer sa ligne.
//
// Pas de butin, pas de soute, pas de drones : du pilotage pur. Les drones
// poursuivent, donc ils rendraient chaque tentative différente.

import { RACE } from '../config/balance.js';
import { mulberry32, TAU, dist } from '../core/util.js';

/**
 * Graine du jour. Basée sur la date locale : le joueur voit changer le
 * parcours à minuit chez lui, pas à une heure arbitraire.
 */
export function dailySeed(now = new Date()) {
  const j = now.getFullYear() * 10000 + (now.getMonth() + 1) * 100 + now.getDate();
  return (j * 2654435761) >>> 0;      // dispersion : sans ça, deux jours
                                       // voisins donnent des tracés jumeaux
}

/** Graine de la semaine (lundi comme premier jour). */
export function weeklySeed(now = new Date()) {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const jour = (d.getDay() + 6) % 7;                 // 0 = lundi
  d.setDate(d.getDate() - jour);
  const j = d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
  return ((j * 40503) ^ 0x9e3779b9) >>> 0;
}

/** Identifiant lisible d'un parcours, pour savoir s'il a déjà été récompensé. */
export function raceId(kind, now = new Date()) {
  const s = kind === 'weekly' ? weeklySeed(now) : dailySeed(now);
  return `${kind}_${s}`;
}

/**
 * Construit le parcours : une suite de portes à franchir dans l'ordre, et les
 * obstacles semés autour du tracé.
 *
 * @param kind 'daily' | 'weekly' | 'ouverture'
 */
export function buildCourse(kind = 'daily', now = new Date()) {
  const weekly = kind === 'weekly';
  // La dernière course de l'histoire a une graine FIXE : c'est un moment de
  // récit, tout le monde doit courir le même tracé. Une graine du jour
  // aurait donné une scène d'ouverture différente à chaque joueur, et les
  // repères du décor — la station, la planète — ne tomberaient jamais au
  // bon endroit par rapport aux portes.
  const seed = kind === 'ouverture' ? 20770614
    : weekly ? weeklySeed(now) : dailySeed(now);
  const rng = mulberry32(seed);
  const nGates = weekly ? RACE.weeklyGates : RACE.gates;

  // Tracé : on avance par bonds en tournant progressivement. Un cap qui dérive
  // donne un circuit sinueux ; un cap aléatoire donnerait des demi-tours
  // impossibles à négocier.
  const gates = [];
  let x = 0, y = 0;
  let cap = rng() * TAU;
  for (let i = 0; i < nGates; i++) {
    // Virage borné : au-delà d'un quart de tour, le joueur ne voit plus la
    // porte suivante à l'écran et navigue à l'aveugle.
    cap += (rng() - 0.5) * 1.5;
    const d = RACE.spacing * (0.8 + rng() * 0.4);
    x += Math.cos(cap) * d;
    y += Math.sin(cap) * d;
    gates.push({ x, y, r: RACE.gateRadius, angle: cap, index: i });
  }

  // Obstacles semés le long du tracé, jamais dans une porte : le parcours
  // doit rester franchissable en pilotant bien.
  const asteroids = [];
  const mines = [];
  const nAst = Math.round(RACE.asteroids * (weekly ? 1.6 : 1));
  const nMin = Math.round(RACE.mines * (weekly ? 1.6 : 1));

  const semer = (liste, combien, rayonMin, rayonMax) => {
    let essais = 0;
    while (liste.length < combien && essais < combien * 40) {
      essais++;
      // On se place entre deux portes, puis on s'écarte du tracé.
      const seg = Math.floor(rng() * Math.max(1, gates.length - 1));
      const a = gates[seg];
      const b = gates[seg + 1] || gates[seg];
      const t = rng();
      const cx = a.x + (b.x - a.x) * t;
      const cy = a.y + (b.y - a.y) * t;
      const ang = rng() * TAU;
      const ecart = 60 + rng() * 320;
      const px = cx + Math.cos(ang) * ecart;
      const py = cy + Math.sin(ang) * ecart;
      const r = rayonMin + rng() * (rayonMax - rayonMin);

      // Jamais dans une porte, ni sur la ligne de départ.
      let libre = dist(px, py, 0, 0) > 260;
      for (const g of gates) {
        if (dist(px, py, g.x, g.y) < g.r + r + 30) { libre = false; break; }
      }
      if (!libre) continue;
      liste.push({ x: px, y: py, r, rot: rng() * TAU, vr: (rng() - 0.5) * 0.4 });
    }
  };

  semer(asteroids, nAst, 26, 62);
  semer(mines, nMin, 12, 12);

  return {
    kind,
    seed,
    id: raceId(kind, now),
    gates,
    asteroids,
    mines,
    // Longueur réelle du tracé : sert à afficher la distance et à calibrer.
    length: gates.reduce((a, g, i) => (
      i === 0 ? dist(0, 0, g.x, g.y) : a + dist(gates[i - 1].x, gates[i - 1].y, g.x, g.y)
    ), 0),
  };
}

/**
 * Palier atteint pour un temps donné. Renvoie null si même le bronze est
 * manqué — le joueur voit alors son temps et ce qu'il visait.
 */
export function tierFor(seconds, kind = 'daily') {
  const mult = kind === 'weekly' ? RACE.weeklyMultiplier : 1;
  // Du plus exigeant au plus accessible : on veut le MEILLEUR palier atteint.
  // Parcourus dans l'ordre du tableau (bronze d'abord), tout temps valide
  // renvoyait bronze — un tour à 50 s n'aurait jamais donné l'or.
  const echelle = RACE.tiers.slice().sort((a, b) => a.time - b.time);
  // La course de la semaine est plus longue : ses temps cibles suivent.
  const facteur = kind === 'weekly' ? RACE.weeklyGates / RACE.gates : 1;
  for (const t of echelle) {
    if (seconds <= t.time * facteur) {
      return { ...t, credits: Math.round(t.credits * mult) };
    }
  }
  return null;
}
