// Soute : volume, masse, valeur (§3.3).

export class CargoSystem {
  constructor() {
    this.capacity = 0;
    this.items = [];
    this.usedVolume = 0;
    this.mass = 0;
    this.value = 0;
    this.byRes = {};
  }

  reset(capacity) {
    this.capacity = capacity;
    this.items.length = 0;
    this.usedVolume = 0;
    this.mass = 0;
    this.value = 0;
    this.byRes = {};
  }

  /**
   * Charge du FRET de convoi : un volume imposé au départ, sans objets.
   *
   * Ce n'est pas du butin — on ne l'a pas ramassé, on ne le revend pas à la
   * pièce, et il ne compte pas dans les statistiques de collecte. Mais il
   * occupe la soute et il PÈSE : c'est ce qui rend la fuite impossible en
   * convoi et fait du trajet la seule défense du transporteur.
   *
   * La masse suit le volume au même taux que le butin ordinaire, sinon un
   * MULE chargé à bloc volerait comme à vide. 0,456 est le rapport
   * masse/volume MESURÉ sur la table des débris, pondéré par leur fréquence
   * d'apparition — pas une estimation : à 0,25 le fret aurait été deux fois
   * trop léger et le convoi deux fois trop facile.
   */
  chargerFret(volume) {
    this.usedVolume = Math.min(volume, this.capacity);
    this.mass = this.usedVolume * 0.456;
  }

  canFit(item) { return this.usedVolume + item.vol <= this.capacity + 0.001; }

  add(item) {
    if (!this.canFit(item)) return false;
    this.items.push(item);
    this.usedVolume += item.vol;
    this.mass += item.mass;
    this.value += item.value;
    this.byRes[item.res] = (this.byRes[item.res] || 0) + 1;
    return true;
  }

  /** Retire l'objet le moins « rentable » (valeur / volume) — bouton PURGER. */
  worstItem() {
    let worst = null, worstScore = Infinity;
    for (const it of this.items) {
      const s = it.value / Math.max(0.5, it.vol);
      if (s < worstScore) { worstScore = s; worst = it; }
    }
    return worst;
  }

  remove(item) {
    const i = this.items.indexOf(item);
    if (i < 0) return false;
    this.items.splice(i, 1);
    this.usedVolume -= item.vol;
    this.mass -= item.mass;
    this.value -= item.value;
    this.byRes[item.res] = Math.max(0, (this.byRes[item.res] || 1) - 1);
    return true;
  }

  get loadRatio() { return this.capacity > 0 ? Math.min(1, this.usedVolume / this.capacity) : 0; }
  get count() { return this.items.length; }
  /**
   * Soute pleine — donc plus rien à ramasser.
   *
   * Une capacité nulle n'est PAS une soute pleine : c'est un vaisseau qui
   * n'en a pas. Les coques de police en sont dépourvues, et sans ce test
   * `0 >= -0.001` rendait vrai — le jeu affichait « SOUTE PLEINE » et faisait
   * clignoter un cadre d'alerte pendant toute la patrouille, alors qu'il n'y
   * avait rien à collecter.
   */
  get isFull() {
    if (this.capacity <= 0) return false;
    return this.usedVolume >= this.capacity - 0.001;
  }
}
