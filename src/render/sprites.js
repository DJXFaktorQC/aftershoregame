// Chargement des sprites d'épaves et de vaisseaux.
//
// Rien n'est obligatoire : tant qu'un fichier est absent, le jeu dessine la
// forme vectorielle comme avant. C'est ce qui permet de produire les images
// une par une sans jamais casser le jeu entre deux.
//
// ACTUELLEMENT DÉSACTIVÉ. L'essai de sprites 3D a été abandonné — le rendu
// vectoriel est plus lisible et c'est celui qu'on garde. Aucun fichier n'est
// donc livré, et les demander produisait une trentaine de 404 par partie :
// invisible en local, mais bien réel dans la console d'un joueur en ligne.
//
// Pour les réactiver : déposer les PNG dans assets/sprites/ et passer ACTIFS
// à true. Le reste du mécanisme est intact.
const ACTIFS = false;

const CACHE = new Map();     // nom -> HTMLImageElement | null (échec définitif)
const PENDING = new Set();

/**
 * Renvoie le sprite s'il est prêt, sinon null (et lance son chargement).
 * Non bloquant : appelé à chaque frame sans coût une fois résolu.
 */
export function sprite(name) {
  if (!ACTIFS) return null;
  if (CACHE.has(name)) return CACHE.get(name);
  if (PENDING.has(name)) return null;
  if (typeof Image === 'undefined') return null;   // hors navigateur (tests)

  PENDING.add(name);
  const img = new Image();
  img.onload = () => {
    // Une image cassée peut se charger avec des dimensions nulles : on ne
    // veut pas la dessiner, elle laisserait un trou à la place de l'objet.
    CACHE.set(name, img.naturalWidth > 0 ? img : null);
    PENDING.delete(name);
  };
  img.onerror = () => {
    CACHE.set(name, null);     // absent : on garde le vectoriel, sans réessayer
    PENDING.delete(name);
  };
  img.src = `./assets/sprites/${name}.png`;
  return null;
}

/**
 * Dessine un sprite centré sur l'origine du contexte.
 *
 * Les images sont des planches d'angles : le même objet rendu sous N
 * orientations, côte à côte. On choisit la case correspondant à la rotation
 * demandée, ce qui donne un volume qui tourne réellement — la lumière glisse
 * sur les faces — sans embarquer de moteur 3D ni coûter de batterie.
 *
 * @param angle rotation de l'objet en radians. Omis, on prend la case 0.
 * @returns true si le sprite a été dessiné, false s'il faut se rabattre sur
 *          le tracé vectoriel.
 */
export function drawSprite(ctx, name, radius, angle) {
  const img = sprite(name);
  if (!img) return false;

  // Les sprites sont cadrés avec 10 % de marge : on compense pour que le
  // rayon dessiné corresponde bien au rayon de collision.
  const size = radius * 2.4;
  const frames = Math.max(1, Math.round(img.naturalWidth / img.naturalHeight));

  if (frames === 1 || angle === undefined) {
    ctx.drawImage(img, -size / 2, -size / 2, size, size);
    return true;
  }

  const cell = img.naturalHeight;
  const TAU = Math.PI * 2;
  // Modulo positif : une rotation négative doit retomber sur une case valide.
  const norm = ((angle % TAU) + TAU) % TAU;
  const idx = Math.floor((norm / TAU) * frames) % frames;
  ctx.drawImage(img, idx * cell, 0, cell, cell, -size / 2, -size / 2, size, size);
  return true;
}

/** Précharge une liste de sprites (écran de chargement). */
export function preload(names) {
  return Promise.all(names.map((n) => new Promise((resolve) => {
    if (CACHE.has(n)) return resolve(CACHE.get(n));
    if (typeof Image === 'undefined') return resolve(null);
    const img = new Image();
    const done = (v) => { CACHE.set(n, v); PENDING.delete(n); resolve(v); };
    img.onload = () => done(img.naturalWidth > 0 ? img : null);
    img.onerror = () => done(null);
    img.src = `./assets/sprites/${n}.png`;
    PENDING.add(n);
  })));
}
