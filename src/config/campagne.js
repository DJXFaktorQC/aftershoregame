// ---------------------------------------------------------------------------
// CAMPAGNE — l'histoire, et ce qu'elle demande de faire.
//
// Le vrai défaut du jeu, tel que le joueur l'a nommé : « on joue quelques
// tours et puis on lâche ». Quatre modes, chacun se répétant à l'identique,
// et pour seul but d'acheter des vaisseaux afin de mieux faire ce qu'on fait
// déjà. La boucle se nourrit d'elle-même.
//
// La campagne renverse ça : les quatre modes deviennent le VOCABULAIRE d'une
// histoire au lieu d'être quatre menus séparés. On ne lance plus « une
// course » — on court la dernière course d'avant l'onde. On ne fait plus « un
// transport » — on met les crédits de la communauté à l'abri.
//
// Deux règles de conception :
//
//   1. Le joueur TRAVERSE l'événement, il ne le lit pas. La première étape
//      est une course de fête que l'onde vient balayer : aucun texte ne
//      remplace ça.
//
//   2. Chaque étape a un OBJECTIF vérifiable, pas seulement « joue ce mode ».
//      Terminer une course ne suffit pas — il faut la finir dans le temps,
//      ramener tant de ferraille, livrer le fret intact.
//
// Les textes vivent dans i18n sous « camp.<id>.titre » et « camp.<id>.texte ».
// Les illustrations dans assets/story/, nommées par `image` — tant qu'une
// image manque, l'écran affiche un cadre de composition. On écrit donc
// l'histoire entière avant que la première illustration existe.
// ---------------------------------------------------------------------------

/**
 * Types d'objectif. Chacun sait se vérifier sur le bilan d'un mode, et se
 * décrire au joueur avant qu'il parte.
 *
 * `mode`     ce qu'il faut lancer : 'course' | 'collecte' | 'convoi'
 *            | 'gardian' | 'chasse' | null (étape de récit pur)
 * `verifier` reçoit le bilan du mode, renvoie vrai si l'objectif est atteint
 * `cle`      la clé i18n qui décrit l'objectif, avec ses paramètres
 */
