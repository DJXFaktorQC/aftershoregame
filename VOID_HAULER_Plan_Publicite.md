VOID HAULER — PLAN DE MONÉTISATION PUBLICITAIRE

Plateforme : Android
Fournisseur recommandé : Google AdMob

OBJECTIF
Monétiser VOID HAULER sans rendre les publicités envahissantes et sans interrompre artificiellement les parties.

==================================================
1. FOURNISSEUR PUBLICITAIRE
==================================================

Fournisseur recommandé :
GOOGLE ADMOB

Pourquoi :
- intégration Android mature;
- bannières publicitaires;
- Rewarded Ads plein écran;
- compatible Google Play;
- Google UMP pour le consentement;
- statistiques de revenus;
- possibilité d'ajouter AdMob Mediation plus tard.

VERSION 1.0 :
- AdMob seulement;
- bannières;
- Rewarded Ads;
- aucun interstitiel forcé;
- aucune publicité au démarrage du jeu;
- aucune publicité automatique entre deux parties.

==================================================
2. BANNIÈRE PUBLICITAIRE
==================================================

Format prévu :
320 x 50

VOID HAULER possède déjà un espace réservé dans le bas de l'écran.

ÉCRANS AVEC BANNIÈRE :

- Menu principal : OUI
- Garage : OUI
- Gameplay : OUI
- Records : OUI
- Options : OUI
- Résultats d'expédition : OUI

ÉCRANS SANS BANNIÈRE :

- Introduction BD
- Tutoriel initial
- Écrans de consentement
- Séquences narratives importantes

RÈGLES :

La bannière doit :
- rester dans son espace réservé;
- ne jamais recouvrir le gameplay;
- être séparée des boutons;
- ne jamais provoquer de déplacement soudain de l'interface;
- ne pas être placée près d'une zone fréquemment touchée.

Pour la première version, conserver le 320 x 50 fixe.

Une bannière adaptative AdMob pourra être évaluée plus tard.

==================================================
3. REWARDED ADS
==================================================

Les Rewarded Ads sont des publicités plein écran volontairement demandées par le joueur.

VOID HAULER utilisera principalement deux Rewarded Ads :

1. Remorquage d'urgence
2. Compléter le carburant de 75 % à 100 %

Aucune publicité Rewarded ne doit démarrer automatiquement.

==================================================
4. REMORQUAGE D'URGENCE
==================================================

DÉCLENCHEUR :

CARBURANT = 0

Le vaisseau est immobilisé dans l'espace.

ÉCRAN :

PANNE SÈCHE

Ton réservoir est vide.
Tu es immobilisé dans le secteur.

OPTION 1 :

REMORQUAGE SPONSORISÉ
Regarder une publicité

RÉCOMPENSE :
Retour immédiat à la station gratuitement.

OPTION 2 :

UTILISER LE REMORQUEUR EN RÉSERVE

Le joueur doit avoir acheté son remorquage AVANT l'expédition.

Prix :
10 000 crédits

Recommandation :
Maximum 1 remorquage en réserve.

Le remorquage est consommé lors de son utilisation.

OPTION 3 :

ABANDONNER L'EXPÉDITION

Utilisé si :
- aucune publicité n'est disponible;
- aucun remorqueur n'a été acheté.

Les règles concernant la perte du cargo peuvent être définies dans l'équilibrage.

FRÉQUENCE :

Maximum 1 remorquage sponsorisé par expédition.

==================================================
5. POURQUOI ACHETER UN REMORQUEUR À 10 000 CRÉDITS ?
==================================================

Le Rewarded Ad est gratuit en crédits mais :
- nécessite Internet;
- nécessite qu'une publicité soit disponible;
- prend du temps.

Le remorqueur acheté :
- fonctionne hors ligne;
- est immédiat;
- ne nécessite aucune publicité;
- garantit le retour.

Le remorqueur agit donc comme une assurance.

==================================================
6. RECHARGE PASSIVE DU CARBURANT
==================================================

Le carburant est normalement payé en crédits.

Cependant, lorsque le joueur quitte le jeu pendant plusieurs heures, le vaisseau se recharge progressivement.

Recharge gratuite maximale :
75 %

EXEMPLE :

Le joueur quitte avec 20 %.

Après plusieurs heures :
75 %

Le joueur quitte avec 90 %.

Au retour :
90 %

Le système ne doit jamais réduire le carburant.

