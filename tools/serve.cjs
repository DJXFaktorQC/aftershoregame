// Serveur statique sans dépendance — `npm start`.
// Affiche l'adresse LAN pour tester directement sur le telephone Android.

const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');

const ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.PORT) || 5173;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.wav': 'audio/wav',
};

// --- neutralisation des noms filtrés par les bloqueurs de publicité ---------
// Les bloqueurs (uBlock, AdBlock…) coupent les requêtes dont le NOM contient
// « ads » ou « AdManager », avant d'en lire le contenu. main.js important ces
// modules au démarrage, une requête bloquée suffit à empêcher le jeu de se
// lancer : écran figé, boutons morts, aucune erreur parlante.
//
// Les builds web passent par tools/neutraliser.mjs, qui renomme ces fichiers.
// Le serveur de DEV servait les sources brutes et n'avait pas cette protection,
// si bien que localhost ne démarrait pas chez un développeur ayant un bloqueur.
// On applique donc la MÊME correspondance ici, à la volée : le navigateur
// demande les noms neutres, on sert le fichier réel, et on réécrit les imports
// « ad » dans les fichiers .js/.html servis. Les sources sur disque gardent
// leurs noms d'origine (le build Android, lui, utilise bien AdMob).
const NEUTRE = [
  ['src/config/ads.js', 'src/config/monetisation.js'],
  ['src/systems/AdManager.js', 'src/systems/OffersManager.js'],
  ['src/systems/AdMobProvider.js', 'src/systems/OffersProvider.js'],
];
// nom neutre demandé -> fichier réel sur disque
const NEUTRE_VERS_REEL = new Map(NEUTRE.map(([reel, neutre]) => ['/' + neutre, '/' + reel]));
/** Réécrit les chemins « ad » d'un contenu .js/.html vers leurs noms neutres. */
function neutraliserContenu(txt) {
  return txt
    .replace(/(['"][^'"]*)\bads\.js\b/g, '$1monetisation.js')
    .replace(/(['"][^'"]*)\bAdManager\.js\b/g, '$1OffersManager.js')
    .replace(/(['"][^'"]*)\bAdMobProvider\.js\b/g, '$1OffersProvider.js');
}

const server = http.createServer((req, res) => {
  let urlPath = decodeURIComponent(req.url.split('?')[0]);
  if (urlPath === '/') urlPath = '/index.html';

  // Un nom neutre demandé par le navigateur est servi depuis le fichier réel.
  if (NEUTRE_VERS_REEL.has(urlPath)) urlPath = NEUTRE_VERS_REEL.get(urlPath);

  const filePath = path.join(ROOT, path.normalize(urlPath).replace(/^([/\\])+/, ''));
  if (!filePath.startsWith(ROOT)) {
    res.writeHead(403).end('Forbidden');
    return;
  }

  fs.stat(filePath, (err, st) => {
    if (err || !st.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('404 - ' + urlPath);
      return;
    }

    const type = MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
    const base = {
      'Content-Type': type,
      'Cache-Control': 'no-store',
      // Indispensable pour l'audio : sans requetes Range, le navigateur ne
      // peut pas se positionner dans un flux, et le bouclage de la musique
      // repart du debut au lieu du point demande.
      'Accept-Ranges': 'bytes',
    };

    const range = req.headers.range;
    if (range) {
      const m = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
      if (m) {
        let start = m[1] === '' ? null : parseInt(m[1], 10);
        let end = m[2] === '' ? null : parseInt(m[2], 10);
        if (start === null && end !== null) {            // bytes=-N : N derniers octets
          start = Math.max(0, st.size - end);
          end = st.size - 1;
        } else {
          if (start === null) start = 0;
          if (end === null || end >= st.size) end = st.size - 1;
        }
        if (start > end || start >= st.size) {
          res.writeHead(416, { 'Content-Range': `bytes */${st.size}` });
          res.end();
          return;
        }
        res.writeHead(206, {
          ...base,
          'Content-Range': `bytes ${start}-${end}/${st.size}`,
          'Content-Length': end - start + 1,
        });
        if (req.method === 'HEAD') { res.end(); return; }
        fs.createReadStream(filePath, { start, end }).pipe(res);
        return;
      }
    }

    // Les fichiers .js et .html sont réécrits pour que leurs chemins « ad »
    // pointent vers les noms neutres (voir NEUTRE). On les lit en entier plutôt
    // que de les streamer : ils sont petits et n'ont pas besoin de Range.
    const ext = path.extname(filePath).toLowerCase();
    if (ext === '.js' || ext === '.html') {
      fs.readFile(filePath, 'utf8', (e, txt) => {
        if (e) { res.writeHead(500).end('500'); return; }
        const corps = Buffer.from(neutraliserContenu(txt), 'utf8');
        res.writeHead(200, { ...base, 'Content-Length': corps.length });
        if (req.method === 'HEAD') { res.end(); return; }
        res.end(corps);
      });
      return;
    }

    res.writeHead(200, { ...base, 'Content-Length': st.size });
    if (req.method === 'HEAD') { res.end(); return; }
    fs.createReadStream(filePath).pipe(res);
  });
});

server.listen(PORT, () => {
  const nets = os.networkInterfaces();
  const lan = [];
  for (const name of Object.keys(nets)) {
    for (const n of nets[name] || []) {
      if (n.family === 'IPv4' && !n.internal) lan.push(n.address);
    }
  }
  console.log('');
  console.log('  VOID HAULER - prototype');
  console.log('  ------------------------------------');
  console.log(`  local     http://localhost:${PORT}`);
  lan.forEach((ip) => console.log(`  telephone http://${ip}:${PORT}`));
  console.log('');
  console.log('  Ctrl+C pour arreter.');
  console.log('');
});
