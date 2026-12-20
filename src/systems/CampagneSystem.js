// Suivi de la campagne : où en est le joueur, et l'objectif est-il atteint ?
//
// Ce module ne connaît ni le rendu ni les modes. Il sait quelle étape est en
// cours, ce qu'elle demande, et il lit le bilan que le mode lui tend. C'est
// GameManager qui l'appelle à chaque fin de partie.
//
// La progression vit dans la sauvegarde (`campagne`), donc elle survit à la
// fermeture du jeu — c'est tout l'intérêt d'une histoire longue.

import { CAMPAGNE, OBJECTIFS, etape, TOTAL_ETAPES, LIGNEE_DU_MODE } from '../config/campagne.js';

export class CampagneSystem {
  constructor(save) {
    this.save = save;
    if (typeof save.data.campagne !== 'number') save.data.campagne = 0;
    // Vrai entre la lecture du récit et le lancement du mode : le joueur a lu,
    // il doit maintenant accomplir.
    this.enCours = false;
  }

  /** Index de l'étape courante. */
  get index() { return this.save.data.campagne || 0; }

  /** L'étape courante, ou null si la campagne est terminée. */
  get etape() { return etape(this.index); }

  get finie() { return this.index >= TOTAL_ETAPES; }

  /** Progression pour l'affichage : « étape 3 sur 6 ». */
  get progression() {
    return { fait: Math.min(this.index, TOTAL_ETAPES), total: TOTAL_ETAPES };
  }

  /** L'objectif de l'étape courante, tel qu'il se décrit au joueur. */
  objectif() {
    const e = this.etape;
    if (!e) return null;
    const o = OBJECTIFS[e.objectif];
    if (!o) return null;
    const [cle, params] = o.cle(e.params || {});
    return { mode: o.mode, cle, params, id: e.objectif };
  }

  /**
   * Le joueur a lu le récit : l'étape est engagée.
   *
   * Une étape de RÉCIT PUR se valide ici même — il n'y a rien à jouer, et
   * faire attendre le joueur devant un bouton inerte serait absurde.
   */
  lu() {
    const e = this.etape;
    if (!e) return null;
    const o = OBJECTIFS[e.objectif];
    if (o && o.mode === null) {
      this.avancer();
      // `lue` : l'étape de récit qu'on vient de franchir. Sans elle,
      // l'appelant ne pouvait pas la JOUER — il la validait en silence et
      // renvoyait le joueur sur une page statique, ce qui rompait la
      // continuité juste après une mission réussie.
      return { avance: true, lue: e, suivante: this.etape };
    }
    this.enCours = true;
    const mode = o ? o.mode : null;
    // La lignée voyage avec le mode : c'est elle que l'histoire prête quand
    // le joueur n'a pas la coque du métier. `parcours` dit QUELLE course —
    // l'étape 1 demande la scène d'ouverture, pas le circuit du jour.
    return {
      avance: false, mode,
      lignee: LIGNEE_DU_MODE[mode] || null,
      // `parcours` vient de l'étape en priorité : c'est elle qui décide, et
      // l'objectif ne sert que de repli pour « survivre ».
      parcours: e.parcours || (o && o.parcours) || null,
      // La COQUE que l'étape veut faire piloter. Sans elle, l'histoire ne
      // prêtait que le vaisseau d'essai de chaque lignée : RANGER, RAPTOR,
      // MAMMOTH et TITAN n'étaient jamais vus, soit la moitié de la flotte.
      // Une étape peut donc exiger le haut de gamme, sur une mission qui le
      // justifie — 560 de fret, que seul le MAMMOTH peut prendre.
      coque: e.coque || null,
    };
  }

  /**
   * Un mode vient de se terminer : l'objectif est-il atteint ?
   *
   * @param mode  'course' | 'collecte' | 'convoi' | 'gardian' | 'chasse'
   * @param bilan le rapport de fin du mode
   * @returns { reussi, avance, etape } ou null si aucune étape n'attend ce mode
   */
  verifier(mode, bilan) {
    const e = this.etape;
    if (!e || !this.enCours) return null;
    const o = OBJECTIFS[e.objectif];
    if (!o || o.mode !== mode) return null;

    const reussi = !!o.verifier(bilan || {}, e.params || {});
    // La TENTATIVE se ferme dans les deux cas, réussite comme échec.
    //
    // Elle ne se fermait qu'à la réussite : après un échec, `enCours` restait
    // vrai, et la partie suivante — une expédition ordinaire lancée hors de
    // l'histoire — validait l'étape en silence. Mesuré : échouer à « ramener
    // 400 ¤ », puis partir en collecte libre, faisait avancer le récit sans
    // que le joueur sache pourquoi. C'est une des raisons pour lesquelles
    // l'histoire paraissait décousue.
    this.enCours = false;
    // Un échec ne recule JAMAIS : le joueur retente la même étape. Perdre du
    // terrain sur une histoire est la punition qui fait fermer le jeu.
    if (reussi) this.avancer();
    return { reussi, avance: reussi, etape: e };
  }

  avancer() {
    this.save.data.campagne = this.index + 1;
    this.save.save();
  }

  /** Recommencer la campagne depuis le début — pour les tests et les options. */
  reinitialiser() {
    this.save.data.campagne = 0;
    this.enCours = false;
    this.save.save();
  }
}
