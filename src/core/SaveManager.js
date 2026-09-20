// Sauvegarde locale JSON (§33). Aucun compte, aucun serveur.

// Conservée telle quelle au renommage du jeu en AFTERSHORE : la changer
// effacerait la partie de tous ceux qui jouent déjà. Elle est interne, jamais
// affichée — l'ancien nom n'a donc aucune conséquence visible.
const KEY = 'voidhauler.save.v1';

const DEFAULT = () => ({
  version: 1,
  credits: 0,
  ship: 'scout',
  ownedShips: ['scout'],
  // Coque prêtée par l'histoire : { coque, precedente } ou null. Les modes
  // écrivent `ship` sur le disque en démarrant, donc un prêt SURVIT à une
  // fermeture brutale — sans cette trace, le joueur rouvrait le jeu aux
  // commandes d'un MULE absent de sa flotte. Au chargement, on rend.
  pret: null,
  // Étape d'histoire atteinte. DOIT figurer ici : la fusion au chargement ne
  // conserve que les clés de ce modèle (voir _deepMerge), et son absence
  // effaçait la progression de campagne à CHAQUE ouverture du jeu — le
  // joueur repartait de la première étape sans jamais comprendre pourquoi.
  campagne: 0,
  // Même piège que `campagne`, trouvé en auditant le modèle : ces trois clés
  // s'écrivaient sans jamais figurer ici, donc disparaissaient à chaque
  // ouverture. `chasseFaite` est la plus grave — c'est le verrou d'un avis
  // de recherche par jour, et sans lui la prime se réencaissait à volonté
  // en relançant le jeu.
  chasseFaite: 0,               // jour du dernier avis encaissé
  gardianRecord: { vagues: 0, xp: 0 },
  adRewards: [],
  // Améliorations PAR VAISSEAU. Un objet global signifiait qu'un vaisseau
  // acheté 2 600 crédits arrivait déjà au maximum : plus rien à y investir,
  // et l'achat n'apportait que des statistiques de base.
  upgrades: {
    scout: { engine: 0, hull: 0, cargo: 0, beam: 0, handling: 0, scanner: 0 },
    mule: { engine: 0, hull: 0, cargo: 0, beam: 0, handling: 0, scanner: 0 },
    hornet: { engine: 0, hull: 0, cargo: 0, beam: 0, handling: 0, scanner: 0 },
  },
  modules: { owned: [], equipped: [] },
  consumables: { nitro: 0, decoy: 0, repulse: 0 },
  // Carburant PAR VAISSEAU : chacun porte son propre réservoir. `fuel` est
  // conservé pour migrer les anciennes sauvegardes.
  fuel: 620,
  fuels: { scout: 620, mule: 620, hornet: 620 },
  // Structure restante par vaisseau, en fraction de la coque max (0..1).
  // Stockée en fraction et non en points : les améliorations de coque font
  // varier le maximum, et un nombre absolu aurait donné des vaisseaux
  // « réparés » ou mutilés à chaque achat.
  hull: { scout: 1, mule: 1, hornet: 1 },
  wrecked: false,          // vaisseau détruit : remise en état majorée
  towing: false,           // assurance remorquage achetée
  lastSeen: 0,             // horodatage pour la recharge solaire hors ligne
  tutorialDone: false,
  // Leçons déjà vues : chacune ne s'affiche qu'une fois, à vie.
  lessonsSeen: {},
  introSeen: false,        // intro BD vue (ou passée) au moins une fois
  supporter: false,        // Supporter Pack acheté : pas de bannière, solaire à 100 %
  upgradesFixed: false,    // correction des améliorations dupliquées déjà appliquée
  // Améliorations retirées par cette correction, en attente de remboursement.
  // Déclaré ici car deepMerge ne conserve que les clés du modèle : sans
  // cette ligne, le remboursement calculé par migrate() était effacé avant
  // d'avoir pu être versé.
  upgradeRefund: null,
  // --- carrières (notes d'évolution §2) ------------------------------------
  // Chaque vaisseau débloque une façon de jouer, pas seulement des
  // statistiques. Ce qui est débloqué se déduit des vaisseaux possédés, mais
  // on garde une trace explicite : elle sert à déclencher l'écran de
  // déblocage une seule fois, et à savoir ce que le joueur a déjà vu.
  careers: {
    racingSeen: false,     // l'écran « RACING LEAGUE DÉBLOQUÉE » a été montré
    marketSeen: false,     // idem pour le MARKET (Mule)
  },
  // Résultats de courses, par identifiant de parcours. Un seul meilleur temps
  // conservé par course : le classement en ligne s'appuiera dessus.
  races: {},
  raceStats: { runs: 0, gold: 0, silver: 0, bronze: 0 },
  records: {
    bestRun: 0,
    bestCargoValue: 0,
    longestDist: 0,
    mostItems: 0,
    biggestItem: 0,
    biggestItemName: '—',
    bestStreak: 0,
    totalValue: 0,
  },
  stats: { runs: 0, extractions: 0, deaths: 0, streak: 0, itemsTotal: 0, timePlayed: 0 },
  // Expérience cumulée. Ne plafonne jamais, contrairement aux crédits — c'est
  // ce qui donne une raison de jouer quand tout est acheté.
  xp: 0,
  xpBySource: {},          // d'où vient la progression, pour l'équilibrage
  // lang : 'auto' suit la langue du téléphone, sinon 'fr' / 'en'.
  // adSlot : maquette de bannière publicitaire, pour évaluer la mise en page.
  // handed : main qui PILOTE. 'right' = pouce droit sur le stick, donc les
  // boutons d'objets passent à gauche pour ne pas être accrochés par erreur.
  settings: {
    sfx: true, music: true, haptics: true, fx: true, lang: 'auto',
    adSlot: false,
    // handed : main qui pilote en mode LIBRE. Détermine le côté des boutons
    // d'objets, qui doivent rester loin du pouce de pilotage.
    handed: 'right',
    // stick : 'fixed' (manette en bas), 'float' (sous le doigt), 'auto'
    // (libre en expédition, fixe en course).
    stick: 'fixed',
    // Côté de la manette FIXE. Réglage distinct de `handed` : on ne pilote
    // pas de la même main selon le mode. En libre on touche où l'on veut,
    // souvent de la main dominante ; avec une manette en bas, c'est le pouce
    // de la main qui ne tient pas le téléphone.
    stickSide: 'left',
  },
});

