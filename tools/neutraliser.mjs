/**
 * Neutralise les noms de fichiers filtrés par les bloqueurs de publicité.
 *
 *   import { neutraliser } from './neutraliser.mjs';
 *   neutraliser('chemin/vers/le/jeu');
 *
 * Les bloqueurs coupent les requêtes dont le NOM contient « ads » ou
 * « AdManager » — un critère standard de leurs listes, appliqué avant même de
 * regarder le contenu. Or main.js importe ces modules au démarrage : une
 * requête bloquée et le module principal échoue. Écran noir, aucune erreur
 * parlante. Beaucoup de joueurs ont un bloqueur, ce n'est pas un cas rare.
 *
 * Les versions web n'affichent aucune publicité de toute façon. On renomme
 * donc les fichiers et leurs imports : le code reste identique, seuls les
 * noms cessent de déclencher les filtres.
 *
 * Ce fichier existe pour être appelé par TOUTES les builds web. La correction
 * n'a d'abord été appliquée qu'au site, et l'archive itch.io est partie avec
 * les anciens noms — le jeu ne démarrait pas chez qui avait un bloqueur.
 */
import { cpSync, rmSync, existsSync, readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const RENOMMAGES = [
  ['src/config/ads.js', 'src/config/monetisation.js'],
  ['src/systems/AdManager.js', 'src/systems/OffersManager.js'],
  ['src/systems/AdMobProvider.js', 'src/systems/OffersProvider.js'],
];

/**
 * Coupe les outils de développement dans une build distribuée.
 *
 * Le mode démo fait jouer le jeu tout seul — un joueur qui l'active par
 * curiosité croit que ses commandes ont cessé de répondre. Les crochets
 * d'URL, eux, donnent des crédits (« ?credits=99999 ») ou ouvrent des écrans
 * hors contexte.
 *
 * Bascule le drapeau plutôt que de supprimer du code : une seule valeur à
 * changer, et le résultat est vérifiable.
 */
export function couperOutilsDev(racine) {
  const p = join(racine, 'src', 'config', 'build.js');
  if (!existsSync(p)) throw new Error('src/config/build.js introuvable dans ' + racine);
  const avant = readFileSync(p, 'utf8');
  const apres = avant.replace(/^export const DEV_TOOLS = true;$/m,
    'export const DEV_TOOLS = false;');
  if (!/DEV_TOOLS = false;/.test(apres)) {
    throw new Error("DEV_TOOLS n'a pas pu être désactivé — motif introuvable.");
  }
  writeFileSync(p, apres, 'utf8');
}

export function neutraliser(racine) {
  for (const [avant, apres] of RENOMMAGES) {
    const src = join(racine, avant);
    if (existsSync(src)) { cpSync(src, join(racine, apres)); rmSync(src); }
  }

  // Réécrire les imports dans TOUT le jeu, pas seulement dans main.js : un
  // chemin oublié casserait le chargement sans message clair.
  const reecrire = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isDirectory()) { reecrire(p); continue; }
      if (!e.name.endsWith('.js')) continue;
      const avant = readFileSync(p, 'utf8');
      const apres = avant
        .replace(/(['"][^'"]*)\bads\.js\b/g, '$1monetisation.js')
        .replace(/(['"][^'"]*)\bAdManager\.js\b/g, '$1OffersManager.js')
        .replace(/(['"][^'"]*)\bAdMobProvider\.js\b/g, '$1OffersProvider.js');
      if (apres !== avant) writeFileSync(p, apres, 'utf8');
    }
  };
  reecrire(join(racine, 'src'));

  // L'emplacement de bannière porte lui aussi un nom filtré, et il est masqué
  // dans ces versions : on le retire du HTML plutôt que de le laisser
  // disparaître sous un bloqueur, ce qui décalerait la mise en page.
  const html = join(racine, 'index.html');
  if (existsSync(html)) {
    writeFileSync(html, readFileSync(html, 'utf8')
      .replace(/\s*<div id="ad-slot"[\s\S]*?<\/div>\n/, '\n'), 'utf8');
  }

  // Vérification : plus aucun nom filtré ne doit subsister.
  const restants = [];
  const chercher = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isDirectory()) { chercher(p); continue; }
      if (/\bads?\b|admanager|admob/i.test(e.name)) restants.push(e.name);
      if (e.name.endsWith('.js') || e.name.endsWith('.html')) {
        if (/from\s+['"][^'"]*\b(ads\.js|AdManager\.js|AdMobProvider\.js)/i
          .test(readFileSync(p, 'utf8'))) restants.push(e.name + ' (import)');
      }
    }
  };
  chercher(racine);
  if (restants.length) {
    throw new Error(`Noms filtrés par les bloqueurs encore présents : ${restants.join(', ')}`);
  }
}
