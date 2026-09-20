# VOID HAULER — Notes d'évolution pour intégration Claude

**Studio :** IF451 GAMES  
**Projet :** VOID HAULER  
**Base :** état réel du dépôt au 29 août 2026 + décisions prises après révision de `ETAT_DU_JEU.md`  
**But de ce document :** servir de note d'intégration claire pour Claude Code.  
**Important :** ces notes complètent l'état actuel du jeu. Elles ne remplacent pas les systèmes déjà fonctionnels.

---

# 1. Principe directeur à préserver

Le cœur du jeu reste :

> **PARTIR → RAMASSER → DÉCIDER → REVENIR → AMÉLIORER**

La tension centrale reste la cupidité :

> **« Un objet de plus, ou je rentre ? »**

Toute nouvelle mécanique doit au moins faire une de ces choses :

- renforcer la prise de risque;
- créer une nouvelle décision intéressante;
- donner une raison de revenir;
- prolonger la progression;
- créer du prestige ou de la compétition.

Le gameplay Scout actuel fonctionne déjà et ne doit pas être reconstruit inutilement.

---

# 2. Nouvelle structure générale du jeu

VOID HAULER doit maintenant être pensé comme un jeu à **3 carrières principales**.

| Carrière | Vaisseau de base | Activité principale | Version Elite |
|---|---|---|---|
| Exploration / Salvage | **Scout** | Récupération, extraction, signaux rares | **Ranger** |
| Racing | **Mosquito** | Courses, obstacles, ghosts, classements | **Viper** |
| Transport | **Mule** | Contrats, livraisons, pirates | **Mammoth** |

Le but n'est pas que les vaisseaux soient seulement des variantes de statistiques.

**Chaque vaisseau doit débloquer une nouvelle façon de jouer.**

---

# 3. Ordre de progression retenu

## 3.1 Départ du jeu

Le joueur commence uniquement avec :

**SCOUT**

Le Scout représente le cœur original de VOID HAULER.

Le joueur apprend :

- pilotage;
- rayon tracteur;
- poids et volume;
- carburant;
- réparations;
- extraction;
- signaux rares;
- pirates / hostiles;
- économie;
- améliorations.

Le joueur doit avoir le temps de comprendre et d'aimer cette boucle avant que le jeu lui ouvre d'autres systèmes.

---

# 4. Premier gros déblocage : MOSQUITO

Le **Mosquito** doit devenir le premier gros objectif après le Scout.

Raison :

- il offre une nouvelle montée d'adrénaline;
- il permet la compétition;
- il introduit les vrais joueurs;
- il crée du prestige;
- il donne une raison de revenir tous les jours;
- le moteur de course existe déjà dans le dépôt.

Le Mosquito ne doit plus être un petit achat secondaire.

Le prix actuel doit être fortement augmenté.

## Prix indicatif à tester

**25 000 à 35 000 crédits**

Valeur de départ suggérée :

**30 000 crédits**

Ce prix doit être validé avec les gains réels du jeu.

---

# 5. Racing League

L'achat du Mosquito doit déclencher un vrai événement de progression.

Exemple :

```text
MOSQUITO ACQUIS

RACING LEAGUE DÉBLOQUÉE
```

Une nouvelle section du menu devient accessible :

# RACING

Avant l'achat du Mosquito, cette section peut être visible mais verrouillée.

Exemple :

```text
RACING LEAGUE

Vaisseau homologué requis.

MOSQUITO
30 000 cr
```

Le but est de créer de l'envie avant le déblocage.

---

# 6. Courses — philosophie

Le mode course n'est pas une variante du gameplay de récupération.

C'est une vraie carrière.

Le principe devient :

> **Piloter à la limite sans perdre le contrôle.**

La version Racing de la cupidité est :

> **« Je ralentis pour passer proprement, ou je prends le risque pour gagner 0,7 seconde ? »**

---

# 7. Courses déjà prévues

Le moteur de course actuel peut rester basé sur :

- parcours déterministe;
- seed dérivée de la date;
- mêmes obstacles pour tous;
- portes à franchir dans l'ordre;
- mines;
- astéroïdes;
- pas de drones dans les courses chronométrées;
- temps comparable entre joueurs.

Le système existant doit être branché à une interface de course.

---

# 8. Types de courses

## 8.1 Course quotidienne

