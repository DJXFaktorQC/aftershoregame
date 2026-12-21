// ---------------------------------------------------------------------------
// AFTERSHORE — Toutes les valeurs d'équilibrage au même endroit.
// Règle du projet : on ajuste ICI, jamais dans le code des systèmes.
// ---------------------------------------------------------------------------

// Langage visuel (§20.3 : la lecture prime sur le réalisme).
// Trois familles qui ne doivent JAMAIS se confondre :
//   BUTIN    — couleur vive + cœur lumineux pulsant  → ça se ramasse
//   OBSTACLE — brun-gris mat, sans lueur             → ça fait mal si on le percute
//   HOSTILE  — rouge pur + anneau d'alerte pulsant   → ça te tue
export const COLORS = {
  bg: '#04101f',
  bgFar: '#07152b',
  ink: '#d7f9ff',
  dim: '#5279a8',
  accent: '#ffcc00',
  hot: '#ff3b9d',
  blue: '#3399ff',
  green: '#66ff66',
  danger: '#ff4d6d',
  hull: '#66ff66',
  station: '#49e8ff',
  rock: '#96785c',      // obstacles : minéral, chaud, mat
  hostile: '#ff2020',   // hostiles : rouge pur, réservé exclusivement
};

// --- Ressources (§4) -------------------------------------------------------
export const RESOURCES = {
  // Bleu acier clair, volontairement lumineux : l'ancien gris-bleu se
  // confondait avec les astéroïdes et on ne savait plus quoi ramasser.
  scrap:    { id: 'scrap',    name: 'Ferraille', color: '#b9d9f2', value: 8,   tier: 0, heat: 0 },
  carbon:   { id: 'carbon',   name: 'Carbone',   color: '#7fd0a8', value: 20,  tier: 1, heat: 0 },
  crystal:  { id: 'crystal',  name: 'Cristal',   color: '#49e8ff', value: 60,  tier: 2, heat: 0.3 },
  gold:     { id: 'gold',     name: 'Or',        color: '#ffcc00', value: 150, tier: 3, heat: 0.8 },
  artifact: { id: 'artifact', name: 'Artefact',  color: '#ff3b9d', value: 430, tier: 4, heat: 1.4 },
};

// --- Objets récupérables (§5) ---------------------------------------------
// r = rayon, mass = masse, vol = volume en soute, mul = multiplicateur de valeur
// w = poids de spawn de base, res = ressources possibles
//
// Les rayons ont été augmentés d'un tiers : à l'ancienne taille (11 à 25
// unités, soit 22 à 50 px), aucune silhouette n'était reconnaissable — une
// toilette et une capsule donnaient la même tache lumineuse. Un objet doit
// pouvoir raconter ce qu'il est (§20.3 : la lecture prime sur le réalisme).
export const DEBRIS = [
  { id: 'crate',     name: 'Caisse',               shape: 'box',     r: 15, mass: 2,  vol: 4,  mul: 1.0, w: 22, res: ['scrap', 'carbon'] },
  { id: 'battery',   name: 'Batterie',             shape: 'battery', r: 16, mass: 3,  vol: 6,  mul: 1.3, w: 14, res: ['carbon', 'crystal'] },
  { id: 'hull',      name: 'Morceau de coque',     shape: 'hull',    r: 27, mass: 7,  vol: 12, mul: 1.1, w: 13, res: ['scrap', 'carbon'] },
  { id: 'panel',     name: 'Panneau solaire',      shape: 'panel',   r: 31, mass: 4,  vol: 14, mul: 1.4, w: 12, res: ['carbon', 'crystal'] },
  { id: 'antenna',   name: 'Antenne',              shape: 'antenna', r: 24, mass: 2.5, vol: 9, mul: 1.2, w: 10, res: ['scrap', 'carbon'] },
  { id: 'pod',       name: 'Capsule',              shape: 'pod',     r: 20, mass: 4,  vol: 8,  mul: 1.7, w: 9,  res: ['crystal', 'gold'] },
  { id: 'engine',    name: 'Moteur',               shape: 'engine',  r: 23, mass: 8,  vol: 11, mul: 1.9, w: 8,  res: ['carbon', 'crystal'] },
  { id: 'wreckdrone',name: 'Drone détruit',        shape: 'drone',   r: 19, mass: 4,  vol: 8,  mul: 1.8, w: 7,  res: ['carbon', 'crystal', 'gold'] },
  { id: 'satellite', name: 'Morceau de satellite', shape: 'sat',     r: 34, mass: 6,  vol: 17, mul: 2.1, w: 7,  res: ['crystal', 'gold'] },
  { id: 'toilet',    name: 'Toilette spatiale',    shape: 'toilet',  r: 18, mass: 3,  vol: 10, mul: 0.5, w: 4,  res: ['scrap'] },
  // Objets absurdes : valeur ridicule, volume encombrant. Ils font sourire et
  // punissent la cupidité aveugle — ramasser sans regarder coûte de la place.
  { id: 'hydrant',   name: 'Borne-fontaine',       shape: 'hydrant', r: 17, mass: 5,  vol: 9,  mul: 0.4, w: 4,  res: ['scrap'] },
  { id: 'roadster',  name: 'Décapotable perdue',   shape: 'car',     r: 30, mass: 12, vol: 26, mul: 1.6, w: 2,  res: ['scrap', 'carbon', 'gold'] },
  { id: 'science',   name: 'Module scientifique',  shape: 'sci',     r: 28, mass: 5,  vol: 15, mul: 2.6, w: 4,  res: ['crystal', 'gold', 'artifact'] },
  { id: 'milcrate',  name: 'Coffre militaire',     shape: 'mil',     r: 22, mass: 6,  vol: 10, mul: 3.2, w: 3,  res: ['gold', 'artifact'] },
  { id: 'lostcargo', name: 'Cargo perdu',          shape: 'bigbox',  r: 51, mass: 22, vol: 42, mul: 3.4, w: 2,  res: ['crystal', 'gold', 'artifact'] },
];

// --- Vaisseaux (§10) -------------------------------------------------------
// Couleur de lignée : elle identifie le métier d'un vaisseau au premier coup
// d'œil, en jeu comme au garage — c'est le code des portraits.
//
// Deux teintes sont volontairement décalées de leur famille : le rouge pur
// est réservé aux HOSTILES et le vert franc à la jauge de structure. Un
// vaisseau de police en #ff2020 se confondrait avec une mine, et un cargo en
// #66ff66 avec une barre de vie. On garde donc un rouge orangé et un vert
// olive, reconnaissables sans marcher sur un signal existant.
export const LIGNEE_COLORS = {
  collecte: '#49e8ff',    // cyan — même famille que la station et le butin
  course: '#b478ff',      // violet — n'est utilisé nulle part ailleurs
  transport: '#9ad64a',   // vert olive, distinct du vert de structure
  police: '#ff7a3d',      // rouge orangé, distinct du rouge hostile
};

export const SHIPS = {
  // Rangés par LIGNÉE, dans l'ordre du carrousel du garage : chaque métier
  // suivi de son aboutissement. Faire défiler raconte alors la progression —
  // collecte, course, transport, police — au lieu d'aligner huit coques sans
  // rapport apparent.

  scout: {
    id: 'scout', lignee: 'collecte', name: 'SCOUT', cost: 0,
    tag: 'Équilibré. Bon partout, roi de rien.',
    r: 16, mass: 14, maxSpeed: 270, accel: 850, drag: 1.15, turn: 11,
    hull: 100, cargo: 280, beamRange: 175, beamPower: 1500, beamTargets: 5,
    massPenalty: 0.38, heat: 1.0,
  },
  ranger: {
    // Collecte aboutie : il trouve mieux et travaille plus vite que le Scout.
    // Il ne bat le Mule sur aucun chiffre de transport — c'est voulu, les
    // deux lignées ne visent pas la même chose.
    id: 'ranger', lignee: 'collecte', name: 'RANGER', cost: 40000,
    tag: 'Le Scout qui a appris son métier. Il voit plus loin et prend plus.',
    r: 17, mass: 16, maxSpeed: 290, accel: 900, drag: 1.14, turn: 11,
    hull: 140, cargo: 360, beamRange: 230, beamPower: 2000, beamTargets: 6,
    massPenalty: 0.34, heat: 1.1,
  },
  hornet: {
    // 30 000 : le HORNET n'est plus un achat secondaire, c'est la porte
    // d'entrée du Racing. Il doit se mériter sur plusieurs sessions — voir
    // VOID_HAULER_Notes_Evolution_Claude.md §4.
    id: 'hornet', lignee: 'course', name: 'HORNET', cost: 30000,
    tag: 'Rapide, discret, minuscule. Tu entres, tu sors.',
    r: 13, mass: 9, maxSpeed: 345, accel: 1180, drag: 1.3, turn: 15,
    hull: 70, cargo: 130, beamRange: 150, beamPower: 1250, beamTargets: 4,
    // heat 0.55 : sa vraie arme. Presque invisible, il peut aller très loin
    // là où le butin est riche, à condition de ne pas s'attarder.
    massPenalty: 0.52, heat: 0.55,
  },
  raptor: {
    // L'extrême du Hornet. En course il gagne des secondes ; en expédition,
    // 55 points de structure ne pardonnent pas une seule collision.
    id: 'raptor', lignee: 'course', name: 'RAPTOR', cost: 75000,
    tag: 'Tout pour la vitesse. Rien pour survivre à une erreur.',
    r: 12, mass: 8, maxSpeed: 400, accel: 1400, drag: 1.34, turn: 17,
    hull: 55, cargo: 90, beamRange: 140, beamPower: 1150, beamTargets: 3,
    massPenalty: 0.58, heat: 0.40,
  },
  mule: {
    // 50 000 : second grand déblocage, il ouvrira le MARKET et ses contrats.
    id: 'mule', lignee: 'transport', name: 'MULE', cost: 50000,
    tag: 'Grosse soute, rayon puissant. Mais il brille sur tous les radars.',
    // Coque 120 : plus FRAGILE que le SCOUT, pas plus solide. Un cargo n'est
    // pas un char — il porte, il ne encaisse pas. Sans ça, ses 219 points de
    // structure absorbaient les six drones que sa signature attirait, et sa
    // puissance n'avait aucune contrepartie.
    r: 21, mass: 26, maxSpeed: 210, accel: 580, drag: 1.05, turn: 7,
    hull: 120, cargo: 440, beamRange: 215, beamPower: 2150, beamTargets: 7,
    // heat 1.9 : le prix de la puissance. Les drones le repèrent presque
    // deux fois plus loin, et à pleine charge il ne peut pas les semer.
    massPenalty: 0.26, heat: 1.9,
  },
  mammoth: {
    // Le maximum de volume, pour les contrats du Market. Signature 2,4 : il
    // est visible de tout le secteur, et à pleine charge il ne sème rien.
    id: 'mammoth', lignee: 'transport', name: 'MAMMOTH', cost: 120000,
    tag: 'Une soute avec des moteurs. Tout le secteur sait qu’elle passe.',
    r: 25, mass: 34, maxSpeed: 185, accel: 520, drag: 1.02, turn: 5.5,
    hull: 160, cargo: 700, beamRange: 260, beamPower: 2800, beamTargets: 9,
    massPenalty: 0.20, heat: 2.4,
  },
  aegis: {
    id: 'aegis', lignee: 'police', name: 'AEGIS', cost: 35000, minLevel: 8,
    tag: 'Blindé, armé, sans soute. L’État paie, tu tiens le secteur.',
    r: 19, mass: 22, maxSpeed: 260, accel: 900, drag: 1.12, turn: 9,
    // Soute et rayon à zéro : en Gardian ils ne servent à rien, et les
    // afficher laisserait croire qu'on peut collecter avec.
    hull: 200, cargo: 0, beamRange: 0, beamPower: 0, beamTargets: 0,
    massPenalty: 0.30, heat: 1.3,
    // Bonus de canon, propres à la lignée. Le multiplicateur de chaleur
    // allonge les rafales sans toucher aux dégâts : on tient plus longtemps
    // le secteur, on ne tue pas plus vite.
    canonChaleur: 1.4,
  },
  titan: {
    id: 'titan', lignee: 'police', name: 'TITAN', cost: 90000, minLevel: 18,
    tag: 'Une forteresse mobile. Rien ne passe.',
    r: 24, mass: 32, maxSpeed: 240, accel: 780, drag: 1.06, turn: 7,
    hull: 320, cargo: 0, beamRange: 0, beamPower: 0, beamTargets: 0,
    massPenalty: 0.24, heat: 1.6,
    canonChaleur: 2.0,
    canonDegats: 1.5,
  },
};

