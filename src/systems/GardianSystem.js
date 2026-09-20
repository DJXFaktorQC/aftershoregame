// Mode Gardian : vagues d'hostiles, XP mise en jeu.
//
// Un service public. L'État paie le carburant et les réparations, les crédits
// sont symboliques : le rôle est de tenir le secteur, pas de s'enrichir.
//
// Toute la tension tient dans un choix répété. Entre deux vagues, le joueur
// voit ce qu'il a accumulé et ce qui l'attend, et décide : rentrer avec son
// XP, ou tenter la suivante. Mourir coûte 80 % de la session — assez pour
// faire hésiter, pas assez pour effacer une longue soirée.
//
// Ce module ne connaît ni le rendu ni les entrées. Il décide QUOI apparaît et
// QUAND, compte les points, et dit quand une vague est finie. GameManager
// s'occupe du reste.

import { GARDIAN } from '../config/balance.js';
import { createMine, createDrone } from '../entities/Hazards.js';
import { TAU } from '../core/util.js';

/** Phases d'une session. */
export const PHASE = {
  ANNONCE: 'annonce',   // « VAGUE n » s'affiche, les hostiles arrivent
  COMBAT: 'combat',     // il reste des hostiles à détruire
  ACCALMIE: 'accalmie', // vague nettoyée, court répit avant la décision
  DECISION: 'decision', // écran rentrer / continuer
  FINI: 'fini',         // le joueur est rentré, ou il est mort
};

export class GardianSystem {
  constructor() {
    this.reset();
  }

  reset() {
    this.vague = 0;
    this.phase = PHASE.FINI;
    this.timer = 0;
    this.xpSession = 0;        // accumulée, pas encore acquise
    this.creditsSession = 0;
    this.minesDetruites = 0;
    this.dronesDetruits = 0;
    this.actif = false;
  }

  /** Démarre une session. La première vague s'annonce aussitôt. */
  demarrer() {
    this.reset();
    this.actif = true;
    this._vagueSuivante();
  }

  _vagueSuivante() {
    this.vague++;
    this.phase = PHASE.ANNONCE;
    this.timer = GARDIAN.annonceVague;
  }

  /** Effectifs de la vague à venir — sert aussi à l'afficher avant de choisir. */
  apercu(n = this.vague + 1) {
    return {
      vague: n,
      drones: GARDIAN.dronesVague(n),
      mines: GARDIAN.minesVague(n),
      prime: this.primeVague(n),
      credits: GARDIAN.creditsVague(n),
    };
  }

  /** Prime d'une vague. Linéaire : voir GARDIAN.primePas dans balance.js. */
  primeVague(n = this.vague) {
    return GARDIAN.primeBase + GARDIAN.primePas * (n - 1);
  }

  /** XP réellement perdue si le joueur meurt maintenant. */
  perteSiMort() {
    return Math.round(this.xpSession * GARDIAN.perteMort);
  }

  /**
   * Fabrique les hostiles de la vague courante, répartis autour du joueur.
   *
   * Jamais dans son dos immédiat : un drone qui apparaît collé au vaisseau ne
   * laisse aucune chance de réagir, et la mort semble alors injuste plutôt
   * que méritée.
   */
  peupler(rng, px, py) {
    const n = this.vague;
    const mines = [];
    const drones = [];

    const placer = () => {
      const a = rng() * TAU;
      const d = GARDIAN.rayonMin
        + rng() * (GARDIAN.rayonSpawn - GARDIAN.rayonMin);
      return { x: px + Math.cos(a) * d, y: py + Math.sin(a) * d };
    };

    for (let i = 0; i < GARDIAN.minesVague(n); i++) {
      const p = placer();
      mines.push(createMine(rng, p.x, p.y));
    }
    for (let i = 0; i < GARDIAN.dronesVague(n); i++) {
      const p = placer();
      const d = createDrone(rng, p.x, p.y);
      // Les drones s'endurcissent avec les vagues, sans jamais devenir
      // increvables — la difficulté doit rester lisible.
      d.hp *= GARDIAN.vieDrone(n);
      d.hpMax = d.hp;
      drones.push(d);
    }
    return { mines, drones };
  }

