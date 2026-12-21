# Interface hors-jeu en paysage PC — Conception

**Date :** 2026-12-20
**Statut :** approuvé par JF (en attente de validation finale du doc)

## Intention et pourquoi

Le jeu (canvas) remplit déjà l'écran paysage, mais **toute l'interface HTML
hors-jeu est restée en colonne portrait mobile** : une bande étroite centrée
avec du vide noir sur les côtés. JF l'a constaté en direct — « le garage,
c'est la catastrophe ». But : refondre les écrans de menu pour qu'ils
**occupent la largeur** en paysage PC, sans casser le jeu ni le tactile.

## Objectifs

- **Menu principal** → direction **E** : logo AFTERSHORE centré en haut,
  niveau + crédits sous le logo, puis les 7 sections en **grille 3 colonnes**
  (HISTOIRE en bandeau large en tête, puis EXPÉDITION/AVIS DE RECHERCHE/
  GARDIAN/RACING/CONVOI/GARAGE réparties, RECORDS/OPTIONS en bas). Proche de
  l'actuel, mais réparti au lieu d'empilé.
- **Garage** → direction **B** : **grande vitrine** du vaisseau **ACTIF** en
  haut (grande image + stats), **ruban horizontal** de toute la flotte
  dessous. **Décision JF : la vitrine montre toujours le vaisseau actif ; un
  clic sur une carte du ruban ouvre la fiche plein écran existante
  (`#screen-sheet`), inchangée.** On ne déplace donc PAS la logique
  d'achat/sélection — elle reste dans la fiche. La vitrine est un ajout visuel.
  - Les onglets réels sont `dealer` (CONCESSION), `parts` (PIÈCES :
    améliorations de coque), `fuel` (RAVITAILLEMENT), `workshop` (ATELIER :
    consommables + remorqueur). **Au cas par cas** (décision JF) : vitrine du
    vaisseau conservée sous **CONCESSION** et **PIÈCES** (on améliore SA coque),
    grille 2 colonnes pour **RAVITAILLEMENT** et **ATELIER** (listes de courses).
- **Autres écrans** (résultat de run, fiche vaisseau, campagne, choix
  gardian, panne sèche, bienvenue, pause, racing/convoi/chasse) : ne plus
  être bridés à 380 px ; se répartir ou se centrer proprement selon leur
  contenu (grille 2 colonnes pour les listes, carte centrée élargie pour les
  panneaux courts).

## Non-objectifs