- courte;
- même seed pour tous;
- 12 portes environ;
- classement quotidien;
- récompenses limitées;
- meilleur temps personnel;
- ghost.

## 8.2 Course hebdomadaire

- plus longue;
- plus difficile;
- plus grande récompense;
- environ 14 portes ou plus;
- gains supérieurs;
- classement hebdomadaire.

## 8.3 Défis privés

Un joueur peut partager un lien ou un code contenant :

- seed;
- temps à battre;
- identifiant du challenge.

Le receveur ouvre le même circuit.

Le ghost du joueur d'origine peut être affiché.

---

# 9. Classements Racing

Conserver les 3 classements décidés :

## AMIS

Joueurs défiés ou reliés via partage.

Objectif :
- rivalité personnelle;
- retour régulier;
- vantardise;
- compétition réelle.

## PAYS

Même pays.

Objectif :
- classement plus atteignable;
- fierté locale;
- podium réaliste.

## MONDIAL

Tous les joueurs.

Objectif :
- prestige;
- objectif long terme.

---

# 10. Partage et vantardise

Après un bon résultat, proposer un bouton de partage.

Exemple :

```text
NOUVEAU RECORD

00:55.742

#4 CANADA
#138 MONDE

BATS MON TEMPS
```

La carte de partage peut inclure :

- logo VOID HAULER;
- vaisseau;
- temps;
- rang pays;
- rang mondial;
- seed / circuit;
- lien ou code challenge.

Le joueur doit pouvoir dire :

> « Bats mon temps. »

---

# 11. Ghosts

Les ghosts doivent devenir une fonction importante.

Ils servent à :

- courir contre un vrai joueur sans temps réel;
- rendre le classement vivant;
- aider à comprendre où du temps est perdu;
- valider certains scores;
- créer les défis.

Données possibles du ghost :

- position;
- rotation;
- timestamp;
- collisions;
- passages de portes;
- Nitro;
- vitesse.

Éviter un format trop lourd.

---

# 12. Multijoueur asynchrone d'abord

Ne pas commencer par du temps réel.

Le multijoueur initial doit rester :

**ASYNCHRONE**

Pourquoi :

- aucun besoin d'attendre un autre joueur;
- fonctionne même avec peu de joueurs;
- beaucoup plus simple côté serveur;
- les classements restent vivants;
- les ghosts donnent déjà une impression de compétition réelle.

Le temps réel pourra venir plus tard.

---

# 13. Live Racing — phase ultérieure

Plus tard, si la base de joueurs le permet :

- 2 à 4 joueurs en direct;
- courses courtes;
- matchmaking;
- classes séparées;
- mode expérimental au départ.

Ne pas bloquer le projet actuel sur cette fonctionnalité.

---

# 14. Anti-triche Racing

Le jeu tourne en HTML5 Canvas + Capacitor.

Le client ne doit donc pas être considéré comme fiable pour les scores.

Ne pas accepter seulement :

```text
time = 52.123
```

Le serveur devrait recevoir suffisamment d'informations pour détecter les résultats impossibles.

Exemples :

- seed;
- temps total;
- temps de chaque porte;
- vitesse max observée;
- collisions;
- Nitro;
- ghost simplifié;
- ordre des portes;
- timestamp.

Vérifications possibles :

- toutes les portes franchies;
- bon ordre;
- temps intermédiaires plausibles;
- vitesse plausible;
- accélération plausible;
- pas de téléportation;
- pas de temps physiquement impossible.

Pas besoin de construire un anti-cheat militaire.

Objectif :

**empêcher la triche triviale par modification JavaScript.**

---

# 15. Classes de Racing

Le futur **Viper** sera plus performant que le Mosquito.

Il ne faut pas mettre automatiquement les deux dans le même classement compétitif.

Prévoir :

## STANDARD

Mosquito

## ELITE

Viper

## OPEN

Optionnel.

Tout vaisseau autorisé, déséquilibre accepté.

Cela évite que l'achat d'un vaisseau Elite soit perçu comme un achat de victoire.

---

# 16. Deuxième gros déblocage : MULE

Après le Mosquito et la découverte des courses, le prochain gros déblocage est :

**MULE**

La Mule débloque une nouvelle section :

# MARKET

Le Market ne doit pas vendre les ressources personnelles du joueur.

Il sert uniquement aux :

**CONTRATS DE LIVRAISON**

Les ressources / trésors récupérés par le Scout restent séparés.

---

# 17. Market — principe

