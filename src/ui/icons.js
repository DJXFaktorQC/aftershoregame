// Icônes des consommables, en SVG au trait pour rester lisibles à 26 px et
// hériter de la couleur du bouton via `currentColor`.
//
// Chaque icône doit dire ce que l'objet FAIT, pas ce qu'il est : on les
// regarde une demi-seconde, en pleine fuite.

const wrap = (body) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
        stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

export const ITEM_ICONS = {
  // Pointe de vitesse : une flèche lancée, des lignes de vitesse derrière.
  nitro: wrap(`
    <path d="M10 4 L20 12 L10 20 Z" fill="currentColor" fill-opacity="0.28"/>
    <path d="M2 7 H6 M2 12 H7 M2 17 H6"/>`),

  // Mine barrée : « les mines ne te voient plus ». Quatre pointes seulement —
  // avec huit, la barre se perdait dans les piquants à petite taille.
  decoy: wrap(`
    <circle cx="12" cy="12" r="4.4"/>
    <path d="M12 3.4 V5.8 M12 18.2 V20.6 M3.4 12 H5.8 M18.2 12 H20.6"/>
    <path d="M4 20 L20 4" stroke-width="3.2" stroke="var(--bg, #04101f)"/>
    <path d="M4.6 19.4 L19.4 4.6" stroke-width="2.2"/>`),

  // Répulsion : un centre, quatre flèches qui fuient vers l'extérieur.
  repulse: wrap(`
    <circle cx="12" cy="12" r="2.4" fill="currentColor"/>
    <path d="M12 8.4 V3.4 M12 15.6 V20.6 M8.4 12 H3.4 M15.6 12 H20.6"/>
    <path d="M10 5.4 L12 3.4 L14 5.4
             M10 18.6 L12 20.6 L14 18.6
             M5.4 10 L3.4 12 L5.4 14
             M18.6 10 L20.6 12 L18.6 14"/>`),
};

// Icônes des quatre comptoirs du garage. Même grammaire que ci-dessus, mais
// lues à 18 px sous une barre d'onglets : le trait est un peu plus épais et
// les formes plus franches. Chacune montre le métier du comptoir, pas un
// objet — on doit pouvoir naviguer sans lire les libellés.
const tab = (body) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"
        stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

export const TAB_ICONS = {
  // Concession : un chasseur vu de dessus, nez en haut. L'étoile à quatre
  // branches essayée d'abord se lisait comme un scintillement — il faut un
  // fuselage et des ailes en flèche pour dire « vaisseau ».
  dealer: tab(`
    <path d="M12 2.4 L14.2 9.2 L20.6 17.2 L15 15.2 L14.4 19.4 L12 21.6
             L9.6 19.4 L9 15.2 L3.4 17.2 L9.8 9.2 Z"
          fill="currentColor" fill-opacity="0.24"/>
    <path d="M12 7.4 V15.6" stroke-opacity="0.7"/>`),

  // Pièces : un rouage. L'écrou à six pans essayé d'abord se lisait comme un
  // simple cercle à 19 px — les dents, elles, restent lisibles.
  parts: tab(`
    <path d="M12 2.8 L13.7 5.3 L16.6 4.6 L16.9 7.6 L19.6 8.8 L18.2 11.4
             L19.9 13.8 L17.4 15.5 L17.6 18.5 L14.7 18.4 L12.9 20.8
             L10.7 19 L8 20 L7.3 17.1 L4.4 16.4 L5.3 13.6 L3.4 11.4
             L5.7 9.5 L5.3 6.6 L8.2 6.5 Z"
          fill="currentColor" fill-opacity="0.2"/>
    <circle cx="12" cy="11.8" r="3.1"/>`),

  // Ravitaillement : une cuve qui se remplit par le haut. La goutte seule
  // posée sur sa jauge se lisait comme une bougie ; la flèche descendante
  // donne le sens du geste — on remplit, on ne vide pas.
  fuel: tab(`
    <path d="M12 2.4 V8.2 M9.4 5.8 L12 8.4 L14.6 5.8"/>
    <path d="M5 11.2 H19 A1.4 1.4 0 0 1 20.4 12.6 V19.6
             A1.6 1.6 0 0 1 18.8 21.2 H5.2 A1.6 1.6 0 0 1 3.6 19.6
             V12.6 A1.4 1.4 0 0 1 5 11.2 Z"/>
    <path d="M3.6 16.6 H20.4 V19.6 A1.6 1.6 0 0 1 18.8 21.2
             H5.2 A1.6 1.6 0 0 1 3.6 19.6 Z"
          fill="currentColor" fill-opacity="0.32" stroke="none"/>`),

  // Atelier : une caisse ouverte, ce qu'on charge à bord avant de partir.
  workshop: tab(`
    <path d="M3.4 8.6 L12 4.4 L20.6 8.6 L12 12.8 Z"
          fill="currentColor" fill-opacity="0.22"/>
    <path d="M3.4 8.6 V15.6 L12 19.8 L20.6 15.6 V8.6"/>
    <path d="M12 12.8 V19.8"/>`),
};
