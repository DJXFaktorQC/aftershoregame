/**
 * Captures d'ecran depuis le telephone, pendant que tu joues.
 *
 *   node tools/shots.mjs [secondes] [intervalle]
 *   node tools/shots.mjs 90 2        90 secondes, une image toutes les 2 s
 *
 * Les captures partent dans shots/. On trie apres : sur une rafale, deux ou
 * trois images valent la peine, et c'est deja plus qu'il n'en faut pour une
 * page de boutique.
 *
 * Capturer depuis un vrai telephone plutot qu'un navigateur : c'est ce que
 * les gens verront reellement, avec la vraie densite d'ecran et le vrai HUD.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SORTIE = join(ROOT, 'shots');
const APPAREIL = '100.92.164.92:5555';

const duree = Number(process.argv[2]) || 60;
const pas = Number(process.argv[3]) || 2;

if (!existsSync(SORTIE)) mkdirSync(SORTIE, { recursive: true });

const capture = (nom) => {
  // exec-out plutot que « screencap puis pull » : une seule commande, pas de
  // fichier temporaire a nettoyer sur le telephone.
  const png = execFileSync('adb', ['-s', APPAREIL, 'exec-out', 'screencap', '-p'],
    { maxBuffer: 32 * 1024 * 1024, encoding: 'buffer' });
  writeFileSync(join(SORTIE, nom), png);
  return png.length;
};

const total = Math.floor(duree / pas);
console.log(`${total} captures sur ${duree} s — joue, je m'occupe du reste.`);
console.log('Ctrl+C pour arreter plus tot.\n');

for (let i = 1; i <= total; i++) {
  const nom = `shot-${String(i).padStart(3, '0')}.png`;
  try {
    const o = capture(nom);
    process.stdout.write(`\r  ${i}/${total}  ${nom}  ${(o / 1024).toFixed(0)} Ko   `);
  } catch (e) {
    console.error(`\n  echec sur ${nom} : ${String(e.message).slice(0, 80)}`);
  }
  if (i < total) {
    // Attente active : setTimeout dans une boucle await bloquerait moins bien
    // le rythme, et la precision suffit largement ici.
    const fin = Date.now() + pas * 1000;
    while (Date.now() < fin) { /* attente */ }
  }
}
console.log(`\n\nshots/ — ${total} images.`);
