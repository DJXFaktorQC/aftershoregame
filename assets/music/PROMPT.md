# Prompts musique — VOID HAULER (Suno)

Cinq morceaux, un prompt chacun, prêts à coller. Le jeu en tire un au hasard à
chaque expédition et ne rejoue jamais deux fois le même d'affilée — c'est la
réponse la moins chère au risque de répétition (§56).

## Avant de générer

- **Active « Instrumental ».** Ça remplace tout ce qu'on écrirait sur l'absence
  de voix, et ça libère des caractères pour le reste.
- **2 à 3 minutes suffisent.** Le jeu boucle par fondu enchaîné inaudible, donc
  un morceau court ne s'entend pas comme une boucle. Cinq morceaux de 3 min
  donnent plus de variété que cinq de 5 min, et pèsent 40 % de moins.
- **Télécharge en WAV** si ton forfait le permet. Un MP3 est déjà compressé
  avec perte ; le recompresser en ajoute une seconde. Avec du WAV, on encode
  une seule fois.
- Garde le **même tempo et la même tonalité** pour les cinq : le jeu passe d'un
  morceau à l'autre entre les runs.

---

## 1 · DRIFT — le calme du départ

```
retro sci-fi synthwave, 80s analog space ambient, Vangelis, Tangerine Dream, warm analog pads, tape saturation, wide reverb, 95 BPM, minor key, no drums, weightless, sparse, drifting alone
```

## 2 · SALVAGE — la routine du travail

```
retro sci-fi synthwave, 80s analog space ambient, Vangelis, Tangerine Dream, warm analog pads, tape saturation, wide reverb, 95 BPM, minor key, no drums, steady soft pulse, patient, meditative
```

## 3 · GREED — la tentation

```
retro sci-fi synthwave, 80s analog space ambient, Vangelis, Tangerine Dream, warm analog pads, tape saturation, wide reverb, 95 BPM, minor key, no drums, shimmering highs, warm, unresolved
```

## 4 · PRESSURE — ça se referme

```
retro sci-fi synthwave, 80s analog space ambient, Vangelis, Tangerine Dream, warm analog pads, tape saturation, wide reverb, 95 BPM, minor key, no drums, dark, restless, dissonant, uneasy
```

## 5 · DEEP — le vide lointain

```
retro sci-fi synthwave, 80s analog space ambient, Vangelis, Tangerine Dream, warm analog pads, tape saturation, wide reverb, 95 BPM, minor key, no drums, vast, glacial, sub-bass drones, cold
```

---

## Si Suno te laisse plus de place

Les versions récentes acceptent une description plus longue. Dans ce cas,
ajoute ce bloc à la suite du prompt :

```
Keep the midrange uncluttered: this plays under game sound effects. No lead
melody fighting for attention, no sudden hits, no risers, no drops, no
percussion. Tension builds through texture and filter movement, never through
volume jumps. Constant key and tempo throughout.
```

C'est la partie qui compte le plus si tu dois choisir quoi garder : **pas de
mélodie principale et pas de ruptures**. Le jeu module lui-même l'intensité en
ouvrant un filtre passe-bas quand le danger monte — un morceau qui fait déjà
ses propres montées se bat contre ce système.

## Si un morceau ressort avec de la batterie

C'est le travers le plus fréquent. Régénère en mettant `no drums, no
percussion, ambient only` en tête du prompt plutôt qu'à la fin — Suno pondère
davantage le début.

---

## La boucle n'est pas ton problème

Le jeu boucle par **fondu enchaîné à puissance constante** (4 s de
recouvrement) et détecte tout seul où la musique commence, pour ne pas rejouer
le fondu d'entrée à chaque tour.

Mesuré sur le premier morceau : il démarrait dans le silence et finissait à
plein volume, soit **55 dB** d'écart au raccord. Avec le fondu enchaîné, le
creux retombe à **7 dB** — le niveau des variations normales du morceau.

Laisse donc les fondus d'entrée et de sortie, ils ne s'entendront pas.

---

## Chaîne de production

1. Déposer les fichiers dans **`assets/music/src/`** (wav, flac ou mp3).
   Nomme-les comme tu veux, l'ordre alphabétique suffit.
2. Lancer :

   ```bash
   npm run music                      # mp3 128 kbps (défaut, lu partout)
   npm run music -- --dry             # analyse seule, n'écrit rien
   npm run music -- --codec opus --bitrate 96
   ```

3. L'outil retire les pochettes et métadonnées, encode, mesure le début
   musical de chaque piste et écrit `tracks.json`. Le jeu le lit tout seul.

### Poids selon le format (mesuré sur un morceau de 5:01)

| | Par piste | × 5 pistes |
|---|---|---|
| source 193 kbps | 6,92 Mo | 34,6 Mo |
| mp3 160 | 5,74 Mo | 28,7 Mo |
| **mp3 128** | **4,59 Mo** | **23,0 Mo** |
| opus 96 | 3,76 Mo | 18,8 Mo |
| opus 80 | 3,14 Mo | 15,7 Mo |

En 3 minutes au lieu de 5, compte environ **2,8 Mo par piste en mp3 128**, soit
**14 Mo pour les cinq** — un poids raisonnable pour l'application (§48).
