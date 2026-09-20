# VOID HAULER
## Plan complet du projet

**Plateforme cible :** Android  
**Genre :** Hybrid-casual / Arcade / Risk & Reward / Extraction  
**Orientation :** Portrait, jouable à une main  
**Durée cible d'une partie :** 2 à 5 minutes  
**Modèle :** Free-to-play léger, publicités facultatives, achat Supporter Pack  
**Objectif du projet :** Créer un jeu mobile simple à comprendre, immédiatement amusant, rejouable et suffisamment léger pour être développé, testé et publié rapidement.

---

# 1. Vision du jeu

## 1.1 Concept en une phrase

> Explorer une zone spatiale, attirer du butin avec un rayon tracteur, prendre de plus en plus de risques, puis revenir vivant à la station avant de tout perdre.

## 1.2 Promesse joueur

Le joueur doit pouvoir :

- comprendre le principe en moins de 30 secondes;
- jouer avec un seul doigt;
- terminer une partie en quelques minutes;
- ressentir un risque croissant pendant chaque expédition;
- améliorer son vaisseau entre les parties;
- avoir envie de faire « juste une autre run ».

## 1.3 Piliers de conception

1. **Simple à jouer**
2. **Difficile à maîtriser**
3. **Risque contre récompense**
4. **Progression visible**
5. **Sessions courtes**
6. **Pas de complexité inutile**
7. **Aucune dépendance à un serveur pour le MVP**
8. **Identité visuelle forte**
9. **Monétisation non agressive**
10. **Développement orienté données et tests**

---

# 2. Boucle principale

## 2.1 Boucle d'une expédition

1. Départ de la station
2. Exploration
3. Détection de ressources
4. Attraction du butin
5. Remplissage de la soute
6. Apparition de dangers
7. Décision : continuer ou rentrer
8. Retour à la station
9. Vente du cargo
10. Amélioration du vaisseau
11. Nouvelle expédition

## 2.2 Boucle émotionnelle

Le joueur doit passer par :

- sécurité;
- curiosité;
- accumulation;
- confiance;
- cupidité;
- danger;
- stress;
- soulagement ou perte;
- récompense;
- envie de recommencer.

---

# 3. Gameplay principal

## 3.1 Contrôle

Le jeu est conçu pour être joué en portrait avec un seul pouce.

### Option privilégiée

Le joueur touche et glisse dans la direction souhaitée.

Le vaisseau suit avec :

- accélération;
- inertie légère;
- vitesse maximale;
- effet du poids du cargo.

Le rayon tracteur fonctionne automatiquement.

## 3.2 Rayon tracteur

Le rayon tracteur est la mécanique centrale.

Il attire automatiquement les objets à portée.

Variables possibles :

- portée;
- puissance;
- nombre d'objets attirés;
- vitesse d'attraction;
- stabilité;
- consommation énergétique;
- attraction involontaire des dangers.

## 3.3 Cargo

Chaque objet possède :

- type;
- valeur;
- masse;
- volume;
- rareté;
- risque éventuel.

Plus le cargo augmente :

- plus le vaisseau ralentit;
- plus il tourne lentement;
- plus il devient vulnérable;
- plus la récompense potentielle augmente.

## 3.4 Extraction

Le joueur peut rentrer à la station quand il veut.

Une extraction réussie :

- sécurise le cargo;
- transforme le cargo en crédits;
- met à jour les records;
- fournit éventuellement des matériaux rares.

Une destruction :

- fait perdre le cargo de la run;
- conserve les améliorations permanentes;
- peut offrir une récupération partielle facultative via publicité.

---

# 4. Ressources

## 4.1 Ressources de base

### Ferraille
- très commune;
- faible valeur;
- faible masse.

### Carbone
- commune;
- utilisée dans plusieurs améliorations.

### Cristal
- peu commun;
- valeur moyenne à élevée.

### Or
- rare;
- haute valeur;
- attire éventuellement certains ennemis.

### Artefact
- très rare;
- valeur élevée;
- peut débloquer des éléments uniques.

## 4.2 Ressources futures possibles

- Iridium
- Titane
- Plasma condensé
- Matière noire
- Fragments aliens
- Technologie interdite
- Reliques anciennes

---

# 5. Objets récupérables

