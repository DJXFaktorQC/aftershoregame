// Mode Convoi : le métier de la lignée TRANSPORT.
//
// Chaque lignée a son jeu — la collecte fouille, la course pilote, la police
// tient le secteur. Le transport n'avait rien : le MULE coûtait 55
// expéditions pour offrir une soute plus grande DANS LE JEU DES AUTRES, et
// une signature qui attire les drones.
//
// Le convoi est le contraire exact de l'expédition :
//
//   l'expédition  tu choisis où aller, tu fuis quand ça tourne mal
//   le convoi     la destination est imposée, et tu NE PEUX PAS fuir
//
// À 210 u/s pleine charge avec une signature de 1,9, semer un drone est
// impossible par construction. Le MULE n'a ni canon ni agilité. Sa seule
// défense est le TRAJET : le corridor direct est court mais dense, le
// contournement est sûr et coûte du temps.
//
// Et le fret est réel : il occupe la soute, et il s'abîme. C'est là que les
// 120 points de coque du MULE prennent leur sens — il ne survit pas mieux
// qu'un SCOUT, il PROTÈGE SON CHARGEMENT. Un convoi intact paie 1,6 fois la
// collecte à la minute ; une épave paie trois fois moins. Cinq fois d'écart
// entre bien et mal piloter : toute la valeur est dans la conduite.
//
// Ce module ne connaît ni le rendu ni les entrées. Il décide de la route, de
// ce qui la peuple, et de l'état du fret. GameManager s'occupe du reste.

import { CONVOI, FUEL, SHIPS } from '../config/balance.js';
import { createMine, createDrone, createAsteroid } from '../entities/Hazards.js';
import { mulberry32, TAU } from '../core/util.js';

/** Phases d'une livraison. */
export const PHASE = {
  BRIEF: 'brief',       // le contrat s'affiche, le convoi n'est pas parti
  ROUTE: 'route',       // en vol vers la destination
  ARRIVE: 'arrive',     // livré, bilan à l'écran
  PERDU: 'perdu',       // le vaisseau est détruit : le fret est perdu
};

/**
 * Contrats proposés, avec leur prime calculée pour un vaisseau donné.
 *
 * Fonction libre et non méthode : l'écran des contrats doit pouvoir les
 * afficher sans tenir de référence au GameManager. Le calcul ne dépend que
 * de la config et de la soute du vaisseau.
 */
export function offresConvoi(shipId) {
  const nav = SHIPS[shipId] || SHIPS[CONVOI.ship];
  return CONVOI.contrats.map((c) => {
    const volume = Math.round(nav.cargo * c.remplissage);
    return {
      ...c,
      volume,
      prime: Math.round(CONVOI.primeBase + CONVOI.primeParVolume * volume),
      // Le carburant est défrayé : le client paie le trajet, le transporteur
      // gagne sur la marge. Sans ça, mesuré, un contrat de 18 000 unités
      // coûtait 1 377 de carburant pour 1 300 de prime — les longs trajets
      // étaient DÉFICITAIRES et le mode se réduisait aux livraisons de
      // proximité.
      carburant: Math.round(c.distance * FUEL.perUnit * FUEL.pricePerUnit),
    };
  });
}

export class ConvoiSystem {
  constructor() {
    this.reset();
  }

  reset() {
    this.actif = false;
    this.phase = PHASE.BRIEF;
    this.contrat = null;
    this.volume = 0;        // volume de fret embarqué
    this.integrite = 1;     // 1 = intact, descend à chaque choc
    this.temps = 0;         // secondes écoulées depuis le départ
    this.segment = 0;       // segment de route en cours
    this.destination = { x: 0, y: 0 };
    this.peuple = false;    // le segment courant a-t-il été peuplé ?
  }

  /** Contrats proposés, avec leur prime calculée pour le vaisseau donné. */
  offres(shipId) { return offresConvoi(shipId); }

  /**
   * Accepte un contrat et met le convoi en route.
   * @param id  'local' | 'regional' | 'longue'
   */
  demarrer(id, shipId) {
    const offre = this.offres(shipId).find((o) => o.id === id);
    if (!offre) return false;
    this.reset();
    this.actif = true;
    this.phase = PHASE.ROUTE;
    this.contrat = offre;
    this.volume = offre.volume;
    this.integrite = 1;
    this.temps = 0;
    this.segment = 0;
    this.peuple = false;
    // La destination est droit devant, à la distance du contrat. Le convoi
    // n'a pas à choisir OÙ aller — c'est ce qui le distingue de l'expédition.
    // Il choisit COMMENT y aller : par le corridor direct, ou en le
    // contournant.
    this.destination = { x: 0, y: -offre.distance };
    return true;
  }

  /** Progression sur la route, 0 à 1. */
  progression(px, py) {
    if (!this.contrat) return 0;
    const total = this.contrat.distance;
    // Distance parcourue le long de l'axe, jamais négative ni au-delà de 1 :
    // s'écarter du corridor ne fait pas reculer la progression, ça coûte
    // seulement du temps.
    const fait = Math.max(0, -py);
    return Math.min(1, fait / total);
  }

