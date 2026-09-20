# AdMob — ce qu'il te reste à faire

Le code est prêt et tourne avec les **identifiants de test de Google**. Il
affiche de vraies publicités factices : tu peux juger la place que prend la
bannière et tester le remorquage sponsorisé dès maintenant.

Pour passer au réel, il faut créer les blocs dans ta console AdMob et me
transmettre les identifiants. Voici exactement quoi faire.

---

## 1. Déclarer l'application

Console AdMob → **Applications** → **Ajouter une application**

| Champ | Valeur |
|---|---|
| Plateforme | Android |
| L'app est-elle publiée ? | **Non** (pas encore sur le Play Store) |
| Nom | `Void Hauler` |

AdMob te donne alors un **App ID** :

```
ca-app-pub-XXXXXXXXXXXXXXXX~YYYYYYYYYY
```

⚠️ Note le **tilde `~`**. C'est ce qui distingue l'App ID d'un bloc d'annonces
(qui utilise une barre oblique `/`). Les confondre est l'erreur la plus
courante — et l'application plante au démarrage.

---

## 2. Créer les blocs d'annonces

**Applications** → Void Hauler → **Blocs d'annonces** → **Ajouter**

Crée-les **séparément** : c'est ce qui permet de mesurer chaque mécanique
indépendamment (§10 de ton plan).

### Bloc 1 — Bannière

| Champ | Valeur |
|---|---|
| Format | **Bannière** |
| Nom | `vh_banner_android` |

### Bloc 2 — Remorquage sponsorisé

| Champ | Valeur |
|---|---|
| Format | **Avec récompense** |
| Nom | `vh_rewarded_emergency_tow_android` |
| Récompense | `tow` · quantité `1` |

### Bloc 3 — Complément de carburant

| Champ | Valeur |
|---|---|
| Format | **Avec récompense** |
| Nom | `vh_rewarded_fuel_topup_android` |
| Récompense | `fuel` · quantité `25` |

Chaque bloc te donne un identifiant de la forme :

```
ca-app-pub-XXXXXXXXXXXXXXXX/ZZZZZZZZZZ
```

---

## 3. Me transmettre les quatre identifiants

Envoie-les moi, ou remplis directement `src/config/ads.js` :

```js
const PROD = {
  appId:        'ca-app-pub-…~…',   // étape 1, avec le tilde
  banner:       'ca-app-pub-…/…',   // bloc 1
  rewardedTow:  'ca-app-pub-…/…',   // bloc 2
  rewardedFuel: 'ca-app-pub-…/…',   // bloc 3
};
```

Puis passe `MODE` à `'prod'`.

Il faut aussi reporter l'App ID dans
`android/app/src/main/AndroidManifest.xml` (la ligne `APPLICATION_ID`) — je
peux m'en charger quand tu me donnes les valeurs.

**Garde-fou en place :** si un seul des quatre champs est vide, le jeu
retombe automatiquement sur les identifiants de test. Une configuration
incomplète ne peut pas produire d'écran vide chez un joueur.

---

## 4. Ce que tu peux tester dès maintenant

Sans rien créer, avec les identifiants de test :

- **Options → BANNIÈRE** affiche une vraie bannière AdMob de test
- **Panne sèche** propose le remorquage sponsorisé, avec une vraie vidéo

C'est le bon moment pour trancher une question que ton plan laisse ouverte :
la bannière pendant le jeu. Elle prend 50 px, soit environ 6 % de la hauteur
sur un écran portrait. Le réglage est dans `src/config/ads.js` :

```js
export const BANNER_SCREENS = {
  game: true,     // passe à false si elle gêne trop
  ...
};
```

---

## 5. Avant la publication seulement

Ces étapes n'ont pas de sens tant que le jeu n'est pas sur le Play Store :

- [ ] **app-ads.txt** (§19) — nécessite un domaine et une fiche Play Store
- [ ] **Data Safety** (§17) — formulaire Play Console
- [ ] **Politique de confidentialité** (§18) — page publique
- [ ] Remplacer les identifiants de test par les vrais

---

## Déclarer ton téléphone comme appareil de test

À faire **avant** de passer `MODE` en `'prod'`, même pour un seul essai.

Un appareil déclaré ne voit que des publicités de test, même avec les vrais
identifiants. Ses clics ne comptent pas et ne peuvent pas être pris pour de
la fraude — quel que soit le doigt qui appuie.

1. Lancer le jeu sur le téléphone et afficher une publicité
2. Récupérer l'identifiant dans le journal Android :

```bash
adb logcat -d | grep -i "setTestDeviceIds"
```

La ligne ressemble à :

```
Use RequestConfiguration.Builder.setTestDeviceIds(Arrays.asList("33BE2250B43518CCDA7DE426D04EE231"))
```

3. Recopier l'identifiant dans `src/config/ads.js` :

```js
export const TEST_DEVICES = [
  '33BE2250B43518CCDA7DE426D04EE231',   // S25 de développement
];
```

C'est une protection **indépendante de `MODE`** : elle tient même en
production, et c'est exactement à ça qu'elle sert.

---

## Erreurs à ne pas commettre

**Ne jamais cliquer sur ses propres publicités réelles.** AdMob y voit une
fraude et suspend le compte, sans recours dans la plupart des cas. C'est
pourquoi tout le développement se fait avec les identifiants de test.

**Ne jamais utiliser ses vrais blocs en développement**, même sans cliquer :
les impressions répétées depuis le même appareil déclenchent les mêmes
protections.

Le code déclare automatiquement l'appareil comme appareil de test tant que
`MODE` vaut `'test'`.
