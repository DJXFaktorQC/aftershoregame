/**
 * Assemble build-web/ : tout ce qui part sur aftershoregame.com.
 *
 *   node tools/build-web.mjs
 *
 *   /              la page d'accueil (React, compilée depuis web/_lp)
 *   /play          le jeu
 *   /download      l'APK Android
 *   /.htaccess     types MIME, compression, cache
 *
 * Le site est PUBLIC : la publicité est coupée partout. Le SDK ne se charge
 * pas dans un navigateur de toute façon, mais l'APK distribué ici doit lui
 * aussi être propre — des inconnus devant des encarts « Test Ad » donnent une
 * mauvaise impression, et surtout on ne veut aucune vraie publicité tant que
 * le jeu n'est pas publié (§15 du plan pub).
 */
import { execFileSync } from 'node:child_process';
import { neutraliser, couperOutilsDev } from './neutraliser.mjs';
import { cpSync, existsSync, mkdirSync, rmSync, readFileSync, writeFileSync, statSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SORTIE = join(ROOT, 'build-web');
const VITRINE = join(ROOT, 'web', '_lp');
const APK = join(ROOT, 'android', 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk');
const ADS = join(ROOT, 'src', 'config', 'ads.js');

const Mo = (n) => (n / 1048576).toFixed(1) + ' Mo';
const pesee = (dir) => readdirSync(dir, { withFileTypes: true })
  .reduce((n, e) => n + (e.isDirectory()
    ? pesee(join(dir, e.name)) : statSync(join(dir, e.name)).size), 0);

rmSync(SORTIE, { recursive: true, force: true });
mkdirSync(SORTIE, { recursive: true });

// --- 1. page d'accueil ------------------------------------------------------
if (!existsSync(join(VITRINE, 'node_modules'))) {
  console.log('Installation des dépendances de la vitrine…');
  execFileSync('npm', ['install', '--no-audit', '--no-fund'],
    { cwd: VITRINE, stdio: 'inherit', shell: true });
}
execFileSync('npm', ['run', 'build'], { cwd: VITRINE, stdio: 'inherit', shell: true });
cpSync(join(VITRINE, 'out'), SORTIE, {
  recursive: true,
  // Les source maps triplent le poids du JS et n'ont rien à faire en ligne.
  filter: (src) => !src.endsWith('.map'),
});
console.log(`  vitrine   ${Mo(pesee(SORTIE))}`);

// --- 2. le jeu, publicité coupée --------------------------------------------
const original = readFileSync(ADS, 'utf8');
try {
  writeFileSync(ADS, original.replace(/^export const MODE = '[^']*';$/m,
    "export const MODE = 'off';"), 'utf8');
  execFileSync('node', [join(ROOT, 'tools', 'build-app.mjs')], { stdio: 'pipe' });
} finally {
  // Restauré quoi qu'il arrive : oublier cette ligne ferait passer la version
  // Android en 'off' sans que personne s'en aperçoive.
  writeFileSync(ADS, original, 'utf8');
}
const jeu = join(SORTIE, 'play');
mkdirSync(jeu, { recursive: true });
cpSync(join(ROOT, 'dist'), jeu, { recursive: true });

const modeJeu = readFileSync(join(jeu, 'src', 'config', 'ads.js'), 'utf8')
  .match(/^export const MODE = '([^']*)';$/m)?.[1];
if (modeJeu !== 'off') {
  console.error(`/play part avec la publicité en « ${modeJeu} ». Arrêt.`);
  process.exit(1);
}

// --- noms de fichiers neutres -------------------------------------------------
// Voir tools/neutraliser.mjs : les bloqueurs coupent « ads.js » et
// « AdManager.js » sur le nom seul, et le jeu ne demarre plus.
neutraliser(jeu);
// Mode demo, maquette de banniere et crochets d'URL : hors des versions
// distribuees. Voir couperOutilsDev().
couperOutilsDev(jeu);

console.log(`  /play     ${Mo(pesee(jeu))} · publicité off · noms neutres`);

