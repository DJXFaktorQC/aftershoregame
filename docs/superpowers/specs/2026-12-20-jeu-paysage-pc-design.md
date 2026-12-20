# AFTERSHORE — Passage au jeu web paysage (PC)

*Document de conception — 2026-12-20*

## Intention et pourquoi

Le jeu a des joueurs réels sur le web, mais il s'affiche en **9:16 (portrait,
format téléphone)** : une bande verticale au centre d'un écran PC, avec du noir
sur les côtés. Il a été conçu mobile d'abord (joystick tactile, HUD pour le
pouce) et n'est pas adapté au PC.

Décision de JF : le mobile n'est plus une cible (pas de sortie Play Store, c'est
un jeu web gratuit et accessible). On fait **un seul jeu, paysage 16:9, pensé
PC**, jouable au clavier/souris, qui remplit l'écran.

En prime : un nouveau joueur vu en live **ne comprenait pas l'intro de
lancement**. On la clarifie dans la foulée.

## Objectifs

- Le **gameplay remplit l'écran en paysage 16:9**, au lieu d'une bande verticale.
- Le jeu est **confortable au clavier/souris** : toutes les actions ont une
  touche (le pilotage clavier existe déjà), plus de boutons pensés pour le pouce
  qu'on doit aller cliquer en lâchant le clavier.
- L'**intro de lancement** est plus claire pour un nouveau venu.
- Les écrans restent **cohérents et lisibles** sur grand écran paysage.

## Non-objectifs (cette passe)

- **Pas** de suppression du code mobile/Android (Capacitor, AdMob, scripts APK).
  Il dort sans gêner le web ; l'arracher est un chantier risqué à part, à faire
  plus tard une fois le jeu PC validé.
- **Pas** de refonte esthétique complète de tous les écrans de menu (garage,
  racing, convoi…). Ils restent en carte centrée propre.
- **Pas** de nouveau contenu de jeu (modes, vaisseaux, missions).

## Anti-objectifs (ce qui serait un échec même si « ça marche »)

- Un gameplay dont la difficulté change parce que la vue a changé (astéroïdes
  qui arrivent plus/moins vite, moins de temps de réaction en course).
- Des menus illisibles ou étirés bizarrement sur très grand écran.
- Casser le build web existant (`npm run deploy`) ou les tests.

## Contraintes

- Le zoom caméra se calcule sur la **hauteur** de monde visible
  (`VIEW.targetWorldHeight = 820`), pas la largeur. **En paysage, on voit donc
  plus large automatiquement, sans toucher à la vitesse verticale du jeu** —
  c'est ce qui rend le passage sûr côté gameplay. On ne change PAS cette valeur.
- Le format portrait est forcé par `#frame { max-width: min(100vw, calc(100vh *
  0.52)) }` dans `styles.css:44`. C'est le verrou principal.
- Le pilotage clavier existe déjà dans `Input.js` (WASD/ZQSD/flèches). Il manque
  les **touches d'action** (souffle, coupe-rayon, tir, pause) et éventuellement
  la souris.
- Rester sur Canvas 2D + JS vanilla, modules ES. Pas de nouvelle dépendance.
- Les tests `npm test` et `npm run test:ui` doivent continuer de passer (ou être
  mis à jour sciemment).

## Approches envisagées

**1. Incrémentale** — débrider le cadre, replacer le HUD, câbler le clavier ;
menus laissés centrés. Rapide, sûr, mais menus un peu sobres.

**2. Refonte paysage complète** — redessiner tous les écrans (menu, garage,
intro, HUD cockpit) pour le paysage. Spectaculaire mais gros chantier, touche
presque toute l'UI, risque élevé.

**3. Hybride (RETENUE)** — le **gameplay** en vrai plein écran paysage (là où ça
compte), les **menus** en carte centrée propre posée sur le décor animé, plus
clavier/souris. Donne l'essentiel (le jeu remplit l'écran) avec un risque
maîtrisé. Si les menus paraissent trop sobres ensuite, on pourra viser la 2 en
sachant quoi améliorer.

**Choix de JF : approche 3**, périmètre « viser PC sans grand ménage du code
mobile ».

## Ce qui est décidé

- **Cadre** : retirer le bridage portrait de `#frame`. Le canvas occupe tout
  l'écran (100vw × 100vh). (Choix implémenteur : on garde `#frame` comme
  conteneur plein écran plutôt que de le supprimer, pour limiter l'impact.)
- **Caméra** : `targetWorldHeight`/`raceWorldHeight` **inchangés** — c'est la
  garantie que le gameplay ne change pas. On vérifie juste que le plancher de
  zoom (`minZoom`) ne coupe pas trop sur écran très large (ajustement possible,
  tracé comme décision implémenteur si nécessaire).
- **HUD / boutons** : repositionner pause, souffle/tir, coupe-rayon,
  consommables pour un écran paysage (coins/côtés) au lieu du bas-centre pour le
  pouce. Le stick tactile reste fonctionnel (on ne le casse pas) mais n'est plus
  le mode principal supposé.
- **Clavier** : ajouter des touches pour TOUTES les actions in-game (souffle/tir,
  coupe-rayon, pause/échap). Pilotage clavier déjà présent.
- **Souris** : décision implémenteur selon ce qui sert le jeu (ex. clic pour
  l'action, ou viser) — à trancher pendant le plan, sans sur-ingénierie.
- **Menus** : restent en carte centrée (`.stack`), vérifiés lisibles en paysage ;
  pas de refonte, juste les corrections d'affichage nécessaires.
- **Intro de lancement** : clarifiée. La forme exacte (texte, rythme, un vrai
  « À quoi tu joues / comment on joue » explicite) sera précisée au plan ; c'est
  le point « un nouveau ne comprenait pas ».

## Laissé à l'implémenteur (à préciser dans le plan)

- Disposition fine du HUD en paysage (quels boutons, quels coins).
- Le mapping clavier exact et l'éventuel usage souris.
- L'ajustement éventuel de `minZoom` pour les écrans ultra-larges.
- La nature précise de la clarification de l'intro.
- La stratégie de test (shots UI en paysage, mise à jour des tests existants).