Le but est d'obtenir des objets visuellement intéressants, pas seulement des icônes.

Exemples :

- caisse;
- conteneur;
- morceau de satellite;
- panneau solaire;
- batterie;
- moteur;
- capsule;
- antenne;
- morceau de coque;
- cargo perdu;
- drone détruit;
- toilette spatiale;
- module scientifique;
- coffre militaire.

Certains objets peuvent être énormes et créer des situations volontairement absurdes.

---

# 6. Dangers

## 6.1 Astéroïdes

- obstacle physique;
- dégâts à l'impact;
- certains peuvent être déplacés par le rayon tracteur.

## 6.2 Mines

- attirées par erreur;
- explosent à proximité.

## 6.3 Débris instables

- peuvent entrer en collision avec le joueur;
- peuvent créer des réactions en chaîne.

## 6.4 Drones

- apparaissent progressivement;
- détectent le cargo;
- poursuivent le joueur.

## 6.5 Pirates

Pour une phase ultérieure :

- tentent de voler le cargo;
- deviennent plus agressifs selon la valeur transportée.

## 6.6 Tempêtes spatiales

Phase ultérieure :

- perturbent les contrôles;
- modifient le rayon tracteur;
- réduisent la visibilité.

---

# 7. Pression et difficulté

La difficulté doit augmenter naturellement pendant une run.

Variables :

- nombre de dangers;
- vitesse des ennemis;
- densité d'objets;
- poids transporté;
- distance de la station;
- valeur du cargo;
- temps passé dans la zone.

Le jeu ne doit pas uniquement devenir plus difficile avec le temps.

Le joueur doit aussi provoquer lui-même le danger en devenant plus gourmand.

---

# 8. Structure d'une partie type

## Début

- zone calme;
- objets communs;
- peu de dangers;
- contrôle facile.

## Milieu

- meilleure densité de ressources;
- premiers objets rares;
- premiers ennemis;
- cargo plus lourd.

## Fin

- signaux rares;
- gros butin;
- forte pression;
- trajectoire de retour plus difficile;
- décision critique : continuer ou rentrer.

---

# 9. Signal rare

Un système de signal rare doit régulièrement tenter le joueur.

Exemple :

> SIGNAL INCONNU — 580 m

Le signal peut contenir :

- gros conteneur;
- artefact;
- vaisseau abandonné;
- coffre;
- piège;
- événement aléatoire.

Le joueur ne sait pas toujours exactement ce qu'il trouvera.

---

# 10. Vaisseaux

## 10.1 Nombre MVP

3 vaisseaux suffisent pour la première version.

## 10.2 Vaisseaux MVP

### SCOUT

Vaisseau équilibré de départ.

- vitesse moyenne;
- cargo moyen;
- rayon moyen;
- blindage moyen.

### MULE

Transporteur.

- grande soute;
- lent;
- rayon puissant;
- bonne résistance.

### MOSQUITO

Vaisseau rapide.

- vitesse élevée;
- faible soute;
- très maniable;
- faible blindage.

## 10.3 Vaisseaux futurs

### MAGNET
Spécialiste du rayon tracteur.

### TANK
Très résistant.

### GHOST
Faible signature ennemie.

### DUMPSTER
Cargo gigantesque et comportement volontairement ridicule.

---

# 11. Statistiques du vaisseau

- vitesse;
- accélération;
- rotation;
- blindage;
- capacité cargo;
- masse maximale;
- portée du rayon;
- puissance du rayon;
- scanner;
- résistance aux collisions;
- signature ennemie.

---

# 12. Améliorations

## 12.1 Moteur

Améliore :

- vitesse;
- accélération.

## 12.2 Blindage

Augmente les points de vie.

## 12.3 Cargo

Augmente la capacité.

## 12.4 Scanner

Améliore :

- détection;
- portée des signaux;
- qualité des informations.

## 12.5 Rayon tracteur

Améliore :

- portée;
- force;
- vitesse.

## 12.6 Maniabilité

Améliore :

- rotation;
- réaction;
- stabilité.

---

# 13. Améliorations avec compromis

Pour éviter une progression trop linéaire, certaines améliorations doivent présenter des désavantages.

Exemple :

## Tractor MK-IV

