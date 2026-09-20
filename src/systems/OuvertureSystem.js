// ---------------------------------------------------------------------------
// LA DERNIÈRE COURSE — la machine à états de la scène d'ouverture.
//
// Quatre temps, dans l'ordre où le joueur les vit :
//
//   FETE     on court, tout est beau, les feux éclatent
//   SILENCE  un bruit — et plus rien. L'image n'a pas encore changé.
//   ONDE     trois vagues. Le joueur PILOTE pendant que tout s'effondre.
//   PRISE    le blanc. Puis le silence.
//
// Le point de conception qui compte : l'onde est INÉVITABLE. Le joueur ne
// peut pas la distancer — elle va 520 u/s, le HORNET 300. Ce n'est pas une
// épreuve d'adresse ratée, c'est le sujet de l'histoire : personne n'a rien
// pu faire. Il garde les commandes jusqu'au bout pour l'avoir VÉCU, pas pour
// avoir une chance de s'en sortir.
//
// Le système ne dessine rien et ne touche pas au monde : il expose un état
// que le rendu et la boucle de jeu consultent. C'est ce qui permet de le
// tester sans navigateur.
// ---------------------------------------------------------------------------

import { OUVERTURE } from '../config/balance.js';

export const PHASE = {
  FETE: 'fete',
  SILENCE: 'silence',
  ONDE: 'onde',
  PRISE: 'prise',
  FINI: 'fini',
};

export class OuvertureSystem {
  constructor() {
    this.reinitialiser();
  }

  reinitialiser() {
    this.active = false;
    this.phase = PHASE.FETE;
    this.t = 0;              // temps dans la phase courante
    this.total = 0;          // temps depuis le déclenchement
    this._vagueVue = -1;     // dernière vague annoncée, pour ne pas répéter
  }

  /** La scène est-elle en cours ? (fête comprise) */
  demarrer() {
    this.reinitialiser();
    this.active = true;
  }

  /**
   * Le joueur vient de franchir une porte : est-ce celle qui déclenche ?
   *
   * On déclenche sur une PORTE et non sur un chrono : le joueur doit s'être
   * installé dans la course, et une porte franchie est le moment où il se
   * sent le plus en confiance.
   */
  porteFranchie(index) {
    if (!this.active || this.phase !== PHASE.FETE) return false;
    if (index < OUVERTURE.onde.porteDeclencheur) return false;
    this.phase = PHASE.SILENCE;
    this.t = 0;
    return true;
  }

  /** Fait avancer la scène. @returns l'évènement franchi, ou null */
  update(dt) {
    if (!this.active || this.phase === PHASE.FINI) return null;
    this.t += dt;
    if (this.phase !== PHASE.FETE) this.total += dt;

    if (this.phase === PHASE.SILENCE) {
      if (this.t >= OUVERTURE.onde.silence) {
        this.phase = PHASE.ONDE;
        this.t = 0;
        return { type: 'onde' };
      }
      return null;
    }

    if (this.phase === PHASE.ONDE) {
      // Chaque vague s'annonce une fois : la boucle de jeu s'en sert pour
      // secouer la caméra et couper le son.
      const v = this.vagueCourante();
      if (v > this._vagueVue) {
        this._vagueVue = v;
        if (v >= 0) return { type: 'vague', index: v, vague: OUVERTURE.onde.vagues[v] };
      }
      if (this.t >= OUVERTURE.onde.duree) {
        this.phase = PHASE.PRISE;
        this.t = 0;
        return { type: 'prise' };
      }
      return null;
    }

    if (this.phase === PHASE.PRISE) {
      if (this.t >= OUVERTURE.onde.blanc) {
        this.phase = PHASE.FINI;
        return { type: 'fini' };
      }
    }
    return null;
  }

  /** Index de la dernière vague déclenchée, -1 avant la première. */
  vagueCourante() {
    if (this.phase !== PHASE.ONDE && this.phase !== PHASE.PRISE) return -1;
    const V = OUVERTURE.onde.vagues;
    let n = -1;
    for (let i = 0; i < V.length; i++) if (this.t >= V[i].t) n = i;
    return n;
  }

  /**
   * Avance du front à l'écran, pour chaque vague visible.
   *
   * Une vague met ~2 s à traverser l'écran, puis disparaît. Plusieurs peuvent
   * être à l'écran en même temps — c'est ce qui donne l'impression d'un
   * déferlement plutôt que d'un clignotement.
   *
   * @returns [{ avance, teinte, force }]
   */
  fronts() {
    if (this.phase !== PHASE.ONDE && this.phase !== PHASE.PRISE) return [];
    const out = [];
    OUVERTURE.onde.vagues.forEach((v, i) => {
      const age = this.t - v.t;
      if (age < 0) return;
      const avance = age / 2.0;
      if (avance > 1.6) return;
      // Les vagues tardives frappent plus fort : l'effondrement s'accélère.
      const force = 0.7 + i * 0.25;
      out.push({ avance, teinte: v.teinte, force, index: i });
    });
    return out;
  }

  /**
   * Dégâts du décor : 0 intact, 1 tout éteint.
   *
   * Progresse par PALIERS, une marche par vague, plutôt qu'en continu : on
   * doit voir que c'est CETTE vague qui vient d'éteindre les lumières, pas
   * une dégradation vague et lente.
   */
  degats() {
    if (this.phase === PHASE.FETE || this.phase === PHASE.SILENCE) return 0;
    const v = this.vagueCourante();
    if (v < 0) return 0;
    const paliers = [0.35, 0.7, 1];
    return paliers[Math.min(v, paliers.length - 1)];
  }

  /** Opacité du blanc final. */
  blanc() {
    if (this.phase === PHASE.PRISE) {
      return Math.min(1, this.t / (OUVERTURE.onde.blanc * 0.45));
    }
    return this.phase === PHASE.FINI ? 1 : 0;
  }

  /** Les feux d'artifice n'éclatent que pendant la fête. */
  get feux() { return this.phase === PHASE.FETE; }

  /** Le joueur garde-t-il les commandes ? */
  get pilotable() {
    return this.phase !== PHASE.PRISE && this.phase !== PHASE.FINI;
  }
}