Le joueur ouvre le Market et voit une liste de contrats disponibles.

Exemple :

```text
CONTRAT #1847

Livraison vers : BASE KEPLER-9
Cargaison : 3 800 unités
Destination commerciale : HAULERS' MARKET
Prime : 14 600 cr
Distance : 8,7 km
Menace pirate : ÉLEVÉE
```

La cargaison du contrat est générée par le contrat.

Elle ne provient pas de l'inventaire personnel du joueur.

---

# 18. Contrats Mule

Variables possibles :

- destination;
- distance;
- masse;
- volume;
- prime;
- menace pirate;
- densité de mines;
- fragilité;
- temps limite;
- type de cargaison;
- valeur de la cargaison;
- niveau recommandé.

---

# 19. Types de contrats

## LOCAL

- courte distance;
- petite prime;
- faible menace;
- bon pour apprendre.

## COMMERCIAL

- distance moyenne;
- cargaison importante;
- risque moyen.

## HAUTE VALEUR

- prime élevée;
- pirates fréquents;
- réparations potentielles importantes.

## BLACK ROUTE

- prime très élevée;
- menace extrême;
- longue distance;
- grosses réparations possibles;
- contenu haut niveau.

---

# 20. Risque économique de la Mule

La prime affichée n'est pas le profit réel.

Exemple :

```text
Prime : 14 600 cr
Réparation après mission : 7 000 cr
Profit réel : 7 600 cr
```

Ou :

```text
Prime : 14 600 cr
Mule détruite
Cargo perdu
Réparations majeures
```

Le joueur doit toujours se demander :

> **« Est-ce que cette livraison vaut le risque ? »**

C'est la version Mule de la cupidité.

---

# 21. Identité gameplay de la Mule

La Mule est :

- très solide;
- lourde;
- grosse;
- peu discrète;
- grosse capacité de transport;
- coûteuse à réparer;
- attirante pour les pirates.

Elle ne doit jamais devenir une version lente mais simplement meilleure du Scout.

---

# 22. Signature pirate de la Mule

La Mule doit être détectée plus facilement.

Idée de formule :

```text
menaceEffective =
contractThreat
+ cargoValueFactor
+ shipSignatureFactor
```

La Mule possède un gros `shipSignatureFactor`.

Le Mammoth encore davantage.

---

# 23. Armement de la Mule

La Mule possède des défenses.

Mais les canons tirent uniquement :

**DROIT DEVANT**

Pas de tourelle automatique.

Pas de tir omnidirectionnel.

Pour détruire :

- une mine;
- un pirate;
- un obstacle hostile;

le joueur doit manœuvrer le vaisseau entier afin d'aligner sa cible.

La mécanique importante est :

> **Tu ne vises pas avec une tourelle. Tu vises avec le vaisseau.**

---

# 24. Gameplay Mule

Le joueur doit constamment arbitrer entre :

- trajectoire directe;
- esquive;
- orientation des canons;
- protection du cargo;
- dégâts;
- carburant;
- coût futur des réparations.

La Mule doit donner une sensation de :

**camion blindé spatial**

---

# 25. Réparations Mule

Les réparations doivent être volontairement coûteuses.

Valeur exacte à équilibrer.

Option possible :

```text
Scout repair multiplier: 1.0
Mosquito repair multiplier: 1.1
Mule repair multiplier: 1.6
```

Puis :

```text
Ranger: 1.3
Viper: 1.4
Mammoth: 2.0
```

Ces valeurs sont indicatives.

À centraliser dans `src/config/balance.js`.

---

# 26. Prix de la Mule

Le prix actuel du Mule est trop faible par rapport à son nouveau rôle.

Valeur indicative :

**40 000 à 60 000 crédits**

Valeur initiale à tester :

**50 000 crédits**

La Mule doit être obtenue après le Mosquito.

Elle représente un second grand déblocage.

---

# 27. Progression générale recommandée

## Phase 1

Scout seulement.

Le joueur apprend le jeu.

## Phase 2

Mosquito devient atteignable.

Le joueur débloque Racing.

## Phase 3

Mule devient atteignable.

Le joueur débloque Market / contrats.

## Phase 4

Le joueur commence à viser les vaisseaux Elite.

---

# 28. Ne pas utiliser uniquement les crédits comme gate

Les gros vaisseaux peuvent utiliser :

**condition de progression + crédits**

Exemple :