// --- contournement du cache de l'hébergeur ------------------------------------
// L'hébergeur impose « Cache-Control: max-age=315360000 » — DIX ANS — sur les
// fichiers servis, et refuse qu'un .htaccess le modifie (essayé avec
// « Header always set », sans effet).
//
// Conséquence : un joueur ayant visité le site ne recevrait jamais aucune
// mise à jour. Le correctif d'une alerte qui clignote à tort resterait
// invisible pour ceux qui l'ont subie.
//
// On rend donc chaque version unique par son ADRESSE : un « ?v=… » est ajouté
// à l'entrée du jeu ET à tous les imports entre modules. Un fichier dont
// l'URL change n'est jamais en cache, quelle que soit la durée annoncée.
const version = Date.now().toString(36);
{
  const ajouterVersion = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const f = join(dir, e.name);
      if (e.isDirectory()) { ajouterVersion(f); continue; }
      if (!e.name.endsWith('.js')) continue;
      const avant = readFileSync(f, 'utf8');
      // Uniquement les imports relatifs : les modules du jeu, jamais une
      // dépendance externe.
      const apres = avant.replace(
        /(from\s+['"])(\.[^'"]+\.js)(['"])/g,
        (_, a1, chemin, a3) => `${a1}${chemin}?v=${version}${a3}`,
      ).replace(
        /(import\(\s*['"])(\.[^'"]+\.js)(['"])/g,
        (_, a1, chemin, a3) => `${a1}${chemin}?v=${version}${a3}`,
      );
      if (apres !== avant) writeFileSync(f, apres, 'utf8');
    }
  };
  ajouterVersion(join(jeu, 'src'));

  const htmlJeu = join(jeu, 'index.html');
  writeFileSync(htmlJeu, readFileSync(htmlJeu, 'utf8')
    .replace('src="./src/main.js"', `src="./src/main.js?v=${version}"`), 'utf8');

  // Vérification : sans elle, une régression du motif passerait inaperçue et
  // le cache reprendrait le dessus en silence.
  const main = readFileSync(join(jeu, 'src', 'main.js'), 'utf8');
  const marques = (main.match(/\?v=/g) || []).length;
  if (marques < 5) {
    console.error(`Versionnage des imports raté : ${marques} marques dans main.js.`);
    process.exit(1);
  }
  console.log(`  version   ${version} · ${marques} imports marqués dans main.js`);
}

// --- statistiques de jeu ------------------------------------------------------
// Activees uniquement pour le web. L'application Android n'envoie rien : rien
// a declarer dans la fiche Play Store, et rien qui parte du telephone d'un
// joueur sans qu'il l'ait choisi.
const cfgStats = join(jeu, 'src', 'config', 'stats.js');
writeFileSync(cfgStats, readFileSync(cfgStats, 'utf8')
  .replace(/^export const STATS_URL = '';$/m,
    "export const STATS_URL = '/api/collect.php';"), 'utf8');
if (!/STATS_URL = '\/api\/collect\.php'/.test(readFileSync(cfgStats, 'utf8'))) {
  console.error("L'adresse de collecte n'a pas ete injectee. Arret.");
  process.exit(1);
}

// --- 3. APK -----------------------------------------------------------------
// Pas de reconstruction ici : l'APK se fabrique avec Gradle, qui n'est pas
// toujours disponible. On vérifie en revanche qu'on ne distribue pas par
// mégarde une version qui porte des publicités.
if (existsSync(APK)) {
  const dl = join(SORTIE, 'download');
  mkdirSync(dl, { recursive: true });
  cpSync(APK, join(dl, 'aftershore.apk'));
  let modeApk = '?';
  try {
    modeApk = execFileSync('unzip', ['-p', APK, 'assets/public/src/config/ads.js'],
      { encoding: 'utf8' }).match(/^export const MODE = '([^']*)';$/m)?.[1];
  } catch { /* unzip absent : on ne peut pas vérifier */ }
  if (modeApk && modeApk !== 'off' && modeApk !== '?') {
    console.error(`\nL'APK porte la publicité en « ${modeApk} » — il ne doit pas`);
    console.error('être distribué tel quel. Reconstruire avec :');
    console.error('  node tools/set-ads-mode.mjs off && npm run app:build');
    console.error('  cd android && ./gradlew assembleDebug');
    console.error('  node tools/set-ads-mode.mjs test');
    process.exit(1);
  }
  console.log(`  /download ${Mo(statSync(APK).size)} · publicité ${modeApk || 'non vérifiée'}`);
} else {
  console.log('  /download aucun APK — le lien de la page sera mort.');
}

// --- 4. point de collecte des statistiques ------------------------------------
// Le dossier data/ n'est PAS cree ici : il vit hors de la racine publique sur
// le serveur, et collect.php le cree lui-meme au premier envoi.
cpSync(join(ROOT, 'web', 'api'), join(SORTIE, 'api'), { recursive: true });
// cpSync ignore les fichiers caches : le .htaccess de l'API ferme l'acces aux
// donnees brutes, il doit partir explicitement.
cpSync(join(ROOT, 'web', 'api', '.htaccess'), join(SORTIE, 'api', '.htaccess'));

// --- 5. configuration serveur -----------------------------------------------
cpSync(join(ROOT, 'web', 'htaccess.txt'), join(SORTIE, '.htaccess'));

console.log(`\nbuild-web/ prêt — ${Mo(pesee(SORTIE))}`);
