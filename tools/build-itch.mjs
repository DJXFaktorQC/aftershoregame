/**
 * Prepare la version navigateur pour itch.io.
 *
 *   node tools/build-itch.mjs
 *
 * itch.io sert le jeu dans une iframe, depuis un zip. Deux differences avec
 * l'APK, traitees ici :
 *
 *  - AUCUNE publicite. Le SDK AdMob ne se charge pas dans un navigateur, mais
 *    on coupe aussi cote configuration : la page est publique, et des
 *    inconnus devant des encarts « Test Ad » donnent une mauvaise impression.
 *  - Le cadre d'itch a une taille fixe. Le jeu est portrait, on le declare
 *    en consequence dans les instructions affichees a la fin.
 */
import { cpSync, mkdirSync, rmSync, readFileSync, writeFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { zipper } from './zip.mjs';
import { neutraliser, couperOutilsDev } from './neutraliser.mjs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');
const OUT = join(ROOT, 'build-itch');
// Le nom du fichier est visible a l upload : il porte celui du jeu, pas
// l ancien titre abandonne lors du renommage.
const ZIP = join(OUT, 'aftershore-web.zip');

// 1) Build standard, sans publicite.
const ads = join(ROOT, 'src', 'config', 'ads.js');
const original = readFileSync(ads, 'utf8');
try {
  writeFileSync(ads, original.replace(/^export const MODE = '[^']*';$/m,
    "export const MODE = 'off';"), 'utf8');
  execFileSync('node', [join(ROOT, 'tools', 'build-app.mjs')], { stdio: 'inherit' });
} finally {
  // Le mode de developpement est remis quoi qu'il arrive : oublier cette
  // restauration ferait passer la version Android en 'off' sans qu'on le voie.
  writeFileSync(ads, original, 'utf8');
}

// 2) Noms de fichiers neutres : les bloqueurs de publicite coupent « ads.js »
//    et « AdManager.js » avant meme d'en lire le contenu, et le jeu ne
//    demarre alors pas du tout.
neutraliser(DIST);
// Mode demo, maquette de banniere et crochets d'URL : hors des versions
// distribuees. Voir couperOutilsDev().
couperOutilsDev(DIST);

// 3) Zip a plat : itch.io veut index.html a la RACINE de l'archive, pas dans
//    un sous-dossier — sinon il ne trouve pas le point d'entree.
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
// Archive ecrite par tools/zip.mjs et non par Compress-Archive : PowerShell
// ecrit les chemins avec des antislashs, et le serveur Linux d'itch.io ne
// trouve alors aucun fichier — le jeu ne demarre pas, sans message clair.
const n = zipper(DIST, ZIP);
console.log(`${n} fichiers archives.`);

const taille = statSync(ZIP).size / 1048576;
console.log(`\n${ZIP}`);
console.log(`  ${taille.toFixed(1)} Mo — publicite desactivee`);
console.log('\nSur itch.io, dans les reglages du fichier :');
console.log('  - cocher « This file will be played in the browser »');
console.log('  - Viewport : 420 x 820 (portrait)');
console.log('  - cocher « Mobile friendly » et « Fullscreen button »');