// --- Améliorations (§12) ---------------------------------------------------
export const UPGRADES = [
  { id: 'engine',   name: 'Moteur',        desc: '+6 % vitesse, +8 % accélération',   max: 6, base: 220, step: 1.72 },
  { id: 'hull',     name: 'Blindage',      desc: '+16 points de structure',           max: 6, base: 200, step: 1.70 },
  { id: 'cargo',    name: 'Soute',         desc: '+18 % de capacité',                 max: 6, base: 260, step: 1.78 },
  { id: 'beam',     name: 'Rayon tracteur',desc: '+10 % portée, +15 % force',         max: 6, base: 240, step: 1.75 },
  { id: 'handling', name: 'Maniabilité',   desc: '+9 % réactivité, moins d’inertie',  max: 5, base: 210, step: 1.68 },
  { id: 'scanner',  name: 'Scanner',       desc: '+ portée de détection des signaux', max: 4, base: 300, step: 1.80 },
];

export const upgradeCost = (u, level) => Math.round(u.base * Math.pow(u.step, level) / 10) * 10;

// --- Modules à compromis (§13) --------------------------------------------
export const MODULES = [
  {
    id: 'tractor_mk4', name: 'TRACTOR MK-IV', cost: 950,
    pro: '+35 % portée, +20 % puissance du rayon',
    con: '+45 % d’attraction des objets dangereux',
  },
  {
    id: 'cargo_exp', name: 'CARGO EXPANSION', cost: 1150,
    pro: '+50 % de capacité de soute',
    con: '-12 % de vitesse maximale',
  },
  {
    id: 'overdrive', name: 'OVERDRIVE ENGINE', cost: 1350,
    pro: '+25 % de vitesse maximale',
    con: '+18 % de dégâts subis aux collisions',
  },
];

// --- Carburant et batterie solaire (§14, §26.1) ----------------------------
// Le carburant est le puits sans fond de l'économie : on en rachète toujours.
// Mais il ne doit JAMAIS empêcher de jouer — §14.2 met en garde contre les
// mécaniques d'énergie, et elles ne deviennent toxiques que quand elles
// bloquent. Ici, à sec, on part quand même avec un fond de réservoir : moins
// loin, c'est tout. La décision reste économique, jamais une barrière.
export const FUEL = {
  // 620 : de quoi couvrir trois expéditions. La recharge solaire en offre
  // 75 %, soit deux expéditions et demie gratuites au retour du joueur —
  // c'est ce qui fait de la séance du matin une vraie séance.
  capacity: 620,
  // Départ garanti : de quoi faire une VRAIE expédition courte, pas juste
  // sortir du hangar. À 70 le joueur ressortait à 900 m avec la soute vide —
  // une mécanique qui n'empêche pas de jouer mais rend le jeu inutile est
  // aussi mauvaise qu'une barrière.
  minStart: 200,
  // Mesuré : une expédition parcourt ~11 000 unités, pas 4 000 — on ne vole
  // jamais en ligne droite, on serpente pour ramasser et esquiver. À 0.0085
  // un plein couvre trois expéditions comme prévu. Les deux valeurs
  // précédentes (0.055 puis 0.025) venaient d'une estimation de la distance
  // à vol d'oiseau, pas du trajet réel.
  perUnit: 0.0085,
  idleDrain: 0.4,          // par seconde, moteurs allumés sans se déplacer
  // 9 crédits l'unité. Le carburant doit peser sans jamais rendre une
  // expédition déficitaire : à 16, une run à 2 000 de butin faisait PERDRE
  // 528 crédits, et le joueur en difficulté s'enfonçait — moins d'argent,
  // moins de carburant, moins de portée, encore moins d'argent. Une mauvaise
  // run doit rester maigre, jamais punitive.
  // Le profit vient toujours du nombre de runs : une run moyenne ne
  // rembourse qu'un cinquième de plein.
  pricePerUnit: 9,

  // Recharge hors ligne : la station travaille pendant l'absence du joueur.
  // Plafonnée à 75 % pour que la publicité facultative ait quelque chose à
  // offrir, et plafonnée dans le temps pour que s'absenter trois jours ne
  // rapporte pas plus qu'une journée — sinon le meilleur jeu serait de ne
  // pas jouer.
  solarCap: 0.75,
  solarHours: 6,           // durée pour atteindre le plafond
  solarMaxHours: 10,       // au-delà, plus rien ne s'accumule
  adTopUp: 1.0,            // ce que la publicité facultative complète

  // --- panne sèche --------------------------------------------------------
  // Le carburant est aussi une jauge de vol : à sec on ne meurt pas d'un coup,
  // on dérive. Le vaisseau devient lent et sourd, et les pirates rappliquent.
  // La mort doit rester la conséquence visible d'une décision, jamais une
  // surprise (§46) — d'où les avertissements et la dérive plutôt qu'un arrêt.
  lowWarn: 0.25,           // au quart : cadre ambre clignotant
  criticalWarn: 0.10,      // au dixième : cadre rouge, cadence doublée
  driftSpeed: 0.30,        // vitesse résiduelle en panne (fraction du max)
  driftAccel: 0.22,        // et accélération résiduelle
  strandedHeat: 2.6,       // signature multipliée : les charognards accourent
};

// --- Remorqueur ------------------------------------------------------------
// Assurance achetée d'avance : en panne sèche, il vient te chercher et
// ramène le cargo. Ce n'est pas un filet gratuit — il prélève une part de la
// cargaison sauvée. Le joueur paie cher pour transformer « je meurs » en
// « ça m'a coûté », ce qui l'autorise à pousser plus loin.
export const TOWING = {
  cost: 10000,
  delay: 12,               // secondes avant l'arrivée : il faut survivre
  salvageCut: 0.35,        // part du cargo prélevée en frais de sauvetage
  singleUse: true,         // consommé à l'usage, comme une assurance
};

// --- Réparations -----------------------------------------------------------
// La coque ne se répare plus toute seule entre deux expéditions : les dégâts
// suivent le joueur d'une run à l'autre. C'est ce qui donne un poids réel aux
// collisions — encaisser trois astéroïdes cesse d'être gratuit.
//
// Deux garde-fous, empruntés au carburant : on repart toujours avec de quoi
// jouer (minStart), et la réparation coûte assez pour compter sans jamais
// bloquer. Un joueur sans le sou repart avec une épave, mais il repart.
export const REPAIR = {
  // Structure minimale garantie au départ, en fraction de la coque max. À
  // 25 % on encaisse deux ou trois chocs : une expédition prudente reste
  // possible, mais foncer est puni.
  minStart: 0.25,
  // Prix par point de structure. Une coque de Scout (100) entièrement
  // détruite coûte 1400 — le prix d'une expédition moyenne, pas d'une
  // fortune.
  pricePerHp: 14,
  // Le naufrage coûte plus cher que l'usure : après une destruction, la
  // remise en état est majorée. On paie sa mort, mais on la paie une fois.
  wreckSurcharge: 1.6,
  // Seuil d'alerte au garage : en dessous, la coque est signalée en rouge.
  warnRatio: 0.5,
};

