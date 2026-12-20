// Rendu du monde (§20) : espace sombre, néons, lecture immédiate.

import { COLORS, WORLD, SIGNAL, SHIPS, LIGNEE_COLORS, CONVOI, COSMOS } from '../config/balance.js';
import { TAU, clamp, mulberry32 } from '../core/util.js';
import { drawDebris, drawShip, drawAsteroid, drawMine, drawDrone, drawStation } from './shapes.js';
import { positionAnnoncee } from '../systems/ChasseSystem.js';
import {
  peindrePlanete as peindreMonde, peindreStation, peindreSpectateurs,
  peindreFeux, peindreFront, peindreBlanc, peindreCoureurs,
} from './ouverture.js';

/**
 * Une couche de ciel, PRÉ-DESSINÉE dans une tuile hors écran.
 *
 * Chaque plan a son contenu propre — c'est le contraste entre eux qui fait
 * lire la profondeur, pas la seule différence de vitesse.
 *
 * La tuile est peinte UNE FOIS puis répétée : sans ça, 36 galaxies et
 * planètes se redessinaient à chaque image, dégradés radiaux compris —
 * mesuré, 924 objets par image sur un S25. Ici c'est une seule copie de
 * bitmap par tuile visible.
 */
function makeCouche(cfg, kind) {
  const rng = mulberry32(kind.length * 7919 + cfg.tuile);
  const T = cfg.tuile;

  // Hors écran : un canevas dans lequel on peint la tuile une fois pour
  // toutes. Il n'existe pas côté serveur — les tests d'équilibrage chargent
  // ce module sans navigateur.
  // Le DOM des tests existe mais n'est qu'une facade : createElement y
  // repond, et l'objet rendu n'a PAS de getContext. Tester la presence de
  // document ne suffisait donc pas — le demarrage plantait.
  let cv = null, c = null;
  try {
    cv = typeof document !== 'undefined' ? document.createElement('canvas') : null;
    if (cv && typeof cv.getContext === 'function') {
      cv.width = T; cv.height = T;
      c = cv.getContext('2d');
    } else { cv = null; }
  } catch { cv = null; c = null; }

  // Les nébuleuses, tirées AVANT les galaxies : ce sont elles qui donnent
  // sa couleur au plan le plus profond, qui n'était que du bleu-gris.
  const voiles = [];
  const palette = cfg.couleurs || [];
  for (let i = 0; palette.length && i < (cfg.nebuleuses || 0); i++) {
    voiles.push({
      x: rng() * T,
      y: rng() * T,
      // Assez large pour déborder de la tuile — sinon on lit une tache
      // posée au milieu — mais plus modeste qu'au premier jet : à 0,42-0,68
      // de tuile, le bord d'un seul voile barrait l'écran d'une diagonale.
      r: T * (0.26 + rng() * 0.20),
      rot: rng() * TAU,
      aplati: 0.5 + rng() * 0.35,
      teinte: palette[Math.floor(rng() * palette.length)],
      // 0,26 à 0,38 et non 0,05 : mesuré, un voile à 0,05 décalait le pixel
      // de 3 niveaux sur 255 — invisible, même si le dégradé était bel et
      // bien peint. Baisser l'opacité EN MÊME TEMPS que le rayon avait
      // ensuite trop rendu : le ciel repassait presque plat. Les voiles
      // étant plus petits, il leur faut cette opacité pour se voir.
      a: 0.26 + rng() * 0.12,
      decal: [0, 1, 2].map(() => ({
        x: (rng() - 0.5) * T * 0.30,
        y: (rng() - 0.5) * T * 0.30,
        r: 0.55 + rng() * 0.45,
      })),
    });
  }

  const gros = [];
  const n = cfg.galaxies || cfg.planetes || 0;
  for (let i = 0; i < n; i++) {
    gros.push({
      x: rng() * T,
      y: rng() * T,
      r: cfg.galaxies ? 90 + rng() * 130 : 26 + rng() * 34,
      rot: rng() * TAU,
      // Teintes froides et désaturées : le décor ne doit jamais rivaliser
      // avec le butin ni les hostiles (§20.3, la lecture prime).
      // Les galaxies puisent dans la même palette que les nébuleuses quand
      // le plan en a une : sinon elles restaient grises au milieu de la
      // couleur, et on voyait deux décors superposés au lieu d'un.
      teinte: palette.length
        ? palette[Math.floor(rng() * palette.length)]
        : cfg.galaxies
          ? ['#2a4a78', '#3b3a6e', '#1f4a5e'][Math.floor(rng() * 3)]
          : ['#4a5f7a', '#5a4f6e', '#3f5a5a'][Math.floor(rng() * 3)],
      a: 0.10 + rng() * 0.12,
    });
  }

  if (c) {
    // Les voiles tout au fond, puis les galaxies, puis les étoiles : chaque
    // strate brille devant la précédente.
    for (const v of voiles) peindreNebuleuse(c, v.x, v.y, v, T);
    for (const g of gros) {
      if (cfg.galaxies) peindreGalaxie(c, g.x, g.y, g);
      else peindrePlanete(c, g.x, g.y, g);
    }
    c.fillStyle = cfg.teinte;
    for (let i = 0; i < cfg.etoiles; i++) {
      const s = cfg.taille * (0.6 + rng() * 0.9);
      c.globalAlpha = cfg.alpha * (0.4 + rng() * 0.6);
      // Marge : un objet peint au bord serait coupé net à la jointure des
      // tuiles, et la répétition se verrait comme une grille.
      c.fillRect(6 + rng() * (T - 12), 6 + rng() * (T - 12), s, s);
    }
    c.globalAlpha = 1;
  }

  return { image: cv, cfg };
}

