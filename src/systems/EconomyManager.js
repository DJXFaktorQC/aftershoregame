// Crédits, vente, achats, records (§14, §16, §17).

import {
  SHIPS, UPGRADES, MODULES, upgradeCost, SCORE, RESOURCES, CONSUMABLE_BY_ID,
  GUILD, TOWING, FUEL, REPAIR, SUPPORTER,
} from '../config/balance.js';
import { t } from '../config/i18n.js';
import { clamp } from '../core/util.js';
import { computeStats } from '../entities/Player.js';
import { levelFor } from './XpSystem.js';

/**
 * Toutes les améliorations au maximum : l'équipement d'une coque prêtée.
 *
 * Recalculé à chaque appel plutôt que partagé : un objet unique renvoyé à
 * plusieurs endroits finirait par être modifié par l'un d'eux.
 */
function maxUpgrades() {
  return Object.fromEntries(UPGRADES.map((u) => [u.id, u.max]));
}

export class EconomyManager {
  constructor(save) { this.save = save; }

  get credits() { return this.save.data.credits; }
  set credits(v) { this.save.data.credits = Math.max(0, Math.round(v)); }

  /** Score d'une run (records/classements — ne remplace pas les crédits, §16). */
  score(run) {
    let s = run.cargoValue;
    for (const it of run.items) s += SCORE.rarityBonus[it.res] || 0;
    // Le risque pris (distance max atteinte) multiplie la récolte.
    s *= 1 + (run.maxDist / 100) * SCORE.distBonus * 0.1;
    return Math.round(s);
  }

  /**
   * Extraction réussie : le cargo devient des crédits, moins les
   * prélèvements. La taxe de la guilde grandit avec les revenus, donc elle
   * ne sature jamais — c'est ce qui empêche la fortune de s'accumuler sans
   * usage. Le remorqueur prélève en plus sa part de sauvetage.
   * @returns le net encaissé.
   */
  sell(run, { towed = false } = {}) {
    const brut = Math.round(run.cargoValue);
    const fraisTow = towed ? Math.round(brut * TOWING.salvageCut) : 0;
    const taxe = Math.round((brut - fraisTow) * GUILD.taxRate);
    const value = Math.max(0, brut - fraisTow - taxe);

    run.gross = brut;
    run.towFee = fraisTow;
    run.tax = taxe;
    run.net = value;
    this.credits += value;
    const st = this.save.stats;
    const rec = this.save.records;
    st.extractions++;
    st.streak++;
    st.itemsTotal += run.items.length;
    rec.totalValue += value;
    rec.bestRun = Math.max(rec.bestRun, value);
    rec.bestCargoValue = Math.max(rec.bestCargoValue, value);
    rec.bestStreak = Math.max(rec.bestStreak, st.streak);
    this._commonRecords(run);
    this.save.save();
    return value;
  }

  /** Destruction : le cargo est perdu, la progression permanente reste (§3.4). */
  die(run) {
    const st = this.save.stats;
    st.deaths++;
    st.streak = 0;
    this._commonRecords(run);
    this.save.save();
  }

  _commonRecords(run) {
    const rec = this.save.records;
    rec.longestDist = Math.max(rec.longestDist, Math.round(run.maxDist));
    rec.mostItems = Math.max(rec.mostItems, run.items.length);
    if (run.biggestItem && run.biggestItem.value > rec.biggestItem) {
      rec.biggestItem = Math.round(run.biggestItem.value);
      rec.biggestItemName = run.biggestItem.label;
    }
  }

  // --- boutique -----------------------------------------------------------
  /** Améliorations du vaisseau demandé (l'actif par défaut). */
  /**
   * Les améliorations d'une coque — ou le MAXIMUM si l'histoire la prête.
   *
   * Une coque prêtée arrive TOUT ÉQUIPÉE. Deux raisons :
   *
   *   1. Une coque nue est injouable sur les missions qui l'exigent. Mesuré,
   *      un MULE nu tient 210 u/s avec un virage de 7 et doit traverser 64
   *      obstacles — le joueur meurt sur une seule route sans jamais
   *      comprendre pourquoi.
   *
   *   2. C'est l'argument de vente. Le prêt sert à faire ESSAYER : autant
   *      montrer ce que la coque devient une fois équipée (+36 % de vitesse,
   *      +78 % d'accélération, +108 % de soute), pas sa version la plus
   *      décevante. On essaie tout équipé, puis on repart de zéro — et on
   *      sait ce qu'on achète.
   *
   * Rien n'est écrit dans la sauvegarde : le prêt reste une couche, et les
   * améliorations du joueur sur SES coques ne bougent pas.
   */
  shipUpgrades(shipId) {
    const id = shipId || this.save.data.ship;
    const pret = this.save.data.pret;
    if (pret && pret.coque === id) return maxUpgrades();
    const all = this.save.data.upgrades;
    if (!all[id]) {
      all[id] = { engine: 0, hull: 0, cargo: 0, beam: 0, handling: 0, scanner: 0 };
    }
    return all[id];
  }