// --- Courses (événements) --------------------------------------------------
// Débloquées par l'achat du HORNET. C'est ce qui donne un sens à ce
// vaisseau : sans les courses, il est simplement moins bon qu'un SCOUT
// amélioré, et personne ne l'achète après avoir plafonné.
//
// Un parcours chronométré, sans butin ni soute : du pilotage pur. Le circuit
// est identique pour tout le monde le même jour — c'est ce qui rend un temps
// comparable et donne envie de recommencer.
export const RACE = {
  // La course se pilote plus lentement que l'expédition, et c'est délibéré.
  //
  // À 345 u/s dans un cadre portrait, un astéroïde entrant par le côté était
  // percuté en 0,55 s — sous le temps de réaction humain. Reculer la caméra
  // seule ne suffisait pas : à la distance nécessaire, le vaisseau devenait
  // un point de 14 px illisible.
  //
  // Le duo caméra + vitesse donne 21 px à l'écran et ~1 s pour réagir. La
  // course reste nerveuse — c'est le chrono qui crée la tension, pas
  // l'impossibilité de voir venir.
  speedMul: 0.75,
  // La lignée COURSE, entière : le HORNET ouvre le mode, le RAPTOR le
  // pousse plus loin. Une seule coque autorisée rendrait le RAPTOR inutile
  // là où il est le meilleur.
  ship: 'hornet',        // le vaisseau qui débloque les courses
  lignee: 'course',      // les coques admises sur un parcours
  // Le parcours est une suite de portes à franchir dans l'ordre.
  gates: 12,
  gateRadius: 62,          // rayon de la porte : large, on vise le pilotage
  spacing: 1150,           // distance entre deux portes
  // Densité d'obstacles le long du tracé. Assez pour obliger à choisir sa
  // ligne, pas assez pour transformer la course en loterie.
  asteroids: 26,
  mines: 10,
  // Aucun drone : ils poursuivent, donc ils rendraient les temps
  // incomparables d'une tentative à l'autre.
  timeLimit: 180,          // filet de sécurité, jamais atteint en pratique
  // Décompte avant le départ. Trois secondes : le temps de repérer la
  // première porte et de se préparer, sans laisser l'attente s'installer.
  countdown: 3.2,

  // Barème : temps visé -> crédits. Le premier palier doit être atteignable
  // dès la première tentative, sinon la course décourage au lieu d'attirer.
  //
  // RECALIBRÉS après le ralentissement (speedMul). Les anciennes valeurs
  // dataient de la course à 345 u/s ; à 258 u/s elles étaient devenues
  // inatteignables sans que rien ne le signale — l'or exigeait de voler
  // pratiquement en ligne droite à travers 26 astéroïdes (facteur de
  // serpentage 1,01, quand une ligne parfaite vaut déjà 1,05).
  //
  // Mesuré sur le tracé réel (12 portes × 1150 u = 13 800 u à 258 u/s) :
  //   ligne parfaite  ~56 s      bon pilotage  ~67 s      moyen  ~80 s
  //
  // Chaque palier vise donc un vrai niveau de jeu : le bronze tombe dès la
  // première course terminée, l'argent demande de propres trajectoires, et
  // l'or reste un exploit — atteignable, mais il faut la course de sa vie.
  tiers: [
    { name: 'bronze', time: 95, credits: 600 },
    { name: 'argent', time: 76, credits: 1400 },
    { name: 'or', time: 62, credits: 3000 },
  ],
  // La récompense n'est versée qu'une fois par parcours : on peut rejouer
  // autant qu'on veut pour améliorer son temps, mais pas pour farmer.
  // Rejouer et faire mieux verse la différence.
  weeklyMultiplier: 2.5,   // la course de la semaine est plus longue et paie plus
  weeklyGates: 14,
};

// ---------------------------------------------------------------------------
// MODE CONVOI — le métier de la lignée TRANSPORT
//
// Chaque lignée a son jeu : la collecte fouille, la course pilote, la police
// tient le secteur. Le transport n'avait rien — le MULE coûtait 55 expéditions
// pour offrir une soute plus grande DANS LE JEU DES AUTRES, et une signature
// qui attire les drones. On payait très cher pour moins bien jouer à la
// collecte. Personne n'achète ça.
//
// Le convoi est le contraire exact de l'expédition :
//
//   l'expédition  tu choisis où aller, tu fuis quand ça tourne mal
//   le convoi     la destination est imposée, et tu NE PEUX PAS fuir
//
// À 210 u/s pleine charge avec une signature de 1,9, semer un drone est
// impossible par construction. Le MULE n'a ni canon ni agilité. Sa seule
// défense est le TRAJET : la ligne droite traverse les zones chaudes, le
// détour est sûr mais coûte du temps et du carburant.
//
// Et le fret est réel : il occupe la soute, et il s'abîme. C'est là que les
// 120 points de coque du MULE prennent leur sens — il ne survit pas mieux
// qu'un SCOUT, il PROTÈGE SON CHARGEMENT.
// ---------------------------------------------------------------------------
export const CONVOI = {
  // Vaisseau qui ouvre les contrats. Même logique que le HORNET pour la
  // Racing League et l'AEGIS pour Gardian : acheter la coque, c'est acheter
  // le mode. Sans ça le MULE reste un achat de luxe sans emploi.
  ship: 'mule',
  lignee: 'transport',   // les coques agréées pour le fret

  // --- rémunération --------------------------------------------------------
  // La prime REMBOURSE le carburant, puis ajoute une marge. C'est ainsi que
  // fonctionne le transport : le client paie le trajet, le transporteur gagne
  // sur la marge.
  //
  // Ce n'est pas une faveur, c'est la seule structure qui marche. Mesuré :
  // sans défraiement, un contrat de 18 000 unités coûtait 1 377 de carburant
  // pour une prime de 1 300 — les longs trajets étaient DÉFICITAIRES, et le
  // mode se réduisait à enchaîner des livraisons de proximité.
  defraiementCarburant: true,
  primeBase: 300,
  // Par unité de volume transporté. C'est ce qui fait du MAMMOTH une
  // promotion : il ne va pas plus vite, il porte plus par voyage.
  primeParVolume: 1.3,

  // --- l'état du fret à l'arrivée ------------------------------------------
  // Le cœur du mode. Un convoi intact paie 1,6x la collecte à la minute ; une
  // épave paie trois fois MOINS qu'une expédition tranquille. L'écart est de
  // 5x entre bien et mal piloter — toute la valeur est dans la conduite, pas
  // dans la distance parcourue.
  //
  // Mesuré sur un contrat plein au MULE (440 de volume, 18 000 unités) :
  //   intact         872 cr    483 cr/min
  //   80 % intact    697 cr    386 cr/min
  //   moitié perdue  436 cr    241 cr/min   ← sous la collecte
  //   épave          174 cr     96 cr/min
  //
  // Référence : une expédition rapporte 918 cr nets en ~3 min, soit 306/min.
  fretDegatsParChoc: 0.06,   // fraction du fret perdue par collision sérieuse
  fretSeuilChoc: 65,         // même seuil que les dégâts de coque
  fretMineDegats: 0.18,      // une mine coûte cher : trois chocs d'un coup
  fretMinimum: 0.2,          // on livre toujours quelque chose, jamais rien

  // --- les contrats --------------------------------------------------------
  // Trois catégories, du sûr au tendu. Le joueur choisit son risque au départ
  // — c'est la décision qui fait le mode, exactement comme « rentre ou
  // continue » fait Gardian.
  //
  // La distance est la vraie difficulté : plus c'est loin, plus on traverse
  // de bandes de danger, et plus la meute a le temps de se former.
  contrats: [
    { id: 'local',    distance: 11000, remplissage: 0.55, menace: 0.6, delai: 150 },
    { id: 'regional', distance: 18000, remplissage: 0.80, menace: 1.0, delai: 210 },
    { id: 'longue',   distance: 26000, remplissage: 1.00, menace: 1.5, delai: 290 },
  ],

  // Bonus de ponctualité. Le délai n'est PAS une condition d'échec : rater
  // l'heure coûte le bonus, jamais le contrat. Une mécanique de temps qui
  // annule le travail accompli punit deux fois — §14.2, même raisonnement que
  // pour le carburant.
  bonusPonctualite: 0.25,

  // --- la route ------------------------------------------------------------
  // Le trajet n'est pas une ligne droite vide : il traverse des CORRIDORS.
  // Un corridor chaud est plus court mais dense en mines et en drones ; le
  // contournement est sûr et coûte du temps.
  //
  // C'est le seul choix tactique du mode, et il se rejoue à chaque segment.
  // Couloir de vol : sortir n'est pas interdit, juste long.
  //
  // 1400 et non 900 : à 900 de large, les 16 objets d'un segment donnaient un
  // obstacle tous les 281 unités — à 166 u/s, un croisement toutes les 1,7 s
  // sans interruption. La densité brute était pourtant PLUS FAIBLE qu'en
  // expédition (4,0 contre 6,6 à 13,0 objets par million d'unités carrées) :
  // ce qui étouffait, c'est qu'on ne peut pas contourner librement. On va
  // droit devant dans un couloir, donc tout ce qui s'y trouve arrive sur soi.
  // Élargir rend la ligne évitable sans rien retirer de la menace.
  corridorLargeur: 1400,

  // Zone dégagée au départ, autour de la station. Rien n'y naît.
  //
  // Trois mines fonçaient sur le convoi avant même la sortie de la zone
  // d'amarrage. Elles n'y naissaient pas — mesuré, le plus proche objet était
  // à 525 unités — mais elles dérivent, et surtout le convoi va droit sur
  // elles à 166 u/s : 3 secondes de vol. On ne peut pas commencer une
  // livraison en manœuvrant déjà.
  //
  // 1200 : sept secondes pour prendre sa route et lire le corridor.
  departDegage: 1200,
  segmentsParContrat: 4,     // le trajet se découpe en 4 décisions
  detourCout: 1.35,          // un contournement rallonge le segment d'autant

  // Densité de menace le long du corridor, multipliée par `menace` du contrat.
  minesParSegment: 5,
  dronesParSegment: 2,
  asteroidesParSegment: 9,

  // --- XP ------------------------------------------------------------------
  // Modeste par livraison, mais le convoi est long : à l'heure, le mode se
  // situe entre l'expédition et Gardian.
  xpLivraison: 45,
  xpParVolume: 0.06,
  xpIntact: 40,              // bonus de fret livré sans une égratignure
};