/**
 * Une nébuleuse : un large voile de couleur, sans contour.
 *
 * Le fond profond n'avait que des galaxies bleu-gris, presque monochromes, et
 * l'univers paraissait terne. Ces voiles lui donnent sa couleur.
 *
 * Trois taches décalées plutôt qu'un seul dégradé : un cercle parfait se lit
 * comme une planète floue, pas comme un nuage. C'est leur recouvrement qui
 * crée les zones plus denses.
 *
 * Chaque tache est répétée aux quatre bords de la tuile : un voile fait la
 * moitié de la tuile, il déborde forcément, et sans ce report la jointure
 * apparaîtrait comme une grille dans le ciel.
 */
function peindreNebuleuse(c, x, y, n, T) {
  c.save();
  c.globalAlpha = n.a;
  for (const d of n.decal) {
    const r = n.r * d.r;
    for (const ox of [-T, 0, T]) {
      for (const oy of [-T, 0, T]) {
        const dx = x + d.x + ox, dy = y + d.y + oy;
        // Hors tuile et hors portée : rien à peindre, et un dégradé radial
        // coûte cher même quand il ne couvre aucun pixel.
        if (dx + r < 0 || dx - r > T || dy + r < 0 || dy - r > T) continue;
        const g = c.createRadialGradient(dx, dy, 0, dx, dy, r);
        g.addColorStop(0, n.teinte);
        g.addColorStop(0.45, n.teinte);
        g.addColorStop(1, 'rgba(4,16,31,0)');
        c.fillStyle = g;
        c.beginPath();
        c.ellipse(dx, dy, r, r * n.aplati, n.rot, 0, TAU);
        c.fill();
      }
    }
  }
  c.restore();
}

/**
 * Une galaxie : un halo diffus et deux bras. Volontairement très pâle — c'est
 * du décor à l'infini, il ne doit jamais accrocher l'œil autant qu'un objet
 * du jeu.
 */
function peindreGalaxie(c, x, y, g) {
  c.save();
  c.translate(x, y);
  c.rotate(g.rot);

  const halo = c.createRadialGradient(0, 0, g.r * 0.05, 0, 0, g.r);
  halo.addColorStop(0, g.teinte);
  halo.addColorStop(0.45, g.teinte);
  halo.addColorStop(1, 'rgba(4,16,31,0)');
  c.globalAlpha = g.a;
  c.fillStyle = halo;
  c.beginPath();
  c.ellipse(0, 0, g.r, g.r * 0.42, 0, 0, TAU);
  c.fill();

  // Deux bras spiraux, à peine suggérés : assez pour qu'on reconnaisse une
  // galaxie, pas assez pour qu'on la regarde.
  c.globalAlpha = g.a * 0.7;
  c.strokeStyle = g.teinte;
  c.lineWidth = g.r * 0.10;
  for (const sens of [1, -1]) {
    c.beginPath();
    for (let k = 0; k <= 14; k++) {
      const t = k / 14;
      const a = sens * t * 2.6;
      const rr = g.r * 0.18 + t * g.r * 0.72;
      const px = Math.cos(a) * rr, py = Math.sin(a) * rr * 0.42;
      if (k === 0) c.moveTo(px, py); else c.lineTo(px, py);
    }
    c.stroke();
  }
  c.restore();
}

