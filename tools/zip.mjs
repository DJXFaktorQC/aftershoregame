/**
 * Écrit une archive ZIP au format standard.
 *
 *   import { zipper } from './zip.mjs';
 *   zipper('dossier/source', 'sortie.zip');
 *
 * Pourquoi ne pas utiliser Compress-Archive de PowerShell : il écrit les
 * chemins avec des antislashs (« assets\music\x.mp3 »). Windows s'en
 * accommode, mais un serveur Linux — celui d'itch.io, entre autres — ne
 * trouve alors aucun fichier, et le jeu ne démarre pas. La spécification ZIP
 * impose la barre oblique ; c'est ce qu'on fait ici.
 *
 * Sans dépendance : l'archive est construite à la main. Les fichiers sont
 * stockés sans compression (méthode 0) — le contenu est déjà compressé
 * (webp, mp3, png) et le gain serait nul pour un coût de calcul réel.
 */
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

/** CRC-32, exigé par le format pour chaque entrée. */
const TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();

function crc32(buf) {
  let c = -1;
  for (let i = 0; i < buf.length; i++) c = TABLE[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}

/** Date/heure au format MS-DOS attendu par le ZIP. */
function dosDate(d) {
  const heure = ((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() / 2)) & 0xFFFF;
  const date = (((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xFFFF;
  return { heure, date };
}

function lister(racine, dir = racine, acc = []) {
  for (const nom of readdirSync(dir)) {
    const p = join(dir, nom);
    const st = statSync(p);
    if (st.isDirectory()) lister(racine, p, acc);
    // Barre oblique, jamais l'antislash : c'est le point de tout ce fichier.
    else acc.push({ chemin: p, nom: relative(racine, p).split('\\').join('/'), st });
  }
  return acc;
}

export function zipper(source, sortie) {
  const fichiers = lister(source);
  const locales = [];
  const centrales = [];
  let position = 0;

  for (const f of fichiers) {
    const data = readFileSync(f.chemin);
    const nom = Buffer.from(f.nom, 'utf8');
    const crc = crc32(data);
    const { heure, date } = dosDate(f.st.mtime);

    const entete = Buffer.alloc(30);
    entete.writeUInt32LE(0x04034b50, 0);   // signature d'entrée locale
    entete.writeUInt16LE(20, 4);           // version minimale
    entete.writeUInt16LE(0x0800, 6);       // drapeau : nom de fichier en UTF-8
    entete.writeUInt16LE(0, 8);            // méthode 0 : stocké, sans compression
    entete.writeUInt16LE(heure, 10);
    entete.writeUInt16LE(date, 12);
    entete.writeUInt32LE(crc, 14);
    entete.writeUInt32LE(data.length, 18);
    entete.writeUInt32LE(data.length, 22);
    entete.writeUInt16LE(nom.length, 26);
    entete.writeUInt16LE(0, 28);           // pas de champ « extra »
    locales.push(entete, nom, data);

    const centrale = Buffer.alloc(46);
    centrale.writeUInt32LE(0x02014b50, 0); // signature d'entrée centrale
    centrale.writeUInt16LE(20, 4);
    centrale.writeUInt16LE(20, 6);
    centrale.writeUInt16LE(0x0800, 8);
    centrale.writeUInt16LE(0, 10);
    centrale.writeUInt16LE(heure, 12);
    centrale.writeUInt16LE(date, 14);
    centrale.writeUInt32LE(crc, 16);
    centrale.writeUInt32LE(data.length, 20);
    centrale.writeUInt32LE(data.length, 24);
    centrale.writeUInt16LE(nom.length, 28);
    centrale.writeUInt32LE(position, 42);  // position de l'entrée locale
    centrales.push(centrale, nom);

    position += entete.length + nom.length + data.length;
  }

  const corpsCentral = Buffer.concat(centrales);
  const fin = Buffer.alloc(22);
  fin.writeUInt32LE(0x06054b50, 0);        // fin du répertoire central
  fin.writeUInt16LE(fichiers.length, 8);
  fin.writeUInt16LE(fichiers.length, 10);
  fin.writeUInt32LE(corpsCentral.length, 12);
  fin.writeUInt32LE(position, 16);

  writeFileSync(sortie, Buffer.concat([...locales, corpsCentral, fin]));
  return fichiers.length;
}