export class SaveManager {
  constructor() {
    this.data = DEFAULT();
    this.load();
  }

  load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return;
      const parsed = migrate(JSON.parse(raw));
      // Fusion tolérante : une sauvegarde plus ancienne ne casse pas le jeu.
      this.data = deepMerge(DEFAULT(), parsed);
    } catch (e) {
      console.warn('[save] illisible, réinitialisation', e);
      this.data = DEFAULT();
    }
  }

  save() {
    // Le mode démo joue sur la vraie sauvegarde : sans ce garde-fou, chaque
    // run du pilote automatique fausse les records et le taux d'extraction
    // du joueur — donc les seules données d'équilibrage qui comptent (§45).
    if (this.readOnly) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(this.data));
    } catch (e) {
      console.warn('[save] écriture impossible', e);
    }
  }

  reset() {
    this.data = DEFAULT();
    this.save();
  }

  get settings() { return this.data.settings; }
  get records() { return this.data.records; }
  get stats() { return this.data.stats; }
}

/**
 * Met à niveau une sauvegarde d'une version antérieure.
 *
 * Les améliorations étaient communes à tous les vaisseaux. On les attribue au
 * vaisseau réellement piloté au moment de la sauvegarde : c'est là que le
 * joueur a investi. Les autres repartent à zéro, ce qui est le comportement
 * voulu — un vaisseau neuf doit être un nouveau départ.
 */
function migrate(data) {
  if (!data || typeof data !== 'object') return data;
  const up = data.upgrades;
  const ancien = up && typeof up.engine === 'number';   // ancien format à plat
  if (ancien) {
    const ship = data.ship || 'scout';
    data.upgrades = { [ship]: up };
    console.info(`[save] améliorations migrées vers « ${ship} »`);
  }
  renommerMosquito(data);
  reparerUpgradesPartages(data);
  migrerCarburant(data);
  return data;
}

/**
 * Le MOSQUITO est devenu le HORNET.
 *
 * Le nom seul change — mêmes caractéristiques, même prix, même rôle. Mais
 * l'identifiant sert de clé partout dans la sauvegarde : vaisseaux possédés,
 * améliorations, carburant, structure, records de course. Sans cette
 * migration, un joueur qui a payé 30 000 crédits perdrait sa coque et tout
 * ce qu'il y a investi.
 *
 * Migration définitive : une fois passée, plus aucune trace de l'ancien nom.
 */
function renommerMosquito(data) {
  const AVANT = 'mosquito';
  const APRES = 'hornet';
  let touche = false;

  // Vaisseau actif.
  if (data.ship === AVANT) { data.ship = APRES; touche = true; }

  // Flotte possédée : on remplace sans dupliquer.
  if (Array.isArray(data.ownedShips)) {
    const i = data.ownedShips.indexOf(AVANT);
    if (i >= 0) {
      data.ownedShips[i] = APRES;
      // Un doublon serait possible si la migration tournait deux fois.
      data.ownedShips = [...new Set(data.ownedShips)];
      touche = true;
    }
  }

  // Tables indexées par vaisseau : améliorations, carburant, structure.
  for (const cle of ['upgrades', 'fuels', 'hull']) {
    const table = data[cle];
    if (table && typeof table === 'object' && AVANT in table) {
      // On n'écrase jamais une valeur déjà présente sous le nouveau nom :
      // elle serait plus récente.
      if (!(APRES in table)) table[APRES] = table[AVANT];
      delete table[AVANT];
      touche = true;
    }
  }

  if (touche) console.info('[save] MOSQUITO renommé en HORNET');
}

