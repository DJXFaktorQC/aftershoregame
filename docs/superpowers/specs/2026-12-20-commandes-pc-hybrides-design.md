# Commandes PC hybrides (clavier + souris) — Conception

**Date :** 2026-12-20
**Statut :** approuvé par JF (en attente de validation finale du doc)

## Intention et pourquoi

AFTERSHORE tourne sur le web et a de vrais joueurs sur PC. Le jeu, conçu
pour mobile, se pilote aujourd'hui au stick tactile ou au clavier en
tout-ou-rien. Sur navigateur PC, deux manques se font sentir :

1. **Pas de souris** : le réflexe PC naturel (diriger/viser au curseur) n'existe pas.
2. **Clavier brutal** : une flèche = 100 % de poussée instantanée, aucun dosage fin.

But : rendre le pilotage PC **naturel et doux**, sans toucher au gameplay
ni casser le tactile, en laissant le joueur **mélanger librement** clavier
et souris (choix « hybride » de JF).

## Objectifs

- Pilotage **souris** : le vaisseau s'oriente vers le curseur ; **clic gauche
  maintenu** = pousser vers le curseur ; relâcher = freiner. La **distance
  curseur** dose la puissance (zone morte près du vaisseau = immobile).
- Pilotage **clavier dosé** : WASD/ZQSD + flèches, mais la poussée **monte
  progressivement** (~0,35 s) et **redescend** en douceur au relâché, au lieu
  du tout-ou-rien actuel.
- **Tir au clic droit** (patrouille/canon), en plus du bouton HUD existant.
  Permet de tirer vers le curseur **sans avancer**.
- Clavier et souris **coexistent** : le joueur passe de l'un à l'autre sans
  bascule de mode, les deux alimentent le même vecteur de commande.

## Non-objectifs

- Ne pas toucher à la physique du vaisseau (inertie, traînée, freinage).
- Ne pas casser les contrôles **tactiles** (stick flottant/fixe) : mobile
  reste fonctionnel même si ce n'est plus la cible.
- Pas de visée indépendante de l'orientation : viser = orienter le vaisseau
  (le canon tire droit devant, règle du jeu conservée).
- Pas de mode « exclusif » clavier OU souris (écarté : va contre l'hybride).
- Pas de remappage des touches par le joueur (hors périmètre).

## Anti-objectifs (échecs même si « ça marche »)

- Le vaisseau qui **part tout seul** parce que la souris a bougé sans clic.
- Un **conflit** souris/clavier quand les deux sont utilisés ensemble (ex. à-coups).
- Le **tir au clic droit** qui ouvre le menu contextuel du navigateur.
- Le **dosage** qui rend le vaisseau mou/en retard quand on veut réagir vite.

## Contraintes

- JS vanilla, modules ES, Canvas 2D, zéro dépendance ajoutée.
- Toute l'entrée passe déjà par un **unique vecteur `(x, y)`** (direction +
  puissance) posé par `Input.update()` (`this.x/y/power`) et lu à un seul
  endroit : `p.update(dt, input.x, input.y, …)` (`GameManager.js:810`). On
  produit ce même vecteur depuis la souris et le clavier dosé — rien en aval
  ne change. `Input.update(dt)` n'est appelé qu'en `STATE.PLAYING`.
