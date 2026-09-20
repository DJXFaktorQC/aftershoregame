// Expérience et niveaux.
//
// Réponse au problème que le joueur a lui-même identifié : « quand j'aurai
// tout débloqué, comment je maintiens le challenge ? ». Les crédits
// plafonnent — un jour on a tout acheté — alors que l'XP ne plafonne jamais.
//
// Elle donne de la valeur à TOUT ce qui se fait déjà : ramasser, extraire,
// courir, détruire une mine. Y compris quand l'argent ne sert plus.
//
// Règle absolue : le niveau ne donne AUCUN avantage de jeu. C'est un titre,
// pas une puissance. Sinon un joueur assidu écraserait les autres en course
// et le classement n'aurait plus de sens.

import { XP } from '../config/balance.js';

export class XpSystem {
  constructor(save) {
    this.save = save;
    // File d'annonces : les montées de niveau se signalent à l'écran, mais
    // pas au milieu d'une explosion. L'interface les consomme quand elle peut.
    this.pending = [];
  }

  get total() { return this.save.data.xp || 0; }

  /** Niveau atteint pour l'XP totale actuelle. */
  get level() { return levelFor(this.total); }

  /** Progression dans le niveau courant, 0..1. */
  get progress() {
    const n = this.level;
    const bas = XP.totalFor(n);
    const haut = XP.totalFor(n + 1);
    if (haut <= bas) return 0;
    return Math.max(0, Math.min(1, (this.total - bas) / (haut - bas)));
  }

  /** XP restante avant le niveau suivant. */
  get toNext() { return Math.max(0, XP.totalFor(this.level + 1) - this.total); }

  /**
   * Accorde de l'XP et détecte les montées de niveau.
   *
   * @param amount  quantité, arrondie — on n'affiche jamais de décimales
   * @param reason  identifiant de la source, pour les statistiques
   * @returns {gained, level, levelUp} — levelUp est le nouveau niveau, ou 0
   */
  grant(amount, reason = '') {
    const n = Math.round(amount);
    if (!(n > 0)) return { gained: 0, level: this.level, levelUp: 0 };

    const avant = this.level;
    this.save.data.xp = this.total + n;

    // Comptage par source : sert à voir d'où vient réellement la progression
    // quand on ajustera les gains.
    if (reason) {
      const par = this.save.data.xpBySource || (this.save.data.xpBySource = {});
      par[reason] = (par[reason] || 0) + n;
    }

    const apres = this.level;
    if (apres > avant) this.pending.push(apres);
    this.save.save();
    return { gained: n, level: apres, levelUp: apres > avant ? apres : 0 };
  }

  /**
   * Retire de l'XP. Utilisé par le mode Gardien : perdre une session efface
   * ce qu'elle a rapporté.
   *
   * Le niveau ne redescend JAMAIS en dessous de ce qui est acquis : on peut
   * perdre la progression d'une session, pas un titre déjà obtenu. Rétrograder
   * un joueur serait une punition disproportionnée.
   */
  forfeit(amount) {
    const n = Math.round(amount);
    if (!(n > 0)) return 0;
    const plancher = XP.totalFor(this.level);   // début du niveau courant
    const perdu = Math.min(n, Math.max(0, this.total - plancher));
    this.save.data.xp = this.total - perdu;
    this.save.save();
    return perdu;
  }

  /** Prochaine montée de niveau à annoncer, ou 0. */
  takeLevelUp() { return this.pending.shift() || 0; }
}

/**
 * Niveau correspondant à une XP totale.
 *
 * Recherche directe plutôt qu'une inversion algébrique : la courbe peut
 * changer sans qu'on ait à refaire les mathématiques, et le coût est
 * négligeable pour des niveaux réalistes.
 */
export function levelFor(total) {
  let n = 1;
  while (n < 999 && XP.totalFor(n + 1) <= total) n++;
  return n;
}