/** Une planète lointaine : un disque, et son côté éclairé. */
function peindrePlanete(c, x, y, p) {
  c.save();
  c.globalAlpha = p.a * 1.8;
  c.fillStyle = p.teinte;
  c.beginPath();
  c.arc(x, y, p.r, 0, TAU);
  c.fill();

  // Le côté éclairé, décalé : sans lui le disque reste une tache plate.
  const lum = c.createRadialGradient(
    x - p.r * 0.35, y - p.r * 0.35, p.r * 0.1, x, y, p.r);
  lum.addColorStop(0, 'rgba(200,225,255,0.30)');
  lum.addColorStop(1, 'rgba(200,225,255,0)');
  c.fillStyle = lum;
  c.beginPath();
  c.arc(x, y, p.r, 0, TAU);
  c.fill();
  c.restore();
}

export class Renderer {
  constructor(ctx, view) {
    this.ctx = ctx;
    this.view = view;
    // Trois plans : fond presque immobile, milieu, poussiere qui suit le
    // vaisseau. Voir COSMOS dans balance.js.
    this.couches = [
      makeCouche(COSMOS.fond, 'fond'),
      makeCouche(COSMOS.milieu, 'milieu'),
      makeCouche(COSMOS.proche, 'proche'),
    ];
  }

  clear() {
    const { ctx, view } = this;
    const g = ctx.createLinearGradient(0, 0, 0, view.h);
    g.addColorStop(0, '#061527');
    g.addColorStop(0.55, COLORS.bg);
    g.addColorStop(1, '#02080f');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, view.w, view.h);
  }

