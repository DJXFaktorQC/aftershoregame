/**
 * Verifie l'archive itch.io sous bloqueur de publicite.
 *
 *   node tools/itch-adblock.mjs
 *
 * Ce controle existait pour le site mais PAS pour l'archive itch, qui est
 * produite par un script separe : elle est partie en ligne avec les noms de
 * fichiers filtres, et le jeu ne demarrait pas chez les joueurs equipes d'un
 * bloqueur. Les deux chemins de livraison passent desormais le meme test.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ZIP = join(ROOT, 'build-itch', 'aftershore-web.zip');
const EXTRAIT = join(ROOT, 'build-itch', '_ab');

if (!existsSync(ZIP)) {
  console.error("Aucune archive. Lancer d'abord : node tools/build-itch.mjs");
  process.exit(1);
}
rmSync(EXTRAIT, { recursive: true, force: true });
execFileSync('powershell.exe', ['-NoProfile', '-Command',
  `Expand-Archive -Path '${ZIP}' -DestinationPath '${EXTRAIT}' -Force`]);

try {
  execFileSync('node', [join(ROOT, 'tools', 'adblock-test.mjs'), EXTRAIT],
    { stdio: 'inherit' });
} finally {
  rmSync(EXTRAIT, { recursive: true, force: true });
}
