// Nature de la build. Modifié automatiquement par les scripts de livraison.
//
// `false` masque les réglages qui n'ont de sens que pendant le développement :
// le mode démo (le jeu se pilote seul — un joueur qui l'active par curiosité
// ne comprend pas pourquoi ses commandes ne répondent plus) et la maquette de
// bannière publicitaire (elle réserve un espace vide, sans aucune publicité).
//
// La valeur par défaut est `true` : sur le poste de développement et sur le
// téléphone de test, ces outils restent accessibles. Ce sont les scripts de
// livraison — tools/build-web.mjs, tools/build-itch.mjs — qui la passent à
// `false`, de sorte qu'aucun oubli manuel ne puisse exposer ces réglages.
export const DEV_TOOLS = true;