- Le canon lit `canonDemande` (vrai tant qu'on maintient) et tire dans
  `player.heading` (`_canonUpdate`, `GameManager.js:1210`). Le drapeau est
  posé par `game.setFiring(on)` (`GameManager.js:1265`).
- **Piège (relecteur) : `lireActionsClavier()`/la boucle recalcule le tir
  chaque frame.** Le câblage actuel du tir vient du bouton HUD
  (`Screens.js:149-156` → `on.fire` → `main.js:160-163` → `setFiring`). Le
  clic droit ne peut pas simplement poser `canonDemande` une fois : il serait
  écrasé. **La source de vérité du tir doit être un OU recalculé chaque frame**
  (clavier bouton d'action **ou** bouton HUD **ou** clic droit souris), posé
  via `setFiring` dans la boucle. En patrouille uniquement.
- **Piège (relecteur) : les clics souris déclenchent le stick tactile.**
  `Input._down/_move/_up` ne filtrent pas `e.pointerType` ni `e.button` : un
  clic souris active le stick flottant (`Hud.js` dessine la manette). **La
  souris doit contourner entièrement le chemin stick** : filtrer dès le début
  de `_down/_move/_up` sur `e.pointerType === 'mouse'` et router vers un état
  parallèle (`mouseHeld`, `mouseX/mouseY`, `fireMouse`). La branche
  touch/pen garde **exactement** le code actuel (non-régression tactile).
- Le `heading` ne suit la direction de poussée **que** si `power > 0.01`
  (`Player.js:122`). **Décision JF : en mode souris, le vaisseau s'oriente
  TOUJOURS vers le curseur**, même immobile (comme la maquette validée).
  Il faut donc fournir à `Player` un cap de visée (ex. `aimOverride` en
  radians, posé par `GameManager`) appliqué quand la souris est la source
  active, avec le même lissage `angleLerp(1 - exp(-effTurn·dt))`. Ne PAS
  l'appliquer pendant la vrille d'ouverture (`GameManager.js:812-813`).
- La position écran du vaisseau n'est pas accessible à `Input` (curseur en
  pixels écran, vaisseau en monde). `Camera.toScreen(wx, wy, view)` existe
  (`Camera.js:33`) et `GameManager` a `cam` + `view`. **Décision : passer la
  position écran à `Input.update(dt, shipScreen)`**, calculée dans
  `GameManager` juste avant l'appel (`shipScreen = cam.toScreen(p.x, p.y,
  view)`). Compatible avec `DemoPilot.js:70` (argument ignoré).
- Accentuation : éditer les sources accentués avec Edit/Write (voir mémoire
  projet — PowerShell corrompt l'UTF-8).

## Approches considérées

**A — Tout dans `Input.js` (retenue).** La souris et le clavier dosé vivent
dans la classe `Input` existante et se fondent dans le vecteur `(x, y)`
qu'elle expose déjà. Le jeu ne voit aucune différence. Le clic droit passe
par le même mécanisme `pressed()`/état continu que le reste.
*Pour :* un seul endroit, zéro changement en aval, tactile intact.
*Contre :* `Input.js` grossit.

**B — Module `MouseInput.js` séparé** écrivant dans le même vecteur.
*Écartée :* deux fichiers qui se partagent le même état = risque de désynchro
pour un gain faible vu la taille.

**C — Mode exclusif souris OU clavier** selon le dernier périphérique.
*Écartée :* plus complexe et va contre l'« hybride » voulu.

**Retenue : A**, confirmée par JF (maquettes validées).

## Le comment, tel que décidé

### Fusion des entrées (priorité)
Chaque frame, `Input.update(dt, shipScreen)` calcule un vecteur `(vx, vy)` :
1. **Tactile (stick)** quand il est actif → inchangé, code actuel conservé.
2. **Souris active** (clic gauche maintenu, `pointerType === 'mouse'`) →
   vecteur vaisseau(écran)→curseur, normalisé, dosé par la distance : zone
   morte `PC.zoneMorteSouris` près du vaisseau (immobile), pleine puissance
   au-delà de `PC.rayonSouris`. Point d'insertion : après le bloc
   stick/rémanence (`Input.js:166-197`), avant la lecture clavier.
3. **Clavier** → vecteur des touches × **rampe de dosage** (voir plus bas).
   Écrase la souris quand une touche directionnelle est tenue (précédent
   existant : le clavier écrase déjà le stick, `Input.js:204-210`). On
   n'additionne jamais deux directions.
Comme le clavier a priorité, pas besoin d'horodatage : souris en couche 2,
clavier en couche 3 qui écrase. La souris et le clavier posent `_reste = 0`
(pas de rémanence du stick après un clic/appui relâché).

### Dosage clavier
Une valeur `ramp` 0→1 : monte à `1/PC.monteeClavier` par seconde tant qu'une
direction est tenue (~0,35 s pour atteindre 1), descend à `1/PC.descenteClavier`
par seconde sinon (~0,22 s). Le vecteur clavier, **déjà normalisé à 1**
(`Input.js:204-208`), est **multiplié par `ramp`**. Changer de direction sans
tout relâcher garde `ramp` (voulu). Valeurs dans un bloc `PC` de `balance.js`,
à côté de `STICK` (`balance.js:1098`). Ne pas réutiliser la `DEADZONE = 0.14`
tactile locale.

### Souris : avancer
- `pointermove` (souris) met à jour `mouseX/mouseY` (pixels écran).
- `pointerdown` bouton 0 → `mouseHeld = true` ; `pointerup` bouton 0 →
  `mouseHeld = false`. Suivre `e.buttons` (masque) et non `pointerId` : un
  seul `pointerId` couvre les deux boutons, donc relâcher le bouton 2 ne doit
  pas couper le bouton 0 et inversement.
- **Capture hors canvas** : écouter `pointerup` sur `window` (ou
  `setPointerCapture`) pour qu'un relâché hors du canvas remette `mouseHeld`
  à false — sinon le vaisseau reste bloqué « plein gaz ».
- Pousse seulement si `mouseHeld` **et** distance > zone morte.

### Souris : orientation (toujours)
- Dès que la souris est la source active (survol du canvas), le jeu force le
  cap du vaisseau vers le curseur via `aimOverride` (cf. Contraintes), sauf
  pendant la vrille d'ouverture. C'est la **décision JF** « toujours vers le
  curseur ».

### Souris : tir (clic droit)
- `pointerdown` bouton 2 → `fireMouse = true` ; relâché → `fireMouse = false`
  (via le masque `e.buttons`). `contextmenu` déjà `preventDefault`
  (`Input.js:35`).
- Le tir n'est **pas** posé directement sur `canonDemande` : la boucle lit
  `fireMouse` et l'inclut dans le OU recalculé chaque frame (cf. Contraintes),
  puis appelle `setFiring(...)`. **Patrouille uniquement** ; hors patrouille
  le clic droit ne fait rien (on ne change pas les règles du jeu).

### Cycle de vie (souris + rampe)
- `stop()` et `blur` remettent à zéro `mouseHeld`, `fireMouse` et la rampe
  clavier (`ramp = 0`), comme ils vident déjà `keys`/`_consumed`. `pause()`
  appelle `input.stop()` : un bouton resté enfoncé ne relance pas le vaisseau
  au retour.

### Touches d'action (inchangées)
Espace/J = souffle · K = coupe-rayon · Échap/P = pause. Déjà câblées via
`lireActionsClavier()` et `pressed()`.

### Récapitulatif joueur
```
SOURIS   bouge        → oriente le vaisseau vers le curseur
         clic gauche  → avance (maintenir ; distance = puissance)
         clic droit   → tir du canon (patrouille)
