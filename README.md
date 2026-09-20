# VOID HAULER — prototype

Phase 1 du plan (`VOID_HAULER_Plan_Complet.md`). Le prototype existe pour
répondre à **une seule question** (§29, §70) :

> Est-ce que j'ai envie de refaire une partie alors qu'il n'y a presque aucun
> contenu ?

Si oui, on continue vers le vertical slice. Si non, on change la mécanique
avant de produire quoi que ce soit d'artistique.

---

## Lancer

```bash
npm start
```

Puis ouvrir <http://localhost:5173>.

**Tester au pouce sur le téléphone** — c'est le seul test qui compte pour un
jeu portrait : le serveur affiche au démarrage une adresse `http://<ip>:5173`.
Ouvre-la depuis le navigateur du téléphone, sur le même réseau Wi-Fi.
(Si rien ne charge : autoriser Node dans le pare-feu Windows, réseau privé.)

## Jouer

| | |
|---|---|
| **Piloter** | pose le pouce n'importe où et glisse — stick virtuel flottant |
| **Clavier** | WASD / ZQSD / flèches (pour tester au bureau) |
| **Rayon tracteur** | automatique, en permanence |
| **Vendre** | reviens dans le cercle de la station et **ralentis** pour t'amarrer |
| **PURGER** | apparaît à 50 % de soute — jette l'objet le moins rentable |

Le rayon attire aussi **les mines** : le positionnement est la seule vraie
agence du joueur.

---

## Ce qui est construit

Boucle complète : partir → ramasser → devenir gourmand → décider → extraire →
améliorer → recommencer.

- déplacement à inertie, ralenti par la masse du cargo
- rayon tracteur automatique (portée, force, nombre de cibles, réaction sur le vaisseau)
- soute : volume, masse, valeur ; bouton purge
- 13 types d'épaves × 5 ressources, richesse croissante avec la distance
- dangers : astéroïdes, mines (avec réactions en chaîne), drones charognards
- signal rare, avec 25 % de chance que ce soit un piège
- station : extraction, vente, records
- 3 vaisseaux (SCOUT / MULE / MOSQUITO), 6 améliorations, 3 modules à compromis
- sauvegarde locale, tutoriel intégré, records, options
- HUD minimal, audio entièrement synthétisé (aucun asset), vibrations

**Pas encore fait** (volontairement, §27) : publicités, Supporter Pack, succès,
partage, défis quotidiens, secteurs supplémentaires, analytics distants.

---

## Crochets de capture d'écran

Sans effet si le paramètre est absent. Utiles pour les captures du Play Store (§61) :

| URL | Effet |
|---|---|
| `?demo` | un pilote automatique joue tout seul, en boucle |
| `?demo&warm=35` | avance la simulation de 35 s instantanément, puis joue |
| `?screen=garage` | ouvre le garage directement |
| `?credits=5200` | crédite le compte (garage avec achats possibles) |
| `?hidecanvas` | masque le rendu du jeu, pour isoler l'interface |

Capture headless (aucune extension requise) :

```bash
chrome --headless=new --window-size=500,940 --virtual-time-budget=2500 \
       --screenshot=run.png "http://localhost:5173/?demo&warm=35"
```

Chrome headless plafonne la largeur du viewport à 500 px : capturer plus étroit
rogne le HUD à droite. Ce n'est pas un bug du jeu.

## Équilibrage

Tous les nombres sont dans **`src/config/balance.js`**. C'est le seul fichier à
toucher pour ajuster le jeu — jamais la logique des systèmes.

```bash
npm run balance     # simule 24 runs et sort les chiffres
npm test            # test d'intégration navigateur + 16 runs
```

Le simulateur pilote la **vraie** boucle de jeu avec un bot cupide et
imparfait (réactions à 8 Hz, ne surveille que les deux menaces les plus
proches). Il sort le taux d'extraction, la durée, la distance, et surtout la
**répartition des dégâts par source** — c'est ce qui a permis de voir que les
drones faisaient 100 % des dégâts dans la première version.

État actuel (bot, SCOUT amélioré niveau 4, 30 runs) : **87 % d'extractions,
13 % de morts**, 81 s par run, dégâts astéroïdes 64 % / mines 21 % / tirs 10 %.

### Régler la difficulté

Tout tient dans `THREAT.pressure` de `balance.js` :

```js
const COMFORT = 2600;                        // en dessous : rien ne change
return Math.min(4.5, 1 + (cargoValue - COMFORT) / 2200);
```

- **COMFORT** — jusqu'où on peut accumuler tranquillement. Le monter rend le
  jeu plus doux plus longtemps.
- **2200** — le dénominateur de la pente. Le baisser rend la cupidité plus
  coûteuse (plus dur), le monter l'adoucit.
- **4.5** — le plafond absolu, atteint vers 10 000 de cargo.

Comparaison des trois vaisseaux (14 runs chacun, améliorations niveau 4) :

| | Valeur moyenne | Morts | Extractions |
|---|---|---|---|
| SCOUT | 5 675 | 1/14 | 93 % |
| MULE | 9 893 | 2/14 | 86 % |
| MOSQUITO | 3 432 | 0/14 | 100 % |

> MOSQUITO paraît dominé, mais le bot ne sait pas jouer son style — entrer
> vite, prendre peu, ressortir. Ne pas l'ajuster sur cette base seule.

> ⚠️ **Le bot n'est pas un joueur.** Il connaît la valeur de chaque objet, ne
> panique jamais et joue à deux mains. Son taux de survie est un **plafond**,
> pas une prévision. La cible de §45 (65-80 % d'extractions) se mesure sur de
> vraies parties, pas ici.

---

## Structure

```
index.html · styles.css        coquille + interface
src/config/balance.js          TOUS les nombres
src/core/      GameManager     état de partie, collisions, extraction, mort
               Player          stats dérivées, inertie, dégâts
               Input           stick virtuel flottant + clavier
               AudioManager    synthèse WebAudio (musique réactive à la menace)
               SaveManager     sauvegarde JSON locale
               Camera · Particles · util
src/systems/   TractorSystem   rayon tracteur
               CargoSystem     volume / masse / valeur
               SpawnManager    champ semi-procédural + signaux rares
               EconomyManager  crédits, vente, achats, records
src/entities/  Loot · Hazards  épaves, astéroïdes, mines, drones
src/render/    Renderer · Hud · shapes
src/ui/        Screens         menu, garage, résultat, pause
tools/         serve.cjs · smoke-test.mjs · boot-test.mjs
```

Le découpage suit §32 pour que le portage vers Godot (§31) soit un transfert de
fichiers, pas une réécriture.

---

## Grille de lecture après tes premières parties (§30)

À noter honnêtement, même si la réponse ne fait pas plaisir :

1. Est-ce que les contrôles sont agréables ?
2. Est-ce que ramasser procure une satisfaction immédiate ?
3. Est-ce que le poids change **vraiment** la conduite ?
4. Est-ce que tu hésites naturellement entre continuer et rentrer ?
5. Est-ce que perdre du cargo donne envie de recommencer ?
6. Est-ce que les runs restent différentes ?
