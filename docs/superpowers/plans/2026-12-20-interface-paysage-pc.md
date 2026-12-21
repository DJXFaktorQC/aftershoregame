# Interface hors-jeu en paysage PC — Plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dé-brider l'interface HTML hors-jeu (menu + garage + écrans à liste et panneaux) pour qu'elle occupe la largeur en paysage PC, sans casser le jeu ni le tactile.

**Architecture:** Refonte **CSS d'abord** (approche A du design). Les écrans gardent leur HTML généré ; on remplace le bridage `max-width:380px` de `.stack` et l'étroitesse de `.scroll` par des grilles/flex ciblées **par écran** (jamais le sélecteur global). Une seule retouche JS dans `renderGarage()` : envelopper le fragment de chaque onglet dans un wrapper de classe (`g-dealer`…) et préserver la position de défilement X du ruban après re-render. Validation par un shot CDP paysage sur le patron existant.

**Tech Stack:** HTML/CSS/JS vanilla, Canvas 2D. Tests : harness CDP WebSocket headless Chrome (patron `tools/paysage-shot.mjs`), lancés par `npm run test:ui`. Serveur de dev `node tools/serve.cjs` (port 5173).

**Spec:** `docs/superpowers/specs/2026-12-20-interface-paysage-pc-design.md`

## Global Constraints