==================================================
7. REWARDED AD — CARBURANT 75 % → 100 %
==================================================

Lorsque le joueur revient après une longue absence et que la recharge passive a atteint 75 % :

Afficher :

RECHARGE PASSIVE TERMINÉE

Réservoir : 75 %

COMPLÉTER LE PLEIN GRATUITEMENT
Regarder une publicité
+25 % carburant

Autre choix :

CONTINUER À 75 %

Le joueur peut également payer normalement le carburant manquant.

RÈGLE :

Maximum 1 publicité +25 % par cycle de recharge hors ligne.

Après la publicité :

CARBURANT = 100 %

Sauvegarder immédiatement.

==================================================
8. ÉCONOMIE DU CARBURANT
==================================================

Règle principale :

LE CARBURANT SE PAIE EN CRÉDITS.

La recharge gratuite après absence ne doit pas remplacer l'économie du carburant.

Les deux avantages gratuits sont :

1. Recharge passive jusqu'à 75 %
2. Publicité volontaire pour obtenir les 25 % restants

Un joueur actif qui enchaîne plusieurs expéditions continue donc à acheter son carburant.

==================================================
9. PUBLICITÉS À NE PAS UTILISER
==================================================

INTERSTITIEL AUTOMATIQUE :
NON

Ne jamais afficher automatiquement une publicité :
- après une partie;
- avant une partie;
- après une mort;
- dans le garage;
- toutes les X minutes.

APP OPEN AD :
NON

Ne pas afficher une publicité lorsque le joueur ouvre le jeu.

REWARDED INTERSTITIAL AUTOMATIQUE :
NON

NATIVE ADS :
Pas nécessaire pour le lancement.

==================================================
10. UNITÉS ADMOB
==================================================

Créer des unités distinctes.

BANNIÈRES :

vh_banner_gameplay_android

vh_banner_menu_android

REWARDED :

vh_rewarded_emergency_tow_android

vh_rewarded_fuel_topup_android

Cela permet de mesurer séparément :
- impressions;
- revenus;
- eCPM;
- taux de complétion;
- utilisation de chaque mécanique.

==================================================
11. PRÉCHARGEMENT DES PUBLICITÉS
==================================================

REMORQUAGE :

Précharger une Rewarded Ad au début de chaque expédition.

Ne pas attendre la panne pour commencer le chargement.

CARBURANT :

Précharger la publicité +25 % lorsque le jeu détecte que la recharge hors ligne est terminée.

==================================================
12. ATTRIBUTION DES RÉCOMPENSES
==================================================

IMPORTANT :

Ne jamais donner la récompense :
- lorsque le joueur clique;
- lorsque la publicité démarre;
- simplement parce qu'elle s'affiche.

Donner la récompense uniquement lorsque le SDK AdMob confirme :

REWARD EARNED

REMORQUAGE :

Après confirmation :
1. marquer le remorquage comme utilisé;
2. retourner le joueur à la station;
3. sauvegarder;
4. continuer le jeu.

CARBURANT :

Après confirmation :
1. carburant = 100 %;
2. bonus marqué comme utilisé;
3. sauvegarder;
4. rafraîchir l'interface.

==================================================
13. PROTECTION CONTRE LES DOUBLES RÉCOMPENSES
==================================================

Créer un identifiant pour chaque récompense.

Exemples :

tow_<expedition_id>

fuel_topup_<offline_cycle_id>

Avant d'accorder une récompense :
1. vérifier qu'elle n'a pas déjà été utilisée;
2. donner la récompense;
3. sauvegarder immédiatement.

==================================================
14. AUCUNE PUBLICITÉ DISPONIBLE
==================================================

Une publicité peut être indisponible à cause :
- du réseau;
- d'AdMob;
- du pays;
- du consentement;
- d'un problème de chargement.

Le joueur ne doit jamais rester bloqué.

PANNE SÈCHE :

Solutions :
- remorqueur en réserve;
- abandonner l'expédition.

CARBURANT 75 % :

Solutions :
- partir avec 75 %;
- payer le carburant manquant.

==================================================
15. TESTS ADMOB
==================================================

Pendant le développement, utiliser uniquement les publicités de test.

BANNIÈRE TEST ANDROID :

ca-app-pub-3940256099942544/9214589741

REWARDED TEST ANDROID :

ca-app-pub-3940256099942544/5224354917