+35 % de portée  
+20 % de puissance  
+20 % d'attraction des objets dangereux

Exemple :

## Cargo Expansion

+50 % de capacité  
-12 % de vitesse maximale

Exemple :

## Overdrive Engine

+25 % de vitesse  
-15 % de résistance aux collisions

---

# 14. Économie

## 14.1 Monnaie principale

**Crédits**

Utilisés pour :

- améliorer les vaisseaux;
- acheter de nouveaux vaisseaux;
- acheter certains modules.

## 14.2 Monnaies à éviter au lancement

Éviter :

- gems;
- diamonds;
- tokens;
- tickets;
- énergie;
- monnaie premium complexe.

Une seule monnaie principale est préférable au MVP.

---

# 15. Progression

## 15.1 Progression courte

Pendant la run :

- cargo;
- score;
- risque;
- objets rares.

## 15.2 Progression permanente

Entre les runs :

- améliorations;
- nouveaux vaisseaux;
- records;
- zones;
- cosmétiques.

## 15.3 Progression à long terme

Après le lancement :

- succès;
- collection;
- événements;
- saisons;
- missions;
- secteurs avancés.

---

# 16. Système de score

Le score peut être calculé à partir de :

- valeur du cargo;
- rareté;
- distance parcourue;
- nombre de dangers évités;
- extraction réussie;
- temps passé;
- multiplicateur de risque.

Le score ne remplace pas les crédits.

Il sert surtout aux records et classements.

---

# 17. Records

Afficher clairement :

- meilleur cargo;
- meilleure run;
- plus longue distance;
- plus gros objet récupéré;
- plus grand nombre d'objets;
- meilleure série d'extractions;
- valeur totale récupérée.

---

# 18. Événements amusants

Le jeu doit générer des situations que le joueur peut raconter ou partager.

Exemples :

- tirer un énorme satellite;
- survivre avec 1 % de vie;
- rentrer avec dix objets attachés;
- attirer accidentellement une mine;
- faire exploser plusieurs ennemis en chaîne;
- rentrer à la station à la dernière seconde.

---

# 19. Partage

Après certaines runs exceptionnelles :

> HOW DID YOU SURVIVE THIS?

Le joueur peut générer une capture contenant :

- vaisseau;
- cargo;
- score;
- statistiques;
- seed éventuelle;
- résultat.

Le partage doit être facultatif.

---

# 20. Direction artistique

## 20.1 Style

- vue du dessus;
- 2.5D;
- espace sombre;
- objets très lisibles;
- contraste élevé;
- esthétique rétro science-fiction 1978–1985;
- effets modernes;
- interface minimaliste.

## 20.2 Palette générale

À définir lors du prototype.

Direction :

- noir;
- bleu profond;
- gris métallique;
- touches orange;
- touches rouges pour les dangers;
- couleurs distinctes pour les ressources.

## 20.3 Vaisseaux

Silhouettes immédiatement reconnaissables.

La lecture visuelle est plus importante que le réalisme.

---

# 21. Interface

## Écran de jeu

Afficher uniquement :

- barre de vie;
- jauge cargo;
- valeur actuelle du cargo;
- distance de la station;
- indicateur de signal;
- bouton pause.

Éviter de couvrir l'écran.

## Écran de résultat

Afficher :

- cargo récupéré;
- crédits;
- record;
- nouveaux objets;
- bouton améliorer;
- bouton repartir.

---

# 22. Audio

## Musique

- ambiance spatiale rythmée;
- légère au départ;
- intensité progressive;
- pas de musique trop envahissante.

## Effets sonores

- attraction;
- ramassage;
- collision;
- bouclier;
- drone;
- alerte;
- signal rare;
- docking;
- extraction;
- vente.

L'audio doit contribuer fortement à la sensation de récompense.

---

# 23. Vibrations

Utiliser avec parcimonie :

- collision;
- gros objet récupéré;
- destruction;
- docking;
- signal rare.

Option désactivable.

---

# 24. Tutoriel

Le tutoriel doit être intégré dans la première partie.

## Étape 1

> Glisse pour déplacer ton vaisseau.

## Étape 2

> Approche-toi du cargo.

## Étape 3

Le rayon tracteur récupère automatiquement l'objet.

## Étape 4

> Retourne à la station pour vendre ton cargo.

