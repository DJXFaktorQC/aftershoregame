// Statistiques de jeu — le seul fichier à modifier pour les activer.
//
// Elles servent à savoir si le jeu tient debout entre les mains d'inconnus :
// combien de runs, combien meurent, à quelle distance, quel vaisseau on
// achète. Pas qui joue — comment on joue.
//
// Vide = désactivé. C'est l'état par défaut, et celui de la version Android :
// l'application n'envoie rien, ce qui évite d'avoir à le déclarer dans la
// fiche Play Store. Seule la build web renseigne cette adresse.
export const STATS_URL = '';

// Version du jeu attachée à chaque envoi. Un changement d'équilibrage rend
// les mesures précédentes incomparables : sans ce repère, on mélangerait des
// parties jouées avec des règles différentes.
export const STATS_VERSION = '0.9';
