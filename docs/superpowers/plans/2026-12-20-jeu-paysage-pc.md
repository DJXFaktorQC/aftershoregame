# Jeu web paysage (PC) — Plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Faire qu'AFTERSHORE remplisse l'écran en paysage 16:9 et se joue confortablement au clavier, au lieu d'une bande portrait tactile.

**Architecture:** Débrider le cadre CSS portrait pour que le canvas occupe l'écran entier ; le zoom caméra se calcule déjà sur la hauteur de monde (`VIEW.targetWorldHeight`) donc le gameplay reste identique, on voit juste plus large. Replacer le HUD (pause, tir/souffle, coupe-rayon) pour un écran large, ajouter les touches clavier d'action manquantes, vérifier la lisibilité des menus en paysage, et clarifier l'intro de lancement.

**Tech Stack:** HTML + CSS + JavaScript vanilla (modules ES), Canvas 2D. Tests via Node + Chrome headless (CDP). Aucune nouvelle dépendance.

**Spec:** `docs/superpowers/specs/2026-12-20-jeu-paysage-pc-design.md`

## Global Constraints

- **Ne PAS modifier** `VIEW.targetWorldHeight` (820) ni `VIEW.raceWorldHeight` (1100) dans `src/config/balance.js` — c'est la garantie que le gameplay ne change pas.
- **Ne PAS supprimer** le code mobile/Android (Capacitor, AdMob, scripts APK) dans cette passe.
- Rester en JS vanilla + Canvas 2D, modules ES. Aucune nouvelle dépendance npm.
- Le pilotage clavier (WASD/ZQSD/flèches) existe déjà dans `src/core/Input.js:180-192` — ne pas le réécrire, seulement ajouter les touches d'ACTION.
- Le stick tactile doit rester fonctionnel (ne pas le casser), même s'il n'est plus le mode principal.
- `npm test` et `npm run test:ui` doivent passer à la fin (tests mis à jour sciemment si besoin).
- Serveur de dev : `npm run dev` sert sur `http://localhost:5173` (vérifier le port réel dans `tools/serve.cjs` avant d'écrire un shot).

## Review Focus

- **Écran ultra-large (ex. 21:9 ou 2560px)** : le canvas plein écran ne doit pas déformer ni couper le vaisseau ; `minZoom` peut avoir besoin d'un plancher. Couvert par Task 2 (shot paysage large).
- **Fenêtre redimensionnée en cours de partie** : `resize()` + `applyStickMode()` doivent replacer le HUD sans décalage. Couvert par Task 3.
- **Un seul écran portrait résiduel** (téléphone tenu droit sur le web) : le jeu ne doit pas casser, juste s'afficher en paysage dans un cadre portrait (letterboxing toléré). Couvert par Task 2.
- **Action clavier sans pilotage simultané** : appuyer sur la touche d'action pendant une manœuvre clavier ne doit pas annuler le déplacement. Couvert par Task 4.
- **Nouveau joueur sur l'intro** : la dernière case doit dire clairement QUOI faire (le but + la commande), pas seulement planter le décor. Couvert par Task 5.

---

### Task 1 : Débrider le cadre portrait (le canvas remplit l'écran)

**Files:**
- Modify: `styles.css:44` (règle `#frame`)

**Interfaces:**
- Produces: un `#frame` qui occupe 100vw × 100vh sans bridage de ratio. Les autres tâches supposent que `view.w > view.h` sur un écran paysage.

- [ ] **Step 1 : Retirer le bridage portrait**

Dans `styles.css`, règle `#frame` : supprimer la ligne `max-width: min(100vw, calc(100vh * 0.52));`. Le `#frame` garde `position: fixed; inset: 0; width: 100%; height: 100%`. Conserver `background`, `overflow`, et l'ombre `box-shadow` (décorative, sans effet sur le ratio).

- [ ] **Step 2 : Vérifier manuellement en paysage**

Lancer `npm run dev`, ouvrir `http://localhost:5173` dans une fenêtre large. Attendu : le canvas (étoiles + station) remplit toute la largeur, plus de bandes noires latérales.

- [ ] **Step 3 : Commit**

```bash
git add styles.css
git commit -m "feat(ui): le canvas remplit l'écran, fin du cadre portrait forcé"
```

---

### Task 2 : Shot de validation paysage (le jeu est large et sain)

**Files:**
- Create: `tools/paysage-shot.mjs`
- Modify: `package.json` (ajouter le shot à `test:ui`)

**Interfaces:**
- Consumes: `window.VH` (exposé dans `src/main.js:894`), avec `VH.view`, `VH.game`, `VH.canvas`.
- Produces: un test shot lançable qui échoue si le jeu ne se peint pas en paysage.

- [ ] **Step 1 : Écrire le shot qui échoue**

Copier la structure CDP de `tools/ouverture-shot.mjs` (spawn Chrome headless, WebSocket, `ev()`), mais avec `--window-size=1280,720`. Après chargement et passage de l'intro (`document.querySelector('[data-intro-skip]')?.click()`), mesurer :

```js
const vue = await ev(`(() => {
  const v = window.VH.view, c = window.VH.canvas;
  return { w: v.w, h: v.h, ratio: v.w / v.h, cw: c.width, ch: c.height };
})()`);
verifier('la vue est en paysage', vue.ratio > 1.4, `ratio ${vue.ratio.toFixed(2)} (> 1.4 attendu)`);
verifier('le canvas occupe la largeur', vue.cw >= 1200, `canvas ${vue.cw}px`);
verifier('aucune exception', erreurs.length === 0, erreurs[0] || 'console propre');
```

Écrire aussi une capture `tools/_paysage.png` pour l'œil.

- [ ] **Step 2 : Lancer le shot, vérifier l'état**

Avec `npm run dev` actif : `node tools/paysage-shot.mjs`. Avant Task 1, il échouait (ratio ~0.52). Après Task 1, il doit passer. Si `ratio` dépasse ~2.2 (ultra-large) et que le vaisseau paraît minuscule, noter pour Task 3 (ajustement `minZoom`).

- [ ] **Step 3 : Brancher dans `test:ui`**

Dans `package.json`, ajouter `&& node tools/paysage-shot.mjs` à la fin du script `test:ui`.

- [ ] **Step 4 : Commit**

```bash
git add tools/paysage-shot.mjs package.json
git commit -m "test(ui): shot de validation du rendu paysage 16:9"
```

---

### Task 3 : Replacer le HUD pour un écran large

**Files:**
- Modify: `styles.css` (section `/* in-game */` vers 840-920, et `.fire-btn`, `#beam-module`, `#btn-pause`, `#consumables`)

**Interfaces:**
- Consumes: le DOM in-game de `index.html:24-41` (`#game-controls`, `#btn-pause`, `#consumables`, `#btn-fire`, `#beam-module`).
- Produces: des boutons placés aux coins/côtés, visibles et cliquables en paysage, sans chevauchement.

- [ ] **Step 1 : Repositionner en CSS**

Dans `styles.css`, pour une disposition paysage : `#btn-pause` reste en haut à droite. `.fire-btn` et `#beam-module` : les ancrer en bas-droite (côté opposé au stick tactile qui, flottant/fixe, part à gauche), avec un `bottom`/`right` en pixels adaptés au large plutôt qu'aux ancres de pouce. Garder les `var(--sal/sar/sab)` (inoffensifs à 0 sur desktop). Ne PAS changer la logique JS de visibilité (`setFireVisible`, `setBeamVisible`).

But : aucun bouton ne chevauche un autre, et aucun ne masque le centre de l'action. Vérifier à l'œil que `.fire-btn` et `#beam-module` (qui partagent la zone) ne se recouvrent pas quand ils alternent.

- [ ] **Step 2 : Vérifier via un shot in-game paysage**

Étendre `tools/paysage-shot.mjs` (ou un bloc dédié) : lancer une expédition (`window.VH.play()`), forcer l'affichage du coupe-rayon, capturer, et vérifier qu'aucune exception n'est levée et que `#beam-module` n'a pas la classe `hidden` quand il doit être visible :

```js
const hud = await ev(`(() => {
  const b = document.getElementById('beam-module');
  const r = b.getBoundingClientRect();
  return { visible: !b.classList.contains('hidden'), x: r.x, y: r.y, w: r.width };
})()`);
verifier('le coupe-rayon est dans l\'écran', hud.x >= 0 && hud.x < window.innerWidth, `x ${hud.x}`);
```

- [ ] **Step 3 : Vérification manuelle**

`npm run dev`, lancer une expédition, redimensionner la fenêtre : les boutons restent en place et cliquables. Confirmer à l'œil.

- [ ] **Step 4 : Commit**

```bash
git add styles.css tools/paysage-shot.mjs
git commit -m "feat(ui): HUD in-game replacé pour l'écran paysage"
```

---

### Task 4 : Touches clavier pour toutes les actions in-game

**Files:**
- Modify: `src/core/Input.js` (ajouter des accesseurs d'action lus par la boucle)
- Modify: `src/main.js` (câbler les touches aux callbacks existants `souffleCoque`, `couperRayon`, `setFiring`, pause)

**Interfaces:**
- Consumes: `input.keys` (Set de touches, déjà maintenu dans `Input.js:33-38`), et les callbacks déjà définis dans `src/main.js` (`game.souffleCoque()`, `game.couperRayon()`, `game.setFiring(on)`, l'action `pause` du bloc `screens`).
- Produces: des « edges » de touche (pressé cette frame) pour déclencher une action une seule fois par appui, sans répétition.

- [ ] **Step 1 : Écrire le test d'edge clavier**

Dans un nouveau `tools/clavier-action-test.mjs` (test Node pur, pas de Chrome — importer `Input` avec un `el` factice comme le fait `tools/stick-test.mjs`). Vérifier qu'une touche d'action produit un edge UNE seule fois :

```js
// pseudo : simuler keydown 'j', puis deux frames
input.keys.add('j');
assert(input.pressed('j') === true);   // 1re lecture : edge
assert(input.pressed('j') === false);  // 2e lecture : plus d'edge tant que tenue
input.keys.delete('j'); input.keys.add('j');
assert(input.pressed('j') === true);   // re-pressé : edge de nouveau
```

S'inspirer de `tools/stick-test.mjs` pour le DOM factice (`el` avec `addEventListener` no-op, `getBoundingClientRect`).

- [ ] **Step 2 : Lancer, vérifier l'échec**

`node tools/clavier-action-test.mjs` → échoue (`input.pressed` n'existe pas).

- [ ] **Step 3 : Implémenter `pressed(key)` dans `Input.js`**

Ajouter `pressed(key: string): boolean` : vrai si `this.keys.has(key)` et que la touche n'était pas déjà « consommée » cette pression (mémoriser dans un Set `_consumed`, vidé sur `keyup`). Ne pas perturber `update()` ni le pilotage existant.

- [ ] **Step 4 : Lancer, vérifier le succès**

`node tools/clavier-action-test.mjs` → PASS.

- [ ] **Step 5 : Câbler les actions dans `main.js`**

Dans la boucle `frame()` de `src/main.js`, quand `game.state === STATE.PLAYING`, lire les edges et appeler les callbacks existants (réutiliser EXACTEMENT la logique des callbacks `fire`/`beamCut`/`pause` déjà passés à `screens`, pas de nouvelle règle de jeu) :
  - Action (souffle en vol / canon en patrouille) : touche `Espace` (` `) ou `j`.
  - Coupe-rayon : touche `k`.
  - Pause : `Escape` ou `p` → `game.pause(); screens.show('pause')`.

Les touches exactes sont un choix implémenteur ; les documenter en commentaire et dans l'intro (Task 5). Respecter la même garde que les callbacks (ex. le souffle ne part qu'avec `game.souffleReste > 0`, déjà géré en aval).

- [ ] **Step 6 : Vérifier à la main**

`npm run dev`, expédition : Espace déclenche le souffle, k coupe le rayon, Échap met en pause. Le déplacement clavier continue pendant l'action.

- [ ] **Step 7 : Commit**

```bash
git add src/core/Input.js src/main.js tools/clavier-action-test.mjs
git commit -m "feat(input): touches clavier pour souffle, coupe-rayon et pause"
```

---

### Task 5 : Clarifier l'intro de lancement

**Files:**
- Modify: `src/config/i18n.js` (textes des cases d'intro, clés `intro.*`)
- Possibly modify: `src/ui/introPanels.js` (si une case doit être ajoutée/retouchée)

**Interfaces:**
- Consumes: le système de cases de `src/ui/Intro.js` (clés `intro.<id>.a`, `.b`, `.brief`) et `PANELS` de `introPanels.js`.
- Produces: une intro dont la DERNIÈRE case (ou une case dédiée) énonce explicitement le but du jeu et la commande de base.

- [ ] **Step 1 : Lire l'intro actuelle**

Lire `src/ui/introPanels.js` et les clés `intro.*` dans `src/config/i18n.js` (FR et EN). Identifier ce qui manque pour un nouveau venu : le BUT (remorquer des débris, les ramener, gérer le carburant) et COMMENT (piloter au clavier/joystick, bouton d'action).

- [ ] **Step 2 : Réécrire les textes clés**

Dans `i18n.js`, ajuster/ajouter les clés pour que la dernière case dise, en FR et EN, en une phrase claire : ce qu'on fait (ramener de la ferraille à la station sans tomber en panne) et comment on bouge (flèches/WASD, Espace pour l'action). Garder le ton du jeu. NE PAS inventer de clé sans l'ajouter aux DEUX langues (un test i18n existe : `tools/i18n-test.mjs`).

- [ ] **Step 3 : Vérifier l'i18n**

Run: `node tools/i18n-test.mjs`
Expected: PASS (aucune clé manquante entre FR et EN).

- [ ] **Step 4 : Vérifier le rendu de l'intro en paysage**

Lancer `tools/intro-test.mjs` (référencé dans `test:ui`) ; si besoin, forcer une fenêtre paysage. Attendu : l'intro s'affiche, les cases défilent, pas d'exception. Capturer la dernière case à l'œil.

- [ ] **Step 5 : Commit**

```bash
git add src/config/i18n.js src/ui/introPanels.js
git commit -m "feat(intro): la dernière case énonce le but et les commandes"
```

---

### Task 6 : Vérifier les menus en paysage + passe finale

**Files:**
- Modify: `styles.css` (ajustements ponctuels `.stack` / `.screen` si un menu déborde en paysage)

**Interfaces:**
- Consumes: les écrans `.screen` / `.stack` de `index.html`.
- Produces: des menus centrés lisibles sur écran paysage, et la suite de tests au vert.

- [ ] **Step 1 : Inspecter chaque écran en paysage**

`npm run dev` en fenêtre large : parcourir menu, garage, racing, convoi, gardian, pause, résultat. Noter tout débordement ou texte coupé. La carte centrée `.stack` doit rester lisible (largeur max raisonnable, centrée verticalement).

- [ ] **Step 2 : Corriger seulement ce qui déborde**

Pour chaque problème réel, ajuster `.stack`/`.screen` en CSS (ex. `max-height` + `overflow:auto`, centrage vertical). Ne PAS refondre l'esthétique — corrections d'affichage uniquement.

- [ ] **Step 3 : Suite de tests complète**

Run: `npm test`
Expected: PASS (logique de jeu intacte — `targetWorldHeight` non modifié).

Run: `npm run test:ui`
Expected: PASS, shots paysage inclus. Mettre à jour tout test UI qui supposait le portrait, en le notant dans le message de commit.

- [ ] **Step 4 : Commit**

```bash
git add styles.css
git commit -m "fix(ui): menus lisibles en paysage, suite de tests au vert"
```

---

## Notes d'exécution

- Ordre : 1 → 2 → 3 → 4 → 5 → 6. Task 1 débloque tout le reste (sans elle, rien n'est en paysage).
- Après Task 1, si un shot UI existant (portrait) casse parce que la mise en page a changé, c'est attendu : le corriger vers le paysage fait partie de Task 6.
- Si `minZoom` doit être ajusté pour les écrans ultra-larges (Review Focus), le faire dans `src/config/balance.js` en touchant UNIQUEMENT `minZoom`, jamais `targetWorldHeight`, et le noter dans le commit de Task 3.