  /** Distance restante, en unités de monde. */
  restant(px, py) {
    if (!this.contrat) return 0;
    return Math.max(0, this.contrat.distance + py);
  }

  /**
   * Peuple le segment de route à venir.
   *
   * Les hostiles naissent DANS le corridor, devant le convoi : c'est ce qui
   * rend le contournement utile. Rester sur l'axe est court et dangereux,
   * s'en écarter est sûr et coûte du temps.
   *
   * @returns { asteroides, mines, drones } à ajouter au monde
   */
  peupler(rng, py) {
    const c = this.contrat;
    if (!c) return { asteroides: [], mines: [], drones: [] };

    const par = c.distance / CONVOI.segmentsParContrat;
    // Le segment couvre la portion de route devant le convoi.
    //
    // Au DÉPART, on repousse le premier obstacle au-delà de la zone dégagée :
    // sans ça, trois mines fonçaient sur le convoi avant même qu'il ait quitté
    // la station. 200 unités ne font qu'une seconde de vol à 166 u/s.
    const marge = this.segment === 0 ? CONVOI.departDegage : 200;
    const debut = -py + marge;
    const fin = debut + par;
    const demi = CONVOI.corridorLargeur / 2;
    const menace = c.menace;

    const dansCorridor = () => ({
      x: (rng() * 2 - 1) * demi,
      y: -(debut + rng() * (fin - debut)),
    });

    const asteroides = [];
    for (let i = 0; i < Math.round(CONVOI.asteroidesParSegment * menace); i++) {
      const p = dansCorridor();
      asteroides.push(createAsteroid(rng, p.x, p.y, 1 + menace));
    }
    const mines = [];
    for (let i = 0; i < Math.round(CONVOI.minesParSegment * menace); i++) {
      const p = dansCorridor();
      mines.push(createMine(rng, p.x, p.y));
    }
    const drones = [];
    for (let i = 0; i < Math.round(CONVOI.dronesParSegment * menace); i++) {
      const p = dansCorridor();
      drones.push(createDrone(rng, p.x, p.y));
    }
    this.segment++;
    this.peuple = true;
    return { asteroides, mines, drones };
  }

  /** Faut-il peupler le segment suivant ? */
  besoinSegment(py) {
    if (!this.contrat || this.phase !== PHASE.ROUTE) return false;
    if (this.segment >= CONVOI.segmentsParContrat) return false;
    const par = this.contrat.distance / CONVOI.segmentsParContrat;
    // Peupler quand le convoi entre dans le segment précédent, pour que les
    // obstacles soient déjà en place quand il y arrive.
    return -py >= (this.segment - 1) * par;
  }

  /**
   * Le fret encaisse. Appelé à chaque collision sérieuse.
   *
   * C'est le cœur du mode : l'écart entre livrer intact et livrer une épave
   * est de cinq fois. Mais on livre TOUJOURS quelque chose — rentrer les
   * mains vides après deux minutes de vol est la punition qui fait fermer le
   * jeu.
   *
   * @param type 'choc' pour une collision, 'mine' pour une explosion
   */
  abimer(type = 'choc') {
    if (this.phase !== PHASE.ROUTE) return;
    const perte = type === 'mine' ? CONVOI.fretMineDegats : CONVOI.fretDegatsParChoc;
    this.integrite = Math.max(CONVOI.fretMinimum, this.integrite - perte);
  }

  /** Le convoi est arrivé : on calcule ce que ça rapporte. */
  livrer() {
    if (!this.contrat) return null;
    this.phase = PHASE.ARRIVE;
    const c = this.contrat;
    const aLheure = this.temps <= c.delai;
    // La ponctualité est un BONUS, jamais une condition d'échec. Rater
    // l'heure coûte le supplément, pas le contrat : une mécanique de temps
    // qui annule le travail accompli punit deux fois (§14.2, même
    // raisonnement que pour le carburant).
    const bonus = aLheure ? CONVOI.bonusPonctualite : 0;
    const prime = Math.round(c.prime * this.integrite * (1 + bonus));
    const xp = Math.round(
      CONVOI.xpLivraison
      + CONVOI.xpParVolume * this.volume
      + (this.integrite >= 0.999 ? CONVOI.xpIntact : 0),
    );
    return {
      contrat: c.id,
      volume: this.volume,
      integrite: this.integrite,
      temps: this.temps,
      delai: c.delai,
      aLheure,
      // Le carburant est remboursé en plus de la prime.
      carburant: c.carburant,
      prime,
      credits: prime + c.carburant,
      xp,
    };
  }

  /** Le vaisseau est détruit : le fret part avec lui. */
  perdre() {
    this.phase = PHASE.PERDU;
    this.actif = false;
  }

  /** Le convoi est rentré ou a échoué : le mode s'arrête. */
  finir() {
    this.actif = false;
  }

  update(dt) {
    if (!this.actif || this.phase !== PHASE.ROUTE) return;
    this.temps += dt;
  }
}

/** Graine déterministe : deux convois du même contrat se ressemblent. */
export function graineConvoi(id) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return mulberry32(h ^ ((Math.random() * 0xffffffff) >>> 0));
}