## MOSQUITO

- condition légère de progression;
- environ 30 000 crédits.

## MULE

- progression supplémentaire;
- environ 50 000 crédits.

Objectif :

éviter qu'un joueur économise tout, ignore le reste du jeu et débloque les carrières trop vite.

---

# 29. Trois vaisseaux Elite

Les trois vaisseaux futurs :

## RANGER

Version Elite du Scout.

## VIPER

Version Elite du Mosquito.

## MAMMOTH

Version Elite de la Mule.

Ils doivent être :

- très dispendieux;
- objectifs long terme;
- environ 15 à 25 % plus performants;
- jamais complètement débarrassés des faiblesses du modèle de base.

---

# 30. Ranger

Philosophie :

**Scout professionnel**

Améliorations possibles :

- vitesse +18 %;
- accélération +15 %;
- structure +20 %;
- soute +15 %;
- rayon +20 %;
- scanner +25 %.

Forces :

- exploration;
- signaux rares;
- polyvalence;
- meilleure récupération.

Faiblesse :

- reste moins spécialisé qu'un Mammoth ou un Viper.

Condition possible avant achat :

- nombre d'extractions;
- artefacts rares;
- réputation Hauler.

---

# 31. Viper

Philosophie :

**Mosquito professionnel**

Améliorations possibles :

- vitesse max +20 %;
- accélération +25 %;
- rotation +20 %;
- recharge Nitro +20 %;
- résistance impact +10 %.

Il doit rester fragile.

Ne pas en faire un tank rapide.

Condition possible avant achat :

- médailles Or;
- podiums;
- nombre de courses;
- classement de saison.

---

# 32. Mammoth

Philosophie :

**forteresse de transport**

Améliorations possibles :

- soute +25 %;
- structure +25 %;
- puissance canon +20 %;
- portée canon +15 %;
- résistance collision +25 %.

Faiblesses conservées :

- énorme;
- lent;
- signature pirate très élevée;
- réparations extrêmement coûteuses.

Condition possible avant achat :

- nombre de contrats réussis;
- contrats Haute Valeur;
- réputation Market.

---

# 33. Prix Elite — ordre de grandeur

Valeurs indicatives :

```text
Ranger   : 250 000 cr
Mammoth  : 400 000 cr
Viper    : 500 000 cr
```

À équilibrer plus tard.

Le principe important :

**un Elite doit être un vrai objectif long terme.**

---

# 34. Déblocage Elite

Ne pas débloquer uniquement par crédits.

Exemples :

## Ranger

```text
50 extractions
10 artefacts rares
250 000 cr
```

## Mammoth

```text
30 livraisons réussies
5 contrats Haute Valeur
400 000 cr
```

## Viper

```text
10 médailles Or
3 podiums hebdomadaires
500 000 cr
```

Valeurs à ajuster.

---

# 35. Saisons Racing

Les saisons mensuelles doivent devenir un moteur de rétention.

Chaque mois :

- remise à zéro du classement saisonnier;
- nouveau classement;
- nouveaux objectifs;
- cosmétiques exclusifs.

Le joueur qui arrive plus tard peut recommencer à égalité au début d'une nouvelle saison.

---

# 36. Calcul du classement saisonnier

Décision proposée :

**N meilleurs résultats**

Plutôt que :

- somme de tous les jours;
- obligation de jouer quotidiennement.

Exemple possible :

**10 meilleurs résultats du mois**

Avantages :

- récompense la régularité;
- ne punit pas une absence;
- réduit l'avantage du grinding extrême.

Valeur exacte à définir.

---

# 37. Cosmétiques

Les cosmétiques doivent devenir une deuxième économie de long terme.

Exemples :

- coques;
- peinture;
- traînées moteur;
- badges;
- plaques;
- effets de garage.

Le plus important :

**certaines récompenses ne doivent jamais être achetables avec des crédits.**

Exemple :

```text
Saison 1 — Top 10 Canada
Coque AURORA
```

Cette coque prouve une performance.

Elle crée du prestige.

---

# 38. Crédits vs prestige

Les crédits servent à :

- carburant;
- réparations;
- upgrades;
- vaisseaux;
- remorqueur;
- progression fonctionnelle.

Les saisons / classements servent à :

- prestige;
- statut;
- collection;
- récompenses exclusives.

Cela résout le problème :

> **« Que gagne un joueur qui n'a plus besoin de crédits ? »**