Ne jamais utiliser ses vraies publicités pour effectuer des tests répétés.

==================================================
16. CONSENTEMENT
==================================================

Intégrer :

Google User Messaging Platform
UMP

Ordre recommandé :

1. démarrage du jeu;
2. vérifier si un consentement est requis;
3. afficher le formulaire si nécessaire;
4. obtenir le statut;
5. initialiser les publicités;
6. charger AdMob.

Ajouter éventuellement dans Options :

CONFIDENTIALITÉ / CHOIX PUBLICITAIRES

==================================================
17. GOOGLE PLAY — DATA SAFETY
==================================================

AdMob collecte certaines données techniques.

La section Data Safety du Google Play Store doit donc être remplie correctement.

Ne pas déclarer automatiquement :

"Aucune donnée collectée"

simplement parce que VOID HAULER n'a pas de comptes utilisateurs.

Consulter la documentation officielle du Google Mobile Ads SDK au moment de remplir la déclaration.

==================================================
18. POLITIQUE DE CONFIDENTIALITÉ
==================================================

Créer une page Web publique comprenant :

- VOID HAULER;
- nom de l'éditeur;
- données utilisées;
- utilisation de Google AdMob;
- publicité;
- consentement;
- contact;
- droits de confidentialité;
- date de dernière modification.

Lien présent :
- sur Google Play;
- idéalement dans Options.

==================================================
19. APP-ADS.TXT
==================================================

Prévoir un domaine Web développeur.

Étapes :

1. ajouter le site développeur dans Google Play;
2. créer app-ads.txt;
3. ajouter la ligne fournie par AdMob;
4. publier à la racine du domaine;
5. attendre la validation AdMob.

Exemple :

https://monsite.com/app-ads.txt

==================================================
20. MÉDIATION
==================================================

VERSION 1.0 :

ADMOB SEULEMENT

Ne pas compliquer le projet avec plusieurs réseaux publicitaires au lancement.

Plus tard :

AdMob Mediation pourra permettre d'ajouter :
- d'autres réseaux;
- davantage d'inventaire;
- éventuellement un meilleur eCPM.

À considérer uniquement lorsque VOID HAULER aura suffisamment d'utilisateurs.

==================================================
21. ANALYTICS PUBLICITAIRES
==================================================

Événements recommandés :

BANNIÈRE :

ad_banner_loaded
ad_banner_impression
ad_banner_failed

REWARDED :

rewarded_offer_shown
rewarded_loaded
rewarded_started
rewarded_completed
rewarded_dismissed
rewarded_failed

REMORQUAGE :

tow_offer_shown
tow_by_ad
tow_by_reserve
tow_abandoned

CARBURANT :

offline_recharge_completed
fuel_topup_offer_shown
fuel_topup_by_ad
fuel_topup_paid
fuel_departed_at_75

==================================================
22. KPI
==================================================

BANNIÈRES :

- impressions;
- fill rate;
- eCPM;
- revenu par utilisateur.

REWARDED :

- nombre d'offres;
- taux d'acceptation;
- taux de complétion;
- eCPM;
- revenu par publicité.

GAMEPLAY :

Surveiller :
- durée des sessions;
- nombre d'expéditions;
- abandon;
- rétention D1;
- rétention D7.

==================================================
23. ARCHITECTURE RECOMMANDÉE
==================================================

Créer un service central :

AdManager

Fonctions :

initialize()

requestConsent()

loadMenuBanner()

loadGameplayBanner()

hideBanner()

preloadEmergencyTowAd()

showEmergencyTowAd()

preloadFuelTopupAd()

showFuelTopupAd()

isEmergencyTowReady()

isFuelTopupReady()

dispose()

Le gameplay ne doit pas gérer directement AdMob.

==================================================
24. ÉTATS REWARDED
==================================================

NOT_LOADED

LOADING

READY

SHOWING

REWARDED

FAILED

Une seule publicité plein écran peut être affichée à la fois.

==================================================
25. ORDRE D'INTÉGRATION
==================================================

1. Créer compte AdMob
2. Ajouter VOID HAULER
3. Intégrer Google Mobile Ads SDK
4. Intégrer Google UMP
5. Intégrer bannière 320 x 50
6. Tester avec IDs officiels
7. Créer AdManager
8. Intégrer Rewarded remorquage
9. Intégrer Rewarded carburant
10. Gérer les erreurs
11. Ajouter anti-double-récompense
12. Ajouter analytics
13. Tester hors ligne
14. Créer politique de confidentialité
15. Préparer Data Safety
16. Configurer app-ads.txt
17. Installer les véritables Ad Unit IDs pour la production

