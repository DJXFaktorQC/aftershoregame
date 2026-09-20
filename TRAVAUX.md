# AFTERSHORE — travaux

État au 31 août 2026. Le jeu est publié sur
[itch.io](https://if451games.itch.io/aftershore) et sur
[aftershoregame.com](https://aftershoregame.com).

Deux listes : ce qui est dû (dettes), et ce qui reste à construire.
Chaque entrée dit **pourquoi** elle compte — sans ça une liste devient un
inventaire qu'on ne relit jamais.

---

## DETTES — à régler avant d'ajouter du neuf

### 1. ~~Options de développement visibles en public~~ ✅ 31 août
Réglé. `src/config/build.js` porte `DEV_TOOLS`, basculé à `false` par les
scripts de livraison. Masque le mode démo, la maquette de bannière **et** les
crochets d'URL — ces derniers laissaient `?credits=99999` donner une fortune
à n'importe quel visiteur, ce qui n'avait pas été repéré au départ.

Vérifié dans un navigateur par `tools/devtools-test.mjs`, qui tourne avant
chaque déploiement.

### 2. ~~Événement `run_end` envoyé deux fois~~ ✅ 31 août
Réglé par un verrou `runFinie`, posé sur `_extract()` et `_die()`, remis à
zéro dans `startRun()` **et** `startRace()` — la course est une entrée
distincte, un verrou resté posé l'aurait empêchée de se terminer.

`tools/runend-test.mjs` compte les événements et échoue si le verrou saute.

### 3. Mot de passe des statistiques absent
`aftershoregame.com/api/stats.php` répond 503 : le fichier
`private/aftershore-stats/.motdepasse` n'existe pas encore sur le serveur.
Les données s'accumulent correctement, mais restent illisibles sans passer
par SFTP.

*Geste manuel, à faire par le propriétaire du serveur.*

### 4. Complément de carburant simulé
L'écran de retour propose « faire le plein — publicité », mais le bouton ne
passe pas par `AdManager`. Seul le remorquage est réellement branché.
Sans conséquence tant que la publicité est coupée partout ; à traiter avant
toute mise en production d'AdMob.

### 5. S25 absent de `TEST_DEVICES`
Le téléphone de développement n'est pas déclaré dans `src/config/ads.js`.
Aucun effet aujourd'hui (mode `test` partout), mais c'est le filet qui
protège le compte AdMob le jour d'une vérification en `prod`.

Un clic accidentel sur une vraie publicité suffit à faire suspendre un
compte, sans recours.

**Comment l'obtenir :** l'identifiant n'apparaît qu'après l'affichage d'une
publicité. Lancer le jeu sur le S25, provoquer une panne sèche pour déclencher
la publicité de remorquage, puis relever dans le journal Android la ligne
« Use RequestConfiguration.Builder.setTestDeviceIds(...) ». Elle contient
l'identifiant à recopier.

### 6. Sprites 3D désactivés mais toujours référencés
`src/render/sprites.js` porte `ACTIFS = false` et un mécanisme complet de
chargement qui ne sert plus. Le rendu vectoriel est celui qu'on garde.
À supprimer si l'on est certain de ne pas y revenir — sinon laisser tel quel,
le coût est nul.

---

## NOUVEAUTÉS — par ordre d'intérêt

### A. Mode Gardian
Le morceau le plus prometteur, et le plus discuté.

Réparations et carburant payés par l'État. On ne gagne presque rien : le rôle
est de naviguer et de détruire mines et drones. Les vagues s'intensifient.

Le nerf du mode : **tout l'XP de la session est perdu en cas de mort.**
« Rentre ou continue » — la tension monte à chaque vague, et celle-là peut
vraiment tout détruire.

*Demande : une boucle de vagues, une courbe de difficulté, un écran de
décision entre deux vagues, et l'XP mis en jeu plutôt qu'acquis.*

### B. Tableau des XP — Amis / Pays / Mondial
Un classement qui **ne se réinitialise jamais**, contrairement aux saisons de
course. C'est la carte de visite du joueur sur la durée.

*Demande un serveur : les scores doivent être partagés. Le point de collecte
existe déjà (`web/api/`), la base est là.*

### C. Écran d'événement — Racing League débloquée
Acheter le Mosquito ouvre la Racing League, mais rien ne le célèbre. Un écran
« MOSQUITO ACQUIS — RACING LEAGUE DÉBLOQUÉE » marquerait le passage.

*Rapide, et c'est un moment fort de la progression.*

### D. Marché et contrats du Mule
Le Mule a une grosse soute et aucune raison d'exister. Des contrats de
transport lui donneraient son métier — §16-25 des notes d'évolution.

### E. Vaisseaux d'élite — Ranger, Viper, Mammoth
§29-34. À réserver pour quand la progression actuelle sera confirmée par les
statistiques : inutile d'ajouter des paliers si personne n'atteint le
Mosquito.

### F. Cosmétiques
Coques, peintures, exclusivités de saison. Un axe de personnalisation, sans
effet sur l'équilibrage.

---

## PUBLICATION — quand tu voudras aller plus loin

- **Signature de release** — l'APK distribué est en debug. Nécessaire pour le
  Play Store, et la clé se garde précieusement : la perdre interdit toute
  mise à jour future.
- **Facturation du Supporter Pack** — Google Play Billing.
- **12 testeurs pendant 14 jours** en test fermé, exigence des nouveaux
  comptes développeurs personnels.
- **Politique de confidentialité et fiche Data Safety** pour le Play Store.
  La page web existe déjà (`/privacy.html`), reste à l'adapter.
- **app-ads.txt** avant toute mise en production d'AdMob.

---

## CE QUI TOURNE DÉJÀ

Pour mémoire, et pour ne pas refaire ce qui est fait :

- Boucle de jeu, trois vaisseaux, économie par coque
- Garage en quatre comptoirs
- Racing League — circuit quotidien, fantômes, paliers
- Tutoriel progressif qui apprend en jouant
- XP et niveaux, sans plafond
- Deux langues, site et jeu synchronisés
- Statistiques de jeu anonymes, en ligne
- Publication web + itch.io + APK
- Suite de tests : `npm test`, `npm run test:ui`, contrôle des bloqueurs de
  publicité avant chaque déploiement
