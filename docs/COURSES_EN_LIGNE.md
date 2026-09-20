# Courses en ligne — décisions de conception

**État :** conception arrêtée, rien n'est construit côté réseau.
Le moteur de courses solo existe (`src/systems/RaceSystem.js`).

---

## Le principe qui rend tout possible

Le circuit du jour est **déterministe** : sa graine dérive de la date, donc
tous les joueurs affrontent le même tracé sans aucune coordination. C'est ce
qui permet de comparer des temps sans serveur de jeu, et de vérifier un score
en rejouant les commandes.

Tout le reste en découle.

---

## Format : asynchrone, pas temps réel

Chacun court quand il veut ; les temps se comparent ensuite.

**Pourquoi pas de temps réel.** Le jeu se joue en sessions de deux minutes,
dans le métro ou entre deux réunions. Un mode temps réel exige de trouver
quelqu'un au même moment : avec peu de joueurs on ne trouve personne, et le
mode paraît mort alors qu'il fonctionne. L'asynchrone donne l'essentiel de la
sensation — surtout avec les fantômes — sans cette contrainte.

---

## Trois classements

| Échelon | Qui | Pourquoi |
|---|---|---|
| **Amis** | Ceux à qui on a envoyé un défi | Le seul qui fait vraiment revenir : battre un collègue vaut mieux qu'être 3ᵉ d'une province |
| **Pays** | Même code pays | Fabrique des podiums atteignables quand le mondial en offre un seul |
| **Mondial** | Tout le monde | L'objectif lointain |

**Le problème que ça règle.** Avec 200 joueurs dispersés, un tableau mondial
place le joueur 150ᵉ — décourageant. Le même joueur peut être 3ᵉ dans son
pays et 1ᵉʳ chez ses amis. Trois échelons, trois podiums possibles.

### Le pays vient de l'IP, jamais stockée

Le serveur voit l'adresse, la convertit en code pays, et **ne la conserve
pas**. Aucune permission demandée, aucune question au joueur.

Écarté : le GPS (permission intrusive pour un tableau de scores, beaucoup
refuseront) et le paramètre régional du téléphone (un Français installé à
Montréal resterait classé en France).

### « Amis » n'est pas géographique

C'est la liste de ceux à qui on a envoyé — ou de qui on a reçu — un défi.
Aucune géolocalisation, aucun compte, aucun réseau social.

---

## Les défis

Un lien court qui porte la graine du circuit et le temps à battre. L'ami
ouvre, joue le même parcours, le jeu compare.

Ça circule par SMS ou messagerie, ça ne demande aucune inscription, et ça se
partage bien mieux qu'un classement mondial où l'on est 4 000ᵉ.

---

## Les fantômes

Le tracé d'un autre joueur, rejoué en transparence pendant la course. On le
voit prendre de l'avance dans un virage.

C'est ce qui donne l'impression d'un adversaire réel sans qu'il soit
connecté. Techniquement : on enregistre les positions, on les rejoue.

---

## Anti-triche

Dès qu'un score compte, quelqu'un envoie « 3 secondes ».

Le déterminisme permet la vraie parade : **rejouer les commandes du joueur
côté serveur**. Mêmes obstacles, mêmes entrées, même temps — ou c'est un
faux.

Ça demande que la physique tourne hors navigateur, donc en Node. Compromis
raisonnable pour commencer : accepter les scores sans vérification, et
n'ajouter le contrôle que si la triche apparaît réellement.

---

## Ce qui doit être décidé tôt

### Classement par jour, jamais cumulé

Le circuit change chaque jour, donc chaque journée a son tableau. Sans ça, un
joueur des premiers jours resterait indétrônable — et personne n'aurait de
raison de revenir demain.

### Durée de conservation

1 000 joueurs × 365 jours = 365 000 lignes par an, et les fantômes pèsent
bien plus lourd que les scores.

À trancher dès la première version : par exemple les 100 meilleurs de chaque
jour conservés indéfiniment, le reste effacé après une semaine.

### Identité du joueur

Un identifiant anonyme généré à la première partie évite les comptes, les
mots de passe et l'essentiel des obligations RGPD. Contrepartie : le joueur
perd son classement s'il change de téléphone.

---

## Infrastructure

VPS existant, déjà utilisé par d'autres sites.

- **Base de données séparée, sous-domaine dédié.** Si le jeu prend, on le
  déplace sans toucher aux autres sites ; et une faille dans l'API du jeu ne
  donne pas accès au reste.
- **HTTPS obligatoire** — Android refuse le trafic en clair par défaut.
- **Limite de débit dès le premier jour** — sans elle, quelqu'un envoie
  10 000 scores en une nuit.
- PHP suffit pour les scores. Node ne devient nécessaire que pour la
  vérification anti-triche.

---

## Obligations légales

Un pseudonyme dans un classement public **est une donnée personnelle**, et
les joueurs peuvent être mineurs.

Conséquences réelles : déclaration Data Safety plus lourde sur le Play Store,
politique de confidentialité à jour, et un moyen de supprimer ses données sur
demande. Rien d'insurmontable, mais c'est du travail administratif à prévoir.

---

## Ordre de construction proposé

**1. Course solo jouable** — écran, sélection, chronomètre, paliers.

**2. Enregistrement des commandes du joueur.** C'est la brique commune : elle
sert au fantôme, à la vérification serveur et au défi. La faire maintenant
coûte peu ; l'ajouter après obligerait à revenir sur tout le mode course.

**3. Records locaux** — le joueur bat ses propres temps.

**4. Réseau**, seulement quand il y a des joueurs.

**Pourquoi cet ordre.** Un classement vide décourage : si les dix premiers
joueurs voient trois noms, le mode paraît mort. Des records locaux remplis
par eux-mêmes, puis un classement qui s'ouvre quand il y a du monde, donnent
la bonne impression au bon moment.

Le déterminisme du circuit garantit qu'aucune porte ne se ferme : le réseau
peut s'ajouter à n'importe quel moment.
