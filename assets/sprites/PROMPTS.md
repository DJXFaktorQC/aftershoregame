# Sprites des épaves — fiche de production

Treize objets à récupérer, plus les vaisseaux. Le but n'est pas le réalisme
mais la **reconnaissance instantanée** : à 48 px sur un téléphone, en pleine
fuite, le joueur doit savoir en un coup d'œil ce qu'il ramasse.

Dépose les fichiers finis dans `assets/sprites/` sous le nom indiqué.
Le jeu les détecte automatiquement et retombe sur le dessin vectoriel actuel
si un fichier manque — rien ne casse pendant la production.

---

## Contraintes techniques

| | |
|---|---|
| **Format** | PNG, fond **transparent** |
| **Taille** | 256 × 256 px (le jeu réduit à ~48 px) |
| **Cadrage** | objet centré, 10 % de marge tout autour |
| **Orientation** | vue de dessus ou trois-quarts haut — jamais de face |
| **Ombre** | aucune ombre portée : l'objet flotte dans le vide |

### La règle qui compte le plus

**Vérifie chaque sprite réduit à 48 px.** Si tu ne le reconnais pas à cette
taille, il ne servira à rien — c'est exactement ce qui condamne les formes
vectorielles actuelles. Silhouette forte, peu de détails, contraste élevé.

Le jeu ajoute lui-même un halo coloré selon la ressource contenue (ferraille,
carbone, cristal, or, artefact). **Ne colore pas les sprites en fonction de la
valeur** : garde les couleurs propres à l'objet, le halo s'occupe du reste.

---

## Style commun

À mettre dans toutes les générations :

```
3D render, cute stylized game asset, chunky proportions, clean readable
silhouette, top-down three-quarter view, soft studio lighting, subtle rim
light, transparent background, isolated object, no shadow, centered,
game icon style, slightly worn and scratched
```

Le jeu est de la science-fiction rétro 1978-85 avec de l'humour. Les objets
sont des **déchets spatiaux** : usés, cabossés, un peu ridicules. Pas de
matériel militaire rutilant.

---

## Les treize épaves

### Les banales — celles qu'on voit tout le temps

**`crate.png`** — Caisse
```
battered metal cargo crate, rounded corners, stencil markings, dented lid
```

**`battery.png`** — Batterie
```
chunky industrial battery cell, two terminals on top, warning stripes, scuffed
```

**`hull.png`** — Morceau de coque
```
torn curved spaceship hull plate, jagged edges, rivets, faded paint
```

**`panel.png`** — Panneau solaire
```
broken solar panel wing, cracked blue cells, bent frame, dangling cable
```

**`antenna.png`** — Antenne
```
small satellite dish on a bent mast, torn mesh, wobbly
```

### Celles qui font sourire

**`toilet.png`** — Toilette spatiale ⭐
```
cute cartoon space toilet, white ceramic with chrome pipes and hoses,
floating lid, absurdly out of place in space
```

**`astronaut.png`** — Cosmonaute à la dérive ⭐ *(nouveau)*
```
cute chubby cartoon astronaut floating, arms waving for help, tiny speech
bubble saying HELP, retro orange spacesuit, big round helmet with reflection
```

**`roadster.png`** — Décapotable rouge ⭐ *(nouveau)*
```
red sports convertible car floating in space, generic unbranded design,
no logos, no badges, mannequin figure in the driver seat wearing a spacesuit,
tumbling
```
> **Important :** aucun logo, aucune marque, aucun nom. Une décapotable rouge
> générique évoque la même chose sans poser de problème de propriété
> intellectuelle sur le Play Store.

### Les techniques

**`pod.png`** — Capsule de survie
```
small escape pod, round porthole window, retro rivets, scorched heat shield
```

**`engine.png`** — Moteur
```
rocket engine nozzle, bell shaped, burnt metal, torn fuel lines
```

**`wreckdrone.png`** — Drone détruit
```
small wrecked drone, cracked single eye lens, broken arm, sparking wire
```

**`satellite.png`** — Morceau de satellite
```
old satellite body with two solar wings, gold foil insulation, dish antenna,
one wing snapped off
```

### Les précieuses

**`science.png`** — Module scientifique
```
scientific lab module, glowing cyan sample container, glass tubes, clean white
casing with a few scorch marks
```

**`milcrate.png`** — Coffre militaire
```
armored military crate, heavy latches, olive drab with faded stencils,
biohazard sticker
```

**`lostcargo.png`** — Cargo perdu
```
large shipping container, doors half open, dents, faded corporate stencils,
straps floating loose
```

---

## Les vaisseaux

Vue **de dessus**, nez pointant vers la droite (le jeu s'occupe de la
rotation). 256 × 256 px.

**`ship-scout.png`** — SCOUT
```
cute chunky little spaceship seen from above, nose pointing right, small
cockpit bubble, two side thrusters, yellow and dark blue livery, worn paint
```

**`ship-mule.png`** — MULE
```
fat cargo hauler spaceship from above, nose right, huge boxy cargo bay,
small cockpit, heavy clamps, orange and grey, dented
```

**`ship-mosquito.png`** — MOSQUITO
```
tiny sleek dart spaceship from above, nose right, swept wings, single big
engine, cyan and white racing stripes
```

---

## Suggestions pour plus tard

Des idées qui iraient bien avec le ton, si tu veux étoffer :

- une **cabine téléphonique** à la dérive
- un **flamant rose gonflable** de piscine
- une **machine à café** industrielle
- un **panneau STOP** arraché
- un **caddie de supermarché**

Chacun se glisse dans `DEBRIS` de `balance.js` avec sa masse, son volume et
sa valeur — le plus drôle étant de leur donner une valeur ridiculement basse,
comme la toilette.