/**
   * Le ciel, en trois plans qui ne défilent pas à la même vitesse.
   *
   * Trois couches d'étoiles identiques donnaient UNE impression de fond, pas
   * trois plans : la parallaxe seule ne se voit pas. C'est le contraste de
   * contenu qui fait la profondeur — une galaxie presque immobile derrière
   * une poussière qui file, et l'œil comprend la distance.
   */
  /**
   * Le ciel, en trois plans qui ne défilent pas à la même vitesse.
   *
   * Trois couches d'étoiles identiques donnaient UNE impression de fond, pas
   * trois plans : la parallaxe seule ne se voit pas. C'est le contraste de
   * CONTENU qui fait la profondeur — des galaxies presque immobiles derrière
   * une poussière qui file, et l'œil comprend la distance.
   *
   * Chaque plan est une tuile peinte une fois, répétée en damier : un ciel
   * infini sans redessiner l'infini.
   */
  stars(cam) {
    const { ctx, view } = this;
    for (const couche of this.couches) {
      const { cfg, image } = couche;
      if (!image) continue;               // hors navigateur : pas de ciel
      const T = cfg.tuile;
      const offX = (((-cam.x * cfg.parallaxe) % T) + T) % T;
      const offY = (((-cam.y * cfg.parallaxe) % T) + T) % T;
      const cols = Math.ceil(view.w / T) + 1;
      const rows = Math.ceil(view.h / T) + 1;
      for (let i = -1; i < cols; i++) {
        for (let j = -1; j < rows; j++) {
          ctx.drawImage(image, offX + i * T, offY + j * T);
        }
      }
    }
  }

  /** Anneaux de distance : le joueur sent qu'il s'éloigne (§7). */
  distanceRings(cam, fx) {
    const { ctx } = this;
    const d = Math.hypot(cam.x, cam.y);
    ctx.save();
    ctx.lineWidth = 1;
    for (let r = 500; r <= WORLD.hardLimit; r += 500) {
      if (Math.abs(r - d) > 900) continue;
      const danger = r >= WORLD.softLimit;
      ctx.strokeStyle = danger ? 'rgba(255,77,109,0.28)' : 'rgba(82,121,168,0.16)';
      ctx.setLineDash(danger ? [10, 14] : [4, 22]);
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TAU);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.restore();
  }

  /**
   * Portes de course. Trois états qui se lisent d'un coup d'œil :
   *
   *   suivante  — dorée, épaisse, avec un anneau qui pulse : c'est la cible
   *   à venir    — bleue et discrète : on sait où le circuit continue
   *   franchie   — presque effacée : elle ne sert plus qu'à se repérer
   *
   * Sans cette hiérarchie, douze anneaux identiques à l'écran ne disent pas
   * où aller.
   */
  /**
   * La zone de recherche, et le cap pour y aller.
   *
   * Sans ça, accepter un avis ne changeait RIEN à l'écran : le joueur partait
   * en expédition ordinaire sans savoir où chercher ni même qu'il avait un
   * contrat en cours. C'est le défaut que le convoi avait déjà eu — voler
   * vers un point invisible.
   *
   * Un cercle, pas un point : la position n'est qu'approximative, et le
   * dessin doit le dire. On voit la zone à ratisser, pas la cible.
   */
  chasseZone(g, t, fx) {
    const c = g.chasse;
    if (!c?.avis) return;
    const p = g.player;
    const pulse = 0.5 + 0.5 * Math.sin(t * 2.2);

    // Une fois la cible repérée, la zone n'a plus d'objet : c'est le pirate
    // qu'on suit, plus le secteur.
    if (c.trouvee) return;

    const scanner = g.economy?.upgradeLevel('scanner') || 0;
    const z = positionAnnoncee(c.avis, scanner);

    const { ctx } = this;
    {
      ctx.save();

      // --- le secteur ------------------------------------------------------
      // Cercle pointillé qui respire, en rouge : c'est une zone d'alerte, pas
      // une destination amicale.
      ctx.strokeStyle = COLORS.danger;
      ctx.globalAlpha = 0.30 + pulse * 0.14;
      ctx.lineWidth = 3;
      ctx.setLineDash([18, 14]);
      if (fx) { ctx.shadowBlur = 16; ctx.shadowColor = COLORS.danger; }
      ctx.beginPath();
      ctx.arc(z.x, z.y, z.r, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.shadowBlur = 0;

      // Un voile très léger à l'intérieur : on distingue la zone du vide
      // même quand son bord est hors champ.
      ctx.globalAlpha = 0.05 + pulse * 0.03;
      ctx.fillStyle = COLORS.danger;
      ctx.beginPath();
      ctx.arc(z.x, z.y, z.r, 0, TAU);
      ctx.fill();

      // --- le cap ----------------------------------------------------------
      // La zone est à des milliers d'unités : elle reste hors champ pendant
      // presque tout le trajet. Une flèche devant le vaisseau pointe vers
      // elle, comme pour le convoi.
      const dx = z.x - p.x, dy = z.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d > z.r) {
        const a = Math.atan2(dy, dx);
        const rx = p.x + Math.cos(a) * 165;
        const ry = p.y + Math.sin(a) * 165;

        ctx.globalAlpha = 0.5 + pulse * 0.3;
        ctx.strokeStyle = COLORS.danger;
        ctx.fillStyle = 'rgba(255, 77, 109, 0.3)';
        ctx.lineWidth = 2.5;
        if (fx) { ctx.shadowBlur = 12; ctx.shadowColor = COLORS.danger; }

        ctx.save();
        ctx.translate(rx, ry);
        ctx.rotate(a + Math.PI / 2);
        ctx.beginPath();
        ctx.moveTo(0, -15);
        ctx.lineTo(10, 9);
        ctx.lineTo(0, 3);
        ctx.lineTo(-10, 9);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      ctx.restore();
    }
  }

  /**
   * La route du convoi : corridor, destination, et cap quand elle est loin.
   *
   * Sans ça le joueur volait dans le noir vers un point invisible — il ne
   * savait littéralement pas où aller. Trois repères, du plus lointain au
   * plus proche :
   *
   *   le CORRIDOR    deux lignes qui bornent la voie directe
   *   la DESTINATION un anneau, visible dès qu'on s'en approche
   *   le CAP         une flèche au bord de l'écran tant qu'elle est hors champ
   */
  convoiRoute(g, t, fx) {
    const { ctx } = this;
    const c = g.convoi;
    if (!c.contrat) return;
    const p = g.player;
    const dest = c.destination;
    const demi = CONVOI.corridorLargeur / 2;
    const pulse = 0.5 + 0.5 * Math.sin(t * 3);

    ctx.save();

    // --- le corridor --------------------------------------------------------
    // Deux lignes pointillées qui bornent la voie directe. Sortir n'est pas
    // interdit — c'est même la manœuvre défensive du mode — mais on doit voir
    // à tout instant de combien on s'écarte.
    ctx.strokeStyle = LIGNEE_COLORS.transport;
    ctx.globalAlpha = 0.22;
    ctx.lineWidth = 2;
    ctx.setLineDash([14, 18]);
    for (const cote of [-demi, demi]) {
      ctx.beginPath();
      ctx.moveTo(cote, 0);
      ctx.lineTo(cote, dest.y);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // --- la destination -----------------------------------------------------
    // Deux anneaux concentriques, l'intérieur qui respire : la même grammaire
    // que la porte visée en course, pour que le geste se lise pareil.
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = 4;
    ctx.strokeStyle = COLORS.accent;
    if (fx) { ctx.shadowBlur = 22; ctx.shadowColor = COLORS.accent; }
    ctx.beginPath();
    ctx.arc(dest.x, dest.y, WORLD.stationRadius, 0, TAU);
    ctx.stroke();

    ctx.globalAlpha = 0.45 * (1 - pulse);
    ctx.beginPath();
    ctx.arc(dest.x, dest.y, WORLD.stationRadius * (0.5 + pulse * 0.5), 0, TAU);
    ctx.stroke();
    ctx.shadowBlur = 0;

    // --- le cap -------------------------------------------------------------
    // La destination est à des milliers d'unités : elle reste hors champ
    // pendant presque tout le trajet. Une flèche posée devant le vaisseau
    // pointe vers elle, avec la distance restante.
    const dx = dest.x - p.x, dy = dest.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d > WORLD.stationRadius * 1.5) {
      const a = Math.atan2(dy, dx);
      // Posée à distance fixe du vaisseau : elle suit le regard sans jamais
      // masquer ce qui arrive.
      const rx = p.x + Math.cos(a) * 190;
      const ry = p.y + Math.sin(a) * 190;

      ctx.globalAlpha = 0.55 + pulse * 0.25;
      ctx.strokeStyle = COLORS.accent;
      ctx.fillStyle = 'rgba(255, 204, 0, 0.28)';
      ctx.lineWidth = 2.5;
      if (fx) { ctx.shadowBlur = 14; ctx.shadowColor = COLORS.accent; }

      ctx.save();
      ctx.translate(rx, ry);
      ctx.rotate(a + Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(0, -16);
      ctx.lineTo(11, 10);
      ctx.lineTo(0, 4);
      ctx.lineTo(-11, 10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  raceGates(g, t, fx) {
    const { ctx } = this;
    const r = g.race;
    if (!r) return;

    const pulse = 0.5 + 0.5 * Math.sin(t * 4);
    for (let i = 0; i < r.course.gates.length; i++) {
      const gate = r.course.gates[i];
      const passee = i < r.gate;
      const cible = i === r.gate;

      ctx.save();
      ctx.lineWidth = cible ? 4 : 2;
      ctx.strokeStyle = cible ? COLORS.accent : (passee ? '#1c4570' : COLORS.station);
      ctx.globalAlpha = cible ? 0.9 : (passee ? 0.22 : 0.45);
      if (fx && cible) { ctx.shadowBlur = 24; ctx.shadowColor = COLORS.accent; }

      ctx.beginPath();
      ctx.arc(gate.x, gate.y, gate.r, 0, TAU);
      ctx.stroke();

      if (cible) {
        // Anneau qui se resserre : l'œil est attiré vers le centre, donc vers
        // la trajectoire à prendre.
        ctx.globalAlpha = 0.5 * (1 - pulse);
        ctx.beginPath();
        ctx.arc(gate.x, gate.y, gate.r * (0.55 + pulse * 0.45), 0, TAU);
        ctx.stroke();

        // Numéro de la porte : on sait toujours où on en est.
        ctx.globalAlpha = 0.85;
        ctx.fillStyle = COLORS.accent;
        ctx.font = 'bold 22px "Courier New", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(i + 1), gate.x, gate.y);
      }
      ctx.restore();
    }

    // Fantôme : le tracé du meilleur tour, rejoué en transparence. Dessiné
    // AVANT le trait de guidage pour qu'il passe derrière — c'est un repère,
    // pas un obstacle.
    const gh = r.rival;
    if (gh && gh.visible) {
      ctx.save();
      ctx.globalAlpha = 0.35;
      ctx.translate(gh.x, gh.y);
      ctx.rotate(gh.heading);
      ctx.strokeStyle = COLORS.station;
      ctx.lineWidth = 2;
      if (fx) { ctx.shadowBlur = 14; ctx.shadowColor = COLORS.station; }
      // Silhouette simplifiée : on ne doit jamais la confondre avec son
      // propre vaisseau, plein et doré.
      const rr = g.player.stats.r;
      ctx.beginPath();
      ctx.moveTo(rr * 1.25, 0);
      ctx.lineTo(-rr * 0.7, -rr * 0.9);
      ctx.lineTo(-rr * 0.3, 0);
      ctx.lineTo(-rr * 0.7, rr * 0.9);
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    }

    // Route vers la porte suivante.
    //
    // Trois signaux qui se complètent sans charger l'écran :
    //   · le trait s'épaissit et s'éclaircit à l'approche — on sent qu'on
    //     arrive avant de lire la distance
    //   · une impulsion lumineuse le parcourt du vaisseau vers la porte,
    //     ce qui donne le sens sans qu'on ait à comparer deux positions
    //   · le chevron devant le vaisseau se resserre quand on s'aligne bien
    const suivante = r.course.gates[r.gate];
    if (suivante && (!r.countdown || r.countdown <= 0)) {
      const p = g.player;
      const dx = suivante.x - p.x, dy = suivante.y - p.y;
      const dist = Math.hypot(dx, dy) || 1;
      const ang = Math.atan2(dy, dx);
      // 0 loin, 1 tout près. La porte fait 62 unités : à 900 on est encore
      // loin, à 200 on est en approche finale.
      const proche = clamp(1 - (dist - 120) / 780, 0, 1);

      ctx.save();
      ctx.lineCap = 'round';

      // --- le trait ---------------------------------------------------
      ctx.strokeStyle = COLORS.accent;
      ctx.globalAlpha = 0.22 + proche * 0.3;
      ctx.lineWidth = 2.5 + proche * 2.5;
      ctx.setLineDash([16 + proche * 10, 20]);
      ctx.lineDashOffset = -(t * (70 + proche * 90)) % 40;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(suivante.x, suivante.y);
      ctx.stroke();
      ctx.setLineDash([]);

      // --- l'impulsion ------------------------------------------------
      // Un segment court qui glisse du vaisseau vers la porte, toutes les
      // 1,1 s. C'est lui qui dit le SENS de la route.
      const cycle = (t % 1.1) / 1.1;
      const tete = cycle * 1.15;          // dépasse 1 : l'impulsion sort du cadre
      if (tete < 1) {
        const queue = Math.max(0, tete - 0.16);
        ctx.globalAlpha = (1 - cycle) * 0.75;
        ctx.lineWidth = 4 + proche * 2;
        if (fx) { ctx.shadowBlur = 16; ctx.shadowColor = COLORS.accent; }
        ctx.beginPath();
        ctx.moveTo(p.x + dx * queue, p.y + dy * queue);
        ctx.lineTo(p.x + dx * tete, p.y + dy * tete);
        ctx.stroke();
        ctx.shadowBlur = 0;
      }

      // --- le chevron -------------------------------------------------
      // Il se resserre et s'éclaircit quand le nez du vaisseau s'aligne sur
      // la porte : c'est un retour immédiat sur la qualité de la visée.
      let ecart = ang - p.heading;
      while (ecart > Math.PI) ecart -= TAU;
      while (ecart < -Math.PI) ecart += TAU;
      const aligne = clamp(1 - Math.abs(ecart) / 0.9, 0, 1);

      const cx = p.x + Math.cos(ang) * (110 + proche * 30);
      const cy = p.y + Math.sin(ang) * (110 + proche * 30);
      ctx.globalAlpha = 0.45 + aligne * 0.45;
      ctx.lineWidth = 3.5 + aligne * 1.5;
      ctx.translate(cx, cy);
      ctx.rotate(ang);
      if (fx) { ctx.shadowBlur = 8 + aligne * 14; ctx.shadowColor = COLORS.accent; }
      const ouv = 15 - aligne * 5;        // resserré quand on vise juste
      ctx.beginPath();
      ctx.moveTo(-9, -ouv);
      ctx.lineTo(9, 0);
      ctx.lineTo(-9, ouv);
      ctx.stroke();
      ctx.restore();
    }
  }

  /** Un front d'onde, en espace écran. Voir render/ouverture.js. */
  front(view, avance, teinte, force) {
    peindreFront(this.ctx, view, avance, teinte, force);
  }

  /** Le blanc final de la dernière course. */
  blanc(view, force) {
    peindreBlanc(this.ctx, view, force);
  }

  world(g, t, fx) {
    const { ctx } = this;
    const p = g.player;

    // La dernière course : le décor de fête, LOIN derrière les portes.
    // Peint ici et non dans stars() parce qu'il vit dans les coordonnées du
    // monde — la planète doit grandir quand on descend vers elle.
    if (g.ouverture?.active) {
      const d = g.ouverture.degats();
      const cam = g.cam;
      // `peindreMonde` et non `peindrePlanete` : ce module a déjà une
      // fonction de ce nom pour les petites planètes du ciel lointain.
      //
      // La caméra leur sert à calculer leur parallaxe : le tracé descend de
      // 11 000 unités, et un décor fixe sortait du champ en trois secondes.
      peindreMonde(ctx, t, d, cam);
      peindreStation(ctx, t, d, cam);
      peindreSpectateurs(ctx, t, d, cam);
      peindreFeux(ctx, t, g.ouverture.feux, cam);
      // Les autres coureurs, et leur disparition vague après vague. Peints
      // APRÈS le décor et AVANT les portes : ils appartiennent au premier
      // plan, pas au fond.
      // Les portes leur servent de tracé : ils courent le MÊME parcours que
      // le joueur, chacun à sa vitesse. Ancrés à la position du joueur, ils
      // restaient figés à l'écran — six icônes collées, pas des concurrents.
      peindreCoureurs(ctx, t, g.ouverture.vagueCourante(), g.race?.course?.gates);
    }

    // En course, la station n'existe pas : il n'y a rien à en faire, et son
    // halo brouillerait la lecture des portes.
    if (g.race) this.raceGates(g, t, fx);
    else {
      // La station de départ reste visible en convoi : c'est le point d'où
      // l'on vient, et il aide à lire la progression.
      drawStation(ctx, t, fx);
      if (g.convoi?.actif) this.convoiRoute(g, t, fx);
      // Avis de recherche : la zone a ratisser, et le cap pour y aller.
      else if (g.chasse?.avis) this.chasseZone(g, t, fx);
    }

    // Signal rare au sol
    const sig = g.spawn.signal;
    if (sig) {
      const pulse = 0.5 + 0.5 * Math.sin(t * 3.4);
      ctx.save();
      ctx.strokeStyle = sig.trap ? '#ff9f43' : COLORS.hot;
      ctx.globalAlpha = 0.25 + pulse * 0.4;
      ctx.lineWidth = 2;
      if (fx) { ctx.shadowBlur = 20; ctx.shadowColor = COLORS.hot; }
      ctx.beginPath();
      ctx.arc(sig.x, sig.y, SIGNAL.revealRadius * (0.55 + pulse * 0.45), 0, TAU);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(sig.x, sig.y, 14, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    for (const it of g.loot) drawDebris(ctx, it, fx);
    for (const a of g.asteroids) drawAsteroid(ctx, a, fx);
    for (const m of g.mines) drawMine(ctx, m, fx);
    for (const d of g.drones) drawDrone(ctx, d, fx);

    // Projectiles
    ctx.save();
    ctx.fillStyle = '#ff9f43';
    if (fx) { ctx.shadowBlur = 10; ctx.shadowColor = '#ff9f43'; }
    for (const b of g.bullets) {
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, TAU);
      ctx.fill();
    }
    ctx.restore();

    this.beam(g, t, fx);

    if (p.alive) {
      // Gyrophares en patrouille, quelle que soit la coque : c'est la mission
      // qui les justifie, pas le vaisseau. Un Scout réquisitionné pour tenir
      // le secteur les porte aussi.
      // Couleur de lignée : le contour et la traînée disent quel métier on
      // pilote. Le jaune reste en repli — c'est la teinte « c'est moi » que
      // le joueur connaît depuis le début.
      const lignee = SHIPS[p.stats.shipId]?.lignee;
      const teinte = LIGNEE_COLORS[lignee] || COLORS.accent;
      drawShip(ctx, p.x, p.y, p.heading, p.stats.r, p.stats.shipId,
        teinte, fx, p.hitFlash, !!g.gardian?.actif, t,
        p.thrustLevel || 0, teinte, g.radarZones);
    }

    this.particles(g.particles, fx);
  }

  beam(g, t, fx) {
    const targets = g.tractor.targets;
    if (!targets.length || !g.player.alive) return;
    const { ctx } = this;
    const p = g.player;
    ctx.save();
    ctx.lineCap = 'round';
    for (const o of targets) {
      const isMine = o.kind === 'mine';
      const dx = o.x - p.x, dy = o.y - p.y;
      const d = Math.hypot(dx, dy) || 1;
      const col = isMine ? COLORS.hostile : (o.color || COLORS.station);
      const grad = ctx.createLinearGradient(p.x, p.y, o.x, o.y);
      grad.addColorStop(0, 'rgba(73,232,255,0.0)');
      grad.addColorStop(0.25, isMine ? 'rgba(255,32,32,0.45)' : 'rgba(73,232,255,0.35)');
      grad.addColorStop(1, col);
      ctx.strokeStyle = grad;
      // Un rayon qui tire une mine doit sauter aux yeux.
      ctx.globalAlpha = isMine ? 0.9 : 0.55;
      ctx.lineWidth = isMine ? 3.5 : 2.5;
      if (fx) { ctx.shadowBlur = 10; ctx.shadowColor = col; }
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(o.x, o.y);
      ctx.stroke();

      // Impulsions qui remontent le rayon.
      ctx.shadowBlur = 0;
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = col;
      for (let i = 0; i < 3; i++) {
        const f = ((t * 1.6 + i / 3) % 1);
        const x = o.x - dx * f, y = o.y - dy * f;
        ctx.beginPath();
        ctx.arc(x, y, 2.4 * (1 - f * 0.6), 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  particles(ps, fx) {
    const { ctx } = this;
    ctx.save();
    for (const p of ps.items) {
      const a = clamp(p.life / p.max, 0, 1);
      ctx.globalAlpha = a;
      if (p.kind === 'ring') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.width || 3;
        if (fx) { ctx.shadowBlur = 12; ctx.shadowColor = p.color; }
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1.6 - a * 0.6), 0, TAU);
        ctx.stroke();
        ctx.shadowBlur = 0;
      } else if (p.kind === 'shard') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 1.6;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot || 0);
        ctx.beginPath();
        ctx.moveTo(-p.size, 0);
        ctx.lineTo(p.size, 0);
        ctx.stroke();
        ctx.restore();
      } else {
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      }
    }
    ctx.globalAlpha = 1;
    ctx.font = '700 15px "Courier New", monospace';
    ctx.textAlign = 'center';
    for (const t of ps.texts) {
      const a = clamp(t.life / t.max, 0, 1);
      ctx.globalAlpha = a;
      ctx.fillStyle = t.color;
      ctx.font = `700 ${t.size}px "Courier New", monospace`;
      ctx.fillText(t.str, t.x, t.y);
    }
    ctx.restore();
  }
}