// --- Expérience et niveaux -------------------------------------------------
// Réponse au vrai problème du jeu : les crédits plafonnent — un jour on a
// tout acheté — alors que l'XP ne plafonne jamais. Elle donne de la valeur à
// TOUT ce qu'on fait déjà, y compris quand l'argent ne sert plus.
//
// Aucune récompense de puissance : le niveau est un titre, pas un avantage.
// Sinon un joueur assidu écraserait les autres en course, et le classement
// n'aurait plus de sens.
// ---------------------------------------------------------------------------
// MODE GARDIAN
//
// Un service public : l'État paie le carburant et les réparations, on ne
// gagne presque pas de crédits. Le rôle est de tenir le secteur — détruire
// mines et drones, vague après vague.
//
// Toute la tension tient dans un seul rapport : la prime d'une vague monte
// plus vite que la difficulté ne devient gérable, et mourir coûte 80 % de ce
// qu'on a accumulé. À chaque palier, « encore une » devient plus tentant et
// plus cher. C'est le cœur du mode ; changer ces courbes le change lui aussi.
// ---------------------------------------------------------------------------
export const GARDIAN = {
  // Vaisseau qui ouvre la patrouille. Comme la Racing League exige le HORNET,
  // Gardian exige l'AEGIS : on ne tient pas un secteur avec un vaisseau de
  // collecte. C'est ce qui donne son sens à la lignée de police — sans ça,
  // l'AEGIS ne serait qu'une coque de plus.
  ship: 'aegis',
  lignee: 'police',      // les coques habilitées à patrouiller
  // --- récompense ---------------------------------------------------------
  // Prime d'une vague : 40 · 58 · 76 · 94 … Progression LINÉAIRE, et c'est un
  // choix mesuré. Une progression quadratique a été essayée d'abord : elle
  // portait douze vagues à 9000 XP, soit 238 expéditions — Gardian aurait
  // remplacé le jeu au lieu de le compléter. Ici, douze vagues valent une
  // trentaine d'expéditions : une bonne session, pas un raccourci.
  primeBase: 40,
  primePas: 18,            // ajouté à chaque vague franchie
  xpParMine: 4,            // moins qu'en expédition : ici c'est le métier
  xpParDrone: 8,

  // Perte à la mort, en fraction de l'XP accumulée pendant la session. 80 % :
  // assez lourd pour faire hésiter avant chaque vague, assez clément pour
  // qu'une longue session ne finisse pas entièrement à zéro.
  // Ne descend jamais sous le niveau déjà atteint — voir XpSystem.forfeit().
  perteMort: 0.8,

  // Crédits par vague, par paliers. Gardian reste d'abord un mode d'XP, mais
  // une solde symbolique de 25 ¤ ne payait même pas le déplacement — le
  // joueur voyait bien que le mode ne rapportait rien.
  //
  // Les paliers récompensent la persévérance plutôt que le volume : tenir
  // huit vagues rapporte plus que huit patrouilles d'une vague. Reste très
  // en dessous d'une bonne expédition, sinon Gardian remplacerait la
  // collecte au lieu de la compléter.
  //   vagues 1-3    250 ¤    une patrouille courte paie l'essence
  //   vagues 4-8    500 ¤    on commence à y gagner sa vie
  //   vagues 9+    1000 ¤    territoire des gardiens confirmés
  creditsVague: (n) => (n <= 3 ? 250 : n <= 8 ? 500 : 1000),

  // --- difficulté ----------------------------------------------------------
  // Effectifs de la vague n : arrondis vers le bas, plafonnés pour que
  // l'écran reste lisible et que le téléphone suive.
  dronesVague: (n) => Math.min(14, 1 + Math.floor(n * 0.9)),
  minesVague: (n) => Math.min(18, Math.floor(n * 1.4)),
  // Les drones deviennent plus coriaces, sans jamais devenir increvables.
  vieDrone: (n) => 1 + Math.min(3, Math.floor((n - 1) / 3)),
  // Rayon d'apparition autour du joueur. Calé sur ce qu'on VOIT réellement :
  // la vue montre 820 unités de haut, soit 410 de part et d'autre du
  // vaisseau. À 900, les hostiles naissaient hors champ et le joueur ne
  // voyait rien venir — il découvrait la vague en la percutant.
  // 520 : juste au-delà du bord, assez près pour entrer dans la vue en
  // quelques secondes.
  rayonSpawn: 520,
  rayonMin: 300,           // jamais dans le dos immédiat du joueur

  // --- rythme --------------------------------------------------------------
  pauseEntreVagues: 2.2,   // secondes avant l'écran de décision
  annonceVague: 2.6,       // durée de l'annonce « VAGUE n » à l'écran

  // --- radar de patrouille --------------------------------------------------
  // Un anneau de secteurs autour du vaisseau : celui d'où vient une menace
  // s'allume. C'est ce qui permet de tenir un secteur sans tourner sur soi
  // pour surveiller ses arrières.
  //
  // Il se branche sur l'amélioration SCANNER, qui ne servait à rien en
  // patrouille — elle n'y détecte aucun signal. Plutôt qu'une neuvième
  // amélioration, celle-ci change de métier selon le mode.
  //
  // Deux axes de progression, et c'est leur combinaison qui fait le sel :
  //   la PORTÉE dit à quelle distance on voit venir,
  //   la PRÉCISION dit d'où exactement.
  // Un radar à deux secteurs annonce « quelque chose devant » ; à huit, il
  // désigne une direction. Sans amélioration, aucun radar du tout — c'est
  // l'achat qui fait passer de l'aveugle au voyant.
  radar: {
    // Secteurs par niveau de scanner : 0 = pas de radar.
    zones: [0, 2, 4, 6, 8],
    // Portée de détection, en unités de monde. La vue en montre 410 de part
    // et d'autre : au niveau 1 on voit à peine plus loin que l'écran, au
    // niveau 4 on anticipe largement.
    portee: [0, 520, 700, 900, 1150],
    // Un secteur reste allumé un court instant après que la menace en sort :
    // sans cette rémanence, une mine qui traverse une frontière ferait
    // clignoter deux secteurs en alternance, illisible.
    remanence: 0.4,
  },

  // --- canon de patrouille -------------------------------------------------
  // Le gardien est le SEUL à être armé : en expédition, on récupère, on ne se
  // bat pas. Le canon tire tout seul, droit devant — viser revient à orienter
  // le vaisseau, ce qui reste jouable à un doigt et garde de l'adresse.
  //
  // Pas de munitions mais une surchauffe : un joueur à sec serait impuissant
  // alors que l'État est censé tout payer. La chaleur crée le rythme —
  // arroser, se replier, revenir — sans jamais désarmer pour de bon.
  canon: {
    // Une SALVE et non une balle. Le vaisseau dérive, il ne pointe jamais
    // exactement où l'on croit, et une balle unique manquait presque toujours
    // sa cible — le combat devenait une loterie. Trois balles en éventail
    // pardonnent l'imprécision du pilotage sans transformer le canon en
    // arme automatique : il faut toujours être à peu près orienté.
    ballesParSalve: 3,
    // 0,04 rad et non 0,10 : mesuré, l'éventail large ne plaçait qu'une balle
    // sur trois au-delà de 200 px — le canon devenait une loterie. Serré, la
    // gerbe reste groupée jusqu'à 400 px tout en couvrant un peu de largeur.
    ecartSalve: 0.04,
    cadence: 0.30,         // secondes entre deux salves
    vitesse: 640,          // px/s — sensiblement plus rapide qu'un drone
    // 2 par balle : une salve pleine (6 dégâts) abat un drone de vague 1 d'un
    // coup, et il en faut quatre pour un drone de vague 10. À 1 dégât, un
    // drone tardif demandait douze salves — plus que la surchauffe n'en
    // autorise, donc impossible à tuer.
    degats: 2,
    portee: 560,           // au-delà, la balle s'éteint
    dispersion: 0.02,      // radians : un soupçon d'imprécision par balle
    // Chaleur : +2,4 par salve, -1,6/s au repos. Environ six salves d'affilée
    // avant blocage, puis deux secondes pour refroidir. Assez court pour
    // rester nerveux, assez long pour qu'arroser sans viser se paie.
    chaleurParTir: 2.4,
    chaleurMax: 14,
    refroidissement: 1.6,
    blocage: 2,            // secondes de blocage une fois en surchauffe
  },
};

