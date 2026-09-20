// Contenu de l'intro BD — huit cases, une idée forte par case.
//
// Séparé du lecteur : les textes passent par i18n (clés « intro.<id>.a »,
// « .b » et « .brief »), et chaque case nomme l'image qu'elle attend dans
// assets/intro/. Tant qu'une image manque, le lecteur affiche un cadre de
// composition à sa place — l'intro se joue donc en entier avant que la
// première illustration existe, et les images se remplacent une par une sans
// toucher au code.

export const PANELS = [
  // La première case n'a pas de texte secondaire : elle doit respirer.
  { id: 'void', image: '1-vide', accent: 'station' },
  { id: 'station', image: '2-station', accent: 'station' },
  { id: 'pilot', image: '3-depart', accent: 'accent' },
  { id: 'harvest', image: '4-recolte', accent: 'beam' },
  { id: 'greed', image: '5-cupidity', accent: 'accent' },
  { id: 'danger', image: '6-danger', accent: 'danger' },
  { id: 'return', image: '7-return', accent: 'station' },
  // Dernière case : logo et appel à jouer.
  { id: 'loop', image: '8-base', accent: 'accent', logo: true },
];

// Extensions essayées dans l'ordre. Le JPEG d'abord : une illustration pleine
// page y pèse trois à cinq fois moins qu'en PNG, et l'intro en compte huit.
// Le PNG et le WebP restent acceptés — dépose ce que tu as.
const FORMATS = ['jpg', 'jpeg', 'png', 'webp'];

/** Chemins candidats de l'illustration d'une case, par ordre de préférence. */
export function panelImages(panel) {
  return FORMATS.map((ext) => `./assets/story/${panel.image}.${ext}`);
}