  upgradeLevel(id, shipId) { return this.shipUpgrades(shipId)[id] || 0; }

  nextUpgradeCost(id) {
    const u = UPGRADES.find((x) => x.id === id);
    const lvl = this.upgradeLevel(id);
    if (!u || lvl >= u.max) return null;
    return upgradeCost(u, lvl);
  }

  buyUpgrade(id) {
    const cost = this.nextUpgradeCost(id);
    if (cost === null || this.credits < cost) return false;
    this.credits -= cost;
    this.shipUpgrades()[id] = this.upgradeLevel(id) + 1;
    this.save.save();
    return true;
  }

  /**
   * Niveau d'expérience du joueur.
   *
   * Recalculé depuis la sauvegarde plutôt que reçu de XpSystem : l'économie
   * n'a pas besoin de tout le système pour lire un seul nombre, et les deux
   * lisent de toute façon la même valeur.
   */
  get level() { return levelFor(this.save.data.xp || 0); }

  /**
   * Ce qui manque encore pour acheter un vaisseau, ou null s'il est
   * accessible. Sert aussi bien au bouton d'achat qu'à l'affichage de la
   * carte : le joueur doit voir CE qui bloque, pas seulement que ça bloque.
   */
  shipBlocker(id) {
    const s = SHIPS[id];
    if (!s) return { raison: 'inconnu' };
    if (this.save.data.ownedShips.includes(id)) return null;
    // Le niveau d'abord : c'est la condition la plus longue à remplir, et
    // annoncer un prix qu'on ne peut pas encore payer serait trompeur.
    if (s.minLevel && this.level < s.minLevel) {
      return { raison: 'niveau', requis: s.minLevel, actuel: this.level };
    }
    if (this.credits < s.cost) {
      return { raison: 'credits', requis: s.cost, actuel: this.credits };
    }
    return null;
  }

  buyShip(id) {
    const s = SHIPS[id];
    // Le test « déjà possédé » est distinct du blocage : shipBlocker() rend
    // null pour une coque acquise — rien ne bloque, elle est à nous — et
    // sans cette ligne un second achat repassait, débitant les crédits une
    // fois de plus pour un vaisseau déjà au hangar.
    if (!s || this.save.data.ownedShips.includes(id)) return false;
    if (this.shipBlocker(id) !== null) return false;
    this.credits -= s.cost;
    this.save.data.ownedShips.push(id);
    this.save.save();
    return true;
  }

  selectShip(id) {
    if (!this.save.data.ownedShips.includes(id)) return false;
    this.save.data.ship = id;
    this.save.save();
    return true;
  }

  buyModule(id) {
    const m = MODULES.find((x) => x.id === id);
    if (!m || this.save.data.modules.owned.includes(id) || this.credits < m.cost) return false;
    this.credits -= m.cost;
    this.save.data.modules.owned.push(id);
    this.save.save();
    return true;
  }

  toggleModule(id) {
    const eq = this.save.data.modules.equipped;
    if (!this.save.data.modules.owned.includes(id)) return false;
    const i = eq.indexOf(id);
    if (i >= 0) eq.splice(i, 1); else eq.push(id);
    this.save.save();
    return true;
  }

  /**
   * Verse le remboursement des améliorations dupliquées par une version
   * antérieure du jeu (voir SaveManager.reparerUpgradesPartages).
   *
   * Le joueur n'a jamais payé ces niveaux, mais il les avait : les retirer
   * sans contrepartie serait une perte sèche. On rend leur valeur au barème
   * d'achat, une seule fois.
   *
   * @returns {credits, ships} ou null s'il n'y avait rien à rembourser.
   */
  claimUpgradeRefund() {
    const rendus = this.save.data.upgradeRefund;
    if (!Array.isArray(rendus) || !rendus.length) return null;

    let total = 0;
    for (const r of rendus) {
      for (const u of UPGRADES) {
        const niv = (r.levels && r.levels[u.id]) || 0;
        for (let l = 0; l < niv; l++) total += upgradeCost(u, l);
      }
    }
    this.credits += total;
    delete this.save.data.upgradeRefund;
    this.save.save();
    return { credits: total, ships: rendus.map((r) => r.id) };
  }

  // --- carburant ----------------------------------------------------------
  // Le carburant appartient au VAISSEAU, comme la structure. Une valeur
  // unique faisait qu'un plein payé pour le Mosquito remplissait aussi le
  // Scout resté au hangar : on payait un réservoir, on en remplissait trois.
  get fuel() { return this.fuelOf(); }
  set fuel(v) { this.setFuelOf(v); }