CLAVIER  flèches/WASD/ZQSD → piloter (poussée progressive)
         Espace / J   → souffle de coque
         K            → coupe-rayon
         Échap / P    → pause
```

## Calls déjà tranchés (mes décisions, suite à la vérif constructeur)

- **Position écran du vaisseau** : passée en argument à `Input.update(dt,
  shipScreen)` depuis `GameManager` (`cam.toScreen`). Pas de calcul caméra
  dans `Input`.
- **Départage clavier/souris** : couches (tactile < souris < clavier), le
  clavier écrase, pas d'horodatage. Précédent : `Input.js:204-210`.
- **Clic droit hors patrouille** : ne fait rien.
- **Orientation souris** : toujours vers le curseur (décision JF).
- **Tir** : OU recalculé chaque frame dans la boucle, posé par `setFiring`.

## Ce qui reste au constructeur

- Valeurs précises du bloc `PC` dans `balance.js` : `monteeClavier`,
  `descenteClavier`, `zoneMorteSouris` (px), `rayonSouris` (px, ~`STICK.rayon`
  = 83 px comme point de départ) — calées à la sensation des maquettes.
- Forme exacte de `aimOverride` côté `Player`/`GameManager` (paramètre
  d'`update` vs propriété posée avant l'appel) : choisir le plus testable.
- Libellés d'aide : `intro.loop.b` et `tut.move` (FR+EN, `i18n.js`) mentionnent
  déjà « flèches ou WASD » ; ajouter une mention souris si ça tient en une
  ligne (cosmétique, non bloquant).
- Tests : rampe de dosage (montée ~0,35 s / descente), vecteur souris (zone
  morte = immobile, dosage par distance, relâché = plus de poussée), clic
  droit qui entre dans le OU de tir en patrouille et rien ailleurs,
  orientation forcée vers le curseur, et **non-régression du tactile** (un
  événement `pointerType:'touch'` suit toujours le chemin stick).
