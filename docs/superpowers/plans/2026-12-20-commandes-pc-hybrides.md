# Commandes PC hybrides (clavier + souris) — Plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ajouter le pilotage souris (orientation vers le curseur, clic gauche = avancer, clic droit = tir) et le dosage progressif de la poussée clavier, sans toucher la physique ni casser le tactile.

**Architecture :** Toute l'entrée passe déjà par un vecteur `(x,y)` unique posé par `Input.update()` et lu par `Player.update()`. On ajoute souris + rampe clavier dans `Input`, et le câblage (position écran du vaisseau, tir clic droit, orientation forcée) dans `GameManager`/`main.js`. La souris contourne entièrement le chemin stick tactile.

**Tech Stack :** JS vanilla, modules ES, Canvas 2D. Tests Node à DOM factice + un test e2e Chrome/CDP.

**Spec :** [docs/superpowers/specs/2026-12-20-commandes-pc-hybrides-design.md](../specs/2026-12-20-commandes-pc-hybrides-design.md)

## Global Constraints

- JS vanilla, modules ES, Canvas 2D, zéro dépendance ajoutée.
- Éditer les sources accentués avec Edit/Write, jamais via PowerShell (corrompt l'UTF-8).
- Ne jamais additionner deux directions : priorité par couches (tactile < souris < clavier), le clavier écrase.
- La branche touch/pen de `Input._down/_move/_up` garde EXACTEMENT le code actuel (non-régression tactile).
- Nouvelles constantes dans un bloc `PC` de `src/config/balance.js`, à côté de `STICK` (ligne 1098).
- Nouveaux tests ajoutés aux scripts npm : logiques dans `test`, e2e dans `test:ui`.

## Review Focus

- **Relâché souris hors canvas** : un `pointerup` hors du canvas doit remettre `mouseHeld=false`, sinon le vaisseau reste plein gaz → test dans Task 2 (pointerup sur window).
- **Deux boutons souris, un seul pointerId** : relâcher le clic droit ne doit pas couper le clic gauche et inversement (suivre `e.buttons`, pas `pointerId`) → test dans Task 2.
- **blur/stop avec bouton tenu** : alt-tab ou pause en tenant un bouton ne doit pas relancer le vaisseau au retour (mouseHeld, fireMouse, ramp remis à 0) → test dans Task 1 (ramp) et Task 2 (souris).
- **Clic droit hors patrouille** : ne doit RIEN faire (pas de souffle, pas de tir) → test dans Task 3.
- **Événement tactile après l'ajout souris** : un `pointerdown` `pointerType:'touch'` suit toujours le chemin stick (active, pointerId) → test de non-régression dans Task 2.

---

### Task 1 : Dosage progressif de la poussée clavier

**Files:**
- Modify: `src/config/balance.js` (ajouter le bloc `PC`)
- Modify: `src/core/Input.js` (rampe dans `update()`, reset dans `stop()`/`blur`)
- Test: `tools/clavier-dosage-test.mjs` (créer)

**Interfaces:**
- Consumes: rien.
- Produces: `PC` exporté depuis `balance.js` avec au moins `monteeClavier` (s), `descenteClavier` (s), `zoneMorteSouris` (px), `rayonSouris` (px). `Input` gagne une propriété `_ramp` (0..1). Le vecteur clavier dans `Input.update()` est désormais multiplié par `_ramp`.

- [ ] **Step 1 : Écrire le test qui échoue**

Dans `tools/clavier-dosage-test.mjs`, reprendre le DOM factice de `tools/clavier-action-test.mjs` (winHandlers, el, helpers keydown/keyup/blur). `update()` prend `dt` ; appeler `input.update(0.016)` en boucle pour simuler des frames. Asserts :

```
// Au 1er appui, la puissance n'est PAS déjà à 1 (montée progressive).
keydown('arrowup'); input.update(0.016);
check('appui unique : puissance < 1', input.power > 0 && input.power < 1);

// Après ~0.4 s de frames, la puissance atteint ~1.
for (let i=0;i<30;i++) input.update(0.016);
check('tenue ~0.4 s : pleine puissance', input.power > 0.98);

// Direction maintenue : le vecteur reste normalisé × ramp (ici ramp≈1).
check('direction correcte vers le haut', input.y < -0.9 && Math.abs(input.x) < 0.05);

// Relâché : la puissance redescend (pas d'arrêt net ni de résidu permanent).
keyup('arrowup');
input.update(0.016);
const p1 = input.power; input.update(0.016);
check('relâché : la puissance décroît', input.power < p1);

// blur remet la rampe à zéro (alt-tab touche tenue).
keydown('arrowup'); for (let i=0;i<30;i++) input.update(0.016);
blur();
check('blur : rampe et vecteur à zéro', input.power === 0);
```

- [ ] **Step 2 : Lancer le test, vérifier qu'il échoue**

Run: `node tools/clavier-dosage-test.mjs`
Expected: ÉCHEC (la puissance vaut 1 dès le premier appui, pas de montée).

- [ ] **Step 3 : Ajouter le bloc `PC` dans `balance.js`**

`export const PC = { monteeClavier: 0.35, descenteClavier: 0.22, zoneMorteSouris: 24, rayonSouris: 83 };` avec un commentaire court (valeurs calées aux maquettes, ajustables).

- [ ] **Step 4 : Implémenter la rampe dans `Input.update()`**

Importer `PC`. Ajouter `this._ramp = 0` au constructeur. Dans `update()`, après avoir calculé le vecteur clavier normalisé `(kx,ky)` (`Input.js:204-208`) : faire monter `_ramp` de `dt/PC.monteeClavier` si une direction est tenue, sinon descendre de `dt/PC.descenteClavier`, clampé 0..1 ; multiplier le vecteur clavier par `_ramp`. Remettre `_ramp = 0` dans `stop()` (`Input.js:157-162`). Le `blur` appelle déjà `stop()`, donc couvert ; sinon l'ajouter au handler blur.

- [ ] **Step 5 : Lancer le test, vérifier qu'il passe**

Run: `node tools/clavier-dosage-test.mjs`
Expected: `DOSAGE CLAVIER CORRECT`, exit 0.

- [ ] **Step 6 : Brancher le test dans npm `test` et commiter**

Ajouter `&& node tools/clavier-dosage-test.mjs` à `scripts.test` dans `package.json`.
```bash
git add src/config/balance.js src/core/Input.js tools/clavier-dosage-test.mjs package.json
git commit -m "feat(input): dosage progressif de la poussée clavier"
```

---

### Task 2 : Entrée souris dans `Input` (orientation, avancer, tir)

**Files:**
- Modify: `src/core/Input.js` (état souris, filtrage pointerType, vecteur souris dans `update`)
- Test: `tools/souris-input-test.mjs` (créer)

**Interfaces:**
- Consumes: `PC` de Task 1 (`zoneMorteSouris`, `rayonSouris`).
- Produces: `Input` gagne :
  - `update(dt, shipScreen)` où `shipScreen = {x,y}` (pixels écran) ou `null`.
  - propriétés publiques `mouseAimX/mouseAimY` (dernière position curseur, px écran), `fireMouse` (bool, clic droit tenu), `mouseActive` (bool, souris est la source de pilotage cette frame).
  - La souris pousse vers le curseur quand `mouseHeld` (clic gauche) et distance > `PC.zoneMorteSouris`, dosée jusqu'à `PC.rayonSouris`. Priorité : écrite AVANT le clavier (le clavier écrase).

- [ ] **Step 1 : Écrire le test qui échoue**

Dans `tools/souris-input-test.mjs`, DOM factice où `el.addEventListener` capture les écouteurs pointer (comme winHandlers mais sur `el`). `el.getBoundingClientRect` renvoie `{left:0,top:0,width:1280,height:720}`. Helpers : `pointerdown({button, pointerType:'mouse', clientX, clientY, buttons})`, `pointermove(...)`, `pointerup({button, buttons, pointerType})`, et un `pointerup` sur `window`. Vaisseau à l'écran `ship={x:640,y:360}`.

```
// Clic gauche maintenu + curseur loin à droite → pousse vers +x.
pointerdown({button:0, pointerType:'mouse', clientX:900, clientY:360, buttons:1});
input.update(0.016, ship);
check('clic gauche : pousse vers le curseur (droite)', input.x > 0.5 && Math.abs(input.y) < 0.2);

// Curseur dans la zone morte (près du vaisseau) → pas de poussée.
pointermove({pointerType:'mouse', clientX:650, clientY:360, buttons:1});
input.update(0.016, ship);
check('zone morte : pas de poussée', input.power < 0.05);

// Relâché clic gauche → plus de poussée.
pointerup({button:0, pointerType:'mouse', buttons:0});
input.update(0.016, ship);
check('relâché : plus de poussée souris', input.power < 0.05);

// Relâché HORS canvas (pointerup sur window) coupe aussi.
pointerdown({button:0, pointerType:'mouse', clientX:900, clientY:360, buttons:1});
input.update(0.016, ship);
windowPointerup({button:0, buttons:0});
input.update(0.016, ship);
check('pointerup hors canvas : coupe la poussée', input.power < 0.05);

// Clic droit = fireMouse, sans couper le clic gauche (deux boutons, un pointerId).
pointerdown({button:0, pointerType:'mouse', clientX:900, clientY:360, buttons:1});
pointerdown({button:2, pointerType:'mouse', clientX:900, clientY:360, buttons:3});
check('clic droit : fireMouse vrai', input.fireMouse === true);
input.update(0.016, ship);
check('clic droit n\'a pas coupé l\'avance', input.power > 0.3);
pointerup({button:2, pointerType:'mouse', buttons:1}); // relâche droit, garde gauche
check('relâché droit : fireMouse faux', input.fireMouse === false);
input.update(0.016, ship);
check('avance toujours active', input.power > 0.3);

// mouseAim suit le curseur.
pointermove({pointerType:'mouse', clientX:300, clientY:100, buttons:1});
check('mouseAim suit le curseur', input.mouseAimX === 300 && input.mouseAimY === 100);

// NON-RÉGRESSION TACTILE : un pointerdown touch suit le chemin stick.
pointerdown({button:0, pointerType:'touch', pointerId:7, clientX:200, clientY:200});
check('tactile : stick actif', input.active === true && input.pointerId === 7);
```

- [ ] **Step 2 : Lancer le test, vérifier qu'il échoue**

Run: `node tools/souris-input-test.mjs`
Expected: ÉCHEC (ni `fireMouse`, ni poussée souris n'existent).

- [ ] **Step 3 : Implémenter l'état et les écouteurs souris**

Dans `Input` : ajouter `mouseAimX/Y`, `mouseHeld`, `fireMouse`, `mouseActive`, `_shipScreen`. Au début de `_down/_move/_up`, si `e.pointerType === 'mouse'` : router vers des handlers souris et **retourner** (ne pas toucher le stick). La branche non-souris garde le code actuel tel quel. Handlers souris : `_down` → sur `button 0` `mouseHeld=true`, sur `button 2` `fireMouse=true`, mémoriser `mouseAimX/Y` depuis `clientX/Y - rect` ; `_move` → maj `mouseAimX/Y` ; gérer le relâché via `e.buttons` (bit 0 = gauche, bit 1 = droit) pour poser `mouseHeld`/`fireMouse`. Ajouter un écouteur `pointerup` sur `window` qui relit `e.buttons` et coupe `mouseHeld`/`fireMouse` si leur bit est tombé. `stop()` et `blur` remettent `mouseHeld=false`, `fireMouse=false`.

- [ ] **Step 4 : Implémenter le vecteur souris dans `update(dt, shipScreen)`**

Mémoriser `shipScreen`. Après le bloc stick/rémanence et AVANT le clavier (`Input.js:198`) : si `mouseHeld` et `shipScreen` connu, calculer `dx=mouseAimX-shipScreen.x`, `dy=mouseAimY-shipScreen.y`, `d=hypot`. Si `d > PC.zoneMorteSouris`, `power = clamp((d-zoneMorte)/(rayonSouris-zoneMorte),0,1)` et `vx=dx/d*power, vy=dy/d*power`, poser `_reste=0`, `mouseActive=true`. Sinon `mouseActive=false`. Le clavier qui suit écrase si une touche est tenue.

- [ ] **Step 5 : Lancer le test, vérifier qu'il passe**

Run: `node tools/souris-input-test.mjs`
Expected: `SOURIS OK`, exit 0.

- [ ] **Step 6 : Vérifier la non-régression des tests d'entrée existants et commiter**

Run: `node tools/stick-test.mjs && node tools/clavier-action-test.mjs && node tools/clavier-dosage-test.mjs`
Expected: tous exit 0 (le tactile et les edges clavier inchangés).
Ajouter `&& node tools/souris-input-test.mjs` à `scripts.test`.
```bash
git add src/core/Input.js tools/souris-input-test.mjs package.json
git commit -m "feat(input): pilotage et tir à la souris (chemin séparé du tactile)"
```

---

### Task 3 : Câblage jeu — position écran, orientation vers le curseur, tir clic droit

**Files:**
- Modify: `src/core/GameManager.js` (passer `shipScreen` à `input.update`, poser l'orientation de visée)
- Modify: `src/entities/Player.js` (accepter un cap de visée `aim`)
- Modify: `src/main.js` (inclure `input.fireMouse` dans le OU de tir, patrouille seulement)
- Test: `tools/souris-jeu-test.mjs` (créer, test e2e Chrome/CDP sur le patron de `tools/clavier-jeu-test.mjs`)

**Interfaces:**
- Consumes: `input.mouseActive`, `input.mouseAimX/Y`, `input.fireMouse` (Task 2) ; `Camera.toScreen(wx,wy,view)` (`Camera.js:33`).
- Produces: `Player.update(dt, ix, iy, cargo, particles, aim)` où `aim` est un angle en radians ou `null` ; appliqué au `heading` quand fourni et qu'on n'avance pas assez pour que la poussée l'oriente (ou toujours, au choix de l'implémenteur, du moment que la vrille d'ouverture n'est pas affectée).

- [ ] **Step 1 : Écrire le test e2e qui échoue**

Dans `tools/souris-jeu-test.mjs`, sur le patron CDP de `tools/clavier-jeu-test.mjs` (lancer le serveur de dev, ouvrir Chrome headless, aller en jeu). Scénario : injecter des événements souris sur le canvas (via `Input.dispatchEvent` ou `document.elementFromPoint`), vérifier par `window.VH` / l'état du jeu que : (a) clic gauche loin du vaisseau le met en mouvement (`player.speed` augmente) ; (b) en patrouille, clic droit déclenche le canon (`canonDemande`/compteur de balles augmente) ; (c) hors patrouille, clic droit ne déclenche rien. Asserts via le check()/exitCode du patron existant.

- [ ] **Step 2 : Lancer le test, vérifier qu'il échoue**

Run: `node tools/souris-jeu-test.mjs`
Expected: ÉCHEC (souris pas câblée au jeu).

- [ ] **Step 3 : Passer `shipScreen` à `input.update` dans `GameManager`**

Là où `GameManager` appelle `this.input.update(dt)` (`GameManager.js:805`), calculer `const shipScreen = this.cam.toScreen(this.player.x, this.player.y, this.view);` et le passer : `this.input.update(dt, shipScreen)`. Vérifier que `this.cam` et `this.view` sont bien des champs de `GameManager` (sinon les passer à la construction).

- [ ] **Step 4 : Orientation vers le curseur dans `Player.update`**

Ajouter le paramètre `aim` à `Player.update`. Quand `aim != null` et qu'on n'est pas dans la branche poussée qui oriente déjà (`power <= 0.01`), faire `this.heading = angleLerp(this.heading, aim, 1 - Math.exp(-effTurn * dt))`. Dans `GameManager`, avant `p.update`, calculer `aim`: si `input.mouseActive` est faux mais la souris a une position (`input.mouseAimX` défini), `aim = atan2(mouseAimY - shipScreen.y, mouseAimX - shipScreen.x)` ; sinon `aim = null`. Ne PAS fournir `aim` pendant la vrille d'ouverture (`GameManager.js:812-813`, la branche `p.update(dt,0,0,...)`).

- [ ] **Step 5 : Tir au clic droit, recalculé chaque frame (`main.js`)**

Point de vigilance : le bouton HUD pose le tir par **callback événementiel**
(`main.js:160-163`, `fire: (on) => { if (gardian.actif) setFiring(on) }`),
pas par lecture chaque frame. Le clic droit souris, lui, est un **état tenu**
(`input.fireMouse`) qu'il faut pousser vers `setFiring` **à chaque frame**,
sinon rien ne le relaie. Dans `lireActionsClavier()` (`main.js:797`) ou juste
à côté dans la boucle `frame()` (`main.js:886`, déjà appelée en PLAYING),
ajouter : en patrouille (`game.gardian?.actif`), `if (input.fireMouse)
game.setFiring(true);`. Ne PAS appeler `setFiring(false)` inconditionnellement
ici (cela écraserait le bouton HUD et le tir tactile) — ne relayer que l'état
`true` du clic droit, et laisser `fireMouse` retomber couper le tir via un
`setFiring(input.fireMouse)` uniquement si la souris est la dernière source.
Décision laissée à l'implémenteur, contrainte : le clic droit arme ET désarme
le canon sans casser le bouton HUD existant, **en patrouille uniquement**.
Vérifier le comportement par le test e2e (Step 1 : (b) arme, (c) rien hors
patrouille).

- [ ] **Step 6 : Lancer le test e2e, vérifier qu'il passe**

Run: `node tools/souris-jeu-test.mjs`
Expected: exit 0.

- [ ] **Step 7 : Non-régression (canon, tactile, dosage) et commit**

Run: `node tools/clavier-jeu-test.mjs && node tools/canon-test.mjs && node tools/freinage-test.mjs`
Expected: exit 0 (le câblage n'a pas cassé le canon ni le freinage).
Ajouter `&& node tools/souris-jeu-test.mjs` à `scripts.test:ui`.
```bash
git add src/core/GameManager.js src/entities/Player.js src/main.js tools/souris-jeu-test.mjs package.json
git commit -m "feat(input): câblage souris au jeu (orientation curseur, tir clic droit)"
```

---

### Task 4 : Aide en jeu — mention de la souris

**Files:**
- Modify: `src/config/i18n.js` (`intro.loop.b` et `tut.move`, FR + EN)

**Interfaces:**
- Consumes: rien. Cosmétique.
- Produces: rien de consommé en aval.

- [ ] **Step 1 : Mettre à jour les libellés**

Dans `intro.loop.b` (FR `i18n.js:499`, EN `:1063`), ajouter une mention souris concise si elle tient : ex. FR « Pilote aux flèches, WASD ou à la souris. » / EN « Steer with the arrow keys, WASD or the mouse. ». `tut.move` (FR `:503`, EN `:1066`) peut rester ou gagner « OU SOURIS ». Garder court (ces textes s'affichent dans un espace contraint — voir le chantier paysage précédent).

- [ ] **Step 2 : Vérifier que l'intro s'affiche toujours et commit**

Run: `node tools/intro-test.mjs`
Expected: exit 0 (le texte tient et s'affiche).
```bash
git add src/config/i18n.js
git commit -m "docs(i18n): l'aide mentionne le pilotage souris"
```