  /**
   * Carburant du vaisseau demandé (l'actif par défaut).
   *
   * Une coque PRÊTÉE part toujours pleine : pendant l'histoire il n'y a ni
   * garage ni ravitaillement. Un joueur bloqué faute de carburant sur une
   * coque qui ne lui appartient pas n'aurait aucun moyen d'avancer.
   */
  fuelOf(ship = this.save.data.ship) {
    const pret = this.save.data.pret;
    if (pret && pret.coque === ship) return FUEL.capacity;
    const f = this.save.data.fuels;
    const v = f && f[ship];
    // Sans valeur enregistrée, le réservoir est plein : un vaisseau qu'on
    // vient d'acheter sort du hangar prêt à partir.
    return Math.max(0, Math.min(FUEL.capacity,
      typeof v === 'number' ? v : FUEL.capacity));
  }

  setFuelOf(v, ship = this.save.data.ship) {
    // La consommation d'une coque prêtée ne se garde pas : elle repart
    // pleine à l'étape suivante.
    const pret = this.save.data.pret;
    if (pret && pret.coque === ship) return;
    if (!this.save.data.fuels) this.save.data.fuels = {};
    this.save.data.fuels[ship] = Math.max(0, Math.min(FUEL.capacity, v));
  }

  /** Carburant embarqué au départ : jamais zéro, on part toujours (§14.2). */
  departureFuel() { return Math.max(FUEL.minStart, this.fuel); }

  // --- structure ------------------------------------------------------------
  // La coque garde ses dégâts d'une expédition à l'autre. Tout est manipulé en
  // fraction (0..1) : le maximum change avec les améliorations de coque, et un
  // nombre de points absolu aurait réparé ou mutilé le vaisseau à chaque achat.

  /**
   * Structure restante du vaisseau, en fraction.
   *
   * Une coque PRÊTÉE part toujours intacte : pendant l'histoire il n'y a ni
   * garage ni réparation — on découvre les métiers, on ne gère pas un
   * atelier. Sans ça, la deuxième mission démarrait sur un vaisseau abîmé
   * que le joueur n'avait aucun moyen de remettre en état.
   */
  hullRatio(ship = this.save.data.ship) {
    const pret = this.save.data.pret;
    if (pret && pret.coque === ship) return 1;
    const h = this.save.data.hull;
    const v = h && h[ship];
    return typeof v === 'number' ? clamp(v, 0, 1) : 1;
  }

  /** Enregistre l'état de la coque au retour d'expédition. */
  setHullRatio(ratio, ship = this.save.data.ship) {
    // Les dégâts d'une coque prêtée ne se gardent pas : elle n'appartient
    // pas au joueur, et il ne peut pas la réparer.
    const pret = this.save.data.pret;
    if (pret && pret.coque === ship) return;
    if (!this.save.data.hull) this.save.data.hull = {};
    this.save.data.hull[ship] = clamp(ratio, 0, 1);
    this.save.save();
  }

  /**
   * Structure au départ. Comme le carburant, on garantit de quoi jouer : un
   * joueur sans le sou repart avec une épave, mais il repart.
   */
  departureHullRatio(ship = this.save.data.ship) {
    return Math.max(REPAIR.minStart, this.hullRatio(ship));
  }

  /**
   * Prix d'une réparation. `ratio` omis = remise à neuf complète.
   * Le naufrage est majoré : on paie sa mort, mais on la paie une fois.
   */
  repairCost(ratio, ship = this.save.data.ship) {
    const stats = computeStats(ship, this.shipUpgrades(ship), this.save.data.modules);
    const actuel = this.hullRatio(ship);
    const cible = clamp(ratio ?? 1, 0, 1);
    if (cible <= actuel) return 0;
    const points = (cible - actuel) * stats.hullMax;
    const majoration = this.save.data.wrecked ? REPAIR.wreckSurcharge : 1;
    return Math.round(points * REPAIR.pricePerHp * majoration);
  }

  /** Répare jusqu'à `ratio` (omis = à neuf). Renvoie false si trop cher. */
  repair(ratio, ship = this.save.data.ship) {
    const cible = clamp(ratio ?? 1, 0, 1);
    const cost = this.repairCost(cible, ship);
    if (cost <= 0) return false;
    if (this.credits < cost) return false;
    this.credits -= cost;
    if (!this.save.data.hull) this.save.data.hull = {};
    this.save.data.hull[ship] = cible;
    // La majoration ne s'applique qu'une fois : elle sanctionne le naufrage,
    // pas chaque réparation partielle qui suit.
    if (cible >= 1) this.save.data.wrecked = false;
    this.save.save();
    return true;
  }

