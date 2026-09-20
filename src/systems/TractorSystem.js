// Rayon tracteur : la mécanique centrale (§3.2).
// Automatique, portée limitée, nombre de cibles limité — et il attire aussi
// les mines, ce qui rend le positionnement dangereux.

import { BEAM, MINE } from '../config/balance.js';

export class TractorSystem {
  constructor() {
    this.targets = [];   // objets actuellement tirés (pour le rendu et le son)
    this.blockedFull = false;
    this.pullingMine = false;   // une mine est happée par le rayon : alerte HUD
    // Coupure volontaire. Le rayon est automatique — c'est ce qui rend le jeu
    // jouable à un doigt — mais tracter une mine vers sa propre coque sans
    // pouvoir rien faire n'est pas une difficulté, c'est une impuissance.
    // N'importe quel pilote couperait l'alimentation.
    this.coupe = 0;      // secondes restantes de coupure
  }

  /**
   * Coupe le rayon un court instant. Le geste est volontairement grossier :
   * il lâche TOUT, mine comprise mais butin aussi. C'est ce qui en fait une
   * décision plutôt qu'un bouton gratuit à marteler.
   */
  couper(duree = MINE.coupureDuree) {
    this.coupe = Math.max(this.coupe, duree);
  }

  /**
   * @returns liste d'objets ramassés cette frame.
   */
  update(dt, player, cargo, loot, mines, particles) {
    const st = player.stats;
    const range = st.beamRange;
    const range2 = range * range;
    this.targets.length = 0;
    this.blockedFull = false;
    this.pullingMine = false;

    // Rayon coupé : rien n'est tiré, rien n'est ramassé. Les objets déjà en
    // mouvement gardent leur inertie et s'éloignent d'eux-mêmes.
    if (this.coupe > 0) {
      this.coupe -= dt;
      return [];
    }

    // --- sélection des cibles : les plus proches d'abord -------------------
    const cands = [];
    for (const it of loot) {
      const dx = player.x - it.x, dy = player.y - it.y;
      const d2 = dx * dx + dy * dy;
      if (d2 > range2) continue;
      if (!cargo.canFit(it)) { this.blockedFull = true; continue; }
      cands.push({ it, d2 });
    }
    cands.sort((a, b) => a.d2 - b.d2);
    const maxT = st.beamTargets;

    const picked = [];
    for (let i = 0; i < cands.length && this.targets.length < maxT; i++) {
      const { it, d2 } = cands[i];
      const d = Math.sqrt(d2) || 1;
      this._pull(player, it, d, range, st.beamPower, 1, dt);
      it.beamed = 0.15;
      this.targets.push(it);

      // Ramassage
      if (d < player.stats.r + it.r * 0.55 + BEAM.pickupPad) {
        picked.push(it);
      }
    }

    // --- les mines sont attirées elles aussi (§6.2) ------------------------
    // Mais PLAFONNÉES, et les plus proches d'abord — exactement comme le
    // butin. Sans plafond, cette boucle parcourait toutes les mines à portée :
    // cinq mines dans le rayon, cinq mines tractées ensemble, rien à faire.
    // Le joueur n'avait aucune manœuvre à jouer, seulement à regarder.
    const minesProches = [];
    for (const m of mines) {
      // Une mine désarmée (contre-mesure, ou fraîchement apparue) n'est PAS
      // attirée. Sans ce test, le rayon les collectait toutes sur la coque
      // pendant qu'elles étaient inoffensives, puis elles se réarmaient
      // ensemble : la contre-mesure devenait une condamnation à mort.
      if (m.armed > 0) continue;
      const dx = player.x - m.x, dy = player.y - m.y;
      const d2 = dx * dx + dy * dy;
      if (d2 > range2) continue;
      minesProches.push({ m, d2 });
    }
    minesProches.sort((a, b) => a.d2 - b.d2);
    for (let i = 0; i < minesProches.length && i < MINE.maxTractees; i++) {
      const { m, d2 } = minesProches[i];
      const d = Math.sqrt(d2) || 1;
      this._pull(player, m, d, range, st.beamPower * MINE.pullFactor * st.dangerPull, 0.35, dt);
      m.beamed = 0.15;
      this.targets.push(m);
      this.pullingMine = true;
    }

    return picked;
  }

  _pull(player, obj, d, range, power, tugScale, dt) {
    const nx = (player.x - obj.x) / d;
    const ny = (player.y - obj.y) / d;
    // Force plus forte au centre du rayon.
    const falloff = 1 - Math.pow(d / range, 2) * BEAM.falloff;
    const a = (power * falloff) / Math.max(1, obj.mass);
    obj.vx += nx * a * dt;
    obj.vy += ny * a * dt;
    const k = Math.exp(-BEAM.itemDrag * dt);
    obj.vx *= k; obj.vy *= k;

    // Réaction : les gros objets tirent le vaisseau vers eux (§3.3).
    const tug = (power * falloff * BEAM.tugFactor * tugScale) * Math.min(1, obj.mass / 12);
    player.vx -= nx * (tug / Math.max(1, player.mass)) * dt;
    player.vy -= ny * (tug / Math.max(1, player.mass)) * dt;
  }
}