// ---------------------------------------------------------------------------
// AVIS DE RECHERCHE — les cibles qu'on traque
//
// Le vrai défaut du jeu, tel que le joueur l'a formulé : « on joue quelques
// tours et puis on lâche ». Pas faute de contenu — il y a 500 expéditions de
// déblocages — mais faute de VARIATION. Chaque sortie se ressemble : on
// ramasse, on revient, on recommence. Le but est d'acheter des vaisseaux pour
// mieux faire ce qu'on fait déjà.
//
// Le mode Gardian s'en sortait le mieux, et le joueur a dit pourquoi :
// « pas de pirate recherché qu'on court après ou qu'on cherche ». Il décrivait
// un OBJECTIF — une raison d'entrer dans le monde, avec une résistance en
// chemin.
//
// Un avis de recherche donne ça. Il ne s'attrape pas en volant droit : la
// cible fuit, riposte, et sa position n'est qu'approximative. On la CHERCHE,
// puis on décide si on l'affronte.
//
// Le signal rare (SIGNAL) faisait déjà la moitié du travail — un point à
// trouver, révélé de près, piégé une fois sur quatre. Il manquait ce qui
// bouge et qui rend coup pour coup.
// ---------------------------------------------------------------------------
export const CHASSE = {
  // Un seul avis à la fois, renouvelé chaque jour. La rareté fait l'événement :
  // trois cibles en permanence deviendraient une corvée de plus.
  //
  // La graine vient de la date, comme le circuit de course : tout le monde
  // traque le même pirate le même jour, et un temps se compare.
  parJour: 1,

  // Niveau minimum. La chasse n'est pas pour un débutant : il lui faut une
  // coque, des améliorations, et surtout avoir compris la boucle de base.
  minLevel: 5,

  // --- où elle se cache ----------------------------------------------------
  // La position est APPROXIMATIVE : on donne un secteur, pas un point. C'est
  // ce qui fait la différence entre chercher et se déplacer.
  //
  // 900 unités d'incertitude sur une vue qui en montre 410 de part et
  // d'autre : il faut balayer la zone, pas y aller tout droit.
  distance: [1400, 2600],
  incertitude: 900,
  // Le SCANNER resserre la zone — l'amélioration qui ne servait qu'aux
  // signaux prend ici un second métier, comme elle l'a fait pour le radar.
  scannerBonus: 180,       // unités d'incertitude en moins par niveau

  // --- ce qu'elle est ------------------------------------------------------
  // Un pirate n'est pas un drone plus gros. Il FUIT quand il est touché, il
  // tire plus loin, et il appelle du renfort — c'est la poursuite qui fait
  // l'intérêt, pas l'échange de tirs.
  // 26 : mesuré, à 14 l'AEGIS l'abattait en TROIS salves — un duel expédié
  // en deux secondes, sans poursuite ni décision. À 26 il faut cinq salves,
  // donc deux séquences de tir séparées par un refroidissement, pendant
  // lesquelles la cible fuit et l'escorte tire.
  hp: 26,
  vitesse: 232,            // plus rapide qu'un drone (196), moins qu'un SCOUT
  accel: 480,
  fireRange: 520,          // il engage avant qu'on soit à portée de canon
  fireRate: 1.7,
  bulletDamage: 7,
  bulletSpeed: 330,
  // Sous ce seuil de vie, il rompt le combat et tente de semer le joueur.
  // Sans ça il mourrait sur place et la chasse se réduirait à un duel.
  fuiteSeuil: 0.45,
  // 0,92 : le fuyard ralentit au lieu d'accélérer. Mesuré, à 1,25 il filait
  // à 290 u/s et AUCUNE coque armée ne le rattrapait — l'AEGIS plafonne à
  // 260, le TITAN à 240. La chasse aurait été impossible à conclure.
  //
  // Blessé, il décroche et cherche à sortir du champ : c'est la distance
  // qu'il gagne, pas la vitesse. On peut le rattraper, mais il faut s'y
  // mettre tout de suite.
  fuiteVitesse: 0.92,
  // Renforts appelés au premier contact : la cible n'est jamais seule, et
  // c'est ce qui oblige à choisir entre la poursuivre et se défendre.
  escorte: 1,

  // --- ce qu'elle rapporte -------------------------------------------------
  // La prime doit valoir le détour sans écraser la collecte : une chasse
  // réussie vaut environ cinq expéditions, pour un temps bien moindre — mais
  // elle est unique dans la journée, donc elle ne remplace rien.
  prime: 4500,
  xp: 260,
  // Le pirate lâche sa cargaison en mourant : de quoi rentrer les mains
  // pleines, et une raison d'avoir de la place dans la soute.
  butinVolume: 90,
  butinValeur: 1200,

  // --- le temps ------------------------------------------------------------
  // L'avis expire à la fin de la journée. Rien ne se perd si on le rate — on
  // n'a simplement pas encaissé la prime. Une échéance qui punit ferait
  // rentrer le joueur en courant, ce qui est l'inverse du but.
  //
  // C'est aussi la raison de revenir demain, celle qui manquait au jeu.
  expireEnJours: 1,
};

export const XP = {
  // Gains. Volontairement modestes sur les actions courantes : c'est le
  // volume qui fait monter, pas un geste isolé.
  pickup: 2,               // par objet ramassé
  pickupRare: 12,          // bonus si l'objet contient un artefact
  extract: 30,             // extraction réussie
  perValue: 0.004,         // + une part de la valeur rapportée
  mineKill: 8,             // mine détruite
  droneKill: 15,           // drone détruit
  raceFinish: 40,          // course terminée
  raceTier: { bronze: 30, argent: 90, or: 220 },
  signal: 25,              // signal rare atteint
  death: 0,                // mourir ne retire rien : on perd déjà son cargo

  /**
   * XP total nécessaire pour atteindre un niveau.
   *
   * Courbe puissance 1.55 : le niveau 5 arrive vite (quelques expéditions),
   * le 20 demande de l'assiduité, le 50 devient un vrai titre. Un palier
   * linéaire rendrait les hauts niveaux trop faciles, un exponentiel les
   * rendrait inatteignables.
   */
  totalFor: (niveau) => Math.round(120 * Math.pow(Math.max(0, niveau - 1), 1.55)),
};

// --- Supporter Pack --------------------------------------------------------
// Achat unique (§26.3). Il retire la nuisance passive et améliore le confort,
// sans jamais toucher aux statistiques de jeu : un vaisseau plus rapide ou
// une soute plus grande serait du pay-to-win, et casserait la courbe de
// cupidité sur laquelle tout l'équilibrage repose.
//
// Les publicités VOLONTAIRES restent en place : celle du remorquage sauve
// le joueur d'une panne sèche, il la regarde parce qu'il en a besoin. Elle
// n'est pas une nuisance, c'est un service — la retirer appauvrirait le pack
// au lieu de l'enrichir.
export const SUPPORTER = {
  price: 4.99,             // CAD, indicatif
  // Plus de bannière : c'est le premier motif d'achat.
  noBanner: true,
  // Recharge solaire complète au lieu de 75 %, et deux fois plus vite. Le
  // joueur qui soutient le jeu revient prêt à partir, sans passer par la
  // station-service ni par une publicité.
  solarCap: 1.0,
  solarSpeed: 2,           // multiplicateur de vitesse de recharge
};

// --- Guilde des ferrailleurs ----------------------------------------------
// Prélèvement à la vente. Contrairement à un achat, il grandit avec les
// revenus du joueur : il ne sature jamais et absorbe naturellement les
// grosses runs. C'est aussi du décor qui coûte de l'argent — un monde, pas
// un compteur.
export const GUILD = {
  taxRate: 0.12,
};

// --- Consommables ----------------------------------------------------------
// Achetés au garage, emportés dans la soute, utilisés une seule fois. Ils ne
// sont PAS perdus à la mort : ce sont des équipements, pas du cargo. Leur coût
// est le seul frein — c'est ce qui en fait un vrai puits à crédits.
// Trois exemplaires maximum de chaque : au-delà, ils annuleraient le risque.
export const CONSUMABLES = [
  {
    id: 'nitro', cost: 380, max: 3, color: '#3399ff', glyph: '»',
    duration: 2.6,
    speedMul: 2.05,       // vitesse et accélération doublées
    ignoreMass: 0.75,     // et le poids du cargo cesse presque de peser
  },
  {
    id: 'decoy', cost: 450, max: 3, color: '#ffcc00', glyph: '!',
    duration: 7,
    radius: 640,          // mines neutralisées dans ce rayon
    breakLock: 900,       // drones qui perdent ta trace
  },
  {
    id: 'repulse', cost: 620, max: 3, color: '#ff3b9d', glyph: '}',
    radius: 620,
    force: 1350,          // impulsion vers l'extérieur
    beamPause: 1.4,       // le rayon se tait, sinon tout revient aussitôt
  },
];

export const CONSUMABLE_BY_ID = Object.fromEntries(CONSUMABLES.map((c) => [c.id, c]));

/**
 * Raccourcis clavier des consommables, pour le jeu web PC (§ interface paysage).
 * Touche (minuscule, comme Input les stocke) → id du consommable à activer.
 * Un appui = une activation (edge), géré par input.pressed() dans main.js.
 *
 * Espace n'est PAS ici : il reste le SOUFFLE DE COQUE (et le tir du canon en
 * patrouille). Le coupe-rayon garde sa touche K. Mettre un consommable sur
 * Espace écraserait une défense déjà en place.
 */
export const TOUCHES_CONSOMMABLES = {
  z: 'nitro',    // Boost
  x: 'decoy',    // Leurre
  c: 'repulse',  // Repulse
};

/**
 * LE SOUFFLE DE COQUE — la défense qu'on a toujours.
 *
 * Le joueur, mot pour mot : « sans aucun équipement ajouté, c'est longggg et
 * très difficile ! Mine, drone de partout. Aucun moyen de défense ou pour
 * éviter. »
 *
 * Mesuré, il avait raison : loin de la station et la soute pleine — le moment
 * exact où l'on veut rentrer — on affronte 23 astéroïdes, 8 mines et 6 drones
 * à la fois, avec un rayon tracteur qui ne gère que 2 mines. Sans crédits, il
 * n'existait aucune réponse : le REPULSE coûte 620 ¤ l'unité.
 *
 * Cette capacité est donc GRATUITE et rechargeable. Volontairement plus
 * faible que le consommable — moitié moins de portée, moitié moins de force :
 * elle sauve d'un mauvais pas, elle ne remplace pas l'équipement acheté.
 */
export const SOUFFLE = {
  // 420 et 1050, non 340 et 700 : mesuré, une mine à 150 unités ne reculait
  // que de 3 unités — le souffle ne dégageait rien et le joueur mourait
  // quand même. Il faut écarter la meute assez pour reprendre sa course.
  // Reste nettement sous le consommable (620 / 1350), qui garde son intérêt.
  radius: 420,
  force: 1050,
  beamPause: 0.9,       // le rayon se tait, sinon tout revient aussitôt
  recharge: 18,         // secondes de rechargement
  // Dégâts aux drones pris dans le souffle. Assez pour dégager, pas pour
  // transformer le collecteur en chasseur : abattre reste le métier de la
  // patrouille et de son canon.
  degats: 14,
};