- Ne pas toucher au **jeu** (canvas) ni à sa caméra — déjà en paysage.
- Ne pas casser le **tactile** : le jeu reste jouable au doigt (même si le
  mobile n'est plus la cible). Les écrans de menu restent utilisables au
  toucher.
- Ne pas réécrire la **logique** des écrans (économie, sélection de vaisseau,
  achats) : c'est une refonte de **mise en page** (surtout CSS), pas de
  comportement.
- Ne pas changer les textes ni l'ordre des sections du menu.
- Pas de nouvelle dépendance.

## Anti-objectifs (échecs même si « ça marche »)

- Un écran qui **déborde** ou coupe son contenu en paysage peu haut
  (hauteur < ~760 px, cas fréquent sur portable).
- Le garage qui montre **un seul vaisseau géant** (le défaut actuel).
- Un menu qui reste une **colonne étroite** avec du vide sur les côtés.
- Casser un écran **déjà correct** en paysage (l'intro/récit, par exemple,
  remplit déjà bien — à ne pas toucher).
- Un écran illisible ou aux boutons trop petits au **tactile**.

## Contraintes

- La racine du problème : `.stack { max-width: 380px }`
  ([styles.css:214](../../../styles.css)) bride le menu et **9 écrans** :
  résultat, fiche vaisseau, campagne, choix gardian, leçon, panne sèche,
  bienvenue, pause. Les écrans à liste utilisent `.scroll` (racing, convoi,
  gardian, chasse, + `#garage-body`), également étroit.
- Le `#frame` est déjà en plein écran 100%/100% (`styles.css:38`). Le
  problème est **uniquement** dans les conteneurs HTML par-dessus.
- **Un ruban de vaisseaux existe déjà** : `.ships` (`styles.css:503`) est un
  flex horizontal avec scroll-snap et `.ships-dots`. Les `.ship-card` font
  `flex: 0 0 45%` (`styles.css:539`). La refonte « ruban » = fixer la largeur
  de carte (~150-180px) et montrer toute la flotte, pas repartir de zéro.
  **Piège** : `.ship-card .pic` a `margin-top: -46px` (le nez dépasse) et
  `.ships` réserve `padding-top: 44px` (`styles.css:506`) — à conserver, sinon
  le portrait est rogné.
- Le garage : `header` (titre + crédits), `nav.gtabs` (onglets), `.scroll
  #garage-body` rempli par `renderGarage()` (`src/ui/Screens.js:722`), bouton
  REPARTIR. `renderGarage()` produit un **fragment HTML distinct par onglet**
  (`vues[this.garageTab]`, Screens.js:903) → on peut styler chaque onglet via
  un wrapper de classe (`.g-dealer`, `.g-parts`, …).
- **Ne PAS déplacer la logique d'achat/sélection** : cliquer une carte appelle
  `renderShipSheet(id)` + `show('sheet')` (`Screens.js:1019`), la fiche plein
  écran gère sélection (`data-sheet-act="select"`) et achat (confirmation
  `ask`/`buy`/`cancel`). La vitrine montre le vaisseau **actif** (`save.data.ship`)
  et n'ajoute aucun bouton — le clic ouvre la fiche inchangée.
- **Piège re-render** : `renderGarage()` refait tout `garageBody.innerHTML` et
  `scrollTop = 0` à chaque achat → la position X du ruban est perdue. Prévoir
  `scrollIntoView` de la carte active ou mémoriser `scrollLeft`.
- **Piège tactile** : `body` a `touch-action: none` (`styles.css:33`) ; `.ships`
  rétablit `pan-x`. Tout nouveau conteneur défilant doit déclarer son
  `touch-action` (`pan-x` ruban, `pan-y` listes), sinon le défilement au doigt
  est bloqué.
- **Piège boutons** : `.btn` est `width: 100%; display: block` (`styles.css:114`)
  → dans une grille ou un `.stack` élargi, les boutons s'étirent tant qu'on ne
  limite pas leur largeur (fiche, pause, résultat).
- Media query paysage peu haut déjà présente
  (`@media (max-height: 760px) and (orientation: landscape)`, `styles.css:228`)
  — l'étendre à la grille du menu.
- Accentuation : éditer les sources accentués avec Edit/Write (PowerShell
  corrompt l'UTF-8).

## Approches considérées

**A — Refonte CSS, structure HTML/JS conservée (retenue).** On garde le HTML
généré (cartes, lignes, boutons) et on change surtout le **CSS** : `.stack`
et `.scroll` deviennent des grilles/flex qui remplissent la largeur ;
`renderGarage()` reçoit au besoin un conteneur ruban + vitrine. Minimal en JS.
*Pour :* petit risque, le comportement (achats, sélection) ne bouge pas.
*Contre :* quelques retouches JS là où la structure du garage doit changer
(ruban + vitrine, vs liste empilée).

**B — Réécriture des écrans en nouveaux composants.** Repartir de zéro sur
une grille de layout commune.
*Écartée :* beaucoup plus de travail et de risque pour un gain faible — le
HTML existant est réutilisable.

**C — Un seul layout générique pour tous les écrans.** Forcer tous les
écrans dans le même gabarit 2 colonnes.
*Écartée :* les écrans sont trop différents (vitrine vaisseau vs panneau de
résultat vs liste de courses) ; un gabarit unique en casserait certains.

**Retenue : A**, confirmée par les choix de maquettes de JF (menu E, garage B).

## Le comment, tel que décidé

### Menu principal (E)
- `#screen-menu > .stack` : logo + sous-titre + tagline + niveau/crédits
  centrés en tête, puis les boutons de section en **grille 3 colonnes**
  (`display:grid`). Largeur du bloc élargie (ex. `min(92vw, 900px)`) au lieu
  de 380 px.
- **Boutons réels** (7 sections + réglages), dans l'ordre du DOM
  (`index.html:68-78`) : HISTOIRE (`#btn-camp`), EXPÉDITION (`#btn-play`),
  GARAGE (`#btn-garage`), GARDIAN (`#btn-gardian`), RACING (`#btn-racing`),
  CONVOI (`#btn-convoi`), AVIS DE RECHERCHE (`#btn-chasse`), puis la ligne
  RECORDS/OPTIONS (déjà dans `<div class="row">`) et les panneaux dépliables
  `#panel-records`/`#panel-settings`.
- **Placement décidé** : HISTOIRE en bandeau pleine largeur
  (`grid-column: 1 / -1`) en tête de grille ; AVIS DE RECHERCHE prend sa
  place dans la grille comme les autres sections (pas de traitement spécial).
  Passent aussi en `grid-column: 1 / -1` (éléments pleine largeur, pas des
  cellules de grille) : logo, sous-titre, tagline, badge de niveau, ligne de
  crédits, le `<div class="row">` RECORDS/OPTIONS, les panneaux
  `#panel-records`/`#panel-settings`, la note de bas et la signature studio.
- **Piège `.btn`** : les boutons étant `width:100%`, chaque cellule de grille
  les contient déjà bien ; mais hors grille (dans un `.stack` simplement
  élargi) ils s'étireraient — d'où le passage explicite en grille.
- Étendre la media query paysage peu haut
  (`max-height:760px and landscape`) à la grille pour resserrer les
  espacements.

### Garage (B)
- Vitrine (ajout visuel) : **grande image du vaisseau ACTIF** (`save.data.ship`)
  + nom + tag + stats/jauges, en tête du corps de l'onglet. Elle montre
  **toujours** le vaisseau actif et ne change PAS au survol/clic d'une autre
  carte. **Aucun bouton ajouté dessus.**
- **Ruban** sous la vitrine : réutiliser `.ships`/`.ship-card` existants, en
  fixant la largeur de carte (~150-180px) pour montrer toute la flotte.
  Conserver `padding-top:44px` + `margin-top:-46px` (nez débordant),
  `touch-action: pan-x`. Un **clic sur une carte ouvre la fiche plein écran
  existante** (`renderShipSheet(id)` + `show('sheet')`), **inchangée** —
  c'est là, et seulement là, que se font sélection et achat.
- **Piège re-render** : après un achat, `renderGarage()` refait tout le DOM et
  remet `scrollTop=0`. Prévoir, à la fin du rendu, de ramener le ruban sur la
  carte active (`scrollIntoView` ou `scrollLeft` mémorisé) pour ne pas perdre
  la position de défilement X.
- **Au cas par cas** (décision JF) sur les 4 onglets réels :
  - **CONCESSION** (`dealer`) et **PIÈCES** (`parts`, améliorations de coque) :
    vitrine conservée (on regarde/améliore SA coque) + ruban/liste dessous.
  - **RAVITAILLEMENT** (`fuel`) et **ATELIER** (`workshop`, consommables +
    remorqueur) : grille 2 colonnes des lignes, sans vitrine (listes de
    courses, la vitrine ne les sert pas).
- Styler chaque onglet via un wrapper de classe sur le fragment
  (`vues[this.garageTab]`) : `.g-dealer`, `.g-parts`, `.g-fuel`, `.g-workshop`.
- Le header (titre + crédits) et REPARTIR restent en place.

### Autres écrans (dé-bridage)
- Ne pas toucher au sélecteur `.stack` global tel quel : le dé-brider écran
  par écran, via `#screen-menu > .stack`, `#screen-sheet .stack`, etc., pour
  ne pas déborder un panneau court en une bande trop large. Panneaux courts
  (pause, bienvenue, panne sèche, leçon, choix gardian) : largeur centrée
  plus généreuse (ex. `min(92vw, 560px)`), **boutons limités en largeur**
  (le `.btn` est `width:100%`). Résultat de run et campagne : grille
  2 colonnes.
- Écrans `.scroll` à liste : cibler **chaque corps par son #id**
  (`#racing-body`, `#chasse-body`, `#convoi-body`, `#gardian-body`) pour une
  grille 2 colonnes avec `touch-action: pan-y`, **sans** toucher le
  `.scroll` global (qui inclut `#garage-body`, traité à part ci-dessus).
- **Intro/récit NON concerné** : il utilise `.intro-*`, pas `.stack`/`.screen`
  bridés — garde-fou respecté tant qu'on ne dé-bride pas `.screen`/`.stack`
  globalement.
- Vérifier chaque écran en paysage peu haut (pas de débordement).

## Ce qui reste au constructeur

- Les largeurs/breakpoints exacts (valeurs de `min()`, nombre de colonnes
  selon la largeur) — calés à l'œil sur 1280×720 et un écran large.
- Pour chaque onglet du garage hors Concession : trancher vitrine vs grille
  (cadré « au cas par cas »).
- La structure DOM exacte du ruban + vitrine dans `renderGarage()` (réutiliser
  les `.ship-card` existantes, ajouter un conteneur vitrine).
- Tests : un **shot de validation paysage** par écran clé (menu, garage
  concession, garage atelier) vérifiant qu'aucun contenu ne déborde et que la
  largeur est bien exploitée (ratio du bloc contenu / largeur écran), sur le
  patron de `tools/paysage-shot.mjs`. Non-régression : l'intro/récit et le
  jeu restent intacts.