export const OBJECTIFS = {
  // --- récit pur : rien à jouer, on lit et on continue ---------------------
  recit: {
    mode: null,
    verifier: () => true,
    cle: () => ['camp.obj.recit', {}],
  },

  // --- collecte ------------------------------------------------------------
  ramener: {
    mode: 'collecte',
    verifier: (b, p) => b.success && (b.gross || 0) >= p.valeur,
    cle: (p) => ['camp.obj.ramener', { n: p.valeur }],
  },
  ramenerLoin: {
    mode: 'collecte',
    verifier: (b, p) => b.success && (b.maxDist || 0) >= p.distance,
    cle: (p) => ['camp.obj.ramenerLoin', { n: Math.round(p.distance) }],
  },
  ramenerIntact: {
    // Rentrer sans une égratignure : le joueur doit choisir la prudence
    // plutôt que la cupidité, l'inverse de ce que le jeu récompense d'habitude.
    mode: 'collecte',
    verifier: (b, p) => b.success && (b.gross || 0) >= p.valeur
      && Object.values(b.dmg || {}).reduce((a, x) => a + x, 0) <= p.degatsMax,
    cle: (p) => ['camp.obj.ramenerIntact', { n: p.valeur }],
  },

  // --- course --------------------------------------------------------------
  courir: {
    mode: 'course',
    verifier: (b) => b.finished === true,
    cle: () => ['camp.obj.courir', {}],
  },
  courirSous: {
    mode: 'course',
    verifier: (b, p) => b.finished === true && (b.time || 999) <= p.temps,
    cle: (p) => ['camp.obj.courirSous', { n: p.temps }],
  },
  // Une course qu'on ne PEUT pas finir : l'onde la coupe. L'échec est le
  // scénario, pas une punition — voir l'étape 1.
  //
  // `parcours: 'ouverture'` demande la scène d'ouverture : le décor de fête
  // — planète, station-anneau, spectateurs, feux — puis les trois vagues qui
  // balaient tout. Une course ordinaire n'a rien de tout ça.
  survivre: {
    mode: 'course',
    parcours: 'ouverture',
    verifier: () => true,
    cle: () => ['camp.obj.survivre', {}],
  },

  // --- convoi --------------------------------------------------------------
  livrer: {
    mode: 'convoi',
    verifier: (b) => !!b && (b.credits || 0) > 0,
    cle: () => ['camp.obj.livrer', {}],
  },
  livrerIntact: {
    mode: 'convoi',
    verifier: (b, p) => !!b && (b.integrite || 0) >= p.integrite,
    cle: (p) => ['camp.obj.livrerIntact', { n: Math.round(p.integrite * 100) }],
  },

  // --- patrouille ----------------------------------------------------------
  tenir: {
    mode: 'gardian',
    verifier: (b, p) => (b.vagues || 0) >= p.vagues,
    cle: (p) => ['camp.obj.tenir', { n: p.vagues }],
  },

  // --- chasse --------------------------------------------------------------
  traquer: {
    mode: 'chasse',
    verifier: (b) => !!b,
    cle: () => ['camp.obj.traquer', {}],
  },

  // --- objectifs qui EXIGENT le haut de gamme d'une lignée -----------------
  //
  // Chaque lignée a deux coques, et l'histoire ne faisait découvrir que la
  // première : RANGER, RAPTOR, MAMMOTH et TITAN n'étaient jamais pilotés.
  // Les objectifs ci-dessous demandent ce que seule la seconde peut faire —
  // une soute que le MULE n'a pas, une coque que l'AEGIS n'a pas. Le prêt
  // devient alors une démonstration, pas un cadeau.

  /** Une cargaison qu'aucune petite soute ne peut prendre. Voir MAMMOTH. */
  livrerLourd: {
    mode: 'convoi',
    verifier: (b, p) => !!b && (b.credits || 0) > 0 && (b.volume || 0) >= p.volume,
    cle: (p) => ['camp.obj.livrerLourd', { n: p.volume }],
  },

  /** Tenir plus longtemps que ne le permet une coque légère. Voir TITAN. */
  tenirLongtemps: {
    mode: 'gardian',
    verifier: (b, p) => (b.vagues || 0) >= p.vagues && !b.mort,
    cle: (p) => ['camp.obj.tenirLongtemps', { n: p.vagues }],
  },

  /** Rapporter de loin sans se faire toucher. Voir RANGER. */
  ramenerDeLoin: {
    mode: 'collecte',
    verifier: (b, p) => b.success && (b.maxDist || 0) >= p.distance
      && (b.gross || 0) >= p.valeur,
    cle: (p) => ['camp.obj.ramenerDeLoin', { n: Math.round(p.distance), v: p.valeur }],
  },
};

/**
 * Le premier chapitre. Six étapes, de quoi juger le RYTHME sur du vrai avant
 * d'en écrire cinquante.
 *
 * `id`        clé i18n et identifiant de sauvegarde
 * `image`     illustration dans assets/story/ (sans extension)
 * `objectif`  nom dans OBJECTIFS
 * `params`    paramètres de l'objectif
 * `accent`    couleur dominante de l'écran de récit
 */
