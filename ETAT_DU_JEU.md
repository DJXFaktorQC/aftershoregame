# VOID HAULER — état du jeu

**Studio :** IF451 GAMES
**Mis à jour :** 29 août 2026
**Version :** prototype jouable, installé sur appareil (APK 33 Mo)

Ce document répond à trois questions : d'où on part, où on en est, où on va.

---

# 1. L'idée de départ

> **Entre dans le vide. Ramasse tout ce que tu peux. Reviens vivant.**

Un jeu de récupération spatiale en portrait, sur téléphone. Sessions de deux à
cinq minutes.

## La boucle

```
   PARTIR  →  RAMASSER  →  DÉCIDER  →  REVENIR  →  AMÉLIORER  →  ↺
                              ↑
                   « un objet de plus, ou je rentre ? »
```

## Le cœur : la cupidité

Tout repose sur une seule tension. Plus la soute est pleine :

- plus elle vaut cher ;
- plus le vaisseau est **lourd et lent** ;
- plus les pirates te **repèrent de loin**.

Mourir fait tout perdre. Rentrer met le butin à l'abri.

Cette tension est la raison d'être du jeu. **Toute mécanique ajoutée doit la
renforcer ou s'effacer** — c'est le critère qui a servi à trancher chaque
décision de ce document.

## Objectif d'équilibrage

20 à 35 % de morts. En dessous, le joueur ne prend aucun risque ; au-dessus,
il abandonne.

**Mesuré en jeu : 22 % de morts, 61 % d'extractions sur 41 expéditions.**
Dans la cible.

---

# 2. Où on en est

## 2.1 Ce qui fonctionne

### Le jeu lui-même

| Système | État |
|---|---|
| Pilotage tactile, stick virtuel flottant | ✅ |
| Rayon tracteur multi-cibles | ✅ |
| Soute : masse, volume, ralentissement | ✅ |
| Astéroïdes, mines, drones chasseurs | ✅ |
| Extraction, mort, purge de cargo | ✅ |
| Signaux rares et caches piégées | ✅ |
| Tutoriel intégré à la première partie | ✅ |

### La continuité entre les parties

Le problème identifié : *« le jeu tient quelqu'un en place quelques minutes,
tout au plus »*. Quatre systèmes y répondent.

**Le carburant.** 620 unités, consommées à la distance. Un plein couvre trois
expéditions. On ne peut pas naviguer indéfiniment — il faut surveiller sa
réserve et décider quand rentrer.

**La panne sèche.** À zéro, le vaisseau dérive et sa signature triple : les
charognards arrivent. Trois portes de sortie, jamais zéro.

**Les réparations.** Les avaries suivent le joueur d'une expédition à
l'autre. Encaisser trois astéroïdes cesse d'être gratuit. Minimum garanti à
25 % — sans le sou, on repart quand même.

**Le solaire.** 75 % du réservoir se recharge pendant l'absence, en 6 heures.
Jouer le matin, retrouver du carburant le soir.

### Économie

| Poste | Valeur |
|---|---|
| Carburant | 9 cr/unité · plein ≈ 3 800 cr |
| Taxe de la guilde | 12 % à la vente |
| Réparation | 14 cr/point · naufrage majoré ×1,6 |
| Remorqueur (assurance) | 10 000 cr · usage unique · 35 % du cargo |
| Vaisseaux | Mule 4 200 · Mosquito 1 900 |
| Améliorations complètes | 40 750 cr **par vaisseau** |

**Contenu total restant à acheter : environ 87 600 crédits.**

### Présentation

- **Intro BD** en 8 cases, illustrée, jouée une fois puis rejouable
- **Logo animé** — lumières qui respirent, reflet qui balaie
- **Décor de hangar** au garage, fixe pendant le défilement
- **Portraits de vaisseaux** dont le nez déborde du cadre
- **Musique** : thème d'ouverture unique + 6 pistes en jeu
- **Bilingue** FR/EN, parité vérifiée par test

### Publicité

Plan complet rédigé (`VOID_HAULER_Plan_Publicite.md`), architecture en place.

- `AdManager` — couche unique, le jeu ne parle jamais à AdMob
- Récompense accordée **uniquement** sur confirmation du SDK
- Anti-double-récompense par identifiant unique
- Trois modes : `off` (sans pub), `test`, `prod`
- Bannière et remorquage sponsorisé branchés sur AdMob

**Compte AdMob créé. Blocs à créer** — voir `docs/ADMOB.md`.

## 2.2 Ce qui est construit mais pas branché

**Le moteur de courses** (`src/systems/RaceSystem.js`) — calibré et testé,
mais aucun écran ne l'utilise encore. Voir §3.1.

**Le Supporter Pack** — la logique existe et est testée. Il manque la
facturation Google Play.

## 2.3 Ce qui reste à faire

- [ ] Écran et sélection des courses
- [ ] Facturation Google Play (Supporter Pack)
- [ ] Publicité récompensée pour le carburant (encore simulée)
- [ ] Analytics
- [ ] Signature de publication, fiche Play Store

---

# 3. Où on va

## 3.1 Les courses — le prochain gros morceau

**Débloquées par l'achat du MOSQUITO.** C'est ce qui donne un sens à ce
vaisseau : sans les courses, il est simplement moins bon qu'un Scout amélioré
et personne ne l'achète après avoir plafonné.

### Le format

Un parcours d'obstacles chronométré. Pas de butin, pas de soute : du
pilotage pur. 12 portes à franchir dans l'ordre, astéroïdes et mines semés
autour du tracé. **Aucun drone** — ils poursuivent, donc ils rendraient les
temps incomparables.