/**
 * Le carburant était une valeur unique partagée par tous les vaisseaux : un
 * plein payé pour l'un remplissait les autres restés au hangar. Il appartient
 * désormais à chaque vaisseau, comme la structure.
 *
 * La valeur existante est attribuée au vaisseau actif — c'est lui qu'on
 * pilotait, donc c'est son réservoir. Les autres partent pleins : le joueur a
 * payé pour un vaisseau, on ne lui retire rien.
 */
function migrerCarburant(data) {
  if (data.fuels && typeof data.fuels === 'object') return;
  const actif = data.ship || 'scout';
  const restant = typeof data.fuel === 'number' ? data.fuel : undefined;
  data.fuels = {};
  if (restant !== undefined) {
    data.fuels[actif] = restant;
    console.info(`[save] carburant attribué à « ${actif} » (${Math.round(restant)})`);
  }
}

/**
 * Répare les sauvegardes où plusieurs vaisseaux partagent EXACTEMENT les
 * mêmes niveaux d'améliorations.
 *
 * Une version antérieure du jeu renvoyait le même objet pour tous les
 * vaisseaux : améliorer le Scout améliorait aussi le Mule, gratuitement. Le
 * code actuel isole correctement chaque vaisseau, mais les sauvegardes
 * existantes portent encore la trace du défaut.
 *
 * On remet à zéro les vaisseaux qui n'ont pas été investis, et on rend au
 * joueur la valeur correspondante : il n'a jamais payé ces niveaux, mais il
 * ne doit pas non plus les perdre sans contrepartie.
 *
 * Ne s'exécute qu'une fois — un drapeau l'empêche de rejouer et de créditer
 * indéfiniment.
 */
function reparerUpgradesPartages(data) {
  if (data.upgradesFixed) return;
  const up = data.upgrades;
  if (!up || typeof up !== 'object') return;

  const cle = (o) => Object.keys(o || {}).sort()
    .map((k) => `${k}:${o[k]}`).join(',');
  const somme = (o) => Object.values(o || {}).reduce((a, b) => a + (b || 0), 0);

  // On regroupe les vaisseaux par signature identique. Un groupe de deux ou
  // plus vient forcément de la duplication : la probabilité qu'un joueur
  // atteigne exactement les mêmes six niveaux sur deux vaisseaux, en payant
  // 40 750 crédits deux fois, est négligeable.
  //
  // Le vaisseau conservé est celui de départ du groupe — le SCOUT s'il en
  // fait partie, sinon le premier. Prendre le vaisseau ACTIF comme référence
  // ne marchait pas : le joueur peut piloter un vaisseau neuf, à zéro, et la
  // correction ne détectait alors rien.
  const groupes = new Map();
  for (const id of Object.keys(up)) {
    if (somme(up[id]) === 0) continue;
    const sig = cle(up[id]);
    if (!groupes.has(sig)) groupes.set(sig, []);
    groupes.get(sig).push(id);
  }

  const rendus = [];
  for (const membres of groupes.values()) {
    if (membres.length < 2) continue;          // niveaux uniques : légitimes
    const garde = membres.includes('scout') ? 'scout' : membres[0];
    for (const id of membres) {
      if (id === garde) continue;
      rendus.push({ id, levels: { ...up[id] } });
      up[id] = { engine: 0, hull: 0, cargo: 0, beam: 0, handling: 0, scanner: 0 };
    }
  }

  data.upgradesFixed = true;
  if (!rendus.length) return;

  // Remboursement : calculé au même barème que l'achat.
  data.upgradeRefund = rendus;
  console.info('[save] améliorations dupliquées corrigées :',
    rendus.map((r) => r.id).join(', '));
}

// Champs dont les clés sont libres : leur contenu est repris tel quel au lieu
// d'être filtré par le modèle. Sans ça, `races` — indexé par identifiant de
// parcours — serait vidé à chaque lancement, et le joueur perdrait tous ses
// temps.
const DICTIONNAIRES = new Set(['races', 'upgrades', 'hull', 'fuels',
  'consumables', 'lessonsSeen', 'xpBySource']);

function deepMerge(base, over, cle) {
  if (DICTIONNAIRES.has(cle) && over && typeof over === 'object'
      && !Array.isArray(over)) {
    // On part du modèle pour garder les clés attendues (les trois vaisseaux),
    // puis on ajoute librement celles du joueur.
    const out = { ...base };
    for (const k of Object.keys(over)) {
      out[k] = k in base ? deepMerge(base[k], over[k]) : over[k];
    }
    return out;
  }
  return _deepMerge(base, over);
}

function _deepMerge(base, over) {
  if (over === null || over === undefined) return base;
  // `base` nul : on prend la valeur sauvegardée telle quelle. Sans ce garde,
  // une seule clé à null dans le modèle faisait planter la fusion — et toute
  // la sauvegarde du joueur était réinitialisée.
  if (base === null || base === undefined) return over;
  if (Array.isArray(base)) return Array.isArray(over) ? over : base;
  if (typeof base !== 'object') return typeof over === typeof base ? over : base;
  const out = { ...base };
  for (const k of Object.keys(base)) {
    if (k in over) out[k] = deepMerge(base[k], over[k], k);
  }
  return out;
}