// --- Monde et menace (§7, §34, §35) ---------------------------------------
// Le joueur doit voir la M`ME portion de monde quel que soit l'appareil.
// Sans ça, un écran court (navigateur avec barre d'adresse : 644 px de haut
// utiles sur un S25) laisse beaucoup moins de temps pour réagir à un danger
// qu'un grand écran — la difficulté dépendrait du téléphone (§49).
// --- Le ciel, en trois plans -----------------------------------------------
// Trois couches qui ne défilent pas à la même vitesse : c'est ce qui donne
// la profondeur. Le principe existait déjà, mais les trois couches ne
// contenaient QUE des points de 1 à 2 pixels — trois nappes d'étoiles
// identiques donnent une seule impression, pas trois plans.
//
// Chaque couche raconte maintenant une distance :
//
//   FOND    galaxies et nébuleuses, presque immobiles — l'univers profond
//   MILIEU  planètes lointaines et amas — quelque chose entre nous et le fond
//   PROCHE  poussière d'étoiles vive, qui suit franchement le vaisseau
//
// La parallaxe seule ne suffit pas : c'est le CONTRASTE de contenu entre les
// plans qui fait lire la profondeur. Une galaxie qui bouge à peine derrière
// une poussière qui file, et l'œil comprend la distance.
// ---------------------------------------------------------------------------
// LA DERNIÈRE COURSE — la scène d'ouverture de l'histoire (§campagne, étape 1)
//
// Le joueur ne LIT pas la catastrophe, il la traverse. Deux mouvements :
//
//   1. LA FÊTE. Cassiopée-4 remplit le bas de l'écran, la station-anneau
//      brille, les vaisseaux spectateurs dérivent, les portes sont
//      illuminées. Il faut que ce soit beau — c'est ce qu'on perd.
//
//   2. L'ONDE. Un bruit, puis trois vagues. Les lumières meurent, les portes
//      explosent, la station se disloque. Le joueur garde les commandes
//      jusqu'au bout, et l'onde le prend quand même : personne n'a rien pu
//      faire, c'est tout le propos de l'histoire.
//
// Aucune illustration : tout est peint dans le jeu, en plein écran. Un écran
// de bande dessinée aurait raconté l'événement au lieu de le faire vivre.
// ---------------------------------------------------------------------------
export const OUVERTURE = {
  // --- le décor de fête ----------------------------------------------------
  // NOTE DE PLACEMENT — le parcours d'ouverture court de y=-565 à y=-11600,
  // mesuré. Un décor posé autour de l'origine sortait du champ dès la
  // première porte : le joueur s'en éloignait à 400 u/s et ne voyait plus
  // qu'un ciel vide. Tout ce qui suit est donc placé LE LONG du tracé.
  //
  // Les deux `parallaxe` disent à quelle fraction l'objet suit la caméra :
  // 0 = fixe à l'infini, 1 = ancré dans le monde. C'est ce qui permet à la
  // planète de rester présente pendant toute la descente sans jamais être
  // « atteinte ».
  planete: {
    // Assez grande pour déborder de l'écran — une planète qu'on voit en
    // entier se lit comme une bille — mais assez loin pour qu'on voie le
    // vide autour. Premier jet : r 2300 à y 1500 dans un écran de 900 px,
    // soit un aplat bleu couvrant 100 % de l'image. Le limbe doit rester
    // visible : c'est lui qui dit « monde » plutôt que « fond d'écran ».
    // Position CALCULÉE, pas devinée : à parallaxe p, l'objet apparaît à
    // l'écran en (x - cam.x·p, y - cam.y·p). Pour qu'il reste sous le
    // vaisseau pendant toute la descente (cam.y va de -565 à -11600), il
    // faut y ≈ 1100 + cam.y·p. Avec p = 0,12 et une descente moyenne de
    // -6000, cela donne y ≈ 380. Premier jet à y=2600 : la planète est
    // restée 2 700 unités sous l'écran du début à la fin, on n'en voyait
    // que le limbe dans un coin.
    parallaxe: 0.12,    // presque fixe : on ne s'en approche jamais vraiment
    // y=380 avec r=2100 mettait le centre de la planète SUR le vaisseau :
    // 99 % de l'écran en aplat bleu, mesuré. Il faut que seul le haut du
    // globe entre dans le cadre — c'est le limbe et sa courbe qui donnent
    // l'échelle, pas la surface.
    // Positions CALCULÉES et non devinées. Trois essais à l'œil ont donné
    // 99 % d'aplat, puis 16 % et rien de visible, puis 99 % encore — on
    // n'ajuste pas deux paramètres à la fois en regardant des captures.
    // Ici : on veut que le bord haut du globe tombe vers y=+250 à l'écran
    // au moment de l'onde, donc y = 250 + r + cam.y·parallaxe.
    x: 355,
    y: 1911,
    r: 1900,
    corps: '#1b3a6b',
    jour: '#3f7fc4',    // le croissant éclairé
    halo: '#5fb0ff',    // l'atmosphère, au limbe
    // Les lumières des villes, côté nuit : c'est ce qui la rend habitée.
    villes: 90,
    villeTeinte: '#ffd48a',
  },
  station: {
    // La station-anneau : trente mille spectateurs, dit le texte. On doit
    // croire qu'il y a du monde dedans.
    //
    // Même calcul que la planète. À parallaxe 0,55 et une descente moyenne
    // de -6000, il faut y ≈ -3300 + un décalage pour qu'elle passe en haut
    // de l'écran vers le milieu de la course — juste avant que l'onde ne
    // frappe, puisque c'est elle qu'on verra se disloquer.
    //
    // Premier jet : x=2600, y=-5200 à parallaxe 0,45. Mesuré, elle restait
    // entre 1 100 et 4 900 unités hors champ pendant TOUTE la course : le
    // joueur ne l'a jamais vue une seule fois.
    // Parallaxe BASSE (0,18) et non 0,55 : à 0,55 elle n'entrait dans le
    // champ qu'à la porte 6, alors que l'onde frappe à la porte 3 — elle
    // aurait été détruite sans avoir jamais été vue. À 0,18 elle accompagne
    // le joueur du départ jusqu'à la fin de la scène.
    // r=420 la mettait à la taille du vaisseau, collée à lui : elle écrasait
    // la lecture du parcours au lieu de le décorer. 210 et plus haut dans le
    // champ — on doit la reconnaître d'un coup d'œil, pas la subir.
    // r=210 occupait encore la moitié gauche de l'écran une fois disloquée,
    // les arcs s'écartant vers l'extérieur. 130 : on la reconnaît, elle ne
    // masque plus le parcours.
    // Descendue sous la barre du HUD : à y=-884 elle passait derrière le
    // chronomètre et les jauges, et on n'en voyait qu'un fragment d'arc.
    parallaxe: 0.18,
    x: 60, y: -560,
    r: 130,
    largeur: 62,        // épaisseur de l'anneau
    teinte: '#7fd4ff',
    fenetres: 64,
    moyeu: 90,
  },
  // Vaisseaux spectateurs en vol stationnaire. Ils ne font rien — ils
  // regardent. C'est leur présence qui fait la foule.
  spectateurs: { n: 26, rayon: 2600, teinte: '#9fd8ff' },
  /**
   * LES AUTRES COUREURS — « c'est une course, où sont les autres ? »
   *
   * Ils courent devant et autour du joueur, visibles, avec leurs réacteurs.
   * Puis l'onde les prend : à la deuxième vague certains explosent, à la
   * troisième il ne reste personne.
   *
   * C'est ce qui fait la différence entre une course qu'on interrompt et une
   * catastrophe qu'on traverse : on VOIT les autres disparaître.
   */
  coureurs: {
    n: 6,
    // Chacun sa couleur : six vaisseaux identiques se lisaient comme six
    // copies du même, et la course paraissait vide malgré le monde.
    // Teintes choisies hors du vocabulaire du jeu (§20.3) — ni cyan butin,
    // ni rouge hostile, ni vert structure.
    teintes: ['#8fd4ff', '#c9a0ff', '#ffd166', '#7dffc4', '#ff9ec7', '#a0b8ff'],
    reacteur: '#ffb347',
    // Portes par seconde. L'écart fait la course : certains prennent de
    // l'avance, d'autres se font rattraper, et le joueur les double.
    // Calées autour de l'allure du joueur (~0,126 porte/s au bronze) : on en
    // double certains, d'autres nous doublent. C'est ça, une course.
    vitesse: [0.100, 0.150],
    // 150 et non 240 : à 240 la moitié du peloton sortait du cadre, et on ne
    // croisait qu'un ou deux vaisseaux. L'écran ne fait que 420 de large.
    ecart: 150,                // dispersion perpendiculaire au tracé
    // Combien en reste-t-il après chaque vague. La première les secoue sans
    // en détruire aucun — c'est l'inquiétude ; la suite est la perte.
    survivants: [6, 3, 0],
  },
  // Feux d'artifice avant le départ : la course est une fête.
  feux: { n: 3, periode: 2.2, teintes: ['#ffd166', '#ff6fae', '#7fd4ff'] },

  // --- l'onde --------------------------------------------------------------
  onde: {
    // Elle frappe APRÈS cette porte : assez tard pour qu'on se soit installé
    // dans la course, assez tôt pour qu'on n'ait pas le temps de s'ennuyer.
    porteDeclencheur: 3,
    // Le silence avant. Le bruit arrive d'abord, l'image ensuite — c'est
    // l'ordre qui fait peur.
    silence: 1.6,
    // Trois vagues, chacune avec son effet. La dernière emporte tout.
    vagues: [
      { t: 0.0, secousse: 6, teinte: '#9fd8ff', portee: 2600 },
      { t: 2.4, secousse: 14, teinte: '#c7a0ff', portee: 3400 },
      { t: 5.0, secousse: 26, teinte: '#ff7ad1', portee: 4600 },
    ],
    // Vitesse du front, en unités/s.
    //
    // 700 et non 520 : la meilleure coque de course est le RAPTOR à 400 u/s,
    // mesuré — pas 300 comme je l'avais d'abord cru. À 520 la marge tombait
    // à 1,3×, assez pour qu'un bon pilote se croie capable de la distancer.
    // Elle ne doit laisser AUCUN espoir : c'est le sujet de l'étape.
    vitesse: 700,
    // Combien de temps le joueur pilote dans le chaos avant d'être pris.
    duree: 15,
    // Le blanc final, puis le silence.
    blanc: 1.2,
  },
};

