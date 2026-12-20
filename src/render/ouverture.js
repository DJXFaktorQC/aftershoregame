// ---------------------------------------------------------------------------
// LA DERNIÈRE COURSE — le décor de la scène d'ouverture.
//
// « L'espace était magnifique, des colonies alliées, la course est une fête. »
// C'est ce qu'on perd à la fin de l'étape, donc il faut d'abord y croire.
//
// Tout est peint au canvas, dans le jeu, en plein écran — pas d'illustration
// de bande dessinée. Une image fixe RACONTE la fête ; ici on la traverse.
//
// Les formes vivent dans les coordonnées du MONDE et défilent avec la caméra :
// la planète doit grandir quand on descend vers elle, sinon elle se lit comme
// un papier peint collé à l'écran.
// ---------------------------------------------------------------------------

import { OUVERTURE } from '../config/balance.js';
import { TAU, mulberry32 } from '../core/util.js';

/**
 * Un « #rrggbb » de la configuration, en rgba() avec l'alpha voulu.
 *
 * Les dégradés ont besoin d'une couleur transparente à leurs extrémités, et
 * les teintes vivent en hexadécimal dans balance.js. Sans cette conversion,
 * le dégradé recevait une couleur invalide et ne peignait rien du tout.
 */
function rgba(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/**
 * La planète : un croissant éclairé, une atmosphère, et des villes.
 *
 * Énorme et débordant de l'écran — une planète qu'on voit en entier ressemble
 * à une bille. C'est le débordement qui donne l'échelle.
 *
 * @param degats 0 = intacte, 1 = l'onde a tout éteint
 */
export function peindrePlanete(ctx, t, degats = 0, cam = null) {
  const P = OUVERTURE.planete;
  const vie = 1 - degats;

  ctx.save();
  // Parallaxe : on ANNULE une partie du déplacement de la caméra, si bien
  // que l'objet ne défile qu'à une fraction de la vitesse du monde. Sans ça,
  // le décor sortait du champ dès la première porte — le parcours descend de
  // 11 000 unités, le joueur s'en éloigne à 400 u/s.
  if (cam) ctx.translate(cam.x * (1 - P.parallaxe), cam.y * (1 - P.parallaxe));
  ctx.translate(P.x, P.y);

  // L'atmosphère, au-delà du limbe : c'est elle qui fait « monde » plutôt
  // que « disque ». Peinte en premier, tout le reste passe devant.
  const air = ctx.createRadialGradient(0, 0, P.r * 0.94, 0, 0, P.r * 1.13);
  air.addColorStop(0, `rgba(95,176,255,${0.34 * vie})`);
  air.addColorStop(0.5, `rgba(95,176,255,${0.13 * vie})`);
  air.addColorStop(1, 'rgba(95,176,255,0)');
  ctx.fillStyle = air;
  ctx.beginPath();
  ctx.arc(0, 0, P.r * 1.13, 0, TAU);
  ctx.fill();

  // Le corps. Il s'assombrit avec l'onde : un monde balayé ne garde pas sa
  // couleur, et c'est le contraste avec la fête qui fait sentir la perte.
  ctx.fillStyle = P.corps;
  ctx.beginPath();
  ctx.arc(0, 0, P.r, 0, TAU);
  ctx.fill();
  if (degats > 0) {
    ctx.globalAlpha = degats * 0.72;
    ctx.fillStyle = '#050a14';
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  // Les villes, côté NUIT (en bas à droite ici) : des points chauds semés
  // en amas, jamais en grille — une grille se lit comme une texture, pas
  // comme des villes.
  const rng = mulberry32(4242);
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, P.r, 0, TAU);
  ctx.clip();
  for (let i = 0; i < P.villes; i++) {
    // Amas : une graine, puis quelques lumières autour.
    const a = rng() * TAU;
    const d = Math.sqrt(rng()) * P.r;
    const cx = Math.cos(a) * d, cy = Math.sin(a) * d;
    // Côté nuit seulement : la lumière du jour les noierait.
    if (cx - cy < P.r * 0.15) continue;
    const n = 2 + Math.floor(rng() * 5);
    for (let k = 0; k < n; k++) {
      const px = cx + (rng() - 0.5) * 110;
      const py = cy + (rng() - 0.5) * 110;
      // Elles scintillent doucement, et meurent avec l'onde.
      const clignote = 0.55 + 0.45 * Math.sin(t * 1.6 + i * 2.3 + k);
      ctx.globalAlpha = clignote * 0.75 * vie;
      ctx.fillStyle = P.villeTeinte;
      ctx.fillRect(px, py, 3.5, 3.5);
    }
  }
  ctx.restore();

  // Le croissant éclairé, par-dessus : un dégradé décalé vers la source de
  // lumière. Sans lui le disque reste plat.
  // L'onde éteint le jour presque entièrement : à 0,35 de plancher, la
  // planète restait franchement bleue après la troisième vague et le monde
  // n'avait pas l'air mort. Un monde balayé doit s'assombrir pour de bon.
  const clarte = 0.08 + 0.92 * vie;
  const jour = ctx.createRadialGradient(
    -P.r * 0.45, -P.r * 0.45, P.r * 0.05, 0, 0, P.r * 1.25);
  jour.addColorStop(0, `rgba(120,190,255,${0.75 * clarte})`);
  jour.addColorStop(0.35, `rgba(63,127,196,${0.42 * clarte})`);
  jour.addColorStop(1, 'rgba(10,20,40,0)');
  ctx.globalAlpha = 1;
  ctx.fillStyle = jour;
  ctx.beginPath();
  ctx.arc(0, 0, P.r, 0, TAU);
  ctx.fill();

  // Le limbe : un liseré lumineux sur le bord éclairé. Petit détail, mais
  // c'est lui qui fait « photo de l'espace ».
  ctx.globalAlpha = 0.5 * vie;
  ctx.strokeStyle = P.halo;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(0, 0, P.r, Math.PI * 0.75, Math.PI * 1.95);
  ctx.stroke();

  ctx.restore();
}

/**
 * La station-anneau : trente mille personnes regardent la course.
 *
 * Un anneau plutôt qu'un disque — la silhouette se reconnaît d'un coup d'œil,
 * et les fenêtres réparties dessus font la foule.
 *
 * @param degats 0 = intacte, 1 = disloquée
 */
export function peindreStation(ctx, t, degats = 0, cam = null) {
  const S = OUVERTURE.station;
  const vie = 1 - degats;

  ctx.save();
  if (cam) ctx.translate(cam.x * (1 - S.parallaxe), cam.y * (1 - S.parallaxe));
  ctx.translate(S.x, S.y);
  // Elle tourne lentement : c'est ce qui produit la gravité, et ce qui la
  // rend vivante à l'écran.
  ctx.rotate(t * 0.06);

  // Halo général : une structure habitée baigne dans sa propre lumière.
  const halo = ctx.createRadialGradient(0, 0, S.r * 0.3, 0, 0, S.r * 1.5);
  halo.addColorStop(0, `rgba(127,212,255,${0.15 * vie})`);
  halo.addColorStop(1, 'rgba(127,212,255,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, S.r * 1.5, 0, TAU);
  ctx.fill();

  // L'anneau. Disloqué, il se fend en arcs séparés.
  ctx.strokeStyle = S.teinte;
  ctx.lineWidth = S.largeur;
  ctx.globalAlpha = 0.30 + 0.25 * vie;
  if (degats < 0.4) {
    ctx.beginPath();
    ctx.arc(0, 0, S.r, 0, TAU);
    ctx.stroke();
  } else {
    // Quatre arcs qui s'écartent : la structure a cédé.
    const jeu = (degats - 0.4) * 1.6;
    for (let k = 0; k < 4; k++) {
      const a0 = k * (TAU / 4) + jeu * 0.12;
      const a1 = a0 + TAU / 4 - jeu * 0.34;
      ctx.beginPath();
      ctx.arc(0, 0, S.r + jeu * 26 * (k % 2 ? 1 : -1), a0, a1);
      ctx.stroke();
    }
  }

  // Les fenêtres : la foule. Réparties sur l'anneau, elles s'éteignent par
  // paquets quand l'onde passe — pas toutes en même temps.
  const rng = mulberry32(777);
  for (let i = 0; i < S.fenetres; i++) {
    const a = (i / S.fenetres) * TAU;
    const seuil = rng();
    if (seuil < degats) continue;          // celle-ci s'est éteinte
    const scintille = 0.6 + 0.4 * Math.sin(t * 2.2 + i);
    ctx.globalAlpha = scintille * 0.9 * vie;
    ctx.fillStyle = '#eaf8ff';
    const fx = Math.cos(a) * S.r, fy = Math.sin(a) * S.r;
    ctx.fillRect(fx - 3, fy - 3, 6, 6);
  }

  // Le moyeu et ses rayons.
  ctx.globalAlpha = 0.5 * vie;
  ctx.strokeStyle = S.teinte;
  ctx.lineWidth = 7;
  for (let k = 0; k < 4; k++) {
    const a = k * (TAU / 4) + Math.PI / 4;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * S.moyeu, Math.sin(a) * S.moyeu);
    ctx.lineTo(Math.cos(a) * (S.r - S.largeur / 2),
      Math.sin(a) * (S.r - S.largeur / 2));
    ctx.stroke();
  }
  ctx.globalAlpha = 0.7 * vie;
  ctx.fillStyle = '#2b5a86';
  ctx.beginPath();
  ctx.arc(0, 0, S.moyeu, 0, TAU);
  ctx.fill();
  ctx.globalAlpha = 0.9 * vie;
  ctx.strokeStyle = S.teinte;
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.restore();
}

/**
 * Les vaisseaux spectateurs : ils ne font rien, ils regardent.
 *
 * C'est leur nombre qui fait l'événement. Après l'onde, ils dérivent, feux
 * éteints — les mêmes points, devenus des épaves.
 */
export function peindreSpectateurs(ctx, t, degats = 0, cam = null) {
  const S = OUVERTURE.spectateurs;
  const vie = 1 - degats;
  const rng = mulberry32(31337);

  ctx.save();
  // Les spectateurs bordent le PARCOURS : ils sont semés autour de la
  // position courante plutôt qu'autour de l'origine, sinon le joueur les
  // dépasse tous en trois secondes et court seul le reste du temps.
  const cx = cam ? cam.x : 0;
  const cy = cam ? cam.y : 0;
  for (let i = 0; i < S.n; i++) {
    const a = rng() * TAU;
    const d = S.rayon * (0.45 + rng() * 0.75);
    // Répartis sur toute la longueur du tracé, et repliés autour de la
    // caméra : on en croise toujours, sans jamais les voir apparaître.
    const etendue = 13000;
    const x = cx + Math.cos(a) * d;
    const y = ((Math.sin(a) * d * 0.7 + i * 977) % etendue) - etendue / 2 + cy;
    // Dérive lente : ils tiennent leur position, mais pas parfaitement.
    const flotte = Math.sin(t * 0.5 + i * 1.7) * 14;

    ctx.globalAlpha = (0.25 + 0.4 * vie) * 0.9;
    ctx.fillStyle = S.teinte;
    ctx.fillRect(x - 5, y + flotte - 2, 10, 4);
    // Feu de position : rouge, clignotant. Il meurt avec l'onde.
    if (vie > 0.3) {
      const bip = Math.sin(t * 3.1 + i * 2.2) > 0.72 ? 1 : 0.15;
      ctx.globalAlpha = bip * vie;
      ctx.fillStyle = i % 2 ? '#ff5a6e' : '#7dff9a';
      ctx.fillRect(x + 5, y + flotte - 1, 3, 3);
    }
  }
  ctx.restore();
}

/**
 * Feux d'artifice : la course est une fête, pas une épreuve.
 *
 * Ils éclatent avant le départ, s'arrêtent quand l'onde arrive. Leur absence
 * soudaine fait partie de ce qui rend le silence inquiétant.
 */
/**
 * LES AUTRES COUREURS — et leur disparition.
 *
 * « C'est une course, où sont les autres ? » Ils sont là : six vaisseaux qui
 * courent avec le joueur, réacteurs allumés. Puis l'onde les prend, vague
 * après vague, jusqu'à ce qu'il ne reste personne.
 *
 * C'est ce qui fait qu'on TRAVERSE la catastrophe au lieu de la subir : on
 * voit la course se vider autour de soi.
 *
 * @param vague  -1 avant l'onde, puis 0, 1, 2 à mesure qu'elle frappe
 * @param px,py  position du joueur : les coureurs l'accompagnent
 */
export function peindreCoureurs(ctx, t, vague, portes) {
  const C = OUVERTURE.coureurs;
  if (!C || !portes || portes.length < 2) return;
  const restants = vague < 0 ? C.n : (C.survivants[Math.min(vague, C.survivants.length - 1)] ?? 0);
  if (restants <= 0) return;

  const rng = mulberry32(5150);
  ctx.save();
  for (let i = 0; i < C.n; i++) {
    // Tiré AVANT le filtrage : sinon les survivants héritent des
    // caractéristiques de leurs camarades disparus et changent d'apparence
    // au milieu de la course.
    const vitesse = C.vitesse[0] + rng() * (C.vitesse[1] - C.vitesse[0]);
    const depart = rng() * 0.6;              // avance au départ, en portes
    const lateral = (rng() - 0.5) * C.ecart * 2;
    const phase = rng() * TAU;
    const teinte = C.teintes[i % C.teintes.length];
    const forme = i % 3;
    if (i >= restants) continue;

    // Ils PARCOURENT le tracé, chacun à sa vitesse : c'est ce qui les fait
    // vivre. Ancrés au joueur, ils restaient figés à l'écran — on les voyait
    // comme des icônes collées, pas comme des concurrents.
    const avance = depart + t * vitesse;
    const k = Math.min(avance, portes.length - 1.001);
    const a = portes[Math.floor(k)];
    const b = portes[Math.floor(k) + 1];
    const f = k - Math.floor(k);
    // Cap réel entre deux portes : le vaisseau s'oriente vers où il va.
    const cap = Math.atan2(b.y - a.y, b.x - a.x);
    // Décalage PERPENDICULAIRE au tracé, sinon ils se suivent en file.
    const nx = Math.cos(cap + Math.PI / 2), ny = Math.sin(cap + Math.PI / 2);
    const ecart = lateral + Math.sin(t * 0.8 + phase) * 40;
    const x = a.x + (b.x - a.x) * f + nx * ecart;
    const y = a.y + (b.y - a.y) * f + ny * ecart;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(cap + Math.PI / 2);          // les sprites pointent vers le haut

    ctx.globalAlpha = 0.95;
    ctx.fillStyle = teinte;
    ctx.beginPath();
    // Trois silhouettes : on doit distinguer les concurrents les uns des
    // autres, sinon on lit six copies du même vaisseau.
    if (forme === 0) {
      // Flèche fine : un coureur pur.
      ctx.moveTo(0, -12); ctx.lineTo(6, 8); ctx.lineTo(0, 4); ctx.lineTo(-6, 8);
    } else if (forme === 1) {
      // Trapu, ailes larges.
      ctx.moveTo(0, -9); ctx.lineTo(10, 6); ctx.lineTo(4, 8);
      ctx.lineTo(0, 5); ctx.lineTo(-4, 8); ctx.lineTo(-10, 6);
    } else {
      // Long et étroit.
      ctx.moveTo(0, -14); ctx.lineTo(5, 6); ctx.lineTo(0, 9); ctx.lineTo(-5, 6);
    }
    ctx.closePath();
    ctx.fill();

    // Le réacteur : c'est lui qui dit « ça court ».
    const pousse = 0.65 + 0.35 * Math.sin(t * 14 + i * 2.1);
    ctx.globalAlpha = pousse;
    ctx.fillStyle = C.reacteur;
    ctx.beginPath();
    ctx.moveTo(-3.2, 7);
    ctx.lineTo(0, 7 + 14 * pousse);
    ctx.lineTo(3.2, 7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

export function peindreFeux(ctx, t, actif = true, cam = null) {
  if (!actif) return;
  const F = OUVERTURE.feux;
  const cx = cam ? cam.x : 0;
  const cy = cam ? cam.y : 0;
  ctx.save();
  for (let i = 0; i < F.n; i++) {
    // Chaque feu a son cycle propre, décalé.
    const cycle = (t / F.periode + i * 0.37) % 1;
    if (cycle > 0.55) continue;            // éteint la plupart du temps
    const rng = mulberry32(i * 991 + Math.floor(t / F.periode + i * 0.37));
    // Autour du joueur : un feu d'artifice tiré à l'origine ne se verrait
    // que les trois premières secondes de la course.
    const x = cx + (rng() - 0.5) * 2400;
    const y = cy - 600 - rng() * 1400;
    const teinte = F.teintes[i % F.teintes.length];
    const age = cycle / 0.55;              // 0 → 1 sur la durée visible
    const r = 30 + age * 190;

    // L'éclat part vif et s'efface : une explosion ne fond pas, elle meurt.
    ctx.globalAlpha = (1 - age) * (1 - age) * 0.85;
    ctx.strokeStyle = teinte;
    ctx.lineWidth = 2.5;
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * TAU + rng() * 0.2;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * r * 0.35, y + Math.sin(a) * r * 0.35);
      ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/**
 * Le front de l'onde : un mur de lumière qui traverse tout.
 *
 * Dessiné dans l'espace ÉCRAN et non dans le monde : l'onde est un phénomène
 * d'échelle stellaire, elle ne doit pas rapetisser avec la distance. Un arc
 * très large plutôt qu'une ligne droite — on doit sentir qu'elle vient de
 * beaucoup plus loin que ce qu'on voit.
 *
 * @param avance 0 = au bord de l'écran, 1 = elle a tout traversé
 */
export function peindreFront(ctx, view, avance, teinte, force = 1) {
  if (avance <= 0 || avance >= 1.6) return;
  ctx.save();

  // Elle entre par le haut et descend : le joueur court vers le bas de
  // l'écran, donc elle arrive DANS SON DOS.
  const y = -view.h * 0.35 + avance * (view.h * 1.7);
  const epaisseur = 130 * force;

  // Le halo devant le front : ce qu'on voit venir avant le mur lui-même.
  const g = ctx.createLinearGradient(0, y - epaisseur * 2.4, 0, y + epaisseur);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(0.55, rgba(teinte, 0.16 * force));
  g.addColorStop(0.86, rgba(teinte, 0.5 * force));
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, y - epaisseur * 2.4, view.w, epaisseur * 3.4);

  // Le front lui-même : une ligne franche, légèrement courbe.
  ctx.globalAlpha = Math.min(1, force) * 0.95;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.5 * force;
  ctx.beginPath();
  const creux = view.h * 0.045;
  ctx.moveTo(0, y);
  ctx.quadraticCurveTo(view.w / 2, y - creux, view.w, y);
  ctx.stroke();

  ctx.restore();
}

/** Le blanc final : l'onde prend le vaisseau. */
export function peindreBlanc(ctx, view, force) {
  if (force <= 0) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, force);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, view.w, view.h);
  ctx.restore();
}
