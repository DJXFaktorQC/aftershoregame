// Avis de recherche : la cible qu'on traque.
//
// Le défaut que ce mode répare, dans les mots du joueur : « on joue quelques
// tours et puis on lâche ». Pas faute de contenu — il y a 500 expéditions de
// déblocages — mais faute de VARIATION. Chaque sortie se ressemble : on
// ramasse, on revient, on recommence.
//
// Le joueur a nommé ce qui manquait : « pas de pirate recherché qu'on court
// après ou qu'on cherche ». Un objectif, pas une récolte. Une raison d'entrer
// dans le monde, avec de la résistance en chemin.
//
// Ce module décide QUI est recherché aujourd'hui et OÙ le chercher. Il ne
// pilote pas le pirate — c'est une variante de drone, et Hazards.js s'en
// occupe déjà très bien.

import { CHASSE } from '../config/balance.js';
import { createDrone } from '../entities/Hazards.js';
import { mulberry32, TAU, rand } from '../core/util.js';

// Les noms des recherchés. Ils ne servent à rien mécaniquement — mais un
// « KORVAX » se traque, un « pirate n°3 » se nettoie. C'est la différence
// entre une cible et une corvée.
const NOMS = [
  'KORVAX', 'SELENE', 'DRAKE', 'MIRZA', 'VOSS', 'RAIKA',
  'THORNE', 'ODESSA', 'CALLUM', 'NYX', 'BRAND', 'SORA',
];
const TITRES = [
  'pillard', 'contrebandier', 'déserteur', 'briseur de convois',
  'récidiviste', 'saboteur',
];

/** Numéro du jour, pour que l'avis change à minuit et pas à l'heure près. */
function jour(date = new Date()) {
  return Math.floor(date.getTime() / 86400000);
}

/**
 * L'avis du jour. Déterministe : tout le monde traque le même pirate le même
 * jour, comme le circuit de course. Un temps de chasse devient comparable.
 */
export function avisDuJour(date = new Date()) {
  const j = jour(date);
  const rng = mulberry32((j * 2654435761) >>> 0);
  const angle = rng() * TAU;
  const distance = rand(rng, CHASSE.distance[0], CHASSE.distance[1]);
  return {
    id: `${j}`,
    nom: NOMS[Math.floor(rng() * NOMS.length)],
    titre: TITRES[Math.floor(rng() * TITRES.length)],
    // La position VRAIE. Le joueur n'en voit qu'une approximation — c'est
    // toute la différence entre chercher et se déplacer.
    x: Math.cos(angle) * distance,
    y: Math.sin(angle) * distance,
    prime: CHASSE.prime,
    jour: j,
  };
}

/**
 * Rayon de la zone annoncée au joueur, en unités de monde.
 *
 * Le SCANNER la resserre : l'amélioration qui ne servait qu'aux signaux prend
 * ici un troisième métier, après le radar de patrouille. Elle ne la supprime
 * jamais — sans incertitude, on va tout droit et il ne reste qu'un combat.
 */
export function rayonRecherche(niveauScanner = 0) {
  return Math.max(140, CHASSE.incertitude - CHASSE.scannerBonus * niveauScanner);
}

/** Point annoncé : la vraie position, décalée dans la zone d'incertitude. */
export function positionAnnoncee(avis, niveauScanner = 0) {
  const rng = mulberry32((avis.jour * 40503) >>> 0);
  const r = rayonRecherche(niveauScanner);
  const a = rng() * TAU;
  // Décalage tiré dans la zone, jamais au centre : le point annoncé n'est pas
  // la cible, sinon le scanner donnerait la réponse.
  const d = r * (0.35 + rng() * 0.5);
  return { x: avis.x + Math.cos(a) * d, y: avis.y + Math.sin(a) * d, r };
}

/**
 * Crée le pirate et son escorte.
 *
 * Le pirate EST un drone, avec d'autres chiffres : même machine à états, même
 * poursuite, même tir. Écrire une seconde IA aurait doublé la surface de bug
 * pour un comportement à 90 % identique.
 */
