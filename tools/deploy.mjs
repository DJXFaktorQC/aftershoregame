/**
 * Déploie le site sur l'hébergement, par SFTP.
 *
 *   node tools/deploy.mjs            envoie ce qui a changé
 *   node tools/deploy.mjs --tout     réenvoie tout, même l'identique
 *
 * Ce qui part :
 *   /               la page d'accueil (web/_lp/out)
 *   /play           le jeu, publicité coupée
 *   /download       l'APK Android, publicité coupée
 *
 * Les identifiants viennent de .env, jamais du code. Voir .env.example.
 *
 * Un envoi ne supprime rien à distance : on écrase et on ajoute. Retirer un
 * fichier du serveur reste un geste manuel — c'est voulu, un script de
 * déploiement ne doit pas pouvoir vider un site sur une erreur de chemin.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync, existsSync, writeFileSync, statSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, relative } from 'node:path';
import { createHash } from 'node:crypto';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE = join(ROOT, 'build-web');
const EMPREINTES = join(ROOT, 'build-web', '.deployees.json');
const TOUT = process.argv.includes('--tout');

// --- configuration ----------------------------------------------------------
const envPath = join(ROOT, '.env');
if (!existsSync(envPath)) {
  console.error('Aucun .env. Copier .env.example et le remplir.');
  process.exit(1);
}
const cfg = {};
for (const ligne of readFileSync(envPath, 'utf8').split(/\r?\n/)) {
  const m = ligne.match(/^\s*([A-Z_]+)\s*=\s*(.*)$/);
  if (m) cfg[m[1]] = m[2].trim();
}
for (const requis of ['DEPLOY_HOST', 'DEPLOY_USER', 'DEPLOY_PATH']) {
  if (!cfg[requis]) { console.error(`${requis} manquant dans .env`); process.exit(1); }
}
if (!cfg.DEPLOY_KEY || !existsSync(cfg.DEPLOY_KEY)) {
  console.error(`Clé SSH introuvable : ${cfg.DEPLOY_KEY || '(vide)'}`);
  process.exit(1);
}
if (!existsSync(SOURCE)) {
  console.error('build-web/ absent. Lancer d\'abord : npm run web:build');
  process.exit(1);
}

// --- inventaire local -------------------------------------------------------
function parcourir(dir, acc = []) {
  for (const nom of readdirSync(dir)) {
    // Les fichiers de travail du script ne partent pas, mais les .htaccess
    // OUI : ils portent les types MIME, la compression et surtout la durée
    // de cache. Sans eux, la configuration par défaut du serveur mettait le
    // jeu en cache DIX ANS — aucune mise à jour n'aurait atteint un joueur
    // ayant déjà visité le site.
    if (nom.startsWith('.') && nom !== '.htaccess') continue;
    const p = join(dir, nom);
    const st = statSync(p);
    if (st.isDirectory()) parcourir(p, acc);
    else acc.push(p);
  }
  return acc;
}
const fichiers = parcourir(SOURCE);

// Empreintes : seuls les fichiers réellement modifiés repartent. Sur 63 Mo
// dont 26 de musique qui ne bouge jamais, la différence est considérable.
const ancien = existsSync(EMPREINTES) && !TOUT
  ? JSON.parse(readFileSync(EMPREINTES, 'utf8')) : {};
const nouveau = {};
const aEnvoyer = [];
for (const f of fichiers) {
  const rel = relative(SOURCE, f).replace(/\\/g, '/');
  const somme = createHash('sha1').update(readFileSync(f)).digest('hex');
  nouveau[rel] = somme;
  if (ancien[rel] !== somme) aEnvoyer.push({ local: f, rel });
}

const poids = aEnvoyer.reduce((n, f) => n + statSync(f.local).size, 0);
console.log(`${fichiers.length} fichiers · ${aEnvoyer.length} à envoyer`
  + ` (${(poids / 1048576).toFixed(1)} Mo)`);
if (!aEnvoyer.length) { console.log('Rien à faire — le serveur est à jour.'); process.exit(0); }

// --- envoi ------------------------------------------------------------------
const base = cfg.DEPLOY_PATH.replace(/\/+$/, '');
const dossiers = [...new Set(aEnvoyer.map((f) => f.rel.split('/').slice(0, -1).join('/')))]
  .filter(Boolean)
  .sort((a, b) => a.split('/').length - b.split('/').length);

// Un seul lot de commandes SFTP : ouvrir une connexion par fichier prendrait
// des minutes là où le lot prend des secondes.
const lignes = [];
for (const d of dossiers) lignes.push(`-mkdir ${base}/${d}`);   // - : ignore si déjà là
// Chemins locaux en barres obliques : sftp traite l'antislash comme un
// caractere d'echappement et « D:\DEV\... » arrive en « D:DEV... ».
for (const f of aEnvoyer) {
  lignes.push(`put "${f.local.split('\\').join('/')}" "${base}/${f.rel}"`);
}
lignes.push('bye');

const lot = join(ROOT, 'build-web', '.lot.sftp');
writeFileSync(lot, lignes.join('\n') + '\n', 'utf8');

const args = ['-i', cfg.DEPLOY_KEY, '-o', 'IdentitiesOnly=yes',
  '-o', 'StrictHostKeyChecking=accept-new', '-o', 'BatchMode=yes',
  '-P', cfg.DEPLOY_PORT || '22', '-b', lot,
  `${cfg.DEPLOY_USER}@${cfg.DEPLOY_HOST}`];

console.log('Envoi…');
const r = spawnSync('sftp', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const sortie = (r.stdout || '') + (r.stderr || '');
if (r.status !== 0) {
  console.error(sortie.split('\n').filter((l) => /error|denied|failure/i.test(l))
    .slice(0, 8).join('\n') || sortie.slice(-800));
  console.error('\nÉchec de l\'envoi. Les empreintes ne sont pas enregistrées :');
  console.error('relancer la commande reprendra tout.');
  process.exit(1);
}

// N'enregistrer qu'après un envoi réussi, sinon un échec ferait croire au
// prochain lancement que les fichiers sont en place.
writeFileSync(EMPREINTES, JSON.stringify(nouveau, null, 0), 'utf8');
console.log(`${aEnvoyer.length} fichiers envoyés.`);