Durée cible : moins de 60 secondes.

---

# 25. Première expérience

La première session doit permettre au joueur de :

1. déplacer le vaisseau;
2. récupérer un objet;
3. voir le cargo augmenter;
4. retourner à la station;
5. gagner des crédits;
6. acheter une amélioration;
7. repartir.

Le joueur doit comprendre toute la boucle principale très rapidement.

---

# 26. Monétisation

## 26.1 Publicité récompensée

Uniquement facultative.

### Après une défaite

> Récupérer 50 % du cargo

### Après une victoire

> Bonus de vente x1.5

## 26.2 Publicités forcées

À éviter au lancement.

## 26.3 Supporter Pack

Prix indicatif :

**4,99 $ CAD**

Contenu possible :

- suppression des publicités;
- skin exclusif;
- badge;
- thème de station;
- soutien au développeur.

---

# 27. Ce qu'il ne faut pas mettre dans le MVP

- multijoueur;
- clans;
- chat;
- PvP;
- MMO;
- monde ouvert gigantesque;
- compte obligatoire;
- arbre technologique immense;
- scénario complexe;
- 100 vaisseaux;
- abonnement;
- battle pass;
- marketplace;
- système de crafting profond;
- économie serveur.

---

# 28. MVP

## Gameplay

- déplacement;
- inertie;
- rayon tracteur;
- cargo;
- masse;
- collisions;
- dégâts;
- station;
- extraction;
- vente;
- crédits;
- upgrades.

## Contenu

- 1 secteur;
- 3 vaisseaux;
- 5 ressources;
- environ 10 types de débris;
- 2 dangers;
- 1 type d'ennemi;
- 1 signal rare.

## Interface

- menu;
- HUD;
- résultat;
- garage;
- upgrades;
- paramètres.

---

# 29. Prototype

Avant de créer le vrai contenu, construire un prototype extrêmement simple.

Graphismes temporaires :

- cercle = joueur;
- carrés = cargo;
- triangle = danger;
- gros cercle = station.

Le prototype doit répondre à une seule question :

> Est-ce amusant de ramasser de plus en plus d'objets et d'essayer de revenir vivant?

Si non, modifier ou abandonner le concept avant de produire le contenu.

---

# 30. Critères de validation du prototype

Le prototype est prometteur si :

- un joueur comprend sans longue explication;
- les contrôles sont agréables;
- ramasser des objets procure une satisfaction immédiate;
- le poids change réellement la conduite;
- le joueur hésite naturellement entre continuer et rentrer;
- perdre du cargo donne envie de recommencer;
- les runs restent différentes.

---

# 31. Technologie

## Option recommandée

### Godot

Avantages :

- gratuit;
- léger;
- très adapté à un jeu 2D/2.5D;
- export Android;
- bonne vitesse d'itération.

## Alternative

### Unity

Avantages :

- énorme écosystème;
- nombreux plugins;
- publicité et analytics très bien supportés.

Inconvénient :

- projet plus lourd;
- complexité supérieure pour un petit jeu.

---

# 32. Architecture logicielle

Séparer les systèmes.

## GameManager

Gère :

- état de la partie;
- départ;
- fin;
- score.

## PlayerController

Gère :

- mouvement;
- vitesse;
- rotation;
- dégâts.

## TractorSystem

Gère :

- détection;
- attraction;
- récupération.

## CargoSystem

Gère :

- capacité;
- masse;
- valeur.

## SpawnManager

Gère :

- ressources;
- dangers;
- ennemis.

## EconomyManager

Gère :

- crédits;
- vente;
- upgrades.

## SaveManager

Gère :

- progression locale;
- options;
- statistiques.

## AudioManager

Gère :

- musique;
- SFX;
- volume.

---

# 33. Sauvegarde

Pour le MVP :

- sauvegarde locale;
- format JSON ou système natif;
- aucun compte obligatoire.

Sauvegarder :

- crédits;
- vaisseaux;
- upgrades;
- records;
- options;
- progression.

Une sauvegarde cloud peut venir plus tard.

---

# 34. Génération des secteurs

Le secteur peut être semi-procédural.

Définir :

- seed;
- densité;
- ressources;
- dangers;
- points d'intérêt;
- zones rares.