### Le circuit est le même pour tout le monde

Sa graine dérive de la **date**. Tous les joueurs affrontent le même tracé le
même jour, sans serveur ni synchronisation. Deux tentatives le même jour
donnent exactement les mêmes obstacles.

C'est la propriété qui rend possible tout le reste : comparer des temps,
vérifier un score, envoyer un défi.

### Calibrage (vérifié)

| Pilotage | Temps | Palier | Gain |
|---|---|---|---|
| Ligne parfaite | 41 s | — | — |
| Bon | 55 s | **or** | 3 000 cr |
| Moyen | 66 s | **argent** | 1 400 cr |
| Approximatif | 85 s | **bronze** | 600 cr |

Le Mosquito domine : ~61 s contre 82 pour le Scout et 119 pour le Mule.

Une course quotidienne, une hebdomadaire plus longue (14 portes, gains ×2,5).

## 3.2 Le mode en ligne

**Décisions arrêtées** — détail dans `docs/COURSES_EN_LIGNE.md`.

**Asynchrone, pas temps réel.** Chacun court quand il veut. Un mode temps
réel exigerait de trouver quelqu'un au même moment : avec peu de joueurs on
ne trouve personne, et le mode paraît mort alors qu'il fonctionne.

**Trois classements :**

| Échelon | Qui | Pourquoi |
|---|---|---|
| **Amis** | Ceux à qui on a envoyé un défi | Le seul qui fait vraiment revenir |
| **Pays** | Même code pays, déduit de l'IP jamais stockée | Des podiums atteignables |
| **Mondial** | Tout le monde | L'objectif lointain |

**Les défis** — un lien portant la graine et le temps à battre. Circule par
SMS, aucune inscription.

**Les fantômes** — le tracé d'un autre joueur rejoué en transparence. Donne
l'impression d'un adversaire sans qu'il soit connecté.

**Saisons mensuelles** — remise à zéro chaque mois. Un joueur qui arrive en
mars démarre à égalité, et le stockage ne gonfle pas indéfiniment.

**Infrastructure** : VPS existant, base séparée, sous-domaine dédié.

### Encore à décider

- Cumul du classement mensuel : somme quotidienne, ou moyenne des N meilleurs
  jours ? *(penchant : les N meilleurs — exige de jouer souvent sans punir
  une absence)*
- Durée de conservation des scores et des fantômes
- Identifiant anonyme, ou vrai compte

## 3.3 Les cosmétiques

N'existent pas encore. Direction envisagée : des **coques de vaisseau**,
visibles en jeu et au garage.

Leur intérêt : une coque gagnée en course prouve quelque chose qu'aucun achat
ne peut donner. Une coque « Saison 1 · Top 10 » ne pourra plus jamais être
obtenue.

C'est aussi la réponse au problème de fond — **quand les crédits ne servent
plus à rien, il faut autre chose à gagner**.

## 3.4 Idées évoquées, non tranchées

- Garde du corps / vaisseau d'escorte prenant un % des revenus
- Histoire et images humoristiques au-delà de l'intro
- Écran de chargement

---

# 4. Choses à savoir

## Décisions structurantes

**Toutes les valeurs d'équilibrage sont dans `src/config/balance.js`.** On
ajuste là, jamais dans le code des systèmes.

**Le jeu tourne en HTML5 Canvas**, empaqueté par Capacitor. Ce choix a été
fait sans être discuté au départ — il permet de livrer vite et de pousser une
mise à jour sur l'appareil en quelques minutes, au prix de quelques
frictions (pas de moteur 3D, une politique audio à contourner). Le jeu est
aujourd'hui trop avancé pour qu'une migration se justifie.

**Le langage visuel** distingue trois familles qui ne doivent jamais se
confondre :

| Famille | Signe | Sens |
|---|---|---|
| Butin | Couleur vive + cœur pulsant | Ça se ramasse |
| Obstacle | Brun mat, sans lueur | Ça fait mal |
| Hostile | Rouge pur + anneau pulsant | Ça te tue |

**Les icônes 3D ont été essayées et abandonnées** — les silhouettes
vectorielles sont plus lisibles à 48 px. Les modèles sont archivés.

## Outils

| Commande | Ce qu'elle fait |
|---|---|
| `npm run dev` | Serveur local |
| `npm test` | Test d'intégration + simulation d'équilibrage |
| `npm run test:ui` | Boucles d'animation + musique de menu |
| `npm run app:apk` | APK avec publicités de test |
| `npm run app:apk:nopub` | APK **sans aucune publicité** |
| `npm run balance` | 24 expéditions simulées |

Les tests vérifient : démarrage, pilotage réel, jeu à deux doigts, économie,
carburant, réparations, Supporter Pack, parité FR/EN, présence des
illustrations, boucles d'animation sans saut.

## Documents

| Fichier | Contenu |
|---|---|
| `VOID_HAULER_Plan_Complet.md` | Le plan de départ, 70 sections |
| `VOID_HAULER_Plan_Publicite.md` | Monétisation, 29 sections |
| `docs/COURSES_EN_LIGNE.md` | Conception du mode en ligne |
| `docs/ADMOB.md` | Ce qu'il reste à faire côté AdMob |

---

# 5. En une phrase

**Le jeu est jouable, addictif et équilibré.** Ce qui manque n'est plus du
gameplay : c'est ce qui fait revenir un joueur qui a déjà tout vu — les
courses, les classements, et quelque chose à gagner quand les crédits ne
servent plus.

---

*IF451 GAMES*