export const COSMOS = {
  fond: {
    parallaxe: 0.10,     // presque fixe : l'infini ne défile pas
    // 760 et non 1400 : l'écran ne fait que 420 de large, et une tuile trop
    // grande faisait tomber les galaxies hors champ presque tout le temps —
    // le fond profond ne se voyait jamais.
    tuile: 760,
    galaxies: 1,         // une par tuile suffit : elles se répètent
    etoiles: 46,
    taille: 0.9,
    alpha: 0.30,
    teinte: '#3d5f86',
    // Nébuleuses colorées : le fond profond était trop terne, presque
    // monochrome. Ces teintes sont choisies parmi celles que le JEU
    // n'utilise pas — le cyan, le jaune, le rose vif, le vert et le rouge
    // portent déjà du sens (butin, hostiles, structure) et un décor qui les
    // reprend brouille la lecture (§20.3).
    //
    // Indigo, sarcelle profonde, pourpre et bleu de nuit : assez colorés
    // pour qu'on les remarque, assez sombres pour rester derrière tout.
    couleurs: ['#2e2a6e', '#1c4a5e', '#4a2a5e', '#1f3a7a', '#3a2a52'],
    // Six nébuleuses et non deux : à deux voiles pour 760px de tuile, le
    // bord d'une seule ellipse traversait tout l'écran et se lisait comme
    // une diagonale nette en travers du ciel. Plusieurs voiles plus petits
    // se recouvrent et le contour disparaît dans le mélange.
    //
    // Six et non quatre : mesurée, la surface nuageuse plafonnait à 24 % de
    // l'écran une fois les voiles rétrécis — le ciel repassait presque
    // plat entre deux nuages. C'est le NOMBRE qui couvre, pas l'opacité :
    // la monter de moitié n'avait gagné que deux points.
    nebuleuses: 6,
  },
  milieu: {
    parallaxe: 0.34,
    tuile: 700,
    planetes: 1,         // disques lointains, à peine éclairés
    etoiles: 40,
    taille: 1.5,
    alpha: 0.55,
    teinte: '#8fb4d8',
  },
  proche: {
    // 0,82 : la poussière suit presque le vaisseau. C'est elle qui donne la
    // sensation de vitesse, et l'écart avec le fond (0,10) qui donne le
    // volume.
    parallaxe: 0.82,
    tuile: 520,
    etoiles: 30,
    taille: 2.3,
    alpha: 0.9,
    teinte: '#d7f9ff',
  },
};

export const VIEW = {
  targetWorldHeight: 820,   // unités de monde visibles verticalement
  // La course se joue à 345 u/s dans un cadre PORTRAIT : l'écran ne montre
  // que 383 unités de large, soit 191 de chaque côté du vaisseau. À cette
  // vitesse, un astéroïde qui entre par le bord est percuté en 0,55 s —
  // moins que le temps de réaction humain. Le joueur ne pilotait pas mal, il
  // ne pouvait tout simplement pas voir venir.
  //
  // On recule donc la caméra pendant les courses. La vue double, le temps de
  // réaction latéral passe à ~1,1 s, et le vaisseau reste assez gros pour
  // qu'on lise son orientation.
  // 1100 et non 1640 : à 1640 le vaisseau ne faisait plus que 14 px à
  // l'écran — on ne lisait plus son orientation, ni le fantôme qu'on
  // poursuit. 1100 le laisse à 21 px, et le reste du gain vient d'un
  // ralentissement de la course (voir RACE.speedMul).
  raceWorldHeight: 1100,
  minZoom: 0.72,
  maxZoom: 1.15,
};

// --- Contrôle à un pouce ---------------------------------------------------
// Le principe du jeu (§3.1) : un pouce, un mouvement. Il tenait pour le
// pilotage, mais pas pour les bonus — les boutons vivaient à l'opposé du
// stick, et utiliser un nitro demandait la seconde main. Or le nitro sert
// précisément quand on manœuvre.
//
// Deux corrections qui vont ensemble : les bonus viennent SOUS le pouce, et
// lâcher le stick un instant ne coupe plus les moteurs.
// --- Commandes PC (clavier + souris) --------------------------------------
// Réglages du pilotage navigateur. Le clavier n'est plus tout-ou-rien : la
// poussée monte et descend en rampe (monteeClavier/descenteClavier, en
// secondes). La souris dirige vers le curseur : rien dans la zone morte,
// pleine puissance au-delà du rayon (pixels écran). Valeurs calées aux
// maquettes de conception — ajustables à la sensation.
export const PC = {
  monteeClavier: 0.35,
  descenteClavier: 0.22,
  zoneMorteSouris: 24,
  rayonSouris: 83,
};

export const STICK = {
  // Amplitude du stick, en pixels. Le socle dessiné fait ce rayon, donc
  // 2 fois cette valeur en diamètre.
  //
  // Réduit de 10 % (92 -> 83) : le joystick occupait 184 px de large sur les
  // 360 de l'écran — la moitié — et sa bande basse mangeait 23 % de la
  // hauteur. Tout l'ensemble a suivi la même réduction pour rester cohérent.
  //
  // Plancher : les cibles tactiles ne descendent pas sous 44 px (largeur d'un
  // doigt). À -20 % les bulles tombaient à 42 px, sous ce seuil.
  rayon: 83,

  // Rémanence de poussée. Le doigt quitte le stick pour toucher une bulle :
  // sans elle, le vaisseau s'arrête net pendant le geste — on paierait sa
  // vitesse pour utiliser un bonus, exactement le problème qu'on résout.
  //
  // 0,4 s couvre largement l'aller-retour du pouce (~0,25 s mesuré), sans
  // rendre le vaisseau flottant : au-delà d'une demi-seconde on ne sent plus
  // que le vaisseau répond au doigt.
  remanence: 0.25,
  // La poussée ne se coupe pas d'un bloc à la fin de la rémanence : elle
  // décroît sur cette durée. Un arrêt franc se sentirait comme une panne.
  fondu: 0.15,

  // Freinage actif : doigt levé = rétro-poussée, pas seulement de la traînée.
  //
  // Sans lui, un RANGER moteur au maximum (411 u/s) parcourait 596 unités
  // avant de s'arrêter — pour une zone d'amarrage de 150. On traversait la
  // station quatre fois avant de pouvoir s'y poser.
  //
  // 0,15 fois l'accélération. Mesuré SUR LE VRAI Player, pas en simulation :
  // une première estimation donnait 0,7, qui arrêtait le vaisseau en 49
  // unités — il ne restait plus que 9 % de vitesse après un quart de seconde,
  // et toute l'inertie disparaissait. L'écart venait de la traînée du
  // vaisseau, que la simulation n'appliquait pas.
  //
  // À 0,15 : arrêt en 129 unités (la zone en fait 150) tout en conservant
  // 56 % de vitesse le temps d'aller toucher une bulle de bonus. Les deux
  // besoins tirent en sens opposés — voir tools/freinage-test.mjs.
  frein: 0.15,

  // --- bulles de bonus ------------------------------------------------------
  // Les bulles SUIVENT LE CERCLE du stick : un arc concentrique, à distance
  // constante du centre. Le pouce pivote autour de son articulation — c'est
  // le geste naturel — au lieu de s'étirer en ligne droite.
  //
  // Elles sont calculées en JavaScript à partir de l'ancre réelle du stick
  // (voir Screens.placerBulles). Une première version les empilait par des
  // décalages CSS fixes : la colonne montait tout droit, elle ne suivait
  // aucun cercle, et les bulles hautes sortaient de l'amplitude du pouce.
  bulles: {
    // ARC CONCENTRIQUE autour du stick : les bulles suivent sa courbure, à
    // distance constante du centre. Le pouce pivote autour de son
    // articulation — c'est son geste naturel — au lieu de s'étirer en ligne.
    //
    // Une colonne droite avait été essayée entre-temps : elle longeait bien
    // le stick, mais elle ne suivait plus son cercle. L'arc est la bonne
    // lecture du croquis.
    taille: 47,            // diamètre d'une bulle

    // Distance au centre du stick. 92 d'amplitude + 26 de demi-bulle = 118
    // minimum pour dégager sa zone ; 132 laisse une marge visible entre
    // l'anneau et les bulles.
    rayon: 110,

    // Position de la PREMIÈRE bulle sur le cercle, en degrés depuis
    // l'horizontale extérieure (0° = plein côté, 90° = midi). Les angles
    // montent ensuite de `pas` en `pas`.
    //
    // 8° / 40° / 72° : l'arc part LÉGÈREMENT SOUS l'horizontale et remonte.
    // Le premier bonus — le nitro, celui qu'on déclenche en pleine manœuvre —
    // se retrouve ainsi au plus près du pouce au repos, et la série s'élève
    // en épousant le bord du joystick.
    //
    // 8° et non 0 ou moins : sous l'horizontale, la première bulle passait
    // SOUS le centre du stick — dans la zone où le pouce descend pour
    // piloter, donc déclenchée par accident.
    //
    // -36° : l'arc entier a été tourné de 40° dans le sens horaire, d'un
    // bloc. Les bulles descendent maintenant vers le bas-droite au lieu de
    // coiffer le joystick.
    //
    // Elles coiffaient le stick auparavant (4° / 42° / 80°) et se posaient
    // sur la STATION : la zone d'amarrage se dessine en bas de l'écran, et
    // on ne voyait plus où rentrer.
    //
    // Bulles et joystick forment un ensemble solidaire : c'est ce bloc qu'on
    // oriente, chaque bulle restant à `rayon` du centre.
    depart: -36,
    // 38° et non 30 : les bulles sont des boites CARREES de 52 px, pas des
    // disques. La corde entre centres suffisait geometriquement (28° a
    // 122 px), mais les COINS des boites se chevauchaient encore — mesure :
    // 4 px en x et 10 px en y. Les diagonales exigent ~1,4 fois plus d'ecart.
    pas: 38,
  },

  // Décalage vertical du module RAYON TRACTEUR par rapport au centre du
  // stick. Positif = plus bas. Centré sur le stick, il occupait le milieu de
  // la bande basse ; descendu, il rend cette hauteur au jeu et se retrouve
  // dans le coin, là où le pouce le trouve en glissant sans monter.
  beamY: 38,
};