Avantages :

- rejouabilité;
- peu de contenu manuel;
- parties différentes.

---

# 35. Spawn dynamique

La densité du jeu dépend de :

- distance de la station;
- valeur du cargo;
- durée de la run;
- niveau du joueur.

Éviter les vagues trop artificielles.

---

# 36. Ennemi MVP

## Drone Scavenger

Comportement :

1. patrouille;
2. détecte le joueur;
3. approche;
4. attaque;
5. abandonne si le joueur s'éloigne suffisamment.

Aucune IA complexe requise.

---

# 37. Station

La station est :

- point de départ;
- point d'extraction;
- garage;
- boutique;
- centre d'amélioration.

Elle doit être visible ou facilement localisable.

---

# 38. Secteurs futurs

## Scrap Belt

Zone de départ.

## Graveyard

Épaves gigantesques.

## Red Zone

Zone très dangereuse.

## Crystal Field

Cristaux rares.

## Black Sector

Zone presque sans lumière.

## Forbidden Space

Technologie alien.

---

# 39. Missions

Pas nécessaires au MVP.

Plus tard :

- récupérer X objets;
- atteindre une valeur donnée;
- revenir sans dégâts;
- extraire un artefact;
- survivre X minutes;
- détruire X drones.

---

# 40. Défis quotidiens

Après le lancement :

- même seed pour tous;
- vaisseau imposé;
- objectif spécifique;
- classement quotidien.

Très utile pour la rejouabilité.

---

# 41. Classements

Phase ultérieure.

Catégories :

- score quotidien;
- score hebdomadaire;
- plus gros cargo;
- meilleure série.

Utiliser un service externe plutôt que développer une infrastructure complète.

---

# 42. Succès

Exemples :

## Greedy
Revenir avec une soute à 100 %.

## Barely Alive
Extraire avec moins de 5 % de vie.

## Hoarder
Récupérer 50 objets en une run.

## Nope
Détecter un signal rare et rentrer sans aller le voir.

## Worth It
Récupérer un artefact après avoir perdu plus de 80 % de vie.

---

# 43. Analytics

Mesurer au minimum :

- lancement du jeu;
- début de run;
- fin de run;
- cause de mort;
- durée;
- valeur cargo;
- extraction;
- upgrades;
- vaisseau utilisé;
- publicité acceptée/refusée;
- progression.

---

# 44. KPI importants

Après publication :

- taux de complétion du tutoriel;
- D1 retention;
- D7 retention;
- nombre moyen de runs;
- durée moyenne d'une run;
- taux d'extraction;
- taux de mort;
- nombre d'améliorations;
- taux de publicité volontaire;
- taux de désinstallation.

---

# 45. Équilibrage

Le joueur doit gagner assez souvent pour progresser.

Mais il doit régulièrement penser :

> J'aurais dû rentrer plus tôt.

Cible initiale à tester :

- extraction réussie : environ 65 à 80 %;
- mort : environ 20 à 35 %.

Ces valeurs ne sont pas des règles finales.

Les données réelles décideront.

---

# 46. Difficulté

La difficulté doit dépendre principalement :

- des décisions du joueur;
- de sa cupidité;
- de sa distance;
- de son cargo.

Éviter les morts arbitraires.

---

# 47. Accessibilité

Prévoir :

- taille des textes;
- vibrations désactivables;
- contraste;
- volume séparé musique/SFX;
- mode gaucher si nécessaire;
- tutoriel rejouable.

---

# 48. Performance Android

Objectif :

- 60 FPS sur téléphones moyens;
- faible consommation mémoire;
- chargements courts;
- application raisonnablement petite.

Limiter :

- particules inutiles;
- textures gigantesques;
- shaders coûteux;
- physique excessive.

---

# 49. Compatibilité

Définir une version Android minimale raisonnable.

Tester :

- téléphones Samsung;
- Pixel;
- appareils milieu de gamme;
- petits écrans;
- grands écrans.

---

# 50. Production des assets

## Vaisseaux

- concept;
- silhouette;
- sprite/modèle;
- animations;
- effets moteur;
- effets de dégâts.

## Ressources

Créer un kit modulaire.

## Interface

Créer tôt un mini design system :

- boutons;
- panneaux;
- typographie;
- icônes;
- jauges.

