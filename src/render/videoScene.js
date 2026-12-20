// ---------------------------------------------------------------------------
// SCÈNE VIDÉO — une vraie vidéo derrière le texte du récit.
//
// Les scènes de `render/recit.js` sont peintes au canvas. Certaines étapes
// méritent mieux : la catastrophe d'ouverture, par exemple, a été rendue en
// vidéo. On la joue alors DANS le canevas, à la place de la scène peinte, et
// le texte continue de monter par-dessus exactement pareil.
//
// Trois exigences ont dicté la conception :
//
//   1. REPLI AUTOMATIQUE. Si le fichier manque, ne décode pas, ou n'a pas eu
//      le temps de charger, la scène peinte reprend sa place. Un récit qui
//      s'afficherait noir parce qu'une vidéo manque serait pire que pas de
//      vidéo du tout.
//
//   2. COUVRIR SANS DÉFORMER. L'écran d'un téléphone n'a pas le rapport d'une
//      vidéo : on recadre comme un `object-fit: cover` plutôt que d'étirer.
//
//   3. NE JAMAIS BLOQUER. Sur mobile, une vidéo ne démarre pas toujours du
//      premier coup ; `play()` peut être refusé. On réessaie en silence, et
//      le repli couvre le reste.
// ---------------------------------------------------------------------------

/**
 * Les vidéos disponibles, par identifiant d'étape.
 *
 * Elles se jouent au DÉBUT du récit de leur étape, en plein écran et une
 * seule fois. Le placement compte autant que le contenu :
 *
 *   « silence » et non « fete ». La vidéo montre l'explosion qui détruit
 *   tout — elle doit donc venir APRÈS la course, pas avant. Sur « fete »,
 *   elle racontait la fin du monde au joueur juste avant de lui demander de
 *   courir une course de fête, et la course elle-même n'avait plus d'enjeu.
 */
const VIDEOS = {
  silence: './assets/story/explosion.mp4',
};

/**
 * La bande-son de la vidéo, en fichier SÉPARÉ.
 *
 * La vidéo elle-même est forcément muette : un navigateur mobile refuse de
 * lancer tout seul une vidéo qui a du son, et le `muted` est la condition de
 * l'autoplay. Une explosion silencieuse ne vaut rien — on joue donc le son
 * en parallèle, sur un élément audio ordinaire, démarré au même instant.
 *
 * Sa lecture peut être refusée là où celle de la vidéo passe. Ce n'est pas
 * grave : l'image reste juste, et on retente à la première image décodée —
 * l'ouverture arrive après une course, donc après des dizaines de gestes du
 * joueur, et l'autorisation est acquise depuis longtemps.
 */
const SONS = {
  silence: './assets/story/explosion.mp3',
};

/**
 * L'image de fond du récit, une fois la cinématique passée.
 *
 * La vidéo montre la catastrophe ; l'image montre ce qu'elle a laissé. Sans
 * elle, le texte reprenait sur la dernière image de la vidéo — utilisable,
 * mais on ne contrôle pas ce qu'elle contient.
 */
const IMAGES = {
  silence: './assets/story/explosion.jpg',
};

/**
 * Charge l'image de fond d'une étape.
 *
 * @returns { pret, dessiner(ctx, view) }, ou null s'il n'y en a pas.
 */
export function chargerImage(id) {
  const src = IMAGES[id];
  if (!src || typeof document === 'undefined') return null;
  let img;
  try { img = new Image(); } catch { return null; }
  let echec = false;
  img.addEventListener('error', () => { echec = true; });
  img.src = src;

  return {
    get pret() { return !echec && img.complete && img.naturalWidth > 0; },
    dessiner(ctx, view) {
      if (!this.pret) return false;
      // « cover », comme la vidéo : on recadre plutôt que de déformer.
      const k = Math.max(view.w / img.naturalWidth, view.h / img.naturalHeight);
      const w = img.naturalWidth * k, h = img.naturalHeight * k;
      ctx.drawImage(img, (view.w - w) / 2, (view.h - h) / 2, w, h);
      return true;
    },
  };
}

/** Y a-t-il une vidéo pour cette étape ? */
export function aUneVideo(id) {
  return !!VIDEOS[id];
}

