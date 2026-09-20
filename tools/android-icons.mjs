// Remplace les icônes par défaut de Capacitor par celle du jeu, à toutes les
// densités Android. Utilise ffmpeg pour le redimensionnement — déjà présent
// pour la musique, pas de dépendance supplémentaire.
//
//   node tools/android-icons.mjs

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'assets', 'icon-512.png');
const LOGO = join(ROOT, 'archive', 'brand-src', 'logo-transparent-1254.png');
const RES = join(ROOT, 'android', 'app', 'src', 'main', 'res');

const FF = ['C:/ffmpeg/bin/ffmpeg.exe', '/usr/bin/ffmpeg', '/usr/local/bin/ffmpeg']
  .find((p) => existsSync(p)) || 'ffmpeg';

if (!existsSync(SRC)) {
  console.error('assets/icon-512.png absent — lance d’abord `npm run icons`.');
  process.exit(1);
}
if (!existsSync(RES)) {
  console.error('Projet Android absent — lance d’abord `npx cap add android`.');
  process.exit(1);
}

// Tailles Android par densité : icône de lanceur, puis calque avant de
// l'icône adaptative (plus grand, il est rogné par le masque du système).
const DENSITIES = [
  { dir: 'mipmap-mdpi', icon: 48, fg: 108 },
  { dir: 'mipmap-hdpi', icon: 72, fg: 162 },
  { dir: 'mipmap-xhdpi', icon: 96, fg: 216 },
  { dir: 'mipmap-xxhdpi', icon: 144, fg: 324 },
  { dir: 'mipmap-xxxhdpi', icon: 192, fg: 432 },
];

const resize = (out, size, pad, src = SRC) => {
  // pad : marge ajoutee autour du dessin, en fraction de la taille finale.
  const inner = Math.round(size * (1 - pad * 2));
  execFileSync(FF, [
    '-hide_banner', '-loglevel', 'error', '-y', '-i', src,
    '-vf', `scale=${inner}:${inner}:flags=lanczos,` +
           `pad=${size}:${size}:(ow-iw)/2:(oh-ih)/2:color=#04101f`,
    out,
  ]);
};

for (const d of DENSITIES) {
  const dir = join(RES, d.dir);
  mkdirSync(dir, { recursive: true });
  resize(join(dir, 'ic_launcher.png'), d.icon, 0);
  resize(join(dir, 'ic_launcher_round.png'), d.icon, 0);
  // Le calque avant part du logo BRUT, pas de icon-512 : celui-ci porte deja
  // sa marge de 8 %, et les deux marges se cumuleraient en un logo minuscule.
  // Ici le systeme rogne jusqu'a 25 % pour ses animations, d'ou les 22 %.
  resize(join(dir, 'ic_launcher_foreground.png'), d.fg, 0.22, LOGO);
  console.log(`${d.dir.padEnd(18)} ${d.icon}px + avant ${d.fg}px`);
}

console.log('Icônes Android écrites.');