export const WORLD = {
  stationRadius: 150,
  // Vitesse maximale pour s'amarrer.
  //
  // 230 et non 150 : à 150, un joueur qui rentrait SANS LÂCHER LE STICK
  // traversait la zone à 265 u/s sans jamais s'amarrer — mesuré, moins d'une
  // seconde de traversée pour 0,35 s d'immobilité requise. Le message
  // « RALENTIS » s'affichait et disparaissait avant d'être lu.
  //
  // Le freinage actif (STICK.frein) a aggravé les choses : tant qu'on pousse,
  // on garde sa pleine vitesse au lieu de ralentir progressivement.
  //
  // 230 laisse arriver en vol normal tout en refusant l'arrivée à pleine
  // vitesse — un Scout neuf plafonne à 270, un Ranger amélioré à 394.
  dockSpeed: 230,
  dockTime: 0.35,         // secondes dans le cercle
  // Freinage des amarres, par seconde. La station ralentit ce qui entre trop
  // vite dans sa zone : sans ca, on la traversait sans jamais s y poser.
  // 8 et non 3,2 : le frein doit VAINCRE l'accélération du vaisseau, sinon un
  // joueur qui garde le doigt sur le stick maintient sa vitesse et traverse
  // quand même. Mesuré, le taux équivalent de chaque coque à 270 u/s va de
  // 1,9 (MAMMOTH) à 5,2 (RAPTOR) — il faut passer au-dessus du plus nerveux.
  dockBrake: 8,
  bandSize: 900,          // 1 « bande de danger » = 900 m
  softLimit: 3300,        // avertissement
  hardLimit: 3800,        // dégâts hors zone
  outOfBoundsDps: 9,
  safeZone: 430,          // aucun danger ne spawn si proche station
  spawnInner: 620,        // anneau de spawn autour du joueur
  spawnOuter: 940,
  despawn: 1500,
};

// La distance rapporte (butin plus riche), la cupidité coûte (menace plus
// dense). Les deux doivent continuer de croître ensemble, sinon le joueur
// atteint un palier où accumuler devient gratuit — et c'est exactement ce qui
// se passait : plafond atteint à 3900 de cargo, alors qu'on joue à 7000.
export const THREAT = {
  lootTarget: (band) => 17 + band * 4,
  asteroidTarget: (band, pressure) => 3 + band * 3.5 + pressure * 2.5,
  mineTarget: (band, pressure) => (band < 0.9 ? 0 : Math.floor(band * 1.4 + pressure * 1.2)),
  // Jusqu'à 4200 de cargo : identique à avant (le plafond de 3 y était déjà
  // atteint). Au-delà seulement, la meute grossit.
  //
  // `heat` est la signature du vaisseau (§11). Elle agit ici sur le NOMBRE de
  // drones attirés, pas seulement sur leur portée de détection : c'est ce qui
  // fait payer sa puissance au MULE et récompense la discrétion du HORNET.
  droneTarget: (band, cargoValue, heat = 1) =>
    Math.min(6, Math.floor((cargoValue / 1400) * heat) + (band >= 2.2 ? 1 : 0)),

  /**
   * Pression = cupidité. En dessous de COMFORT le calcul est celui d'avant,
   * au geste près : le début et le milieu de partie ne changent pas. Au-delà,
   * plus de plafond — c'est le joueur qui décide jusqu'où il pousse.
   */
  pressure: (cargoValue) => {
    const COMFORT = 2600;
    if (cargoValue <= COMFORT) return cargoValue / COMFORT;
    return Math.min(4.5, 1 + (cargoValue - COMFORT) / 2200);
  },
};

export const ASTEROID = {
  minR: 16, maxR: 52,
  speed: [4, 34],
  dmgPerSpeed: 0.13,     // dégâts = (vitesse relative - seuil) * ce facteur * taille
  dmgThreshold: 65,
  massFactor: 0.55,
};

export const MINE = {
  r: 13,
  trigger: 46,
  damage: 30,
  blastRadius: 165,
  pullFactor: 0.55,      // le rayon tracteur les attire aussi (§6.2)
  // Nombre maximum de mines qu'un rayon peut happer en même temps.
  //
  // Il n'y en avait AUCUN : le butin était plafonné à `beamTargets`, mais la
  // boucle des mines parcourait toutes celles à portée. Six mines dans le
  // rayon, six mines tractées — et elles s'ajoutaient à la liste des cibles
  // APRÈS le plafond, donc elles volaient la place du butin à l'écran.
  //
  // L'effet était contraire à toute progression : améliorer son rayon
  // agrandissait la portée, donc happait plus de mines, plus fort. Le joueur
  // payait pour aggraver son problème.
  //
  // Deux : on peut manœuvrer autour de ce qui suit, et c'est déjà tendu.
  maxTractees: 2,
  // Ce que coûte de couper le rayon volontairement : le temps qu'il se
  // rallume. Assez long pour que la mine s'éloigne vraiment, assez court pour
  // qu'on ose le faire.
  //
  // 3 s et non 1,2 : à 1,2 s la mine happée n'avait pas le temps de sortir du
  // rayon avant qu'il ne se rallume, et elle revenait aussitôt — le geste ne
  // servait presque à rien. C'est aussi la durée qu'affiche le décompte du
  // module, donc elle doit être assez longue pour se lire.
  coupureDuree: 3,
  drift: [6, 20],
};

// Le drone est un harceleur, pas un exécuteur : il tient ses distances, tire
// avec de la dispersion, se lasse, et n'entre jamais dans la zone de la
// station. On doit pouvoir le semer — sinon la mort n'est plus une décision.
export const DRONE = {
  r: 14,
  speed: 196,
  accel: 420,
  hp: 3,
  detectBase: 330,       // + selon la valeur du cargo
  detectPerValue: 0.10,
  giveUp: 720,           // distance d'abandon
  standoff: 190,         // distance qu'il essaie de tenir
  chaseMax: 22,          // secondes de poursuite avant de se lasser
  restTime: 7,           // secondes avant de pouvoir redétecter
  fireRate: 1.6,
  fireRange: 430,
  spread: 0.07,          // radians : les tirs restent esquivables
  bulletSpeed: 290,
  bulletDamage: 6,
  contactDamage: 14,
};

// --- Signal rare (§9) ------------------------------------------------------
export const SIGNAL = {
  cooldown: [22, 38],
  distance: [700, 1250],
  lifetime: 80,
  revealRadius: 230,
  trapChance: 0.25,
  scannerBonus: 260,     // par niveau de scanner
};

// --- Divers ----------------------------------------------------------------
export const BEAM = {
  pickupPad: 6,
  tugFactor: 0.55,       // les gros objets tirent le vaisseau
  itemDrag: 1.6,
  falloff: 0.85,
};

export const SCORE = {
  distBonus: 0.12,       // par 100 m de distance max atteinte
  rarityBonus: { scrap: 0, carbon: 5, crystal: 20, gold: 60, artifact: 200 },
};

// Les textes vivent dans i18n.js sous les clés tut.<id>.
// Le tutoriel ne tient pas dans une seule expédition : il accompagne les
// premières, puis se tait. Une joueuse a tourné en rond avec une soute pleine
// faute d'avoir jamais vu l'information — expliquer une fois ne suffit pas,
// il faut expliquer AU MOMENT où ça se produit.
//
// Deux familles :
//
//   étapes    — messages discrets pendant le vol, enchaînés dans l'ordre
//   leçons    — arrêts sur image la PREMIÈRE fois qu'un danger apparaît.
//               Le jeu se met en pause, on explique, le joueur reprend.
//
// Les leçons sont mémorisées dans la sauvegarde : jamais deux fois.
export const TUTORIAL = [
  // --- première expédition : la boucle de base ---
  { id: 'move', run: 1 },
  { id: 'collect', run: 1 },
  { id: 'cargo', run: 1 },
  { id: 'return', run: 1 },
  // --- deuxième expédition : les jauges et la valeur ---
  { id: 'gauges', run: 2 },
  { id: 'value', run: 2 },
  { id: 'fuel', run: 2 },
  { id: 'return2', run: 2 },
];

// Leçons en arrêt sur image. `trigger` est évalué par GameManager ; l'ordre
// n'a pas d'importance, chacune se déclenche quand sa condition arrive.
export const LESSONS = [
  { id: 'mine', color: 'hostile' },      // une mine entre dans le champ
  { id: 'drone', color: 'hostile' },     // un drone part en chasse
  { id: 'signal', color: 'hot' },        // un signal inconnu est détecté
  { id: 'cargoFull', color: 'hot' },     // la soute est pleine
  { id: 'damage', color: 'danger' },     // première collision sérieuse
  { id: 'garage', color: 'station' },    // premier retour avec des crédits
  // Le rayon devient une arme : une mine tractée sur un astéroïde explose,
  // et le souffle détruit les drones alentour. Ça marche déjà — mais rien ne
  // le disait, donc personne ne l'aurait découvert.
  { id: 'minetow', color: 'accent' },    // une mine est prise dans le rayon
];