---

# 39. Supporter Pack

Le Supporter Pack existe déjà côté logique.

Ne pas le mélanger avec une mécanique pay-to-win.

Il peut offrir :

- suppression des pubs;
- éléments cosmétiques;
- badge Supporter;
- thème de garage;
- autres avantages non compétitifs.

Il ne doit pas donner :

- vitesse Racing;
- dégâts;
- classement;
- meilleur vaisseau;
- avantage compétitif direct.

---

# 40. Publicités

Conserver la philosophie actuelle :

## Bannière

Discrète.

## Rewarded

Volontaire.

Cas actuels :

- remorquage sponsorisé;
- +25 % carburant après recharge passive.

Ne pas introduire d'interstitial forcé dans les nouveaux modes.

---

# 41. Publicité et Racing

Éviter :

- pub avant chaque course;
- pub après chaque course;
- pub entre les tentatives.

Le joueur doit pouvoir recommencer immédiatement.

---

# 42. Publicité et Market

Éviter également les pubs forcées.

Ne pas permettre :

- protection gratuite de cargo par pub;
- réparation gratuite illimitée;
- suppression automatique du risque.

Sinon la tension économique de la Mule disparaît.

---

# 43. Nouvelle roadmap proposée

## PRIORITÉ 0 — Correction

- vérifier l'incohérence Mule `ÉQUIP. 33/33`;
- vérifier upgrades réellement achetés;
- corriger sauvegarde / affichage si nécessaire;
- ne pas équilibrer sur une sauvegarde corrompue.

## PRIORITÉ 1 — Racing offline / local

- brancher `RaceSystem.js`;
- écran Racing;
- sélection quotidienne / hebdomadaire;
- chronométrage;
- résultats;
- médailles;
- meilleur temps local;
- Mosquito comme condition d'accès.

## PRIORITÉ 2 — Mosquito progression

- augmenter son prix;
- section Racing visible mais verrouillée;
- événement de déblocage;
- équilibrer gain Scout → achat Mosquito.

## PRIORITÉ 3 — Backend Racing

- API scores;
- stockage;
- seed;
- leaderboard;
- validation score;
- ghosts.

## PRIORITÉ 4 — Classements

- Amis;
- Pays;
- Monde;
- partage défi;
- ghost adversaire.

## PRIORITÉ 5 — Saisons

- saisons mensuelles;
- classement saison;
- récompenses;
- cosmétiques.

## PRIORITÉ 6 — Market / Mule

- augmenter prix Mule;
- écran Market;
- contrats;
- cargaison indépendante;
- destination;
- prime;
- menace;
- succès / échec.

## PRIORITÉ 7 — Combat Mule

- canons frontaux;
- mines;
- pirates;
- comportement de poursuite;
- signature Mule;
- coûts de réparation.

## PRIORITÉ 8 — Elite Ships

- Ranger;
- Viper;
- Mammoth;
- conditions;
- prix;
- classes Racing.

## PRIORITÉ 9 — Live Racing

- prototype;
- matchmaking;
- petits groupes;
- seulement après validation du mode async.

---

# 44. Architecture de données suggérée

## ShipDefinition

Ajouter / confirmer des propriétés comme :

```js
{
  id,
  name,
  career,
  tier,
  price,
  unlockRequirements,
  stats,
  repairMultiplier,
  pirateSignature,
  raceClass,
  abilities
}
```

Exemples :

```text
career:
salvage
racing
transport
```

```text
tier:
base
elite
```

---

# 45. Contrat Market — structure suggérée

```js
{
  id,
  type,
  origin,
  destination,
  cargoType,
  cargoMass,
  cargoVolume,
  rewardCredits,
  distance,
  pirateThreat,
  mineDensity,
  fragile,
  timeLimit,
  expiresAt,
  seed
}
```

Les valeurs doivent idéalement être générées de manière reproductible à partir d'une seed.

---

# 46. Résultat contrat — structure suggérée

```js
{
  contractId,
  success,
  rewardCredits,
  damageTaken,
  repairCost,
  netProfit,
  piratesDestroyed,
  minesDestroyed,
  duration
}
```

Afficher clairement :

```text
PRIME
14 600

RÉPARATIONS
-7 000

PROFIT NET
7 600
```

Cela renforce immédiatement la tension économique.

---

# 47. RaceResult — structure suggérée