export const CAMPAGNE = [
  {
    // On ne RACONTE pas la catastrophe, on la traverse. Une course de fête,
    // des colonies alliées, un espace magnifique — et l'onde qui balaie tout
    // au milieu du parcours. Aucun texte ne remplace ça.
    id: 'fete', image: 'c1-fete', accent: 'accent',
    objectif: 'survivre', params: {}, parcours: 'ouverture',
    coque: 'hornet',
  },
  {
    id: 'silence', image: 'c2-silence', accent: 'danger',
    objectif: 'recit', params: {},
  },
  {
    // La collecte cesse d'être un métier : c'est un geste de survie. Ramasser,
    // réparer, recommencer à tenir.
    id: 'survie', image: 'c3-survie', accent: 'station',
    objectif: 'ramener', params: { valeur: 400 },
    coque: 'scout',
  },
  {
    id: 'station', image: 'c4-station', accent: 'station',
    objectif: 'recit', params: {},
  },
  {
    // Les crédits de la communauté doivent quitter la station : trop de monde
    // sait qu'ils y sont. Première livraison — et première apparition du
    // MULE, qu'on pilote avant de pouvoir se l'offrir.
    id: 'abri', image: 'c5-abri', accent: 'transport',
    objectif: 'livrer', params: {},
    coque: 'mule',
  },
  {
    // LE CONVOI EST PILLÉ. L'adversaire entre en scène — pas une vague de
    // drones anonymes, quelqu'un. C'est ce qui manquait le plus à
    // l'histoire : un visage à l'adversité, une raison de revenir.
    id: 'pille', image: 'c6-pille', accent: 'hostile',
    objectif: 'recit', params: {},
  },
  {
    // Le refuge n'a plus rien. Il faut aller chercher loin, là où personne
    // n'est encore passé — et le SCOUT n'a ni la portée ni la coque. On
    // prête le RANGER : 31 % de rayon en plus, 40 % de structure.
    id: 'loin', image: 'c7-loin', accent: 'loot',
    objectif: 'ramenerDeLoin', params: { distance: 2400, valeur: 900 },
    coque: 'ranger',
  },
  {
    // Le pirate revient, et cette fois le refuge est sur sa route. On tient,
    // ou on perd tout. Première patrouille de l'histoire : jusqu'ici le mode
    // GARDIAN n'était jamais joué, et ses deux coques restaient invisibles.
    id: 'siege', image: 'c8-siege', accent: 'police',
    objectif: 'tenir', params: { vagues: 3 },
    coque: 'aegis',
  },
  {
    // La traque se déroule PENDANT une expédition, et on doit pouvoir
    // ABATTRE la cible. Mesuré : le canon n'apparaît qu'en patrouille, et le
    // RAPTOR n'a que 55 de coque — l'y envoyer aurait donné une mission
    // qu'on subit sans arme. C'est l'AEGIS qui traque.
    id: 'traque', image: 'c9-traque', accent: 'police',
    objectif: 'traquer', params: {},
    coque: 'aegis',
  },
  {
    // Le RAPTOR a sa mission à lui : une COURSE, le seul endroit où sa
    // vitesse est un argument. Le mettre sur la traque n'aurait rien prouvé
    // — la chasse se joue en expédition, sans canon et avec 55 de coque.
    //
    // Porter l'avertissement avant lui : c'est une course contre un pirate
    // qui a de l'avance, pas un chronomètre de circuit.
    id: 'devancer', image: 'c10-devancer', accent: 'course',
    objectif: 'courirSous', params: { temps: 95 },
    coque: 'raptor',
  },
  {
    id: 'aveu', image: 'c11-aveu', accent: 'hot',
    objectif: 'recit', params: {},
  },
  {
    // Évacuer le refuge : tout ce qui reste, en un seul voyage. 560 de fret
    // — mesuré, le MULE plafonne à 440, seul le MAMMOTH peut le prendre.
    // La mission EXIGE la coque au lieu de simplement la proposer.
    id: 'exode', image: 'c11-exode', accent: 'transport',
    objectif: 'livrerLourd', params: { volume: 560 },
    coque: 'mammoth',
  },
  {
    // La dernière ligne : tenir assez longtemps pour que l'exode passe. Cinq
    // vagues sans mourir — l'AEGIS y laisse sa coque, le TITAN en a 60 % de
    // plus. Fin du premier arc.
    id: 'rempart', image: 'c12-rempart', accent: 'police',
    objectif: 'tenirLongtemps', params: { vagues: 5 },
    coque: 'titan',
  },
];

/**
 * La lignée qu'exige chaque mode.
 *
 * L'histoire PRÊTE cette coque quand le joueur ne la possède pas : une
 * campagne qui s'arrête pour réclamer 50 000 crédits au garage n'est plus
 * une campagne. Le prêt sert aussi de démonstration — on essaie le MULE
 * pendant une livraison, et l'envie de l'acheter vient d'avoir piloté.
 *
 * 'collecte' n'y figure pas : le SCOUT est gratuit et toujours possédé.
 * La chasse se déroule pendant une expédition, donc en collecte elle aussi.
 */
export const LIGNEE_DU_MODE = {
  course: 'course',
  convoi: 'transport',
  gardian: 'police',
};

/** L'étape à l'index donné, ou null si la campagne est finie. */
export function etape(index) {
  return CAMPAGNE[index] || null;
}

export const TOTAL_ETAPES = CAMPAGNE.length;