  /** Réparation la plus grande que le joueur peut s'offrir. */
  affordableHullRatio(ship = this.save.data.ship) {
    const stats = computeStats(ship, this.shipUpgrades(ship), this.save.data.modules);
    const majoration = this.save.data.wrecked ? REPAIR.wreckSurcharge : 1;
    const parPoint = REPAIR.pricePerHp * majoration;
    const points = this.credits / parPoint;
    return clamp(this.hullRatio(ship) + points / stats.hullMax, 0, 1);
  }

  /** Prix pour faire le plein. */
  refillCost() {
    return Math.round((FUEL.capacity - this.fuel) * FUEL.pricePerUnit);
  }

  /** Achète du carburant. `units` omis = plein complet. */
  buyFuel(units) {
    const manquant = FUEL.capacity - this.fuel;
    const want = Math.min(units ?? manquant, manquant);
    if (want <= 0) return false;
    const cost = Math.round(want * FUEL.pricePerUnit);
    if (this.credits < cost) return false;
    this.credits -= cost;
    this.fuel = this.fuel + want;
    this.save.save();
    return true;
  }

  /**
   * Recharge solaire accumulée pendant l'absence. Plafonnée en niveau (75 %)
   * ET en durée : s'absenter trois jours ne rapporte pas plus qu'une journée,
   * sinon le meilleur jeu serait de ne pas jouer.
   * @returns {{gained:number, hours:number, capped:boolean}}
   */
  applySolar(now = Date.now()) {
    const last = this.save.data.lastSeen || now;
    const heures = Math.max(0, Math.min((now - last) / 3600000, FUEL.solarMaxHours));
    // Le Supporter Pack recharge jusqu'à 100 % au lieu de 75 %, et deux fois
    // plus vite : le joueur qui soutient le jeu revient prêt à partir, sans
    // détour par la station-service ni par une publicité.
    const sup = this.hasSupporter;
    const ratio = sup ? SUPPORTER.solarCap : FUEL.solarCap;
    const vitesse = sup ? SUPPORTER.solarSpeed : 1;
    const plafond = FUEL.capacity * ratio;
    const avant = this.fuel;
    const gagne = Math.min(
      Math.max(0, plafond - avant),
      (heures * vitesse / FUEL.solarHours) * plafond,
    );
    if (gagne > 0) this.fuel = avant + gagne;
    this.save.data.lastSeen = now;
    this.save.save();
    return {
      gained: Math.round(gagne),
      hours: heures,
      capped: this.fuel >= plafond - 0.5 && avant < plafond,
      supporter: sup,
    };
  }

  // --- Supporter Pack (§26.3) -----------------------------------------------
  /** Vrai si le joueur a acheté le pack de soutien. */
  get hasSupporter() { return !!this.save.data.supporter; }

  /**
   * Enregistre l'achat. Appelé après confirmation de Google Play — jamais
   * sur un simple clic, exactement comme pour les récompenses publicitaires.
   */
  grantSupporter() {
    this.save.data.supporter = true;
    this.save.save();
  }

  /** Publicité facultative : complète le réservoir au-delà du plafond solaire. */
  adTopUpAvailable() { return this.fuel < FUEL.capacity * FUEL.adTopUp - 0.5; }

  claimAdTopUp() {
    if (!this.adTopUpAvailable()) return 0;
    const avant = this.fuel;
    this.fuel = FUEL.capacity * FUEL.adTopUp;
    this.save.save();
    return Math.round(this.fuel - avant);
  }

  // --- remorqueur ---------------------------------------------------------
  get hasTowing() { return !!this.save.data.towing; }

  buyTowing() {
    if (this.hasTowing || this.credits < TOWING.cost) return false;
    this.credits -= TOWING.cost;
    this.save.data.towing = true;
    this.save.save();
    return true;
  }

  // --- consommables -------------------------------------------------------
  consumableCount(id) { return this.save.data.consumables[id] || 0; }

  buyConsumable(id) {
    const c = CONSUMABLE_BY_ID[id];
    if (!c) return false;
    if (this.consumableCount(id) >= c.max) return false;
    if (this.credits < c.cost) return false;
    this.credits -= c.cost;
    this.save.data.consumables[id] = this.consumableCount(id) + 1;
    this.save.save();
    return true;
  }

  /** Retire un exemplaire au moment de l'usage. */
  spendConsumable(id) {
    if (this.consumableCount(id) <= 0) return false;
    this.save.data.consumables[id] -= 1;
    this.save.save();
    return true;
  }

  /** Résumé de vente par ressource, pour l'écran de résultat. */
  breakdown(items) {
    const out = {};
    for (const it of items) {
      const r = RESOURCES[it.res];
      if (!out[it.res]) {
        out[it.res] = { name: t('res.' + it.res, null, r.name), color: r.color, count: 0, value: 0 };
      }
      out[it.res].count++;
      out[it.res].value += it.value;
    }
    return Object.values(out).sort((a, b) => b.value - a.value);
  }
}