---

# 51. Roadmap de développement

## Phase 0 — Concept

Livrables :

- document de vision;
- mécanique principale;
- références visuelles;
- contraintes techniques.

## Phase 1 — Prototype

Construire :

- déplacement;
- attraction;
- cargo;
- station;
- retour;
- mort.

Aucun beau graphisme requis.

## Phase 2 — Vertical Slice

Ajouter :

- vrai vaisseau;
- vrai HUD;
- audio;
- upgrades;
- ennemis;
- ressources;
- environnement.

Le jeu doit ressembler à une vraie version miniature du produit final.

## Phase 3 — MVP

Ajouter :

- 3 vaisseaux;
- économie;
- progression;
- tutoriel;
- sauvegarde;
- paramètres;
- monétisation.

## Phase 4 — Alpha

Tester :

- bugs;
- progression;
- économie;
- contrôles;
- difficulté.

## Phase 5 — Beta fermée

Distribuer à un petit groupe.

Observer :

- compréhension;
- plaisir;
- répétition;
- frustrations.

## Phase 6 — Soft Launch

Publier dans une région ou auprès d'un groupe limité si possible.

Mesurer les données.

## Phase 7 — Publication

Google Play.

## Phase 8 — Post-launch

Améliorer selon les données.

---

# 52. Backlog MVP

## Priorité P0

- mouvement;
- rayon tracteur;
- collecte;
- cargo;
- station;
- extraction;
- mort;
- crédits;
- sauvegarde.

## Priorité P1

- upgrades;
- ennemis;
- signaux rares;
- tutoriel;
- audio;
- HUD.

## Priorité P2

- 3 vaisseaux;
- achievements;
- analytics;
- rewarded ads;
- supporter pack.

## Priorité P3

- partage;
- défis;
- nouveaux secteurs;
- leaderboards.

---

# 53. Organisation du projet

Recommandation :

## À FAIRE

Toutes les tâches prêtes.

## EN COURS

Une seule tâche principale à la fois.

## TEST

Fonction terminée, en validation.

## TERMINÉ

Acceptée.

Tags :

- `[GAMEPLAY]`
- `[UI]`
- `[ART]`
- `[AUDIO]`
- `[BUG]`
- `[TECH]`
- `[BALANCE]`
- `[MONETIZATION]`

---

# 54. Définition de terminé

Une fonctionnalité est terminée si :

- elle fonctionne;
- elle ne bloque pas une autre mécanique;
- elle est testée sur appareil;
- elle sauvegarde correctement si nécessaire;
- elle ne génère pas d'erreur importante;
- elle respecte l'expérience utilisateur prévue.

---

# 55. Tests

## Tests gameplay

- collisions;
- traction;
- masse;
- extraction;
- destruction.

## Tests appareils

- plusieurs résolutions;
- téléphones lents;
- différentes versions Android.

## Tests progression

- nouvelle partie;
- sauvegarde;
- reprise;
- upgrades;
- changements de vaisseau.

---

# 56. Risques

## Risque 1

La mécanique n'est pas suffisamment amusante.

### Réponse

Prototype immédiat avant production artistique.

## Risque 2

Le scope augmente.

### Réponse

Tout ce qui n'améliore pas directement la boucle principale est reporté.

## Risque 3

Le jeu devient répétitif.

### Réponse

Procédural, signaux rares, objets variés, builds.

## Risque 4

Monétisation nuisible.

### Réponse

Publicité facultative seulement.

## Risque 5

Performances faibles.

### Réponse

Tester sur appareil moyen dès le prototype.

---

# 57. Page Google Play

Préparer :

- icône;
- screenshots;
- feature graphic;
- description courte;
- description longue;
- vidéo facultative;
- politique de confidentialité.

---

# 58. Nom

Nom de travail :

# VOID HAULER

Alternatives potentielles :

- Space Hauler
- Salvage Run
- Void Salvage
- Scrap Runner
- Deep Haul
- Last Haul
- Cargo Zero
- Black Hauler

Le nom définitif doit être vérifié avant publication.

---

# 59. Pitch marketing

> Venture into the void. Grab everything you can. Get back alive.

Version française :

> Entre dans le vide. Ramasse tout ce que tu peux. Reviens vivant.