==================================================
26. TESTS À FAIRE
==================================================

Tester :

- bannière disponible;
- bannière indisponible;
- rewarded disponible;
- rewarded indisponible;
- fermeture anticipée;
- publicité complétée;
- perte réseau;
- retour dans l'application;
- panne hors ligne;
- remorqueur disponible;
- aucun remorqueur;
- recharge 75 %;
- reward carburant;
- redémarrage après récompense;
- double callback;
- sauvegarde.

==================================================
27. PHILOSOPHIE PUBLICITAIRE DE VOID HAULER
==================================================

La bannière peut être présente, mais elle ne doit jamais gêner.

Les publicités plein écran doivent toujours être volontaires.

Le joueur doit savoir exactement :

POURQUOI IL REGARDE LA PUBLICITÉ

et

CE QU'IL OBTIENT EN ÉCHANGE.

==================================================
28. CONFIGURATION VERSION 1.0
==================================================

Fournisseur :
Google AdMob

Bannière :
OUI

Format :
320 x 50

Gameplay :
OUI, footer isolé

Menus :
OUI

Intro :
NON

Tutoriel :
NON

Rewarded remorquage :
OUI

Rewarded carburant :
OUI

Interstitial :
NON

App Open :
NON

Médiation :
NON au lancement

Consentement :
Google UMP

Remorqueur réserve :
10 000 crédits

Remorquage sponsorisé :
Maximum 1 par expédition

Recharge +25 % sponsorisée :
Maximum 1 par cycle hors ligne

==================================================
28b. SUPPORTER PACK
==================================================

Prix indicatif :
4,99 $ CAD — achat unique

CE QU'IL RETIRE :

La bannière publicitaire, sur tous les écrans.

C'est la seule publicité subie du jeu : celle qu'on n'a pas demandée et qui
prend 6 % de la hauteur d'écran en permanence. La retirer est le motif
d'achat principal.

CE QU'IL AMÉLIORE :

Recharge hors ligne portée de 75 % à 100 %.
Vitesse de recharge doublée.

Le joueur qui soutient le jeu revient prêt à repartir : pas de détour par la
station-service, pas de publicité à regarder pour compléter le plein.

CE QU'IL NE TOUCHE PAS :

Les publicités récompensées restent disponibles :

- remorquage d'urgence en panne sèche;
- complément de carburant (sans objet, la recharge étant déjà à 100 %).

Ce sont des publicités VOLONTAIRES. Le joueur les regarde parce qu'il en tire
quelque chose au moment où il en a besoin. Les retirer appauvrirait le pack
au lieu de l'enrichir : un joueur en panne sèche sans remorqueur perdrait sa
seule porte de sortie gratuite.

RÈGLE ABSOLUE :

AUCUN AVANTAGE DE JEU.

Pas de vaisseau plus rapide, pas de soute plus grande, pas de coque plus
solide. Le pack achète du confort et du soutien, jamais de la puissance.

Un avantage de jeu casserait la courbe de cupidité sur laquelle repose tout
l'équilibrage, et transformerait un achat de soutien en pay-to-win.

QUAND LE PROPOSER :

Pas au premier lancement.

Après la dixième extraction réussie, une seule fois, refusable
définitivement. Le joueur doit avoir montré qu'il aime le jeu avant qu'on lui
demande de le soutenir.

==================================================
29. MODÈLE PUBLICITAIRE FINAL
==================================================

VOID HAULER utilisera trois mécanismes :

1. BANNIÈRE DISCRÈTE

Revenu passif pendant l'utilisation normale.

2. REMORQUAGE SPONSORISÉ

Le joueur est en panne.
Il choisit volontairement une publicité pour rentrer gratuitement.

3. COMPLÉMENT DE CARBURANT SPONSORISÉ

Après plusieurs heures d'absence :
75 % de carburant gratuit.

Le joueur peut regarder une publicité pour recevoir les 25 % restants.

Aucune publicité plein écran forcée.

Aucune publicité automatique entre les expéditions.

Aucune publicité au démarrage du jeu.

OBJECTIF :

Monétiser VOID HAULER sans donner au joueur l'impression que le jeu existe uniquement pour lui montrer des publicités.