  /**
   * État du radar : quels secteurs portent une menace, et à quelle distance.
   *
   * Rend un tableau d'un élément par secteur, chacun donnant l'intensité
   * (1 = menace au contact, 0 = rien) et le type le plus grave présent.
   * Le rendu n'a plus qu'à peindre — toute la décision est ici.
   *
   * La rémanence évite un défaut visible : une mine qui traverse une
   * frontière de secteur ferait clignoter deux zones en alternance. On garde
   * donc brièvement l'allumage après la sortie.
   *
   * @param px,py   position du vaisseau
   * @param cap     cap du vaisseau — le radar tourne AVEC lui, sinon il
   *                faudrait faire une conversion mentale en plein combat
   * @param mines,drones  les menaces
   * @param niveau  niveau de scanner (0 = aucun radar)
   * @param dt      pour faire décroître la rémanence
   */
  radar(px, py, cap, mines, drones, niveau, dt) {
    const R = GARDIAN.radar;
    const n = R.zones[Math.min(niveau, R.zones.length - 1)] || 0;
    if (!n) return null;
    const portee = R.portee[Math.min(niveau, R.portee.length - 1)];

    // Mémoire des secteurs, redimensionnée si le niveau change en cours de
    // partie (achat au garage entre deux patrouilles).
    if (!this._radar || this._radar.length !== n) {
      this._radar = Array.from({ length: n }, () => ({ f: 0, kind: null }));
    }
    for (const z of this._radar) {
      z.f = Math.max(0, z.f - dt / R.remanence);
      if (z.f <= 0) z.kind = null;
    }

    const secteur = (dx, dy) => {
      // Angle relatif au cap : le secteur 0 est toujours DEVANT.
      let a = Math.atan2(dy, dx) - cap;
      while (a < 0) a += TAU;
      while (a >= TAU) a -= TAU;
      // Décalé d'un demi-secteur pour que « devant » soit centré sur une
      // zone, et non à cheval sur deux.
      return Math.floor(((a + Math.PI / n) % TAU) / (TAU / n));
    };

    for (const [liste, kind] of [[mines, 'mine'], [drones, 'drone']]) {
      for (const e of liste) {
        const dx = e.x - px, dy = e.y - py;
        const d = Math.hypot(dx, dy);
        if (d > portee) continue;
        const i = secteur(dx, dy);
        // Intensité : 1 au contact, 0 à la limite de portée. C'est elle qui
        // dit « ça approche » sans afficher un chiffre.
        const f = 1 - d / portee;
        const z = this._radar[i];
        if (f > z.f) { z.f = f; z.kind = kind; }
        // Un drone prime sur une mine à intensité égale : il te poursuit,
        // elle dérive.
        else if (kind === 'drone' && z.kind === 'mine' && f > z.f * 0.7) {
          z.kind = 'drone';
        }
      }
    }
    return this._radar;
  }

  /** Un hostile détruit : compte l'XP tout de suite, elle reste en jeu. */
  compterKill(kind) {
    if (kind === 'mine') { this.minesDetruites++; this.xpSession += GARDIAN.xpParMine; }
    else { this.dronesDetruits++; this.xpSession += GARDIAN.xpParDrone; }
  }

  /**
   * Avance la session d'une image.
   *
   * @param dt       secondes écoulées
   * @param restants nombre d'hostiles encore en vie
   * @returns 'spawn' quand il faut peupler, 'decision' quand il faut
   *          présenter le choix, sinon null.
   */
  update(dt, restants) {
    if (!this.actif) return null;

    if (this.phase === PHASE.ANNONCE) {
      this.timer -= dt;
      if (this.timer <= 0) {
        this.phase = PHASE.COMBAT;
        return 'spawn';
      }
      return null;
    }

    if (this.phase === PHASE.COMBAT) {
      // La vague n'est finie que quand le secteur est vide. Laisser passer un
      // seul drone survivant bloquerait la session sans que rien ne le dise.
      if (restants === 0) {
        this.phase = PHASE.ACCALMIE;
        this.timer = GARDIAN.pauseEntreVagues;
        // Prime de vague : versée au nettoyage, pas au départ. On paie le
        // travail fait, jamais l'intention.
        this.xpSession += this.primeVague();
        this.creditsSession += GARDIAN.creditsVague(this.vague);
      }
      return null;
    }

    if (this.phase === PHASE.ACCALMIE) {
      this.timer -= dt;
      if (this.timer <= 0) {
        this.phase = PHASE.DECISION;
        return 'decision';
      }
      return null;
    }

    return null;
  }

  /** Le joueur a choisi de continuer. */
  continuer() {
    if (this.phase !== PHASE.DECISION) return;
    this._vagueSuivante();
  }

  /** Le joueur rentre : l'XP de la session devient acquise. */
  rentrer() {
    // On ne rentre qu'entre deux vagues, donc `vague` est celle qui vient
    // d'être nettoyée : c'est bien le nombre de vagues survécues.
    const vagues = this.vague;
    this.phase = PHASE.FINI;
    this.actif = false;
    return {
      xp: Math.round(this.xpSession),
      credits: this.creditsSession,
      vagues,
      mines: this.minesDetruites,
      drones: this.dronesDetruits,
    };
  }

  /** Le joueur est mort : la majeure partie de la session part en fumée. */
  mourir() {
    this.phase = PHASE.FINI;
    this.actif = false;
    const perdu = this.perteSiMort();
    return {
      xp: Math.round(this.xpSession) - perdu,   // ce qu'il reste
      perdu,
      credits: 0,                               // rien pour un gardien tombé
      vagues: this.vague,
      mines: this.minesDetruites,
      drones: this.dronesDetruits,
    };
  }
}