---

# 60. Icône

Concept :

- vaisseau central;
- gros objet attiré;
- faisceau visible;
- fond spatial sombre;
- contraste fort.

L'icône doit rester lisible en très petite taille.

---

# 61. Screenshots Google Play

## Screenshot 1

**GRAB EVERYTHING**

Vaisseau attirant plusieurs objets.

## Screenshot 2

**HOW GREEDY ARE YOU?**

Cargo presque plein.

## Screenshot 3

**GET BACK ALIVE**

Vaisseau poursuivi.

## Screenshot 4

**UPGRADE YOUR SHIP**

Garage.

## Screenshot 5

**ONE MORE RUN**

Écran de résultat.

---

# 62. Stratégie de lancement

## Avant lancement

- page Google Play;
- petite vidéo;
- captures;
- communauté limitée;
- tests fermés.

## Lancement

- version stable;
- aucune grosse promesse;
- observer les retours.

## Après lancement

Prioriser :

1. bugs;
2. contrôles;
3. rétention;
4. équilibrage;
5. nouveau contenu.

---

# 63. Objectif réaliste

Le projet n'a pas besoin de devenir un énorme succès mondial.

Objectif intéressant :

- jeu terminé;
- bonnes notes;
- communauté active;
- 25 000 à 100 000 installations;
- revenus suffisants pour financer les mises à jour;
- base réutilisable pour d'autres projets.

---

# 64. Règle fondamentale du projet

Chaque nouvelle fonctionnalité doit répondre à au moins une question :

- rend-elle les runs plus amusantes?
- augmente-t-elle le risque?
- augmente-t-elle la satisfaction?
- améliore-t-elle la rejouabilité?
- rend-elle la progression plus intéressante?

Si la réponse est non :

**ne pas l'ajouter au MVP.**

---

# 65. Version 1.0 proposée

## Inclus

- 1 secteur principal;
- 3 vaisseaux;
- 5 ressources;
- 10+ objets récupérables;
- 2 dangers;
- 1 ennemi;
- signaux rares;
- upgrades;
- records;
- tutoriel;
- sauvegarde;
- musique/SFX;
- rewarded ads;
- Supporter Pack.

## Non inclus

- multijoueur;
- clans;
- PvP;
- histoire complexe;
- battle pass;
- crafting avancé;
- économie serveur.

---

# 66. Version 1.1

Selon les résultats :

- nouveau vaisseau;
- nouvel ennemi;
- nouvelles ressources;
- nouveaux objets;
- équilibrage.

---

# 67. Version 1.2

Possibilités :

- deuxième secteur;
- défis quotidiens;
- succès;
- événements spéciaux.

---

# 68. Vision à plus long terme

Si le jeu trouve son public :

- secteurs multiples;
- factions;
- épaves gigantesques;
- événements saisonniers;
- vaisseaux rares;
- défis mondiaux;
- leaderboards;
- bosses;
- anomalies spatiales.

Le cœur du jeu doit néanmoins rester :

> partir, ramasser, prendre un risque, revenir.

---

# 69. Premier objectif de développement

Ne pas commencer par :

- le menu;
- les skins;
- la boutique;
- le logo;
- les achievements.

Commencer par :

1. un cercle représentant le vaisseau;
2. quelques objets;
3. un rayon tracteur;
4. une soute;
5. une station;
6. une possibilité de mourir;
7. un bouton recommencer.

Puis jouer.

---

# 70. Question décisive

Après les premières sessions de prototype :

> Est-ce que j'ai envie de refaire une partie alors que je n'ai encore presque aucun contenu?

Si la réponse est oui :

**le projet mérite d'être développé.**

Si la réponse est non :

**modifier la mécanique avant d'ajouter du contenu.**

---

# Résumé exécutif

VOID HAULER est conçu comme un projet mobile à scope contrôlé.

Sa force ne repose pas sur la quantité de contenu, mais sur une boucle très précise :

**collecter → devenir gourmand → prendre un risque → extraire → améliorer → recommencer.**

Le MVP doit rester suffisamment petit pour permettre des itérations rapides.

La priorité absolue est de valider la sensation de pilotage, le rayon tracteur, la masse du cargo et la décision de rentrer ou de continuer.

Tout le reste vient après.