export function creerCible(rng, avis) {
  const p = createDrone(rng, avis.x, avis.y);
  p.kind = 'pirate';
  p.chasse = true;
  p.nom = avis.nom;
  p.hp = CHASSE.hp;
  p.hpMax = CHASSE.hp;
  p.r = 19;                 // plus gros qu'un drone : on le reconnaît
  p.mass = 9;
  // Il ne se lasse pas et ne rentre pas : c'est lui la proie, pas le joueur.
  p.chaseMax = Infinity;
  return p;
}

export function creerEscorte(rng, avis) {
  const gardes = [];
  for (let i = 0; i < CHASSE.escorte; i++) {
    const a = (i / Math.max(1, CHASSE.escorte)) * TAU + rng() * 0.8;
    gardes.push(createDrone(rng, avis.x + Math.cos(a) * 120, avis.y + Math.sin(a) * 120));
  }
  return gardes;
}

export class ChasseSystem {
  constructor(save) {
    this.save = save;
    this.avis = null;      // l'avis accepté, null si aucune chasse en cours
    this.cible = null;     // le pirate dans le monde, une fois trouvé
    this.trouvee = false;  // le joueur l'a-t-il repérée ?
    this.abattue = false;
  }

  /** L'avis du jour a-t-il déjà été encaissé ? */
  dejaFaite(date = new Date()) {
    const j = jour(date);
    return (this.save.data.chasseFaite || 0) === j;
  }

  /** Le joueur a-t-il le niveau ? */
  ouverte(niveau) {
    return niveau >= CHASSE.minLevel;
  }

  /** Accepte l'avis du jour : la prochaine expédition portera la cible. */
  accepter(date = new Date()) {
    if (this.dejaFaite(date)) return null;
    this.avis = avisDuJour(date);
    this.cible = null;
    this.trouvee = false;
    this.abattue = false;
    return this.avis;
  }

  /** Abandonne sans encaisser : l'avis reste disponible aujourd'hui. */
  annuler() {
    this.avis = null;
    this.cible = null;
    this.trouvee = false;
    this.abattue = false;
  }

  /**
   * Pose la cible dans le monde, si le joueur approche de sa zone.
   *
   * On ne la crée pas au départ de l'expédition : elle poursuivrait le joueur
   * depuis l'autre bout de la carte, et l'escorte le harcèlerait pendant toute
   * la collecte. Elle n'existe qu'une fois qu'on vient la chercher.
   *
   * @returns { cible, escorte } à ajouter au monde, ou null
   */
  peupler(rng, px, py) {
    if (!this.avis || this.cible) return null;
    const d = Math.hypot(px - this.avis.x, py - this.avis.y);
    // Assez loin pour ne pas apparaître sous le nez du joueur, assez près
    // pour qu'il la trouve en balayant la zone.
    if (d > CHASSE.incertitude + 600) return null;
    this.cible = creerCible(rng, this.avis);
    return { cible: this.cible, escorte: creerEscorte(rng, this.avis) };
  }

  /** Le joueur voit la cible pour la première fois. */
  reperer() {
    if (this.trouvee) return false;
    this.trouvee = true;
    return true;
  }

  /**
   * La cible est abattue : on encaisse.
   *
   * L'avis est marqué fait POUR LA JOURNÉE, dans la sauvegarde : on ne peut
   * pas relancer une expédition pour retoucher la prime.
   */
  encaisser(date = new Date()) {
    if (!this.avis || this.abattue) return null;
    this.abattue = true;
    this.save.data.chasseFaite = jour(date);
    this.save.save();
    return {
      nom: this.avis.nom,
      prime: CHASSE.prime,
      xp: CHASSE.xp,
      butinValeur: CHASSE.butinValeur,
    };
  }

  /** Le pirate blessé rompt-il le combat ? */
  static enFuite(cible) {
    return cible.hp / (cible.hpMax || CHASSE.hp) <= CHASSE.fuiteSeuil;
  }
}