- **Ne jamais toucher le sélecteur `.stack` global** (`styles.css:210`, `max-width:380px`) : dé-brider écran par écran via `#screen-xxx ...`, sinon un panneau court devient une bande trop large et l'intro peut casser.
- **Ne pas déplacer la logique d'achat/sélection** : un clic sur une carte vaisseau doit continuer d'appeler `renderShipSheet(id)` + `show('sheet')` (`Screens.js:1019`). La vitrine n'ajoute aucun bouton.
- **Préserver les pièges du ruban** : `.ships` garde `padding-top:44px` et `.ship-card .pic` garde `margin-top:-46px` (nez débordant) ; `.ships` garde `touch-action: pan-x`.
- **Tactile** : `body` a `touch-action:none` (`styles.css:33`). Tout nouveau conteneur défilant déclare son `touch-action` (`pan-y` pour les listes verticales).
- **`.btn` est `width:100%; display:block`** (`styles.css:114`) : dans un panneau élargi non-grille, limiter la largeur des boutons ; en grille, chaque cellule les contient déjà.
- **Intro/récit NON concerné** : il utilise `.intro-*`, pas `.stack`/`.screen` bridés — ne pas y toucher.
- **Accentuation** : éditer les sources accentués avec Edit/Write (PowerShell corrompt l'UTF-8).
- **Pas de nouvelle dépendance.** Pas de changement de textes ni d'ordre des sections.

## Review Focus

- **Paysage peu haut (hauteur < 760px, ex. 1280×720)** : la grille du menu et la vitrine+ruban du garage ne doivent pas déborder verticalement (pas d'ascenseur caché, pas de contenu coupé). → couvert par Task 5 (shot à 1280×720 vérifiant `scrollHeight ≤ clientHeight + marge` sur menu et garage).
- **Garage après un achat** : `renderGarage()` refait tout le DOM et remet `scrollTop=0` ; la position X du ruban serait perdue, désorientant le joueur. → couvert par Task 2 (test : mémoriser puis restaurer `scrollLeft` du ruban après re-render).
- **Clic sur une carte du ruban** : doit toujours ouvrir la fiche plein écran, pas « sélectionner en place ». → couvert par Task 2 (test : le handler clic carte appelle toujours `renderShipSheet`/`show('sheet')`, inchangé).
- **Portrait coupé** : si la largeur de carte du ruban est fixée sans conserver `padding-top`/`margin-top`, le nez du vaisseau est rogné. → couvert par Task 3 (test visuel + assertion que `.ship-card .pic` dépasse le haut de la carte).
- **Très large écran (ex. 1920×1080)** : le bloc contenu ne doit pas s'étirer à l'infini ni rester une colonne étroite — largeur bornée mais généreuse. → couvert par Task 5 (shot additionnel 1600px vérifiant `0.4 ≤ largeurBloc/largeurÉcran ≤ 0.95`).

---

## File Structure

- `styles.css` — toutes les règles de disposition (menu grille, garage grid par onglet, dé-bridage des panneaux et listes). Fichier CSS unique du projet, on y ajoute des blocs ciblés.
- `src/ui/Screens.js` — `renderGarage()` : wrapper de classe par onglet + préservation du scroll X du ruban. Seule retouche JS.
- `tools/paysage-ui-test.mjs` — **nouveau** test CDP de validation paysage (menu + garage), sur le patron de `tools/paysage-shot.mjs`.
- `package.json` — ajouter le nouveau test à `test:ui`.

---

## Task 1 : Menu principal en grille paysage (CSS)

**Files:**
- Modify: `styles.css` (ajout d'un bloc `#screen-menu` ; ne pas toucher `.stack` global ligne 210)
- Test: `tools/paysage-ui-test.mjs` (créé ici, étendu en Task 5)

**Interfaces:**
- Consomme : la structure DOM du menu (`index.html:45-86`) — `#screen-menu > .stack` contient logo, `.subtitle`, `.tagline`, `#level-badge`, `.credits-line`, les 7 `.btn` de section (`#btn-camp`,`#btn-play`,`#btn-garage`,`#btn-gardian`,`#btn-racing`,`#btn-convoi`,`#btn-chasse`), `.row` (RECORDS/OPTIONS), `#panel-records`, `#panel-settings`, `.footnote`, `.studio`.
- Produit : le menu occupe la largeur en paysage ; rien pour les tâches suivantes.

**Mécanismes de test réels (vérifiés) :** `window.VH` expose `{ screens, play, ... }` (`main.js:941`). `window.VH.screens.renderGarage()` et `.show('garage')` existent. En DEV, des **crochets d'URL** ouvrent un écran : `?screen=garage` appelle `renderGarage()` + `show('garage')` (`main.js:982-984`), `?credits=5000` donne de quoi acheter. Le **menu** est l'écran par défaut au chargement une fois l'intro seedée (`introSeen:true`). Les tests s'appuient sur ces mécanismes réels, pas sur des méthodes supposées.

- [ ] **Step 1: Écrire le test qui échoue** — dans un nouveau `tools/paysage-ui-test.mjs` bâti sur le patron CDP de `tools/paysage-shot.mjs` (même spawn Chrome headless 1280×720, même boucle `/json/list`, même `ev()`, même seed localStorage avec `introSeen:true`). Le menu étant l'écran par défaut après l'intro seedée, mesurer directement `#screen-menu > .stack` :

```js
const m = await ev(`(() => {
  const st = document.querySelector('#screen-menu > .stack');
  const r = st.getBoundingClientRect();
  const cs = getComputedStyle(st);
  // Nombre de pistes = nombre de valeurs de longueur dans la track list.
  const cols = cs.gridTemplateColumns === 'none'
    ? 1 : cs.gridTemplateColumns.trim().split(/\\s+/).length;
  return { blocW: r.width, iw: window.innerWidth,
           grille: cs.display === 'grid', cols,
           deborde: st.scrollHeight > st.clientHeight + 2 };
})()`);
verifier('le menu exploite la largeur', m.blocW / m.iw > 0.6, `ratio ${(m.blocW/m.iw).toFixed(2)}`);
verifier('le menu est en grille multi-colonnes', m.grille && m.cols >= 2, `display ${m.grille}, ${m.cols} colonnes`);
verifier('le menu ne déborde pas en hauteur', !m.deborde, `scroll ${m.deborde}`);
```

- [ ] **Step 2: Lancer le test, vérifier l'échec** — Run: `node tools/paysage-ui-test.mjs` (serveur de dev lancé). Expected: ÉCHEC sur « exploite la largeur » et « grille multi-colonnes » (le `.stack` est bridé à 380px, une seule colonne).

- [ ] **Step 3: Implémenter le CSS du menu** dans `styles.css` : un bloc `#screen-menu > .stack` qui élargit (`max-width: min(92vw, 900px)`) et passe en `display:grid` (ex. `grid-template-columns: repeat(3, 1fr)`), avec `#btn-camp` et tous les éléments non-boutons (logo, `.subtitle`, `.tagline`, `#level-badge`, `.credits-line`, `.row`, `#panel-records`, `#panel-settings`, `.footnote`, `.studio`) en `grid-column: 1 / -1`. Les 6 autres `.btn` restent en cellules. Conserver le centrage du texte d'en-tête. Ne pas modifier `.stack` global.

- [ ] **Step 4: Lancer le test, vérifier le succès** — Run: `node tools/paysage-ui-test.mjs`. Expected: les trois `verifier` du menu passent.

- [ ] **Step 5: Commit**

```bash
git add styles.css tools/paysage-ui-test.mjs
git commit -m "feat(ui): menu principal en grille paysage"
```

---

## Task 2 : Wrapper d'onglet + préservation du scroll ruban (JS)

**Files:**
- Modify: `src/ui/Screens.js` — `renderGarage()` (`722-960`), autour de l'injection `this.el.garageBody.innerHTML = ...` (`956-959`).
- Test: `tools/paysage-ui-test.mjs` (section garage)

**Interfaces:**
- Consomme : `vues[this.garageTab]` (objet des fragments par onglet, `Screens.js:903-939`), `this.el.garageBody`, `this.garageTab`.
- Produit : `#garage-body` contient un unique wrapper `<div class="g-<tab>">…</div>` englobant le fragment de l'onglet (la Task 3 cible `#garage-body .g-dealer` etc.). Le ruban `.ships` conserve sa position X après un re-render.

- [ ] **Step 1: Écrire le test qui échoue** — dans `tools/paysage-ui-test.mjs`, section garage : ouvrir le garage via `ev("window.VH.screens.renderGarage(); window.VH.screens.show('garage')")` (le chemin réel, cf. crochet `?screen=garage`), puis :

```js
const g = await ev(`(() => {
  const body = document.getElementById('garage-body');
  const wrap = body.firstElementChild;
  return { classe: wrap ? wrap.className : null,
           aRuban: !!body.querySelector('.ships') };
})()`);
verifier('le corps du garage est enveloppé par onglet', /g-dealer/.test(g.classe || ''), `classe "${g.classe}"`);
// Scroll X préservé après re-render (simule un achat qui rappelle renderGarage).
const scroll = await ev(`(() => {
  const ships = document.querySelector('#garage-body .ships');
  ships.scrollLeft = 120;
  window.VH.screens.renderGarage();
  const after = document.querySelector('#garage-body .ships');
  return { avant: 120, apres: after ? after.scrollLeft : -1 };
})()`);
verifier('le ruban garde sa position après re-render', scroll.apres >= 100, `scrollLeft ${scroll.apres}`);
```

(`window.VH.screens.renderGarage()` est le chemin de re-render réel, déjà appelé par le crochet `?screen=garage` et par `_sheetClick`. Le test l'invoque directement pour simuler le re-render post-achat.)

- [ ] **Step 2: Lancer le test, vérifier l'échec** — Run: `node tools/paysage-ui-test.mjs`. Expected: ÉCHEC « enveloppé par onglet » (le fragment est injecté brut, `firstElementChild` est un `<div>` sans classe `g-*`) et « garde sa position » (`scrollTop=0` et DOM reconstruit remettent le ruban à 0).

- [ ] **Step 3: Implémenter** dans `renderGarage()` :
  - Envelopper : `this.el.garageBody.innerHTML = '<div class="g-' + this.garageTab + '">' + (vues[this.garageTab] || vues.dealer) + '</div>';`
  - Avant de réécrire `innerHTML`, lire `const sx = this.el.garageBody.querySelector('.ships')?.scrollLeft ?? 0;` ; après l'injection, restaurer `const nr = this.el.garageBody.querySelector('.ships'); if (nr) nr.scrollLeft = sx;`. Garder `scrollTop = 0` (défilement vertical du comptoir, voulu), ne restaurer que le X du ruban.

- [ ] **Step 4: Lancer le test, vérifier le succès** — Run: `node tools/paysage-ui-test.mjs`. Expected: les deux `verifier` du garage passent. Puis non-régression : `node tools/garage-shot.mjs` (le garage s'affiche toujours) Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/ui/Screens.js tools/paysage-ui-test.mjs
git commit -m "feat(garage): wrapper par onglet + scroll ruban préservé"
```

---

## Task 3 : Garage en vitrine + ruban/listes paysage (CSS)

**Files:**
- Modify: `styles.css` (ajout de blocs `#garage-body .g-dealer` etc. ; conserver `.ships`/`.ship-card` lignes 503-546)
- Test: `tools/paysage-ui-test.mjs` (section garage, assertions de mise en page)

**Interfaces:**
- Consomme : les wrappers `.g-dealer/.g-parts/.g-fuel/.g-workshop` (Task 2). Chaque onglet pose **deux `<div>` frères** dans son wrapper (vitrine/ruban + liste pour dealer/parts ; deux panneaux pour fuel/workshop), sauf `workshop` qui n'a qu'un `<div>` (`Screens.js:905-938`).
- Produit : disposition paysage du garage ; rien pour les tâches suivantes.

- [ ] **Step 1: Écrire le test qui échoue** — ajouter à la section garage de `tools/paysage-ui-test.mjs` :

```js
const lay = await ev(`(() => {
  const body = document.getElementById('garage-body');
  const r = body.getBoundingClientRect();
  const pic = body.querySelector('.ship-card .pic');
  const card = pic ? pic.closest('.ship-card') : null;
  const picR = pic && pic.getBoundingClientRect();
  const cardR = card && card.getBoundingClientRect();
  return { blocW: r.width, iw: window.innerWidth,
           deborde: body.scrollWidth > body.clientWidth + 2,
           nezDepasse: picR && cardR ? picR.top < cardR.top : false };
})()`);
verifier('le garage exploite la largeur', lay.blocW / lay.iw > 0.6, `ratio ${(lay.blocW/lay.iw).toFixed(2)}`);
verifier('le garage ne déborde pas en largeur', !lay.deborde, `scrollW>clientW: ${lay.deborde}`);
verifier('le nez du vaisseau déborde toujours de sa carte', lay.nezDepasse, `pic.top<card.top: ${lay.nezDepasse}`);
```

- [ ] **Step 2: Lancer le test, vérifier l'échec** — Run: `node tools/paysage-ui-test.mjs`. Expected: ÉCHEC « exploite la largeur » (le `#garage-body` reste étroit faute de règle paysage). Les deux autres peuvent déjà passer (ruban existant) ; c'est la largeur qui manque.

- [ ] **Step 3: Implémenter le CSS du garage** dans `styles.css` :
  - `#garage-body` : élargir le conteneur en paysage (ne plus être une colonne étroite ; `display` adapté). `touch-action: pan-y` sur le corps vertical si nécessaire.
  - `#garage-body .g-dealer`, `#garage-body .g-parts` : grille 2 colonnes (vitrine/ruban à gauche, fiche/liste à droite) ou vitrine en pleine largeur au-dessus du ruban, selon ce qui tient à 720px de haut — le constructeur cale (voir « reste au constructeur »).
  - `#garage-body .g-fuel`, `#garage-body .g-workshop` : grille 2 colonnes des panneaux/lignes, sans vitrine.
  - Fixer la largeur de carte du ruban (`#garage-body .ships .ship-card { flex: 0 0 auto; width: ~160px }`) pour montrer toute la flotte, **en conservant** `.ships { padding-top:44px }` et `.ship-card .pic { margin-top:-46px }`.

- [ ] **Step 4: Lancer le test, vérifier le succès** — Run: `node tools/paysage-ui-test.mjs`. Expected: les `verifier` du garage passent. Non-régression : `node tools/garage-shot.mjs` Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add styles.css tools/paysage-ui-test.mjs
git commit -m "feat(garage): vitrine + ruban en paysage"
```

---

## Task 4 : Dé-bridage des panneaux et écrans à liste (CSS)

**Files:**
- Modify: `styles.css` (blocs ciblés, **id réels** : `#screen-result`, `#screen-sheet`, `#screen-camp`, `#screen-pause`, `#screen-welcome`, `#screen-stranded`, `#screen-lesson`, `#screen-gardian-choice` ; et `#racing-body`/`#chasse-body`/`#convoi-body`/`#gardian-body`)
- Test: `tools/paysage-ui-test.mjs` (section « autres écrans »)

**Interfaces:**
- Consomme : les écrans `.stack` (9, listés dans la spec) et les corps `.scroll` à liste (`#racing-body`, `#chasse-body`, `#convoi-body`, `#gardian-body`).
- Produit : ces écrans ne sont plus bridés à 380px ; rien pour les tâches suivantes.

- [ ] **Step 1: Écrire le test qui échoue** — ajouter une section « autres écrans » à `tools/paysage-ui-test.mjs`. L'écran résultat exige une run (non révélable par crochet d'URL) ; on mesure donc le **CSS calculé** du `.stack` d'un écran ciblé (`#screen-result .stack`), ce qui ne dépend pas de sa visibilité, plus la largeur effective du menu déjà dé-bridé comme témoin. Mesurer :

```js
const dw = await ev(`(() => {
  const st = document.querySelector('#screen-result .stack');
  const cs = getComputedStyle(st);
  // Rendre temporairement mesurable sans jouer une run.
  const sc = document.getElementById('screen-result');
  const wasHidden = sc.classList.contains('hidden');
  sc.classList.remove('hidden');
  const r = st.getBoundingClientRect();
  const btn = st.querySelector('.btn');
  const bR = btn && btn.getBoundingClientRect();
  if (wasHidden) sc.classList.add('hidden');
  return { maxW: cs.maxWidth, blocW: r.width,
           btnPleineLargeur: bR && r.width ? bR.width / r.width > 0.95 : false };
})()`);
verifier('le résultat n\\'est plus bridé à 380px', dw.maxW !== '380px', `max-width ${dw.maxW}`);
verifier('les boutons du résultat ne s\\'étirent pas sur tout', !dw.btnPleineLargeur, `btn/bloc ratio`);
```

Un écran à liste (**chasse** ou **racing**) est déjà couvert par `chasse-ui-test.mjs`/`convoi-ui-test.mjs` en non-régression (Step 4) ; on n'ajoute pas d'assertion de largeur redondante ici. Si `#screen-result` n'a pas de `.btn` dans son `.stack` vide (rempli en JS), le constructeur cible un `.stack` avec bouton statique en HTML (p.ex. `#screen-welcome` ou `#screen-pause`) — ruling à consigner.

- [ ] **Step 2: Lancer le test, vérifier l'échec** — Run: `node tools/paysage-ui-test.mjs`. Expected: ÉCHEC « exploite mieux la largeur » (bloc à 380px) et/ou « boutons ne s'étirent pas » (`.btn` à 100%).

- [ ] **Step 3: Implémenter** dans `styles.css` : pour chaque écran à panneau court, `#screen-xxx .stack { max-width: min(92vw, 560px) }` et limiter la largeur des `.btn` (`#screen-xxx .stack .btn { max-width: 320px; margin-inline: auto }` ou équivalent). Pour résultat/campagne (listes) : grille 2 colonnes. Pour les corps `.scroll` à liste : cibler `#racing-body, #chasse-body, #convoi-body, #gardian-body { ... grille 2 colonnes ; touch-action: pan-y }` — **sans** toucher `.scroll` global (qui inclut `#garage-body`).

- [ ] **Step 4: Lancer le test, vérifier le succès** — Run: `node tools/paysage-ui-test.mjs`. Expected: la section « autres écrans » passe. Non-régression des écrans listes : `node tools/chasse-ui-test.mjs && node tools/convoi-ui-test.mjs` Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add styles.css tools/paysage-ui-test.mjs
git commit -m "feat(ui): dé-bridage paysage des panneaux et listes"
```

---

## Task 5 : Shot de validation paysage multi-résolution + câblage test:ui

**Files:**
- Modify: `tools/paysage-ui-test.mjs` (ajouter un passage à large résolution + capture d'image)
- Modify: `package.json` (ajouter `node tools/paysage-ui-test.mjs` à `test:ui`)

**Interfaces:**
- Consomme : le test construit aux tâches 1-4.
- Produit : un test unique couvrant menu + garage + autres écrans, à 1280×720 **et** en large (ex. 1600×900), capturant `tools/_paysage-ui.png` pour l'œil, intégré à la suite.

- [ ] **Step 1: Écrire l'assertion large-écran qui échoue (si besoin)** — ajouter un passage qui ré-ouvre la page en `W=1600,H=900` (ou re-mesure après `window.resizeTo` si le harness le permet ; sinon relancer un second Chrome 1600×900) et vérifie pour le menu : `0.4 <= blocW/iw <= 0.95` (ni étiré ni colonne étroite). Capturer `tools/_paysage-ui.png`.

```js
verifier('le menu reste borné sur grand écran', ratio >= 0.4 && ratio <= 0.95, `ratio ${ratio.toFixed(2)}`);
```

- [ ] **Step 2: Lancer, vérifier l'état** — Run: `node tools/paysage-ui-test.mjs`. Expected: si la borne haute (0.95) est déjà respectée grâce aux `min()` des tâches précédentes, cette assertion passe ; sinon elle échoue et guide un ajustement de `max-width`. (Un test qui passe immédiatement ici est acceptable : c'est une assertion de garde-fou sur du CSS déjà écrit — ruling à consigner si c'est le cas.)

- [ ] **Step 3: Câbler** `package.json` : ajouter `&& node tools/paysage-ui-test.mjs` à la fin de `test:ui`, après `souris-jeu-test.mjs`.

- [ ] **Step 4: Vérifier la suite** — Run: `npm run test:ui` (serveur de dev lancé). Expected: PASS de bout en bout (noter tout flaky préexistant hors périmètre, p.ex. `chasse-jeu-test`, sans l'imputer à ce chantier). Puis `npm test` (logique Node) Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add tools/paysage-ui-test.mjs package.json
git commit -m "test(ui): validation paysage multi-résolution dans test:ui"
```

---

## Ce qui reste au constructeur

- Les **valeurs exactes** de `min()`, le nombre de colonnes selon la largeur, les breakpoints — calés à l'œil sur 1280×720 et un écran large via les captures.
- Pour le garage : trancher **vitrine au-dessus du ruban** vs **côte à côte 2 colonnes** selon ce qui tient à 720px de haut (la spec autorise les deux ; choisir ce qui ne déborde pas).
- Le **déclencheur de re-render** le plus simple exposé par `window.VH` pour le test de scroll (appel direct `renderGarage` vs achat simulé) — ruling à consigner.
- Si un écran (résultat) n'est pas révélable proprement par l'API de debug, **tester un autre `.stack` court** équivalent — ruling à consigner.
