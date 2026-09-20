// Prépare les pistes musicales : nettoyage, compression, détection du début
// réel de la musique, et génération du manifeste lu par le jeu.
//
//   node tools/build-music.mjs                 (mp3 128 kbps, défaut)
//   node tools/build-music.mjs --bitrate 160
//   node tools/build-music.mjs --codec opus --bitrate 96
//   node tools/build-music.mjs --dry           (analyse seulement)
//
// Source  : assets/music/src/*.mp3|wav|flac|ogg
// Sortie  : assets/music/*.mp3|ogg + assets/music/tracks.json
//
// À savoir : réencoder un MP3 en MP3 est un second passage avec perte. Si le
// générateur peut fournir du WAV ou du FLAC, mets-le dans src/ — la qualité
// finale sera meilleure à taille égale.

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, extname, basename } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'assets', 'music', 'src');
const OUT = join(ROOT, 'assets', 'music');

const FF = ['C:/ffmpeg/bin/ffmpeg.exe', '/usr/bin/ffmpeg', '/usr/local/bin/ffmpeg']
  .find((p) => existsSync(p)) || 'ffmpeg';
const FP = ['C:/ffmpeg/bin/ffprobe.exe', '/usr/bin/ffprobe', '/usr/local/bin/ffprobe']
  .find((p) => existsSync(p)) || 'ffprobe';

// --- arguments --------------------------------------------------------------
const argv = process.argv.slice(2);
const arg = (name, def) => {
  const i = argv.indexOf('--' + name);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : def;
};
const CODEC = arg('codec', 'mp3');            // mp3 | opus
const BITRATE = Number(arg('bitrate', CODEC === 'opus' ? 96 : 128));
const DRY = argv.includes('--dry');

const EXT = CODEC === 'opus' ? '.ogg' : '.mp3';
const mb = (n) => (n / 1048576).toFixed(2) + ' Mo';

if (!existsSync(SRC)) {
  mkdirSync(SRC, { recursive: true });
  console.log(`Dossier créé : assets/music/src/
Dépose tes fichiers dedans (mp3, wav ou flac), puis relance.`);
  process.exit(0);
}

const files = readdirSync(SRC)
  .filter((f) => ['.mp3', '.wav', '.flac', '.ogg', '.m4a'].includes(extname(f).toLowerCase()))
  .sort();

if (!files.length) {
  console.log('Aucun fichier audio dans assets/music/src/.');
  process.exit(0);
}

/** Durée en secondes. */
function duration(file) {
  const out = execFileSync(FP, ['-v', 'error', '-show_entries', 'format=duration',
    '-of', 'default=nw=1:nk=1', file], { encoding: 'utf8' });
  return parseFloat(out.trim());
}

/**
 * Instant où la musique atteint vraiment son niveau, pour que la boucle
 * reparte après le fondu d'entrée au lieu de le rejouer à chaque tour.
 *
 * `silencedetect` ne convient pas : un fondu progressif franchit son seuil
 * presque tout de suite. On mesure donc le niveau réel — décodage en mono
 * 8 kHz (largement suffisant pour une enveloppe) puis recherche de la
 * première fenêtre atteignant 35 % du niveau moyen du morceau.
 *
 * @returns {{head:number, rmsDebut:number, rmsFin:number, ecartDb:number}}
 */
function analyse(file) {
  const raw = execFileSync(FF, ['-v', 'error', '-i', file,
    '-ac', '1', '-ar', '8000', '-f', 'f32le', '-'],
    { maxBuffer: 256 * 1024 * 1024, encoding: 'buffer' });
  const pcm = new Float32Array(raw.buffer, raw.byteOffset, Math.floor(raw.length / 4));
  const SR = 8000;

  let sum = 0;
  for (let i = 0; i < pcm.length; i++) sum += pcm[i] * pcm[i];
  const global = Math.sqrt(sum / pcm.length);
  const seuil = global * 0.35;

  const win = Math.floor(SR * 0.05);
  const rms = (from, len) => {
    let s = 0;
    const end = Math.min(from + len, pcm.length);
    for (let i = from; i < end; i++) s += pcm[i] * pcm[i];
    return Math.sqrt(s / Math.max(1, end - from));
  };

  let head = 0;
  for (let i = 0; i + win < pcm.length; i += win) {
    if (rms(i, win) > seuil) { head = i / SR; break; }
  }

  const w = SR * 0.25;
  const debut = rms(0, w);
  const fin = rms(pcm.length - w, w);
  return {
    head: Math.round(head * 100) / 100,
    rmsDebut: debut,
    rmsFin: fin,
    ecartDb: 20 * Math.log10((fin + 1e-9) / (debut + 1e-9)),
  };
}

console.log(`\nVOID HAULER — préparation musicale`);
console.log(`codec ${CODEC} · ${BITRATE} kbps${DRY ? ' · analyse seule' : ''}`);
console.log('='.repeat(72));

const tracks = [];
let totalIn = 0, totalOut = 0;

for (const f of files) {
  const inPath = join(SRC, f);
  const name = basename(f, extname(f));
  // Nom de fichier normalisé : espaces et accents dans une URL sont une
  // source d'ennuis inutile. Le nom d'origine reste dans le manifeste.
  const slug = name.toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'track';
  const outName = slug + EXT;
  const outPath = join(OUT, outName);
  const sizeIn = statSync(inPath).size;
  totalIn += sizeIn;

  const dur = duration(inPath);
  const a = analyse(inPath);
  const head = a.head;

  if (!DRY) {
    const codecArgs = CODEC === 'opus'
      ? ['-c:a', 'libopus', '-b:a', `${BITRATE}k`, '-vbr', 'on', '-application', 'audio']
      : ['-c:a', 'libmp3lame', '-b:a', `${BITRATE}k`];
    execFileSync(FF, [
      '-hide_banner', '-loglevel', 'error', '-y',
      '-i', inPath,
      '-vn',                     // retire la pochette : octets inutiles
      '-map_metadata', '-1',     // et les métadonnées
      ...codecArgs,
      outPath,
    ], { stdio: 'inherit' });
  }

  const sizeOut = existsSync(outPath) ? statSync(outPath).size : 0;
  totalOut += sizeOut;

  tracks.push({ src: outName, name, head, duration: Math.round(dur * 10) / 10 });

  const gain = sizeOut ? ` -> ${mb(sizeOut)} (-${Math.round((1 - sizeOut / sizeIn) * 100)} %)` : '';
  console.log(`${name.padEnd(22)} ${Math.floor(dur / 60)}:${String(Math.round(dur % 60)).padStart(2, '0')}  ` +
    `${mb(sizeIn).padStart(9)}${gain}`);
  console.log(`${' '.repeat(22)} début musical ${head.toFixed(2)} s · ` +
    `écart début/fin ${a.ecartDb >= 0 ? '+' : ''}${a.ecartDb.toFixed(1)} dB` +
    `${Math.abs(a.ecartDb) > 12 ? '  (le fondu enchaîné masquera la couture)' : ''}`);
}

if (!DRY) {
  writeFileSync(join(OUT, 'tracks.json'),
    JSON.stringify({ tracks }, null, 2) + '\n', 'utf8');
  console.log('-'.repeat(72));
  console.log(`total ${mb(totalIn)} -> ${mb(totalOut)}  ` +
    `(${Math.round((1 - totalOut / totalIn) * 100)} % en moins)`);
  console.log(`manifeste écrit : assets/music/tracks.json (${tracks.length} piste(s))`);
} else {
  console.log('-'.repeat(72));
  console.log('analyse seule — aucun fichier écrit.');
}
console.log('');