/**
 * Prépare la vidéo d'une étape.
 *
 * @returns un objet { pret, dessiner(ctx, view), liberer() }, ou null s'il
 *          n'y a pas de vidéo — l'appelant retombe alors sur la scène peinte.
 */
export function chargerVideo(id) {
  const src = VIDEOS[id];
  if (!src || typeof document === 'undefined') return null;

  let el;
  try {
    el = document.createElement('video');
  } catch { return null; }
  if (!el || typeof el.play !== 'function') return null;

  el.src = src;
  // JAMAIS en boucle. Une vidéo d'événement qui se rejoue sans fin derrière
  // du texte cesse d'être un événement : elle devient un fond d'écran, et le
  // joueur l'a dit sans détour — « elle tourne en loop, c'est zéro
  // crédible ». Elle se joue UNE FOIS et se fige sur sa dernière image.
  el.loop = false;
  el.muted = true;            // sinon la lecture automatique est refusée
  el.playsInline = true;
  el.preload = 'auto';
  // `muted` doit aussi être posé en attribut : certains navigateurs mobiles
  // ne regardent que celui-là pour autoriser la lecture sans geste.
  el.setAttribute('muted', '');
  el.setAttribute('playsinline', '');

  let echec = false;
  el.addEventListener('error', () => { echec = true; });

  // Le son, sur son propre élément. Il ne passe pas par le bus WebAudio du
  // jeu : celui-ci est branché sur un contexte qui peut être suspendu, et on
  // veut ce son-là exactement en même temps que l'image, sans dépendre de
  // l'état du moteur sonore.
  let son = null;
  if (SONS[id]) {
    try {
      son = new Audio();
      son.preload = 'auto';
      son.loop = false;
      son.src = SONS[id];
    } catch { son = null; }
  }

  const lancerSon = () => {
    if (!son || son.__parti) return;
    const p = son.play();
    if (p && typeof p.catch === 'function') {
      // Refusé : on laissera la prochaine image décodée retenter.
      p.then(() => { son.__parti = true; }).catch(() => { /* on réessaiera */ });
    } else son.__parti = true;
  };

  const lancer = () => {
    const p = el.play();
    if (p && typeof p.catch === 'function') p.catch(() => { /* on réessaiera */ });
    lancerSon();
  };
  lancer();

  return {
    /**
     * Prête à être dessinée ? Faux tant qu'aucune image n'est décodée — on
     * peint alors la scène de repli, sans jamais montrer de trou noir.
     */
    get pret() {
      return !echec && el.readyState >= 2 && el.videoWidth > 0;
    },

    /** La lecture est-elle allée jusqu'au bout ? */
    get finie() {
      return echec || (el.ended === true);
    },

    /** L'élément vidéo lui-même — pour les tests, qui vérifient `loop`. */
    get element() { return el; },

    /** Dessine l'image courante en la recadrant pour couvrir la vue. */
    dessiner(ctx, view) {
      if (!this.pret) return false;
      // Une vidéo en pause ne se relance pas toute seule — sauf si elle est
      // ARRIVÉE AU BOUT : on la laisse alors figée sur sa dernière image,
      // qui sert de décor au récit qui suit.
      if (el.paused && !el.ended) lancer();
      // Le son a pu être refusé au démarrage alors que l'image passait.
      // Tant que la vidéo joue, on retente.
      else if (!el.ended) lancerSon();

      const vw = el.videoWidth, vh = el.videoHeight;
      // « cover » : on prend l'échelle la plus GRANDE des deux, et on centre
      // le débordement. L'inverse laisserait des bandes noires.
      const k = Math.max(view.w / vw, view.h / vh);
      const w = vw * k, h = vh * k;
      ctx.drawImage(el, (view.w - w) / 2, (view.h - h) / 2, w, h);
      return true;
    },

    /** L'élément audio — pour les tests, qui vérifient qu'il part. */
    get son() { return son; },

    /** Arrête la lecture et libère la mémoire. */
    liberer() {
      try {
        el.pause();
        el.removeAttribute('src');
        el.load();
      } catch { /* rien à faire de plus */ }
      // Le son suit la vidéo : le récit peut être passé avant la fin de
      // l'explosion, et une détonation qui continue sur l'écran suivant
      // n'appartient plus à rien.
      try {
        if (son) { son.pause(); son.removeAttribute('src'); son.load(); }
      } catch { /* rien à faire de plus */ }
    },
  };
}