```js
{
  raceId,
  seed,
  shipId,
  raceClass,
  totalTime,
  gateTimes,
  collisions,
  nitroUses,
  maxSpeed,
  ghostData,
  timestamp
}
```

Le serveur doit calculer / valider autant que possible le classement.

---

# 48. Identité joueur Racing

Pour le MVP online, préférence :

**identifiant anonyme persistant**

Exemple :

```text
playerId UUID local + serveur
displayName choisi par joueur
country
```

Éviter de forcer un compte au départ.

---

# 49. Pays

Le classement Pays doit utiliser un code pays.

Ne pas stocker l'IP si ce n'est pas nécessaire.

Le backend peut déduire le pays au moment de la requête et ne conserver que :

```text
CA
US
FR
etc.
```

---

# 50. Conservation des données

Suggestion initiale :

## Scores quotidiens

30 à 60 jours.

## Scores saisonniers

Conserver l'historique résumé.

## Ghosts

Conserver :
- saison active;
- éventuellement saison précédente;
- challenges encore actifs.

Supprimer les ghosts anciens pour limiter le stockage.

---

# 51. Critère de succès des nouveaux modes

## Racing

Le mode fonctionne si le joueur :

- recommence volontairement la même course;
- cherche à gagner quelques dixièmes;
- regarde les classements;
- partage un défi;
- revient le lendemain.

## Market

Le mode fonctionne si le joueur :

- compare les contrats;
- refuse parfois une mission trop risquée;
- regrette une mauvaise décision;
- calcule son profit après réparation;
- veut acheter le Mammoth.

---

# 52. Ce qu'il ne faut pas faire

Ne pas :

- transformer le jeu en MMO complet;
- ajouter 20 monnaies;
- mettre les trois carrières sur le joueur dès le départ;
- rendre tous les vaisseaux accessibles trop vite;
- donner aux Elite un avantage compétitif injuste;
- rendre le Market dépendant du stock Scout;
- automatiser les canons de la Mule;
- forcer des pubs entre les courses;
- réécrire le cœur Scout déjà fonctionnel;
- migrer de HTML5 simplement pour les nouvelles fonctions.

---

# 53. Expérience cible sur plusieurs jours

## Phase 1

Le joueur découvre Scout.

Il pense :

> « Je veux améliorer mon vaisseau. »

## Phase 2

Il voit Racing verrouillé.

Il pense :

> « Je veux le Mosquito. »

## Phase 3

Il achète Mosquito.

Il découvre les courses et les vrais classements.

Il pense :

> « Je veux battre ce joueur. »

## Phase 4

Il voit Market.

Il pense :

> « Je veux la Mule. »

## Phase 5

Il achète Mule.

Il découvre les contrats et la gestion du profit réel.

Il pense :

> « Je veux un Mammoth. »

## Endgame

Il poursuit :

- rang;
- saison;
- cosmétiques;
- Elite ships;
- prestige.

---

# 54. Résumé final

VOID HAULER évolue désormais autour de trois carrières :

## SCOUT / RANGER

> **Explorer. Récupérer. Être gourmand. Revenir vivant.**

## MOSQUITO / VIPER

> **Courir. Prendre des risques. Battre un vrai joueur.**

## MULE / MAMMOTH

> **Accepter un contrat. Transporter. Survivre. Calculer si le voyage valait le coût.**

Le principe commun reste toujours :

> **RISQUE CONTRE RÉCOMPENSE**

Le joueur doit découvrir ces carrières progressivement, et non toutes au départ.

Le premier gros déblocage est désormais :

**MOSQUITO → RACING LEAGUE**

Le second :

**MULE → MARKET**

Les vaisseaux Elite deviennent les objectifs long terme.

Les saisons, classements, ghosts et cosmétiques donnent ensuite une raison de revenir même lorsque les crédits ne sont plus la motivation principale.

---

# 55. Première action recommandée à Claude

Avant d'ajouter du nouveau code :

1. vérifier l'état réel du Mule et le `33/33`;
2. cartographier `RaceSystem.js`;
3. identifier les points d'intégration UI existants;
4. proposer un plan de branchement du Racing **sans modifier le cœur gameplay Scout**;
5. identifier les structures de sauvegarde à faire évoluer pour supporter :
   - carrières;
   - déblocages;
   - résultats Racing;
   - futurs contrats Market;
   - futurs Elite ships.

Ensuite seulement commencer l'implémentation.
