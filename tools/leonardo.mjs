/**
 * Génère une image via Leonardo.ai et la range dans assets/.
 *
 *   node tools/leonardo.mjs "un remorqueur spatial rouillé, vue de trois quarts"
 *   node tools/leonardo.mjs --sortie assets/ships/tug.webp --taille 768x768 "…"
 *   node tools/leonardo.mjs --solde
 *
 * Options :
 *   --sortie <chemin>   fichier de destination (défaut : assets/gen/<horodatage>.webp)
 *   --taille <LxH>      dimensions, multiples de 8 (défaut 1024x1024)
 *   --modele <nom>      lucid | phoenix | flux | fluxrapide  (défaut lucid)
 *   --nb <n>            nombre de propositions, 1 à 4 (défaut 1)
 *   --transparent       fond alpha — pour un portrait de vaisseau
 *   --brut              garde le PNG d'origine au lieu de convertir en webp
 *   --solde             affiche les jetons restants et sort
 *
 * La clé vit dans .env (LEONARDO_API_KEY), jamais dans le code ni dans le
 * dépôt — même règle que les identifiants de déploiement.
 *
 * ATTENTION : chaque génération consomme de vrais jetons du compte. L'outil
 * annonce le coût et le solde restant à chaque appel.
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync, unlinkSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join, extname } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const API = 'https://cloud.leonardo.ai/api/rest/v1';

// Les modèles utiles pour ce jeu. Lucid Origin par défaut : c'est celui qui
// rend le mieux les surfaces métalliques et les éclairages durs du décor.
const MODELES = {
  lucid: { id: '7b592283-e8a7-4c5a-9ba6-d18c31f258b9', nom: 'Lucid Origin' },
  realism: { id: '05ce0082-2d80-4a2d-8653-4d1c85e2418e', nom: 'Lucid Realism' },
  phoenix: { id: 'de7d3faf-762f-48e0-b3b7-9d0ac3a3fcf3', nom: 'Phoenix 1.0', alchemy: true },
  flux: { id: 'b2614463-296c-462a-9586-aafdb8f00e36', nom: 'Flux Dev' },
  fluxrapide: { id: '1dd50843-d653-4516-a8e3-f0238ee453ff', nom: 'Flux Schnell' },
};

// --- configuration ----------------------------------------------------------
const envPath = join(ROOT, '.env');
if (!existsSync(envPath)) {
  console.error('Aucun .env. Copier .env.example et y mettre LEONARDO_API_KEY.');
  process.exit(1);
}
const cfg = {};
for (const ligne of readFileSync(envPath, 'utf8').split(/\r?\n/)) {
  const m = ligne.match(/^\s*([A-Z_]+)\s*=\s*(.*)$/);
  if (m) cfg[m[1]] = m[2].trim();
}
const CLE = cfg.LEONARDO_API_KEY;
if (!CLE) {
  console.error('LEONARDO_API_KEY manquante dans .env');
  process.exit(1);
}

const entetes = {
  authorization: `Bearer ${CLE}`,
  accept: 'application/json',
  'content-type': 'application/json',
};

const appel = async (chemin, options = {}) => {
  const r = await fetch(API + chemin, { headers: entetes, ...options });
  const texte = await r.text();
  let json = null;
  try { json = JSON.parse(texte); } catch { /* réponse non JSON */ }
  if (!r.ok) {
    console.error(`Leonardo a répondu ${r.status} :`);
    console.error(texte.slice(0, 400));
    process.exit(1);
  }
  return json;
};

/** Jetons restants sur le compte. */
async function solde() {
  const j = await appel('/me');
  const u = j?.user_details?.[0] || {};
  return {
    nom: u.user?.username || '(inconnu)',
    api: u.apiPaidTokens ?? 0,
    abonnement: u.subscriptionTokens ?? 0,
  };
}

// --- arguments --------------------------------------------------------------
const args = process.argv.slice(2);
const lire = (nom, defaut) => {
  const i = args.indexOf(nom);
  if (i < 0 || i + 1 >= args.length) return defaut;
  const v = args[i + 1];
  args.splice(i, 2);
  return v;
};
const drapeau = (nom) => {
  const i = args.indexOf(nom);
  if (i < 0) return false;
  args.splice(i, 1);
  return true;
};

if (drapeau('--solde')) {
  const s = await solde();
  console.log(`compte ${s.nom}`);
  console.log(`  jetons API        ${s.api}`);
  console.log(`  jetons abonnement ${s.abonnement}`);
  process.exit(0);
}

const transparent = drapeau('--transparent');
const brut = drapeau('--brut');
const sortieArg = lire('--sortie', null);
const tailleArg = lire('--taille', '1024x1024');
const modeleArg = lire('--modele', 'lucid');
const nb = Math.max(1, Math.min(4, Number(lire('--nb', '1')) || 1));
const invite = args.join(' ').trim();

if (!invite) {
  console.error('Aucune description fournie.\n');
  console.error('  node tools/leonardo.mjs "un remorqueur spatial rouillé"');
  console.error('  node tools/leonardo.mjs --solde');
  process.exit(1);
}

const modele = MODELES[modeleArg];
if (!modele) {
  console.error(`Modèle inconnu : ${modeleArg}`);
  console.error(`Disponibles : ${Object.keys(MODELES).join(', ')}`);
  process.exit(1);
}

const [larg, haut] = tailleArg.split('x').map(Number);
if (!larg || !haut || larg % 8 || haut % 8) {
  console.error(`Taille invalide : ${tailleArg} (multiples de 8, ex. 1024x1024)`);
  process.exit(1);
}

// --- génération -------------------------------------------------------------
const avant = await solde();
console.log(`modèle ${modele.nom} · ${larg}×${haut} · ${nb} image(s)`);
console.log(`jetons avant : ${avant.api} (API) + ${avant.abonnement} (abonnement)`);
console.log(`\n« ${invite} »\n`);

const corps = {
  prompt: invite,
  modelId: modele.id,
  width: larg,
  height: haut,
  num_images: nb,
};
// Alchemy affine le rendu, mais tous les modeles ne l acceptent pas : Lucid
// Origin le refuse avec une erreur 400. On ne le demande donc que la ou il
// existe, plutot que de le coder en dur.
if (modele.alchemy) corps.alchemy = true;
if (transparent) corps.transparency = 'foreground_only';

const lance = await appel('/generations', {
  method: 'POST',
  body: JSON.stringify(corps),
});
const id = lance?.sdGenerationJob?.generationId;
if (!id) {
  console.error('Aucun identifiant de génération renvoyé.');
  console.error(JSON.stringify(lance).slice(0, 300));
  process.exit(1);
}
console.log(`génération ${id} lancée…`);

// Attente : Leonardo travaille en quelques dizaines de secondes. On interroge
// posément — marteler l'API ne la rend pas plus rapide.
let images = null;
for (let essai = 0; essai < 60; essai++) {
  await new Promise((r) => setTimeout(r, 3000));
  const j = await appel(`/generations/${id}`);
  const g = j?.generations_by_pk;
  if (g?.status === 'COMPLETE') { images = g.generated_images || []; break; }
  if (g?.status === 'FAILED') {
    console.error('La génération a échoué côté Leonardo.');
    process.exit(1);
  }
  if (essai % 5 === 4) process.stdout.write('.');
}
if (!images) {
  console.error('\nDélai dépassé : la génération n\'a pas abouti en 3 minutes.');
  console.error(`Elle peut avoir réussi — vérifier avec l'identifiant ${id}.`);
  process.exit(1);
}
if (!images.length) {
  console.error('Génération terminée mais aucune image renvoyée.');
  process.exit(1);
}

// --- enregistrement ---------------------------------------------------------
const horodatage = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
const base = sortieArg
  ? join(ROOT, sortieArg)
  : join(ROOT, 'assets', 'gen', `${horodatage}.webp`);
mkdirSync(dirname(base), { recursive: true });

const ecrits = [];
for (let i = 0; i < images.length; i++) {
  const url = images[i].url;
  const png = Buffer.from(await (await fetch(url)).arrayBuffer());

  // Plusieurs propositions : on numérote pour ne pas les écraser entre elles.
  const suffixe = images.length > 1 ? `-${i + 1}` : '';
  const ext = extname(base) || '.webp';
  const cible = base.replace(new RegExp(`${ext.replace('.', '\\.')}$`), `${suffixe}${ext}`);

  if (brut || ext.toLowerCase() === '.png') {
    writeFileSync(cible, png);
    ecrits.push(cible);
    continue;
  }

  // Conversion en webp par tools/make-webp.mjs — le convertisseur du projet,
  // qui passe par Chrome. On ne rajoute pas de dépendance (cwebp n'est pas
  // installé ici) et toutes les images du jeu suivent le même chemin.
  const tmp = cible.replace(/\.[^.]+$/, '.tmp.png');
  writeFileSync(tmp, png);
  const rel = (p) => p.replace(ROOT + '\\', '').replace(/\\/g, '/');
  try {
    execFileSync('node', [join(ROOT, 'tools', 'make-webp.mjs'),
      `${rel(tmp)}=${rel(cible)}:${larg}`], { stdio: 'pipe' });
    ecrits.push(cible);
    unlinkSync(tmp);
  } catch (e) {
    // La conversion a échoué : on garde le PNG plutôt que de perdre l'image
    // qu'on vient de payer.
    const secours = cible.replace(/\.webp$/i, '.png');
    writeFileSync(secours, png);
    ecrits.push(secours);
    try { unlinkSync(tmp); } catch { /* déjà parti */ }
    console.log('  (conversion webp impossible : PNG conservé)');
  }
}

const apres = await solde();
const coutApi = avant.api - apres.api;
const coutAbo = avant.abonnement - apres.abonnement;

console.log('\nimages écrites :');
for (const f of ecrits) {
  const ko = (readFileSync(f).length / 1024).toFixed(0);
  console.log(`  ${f.replace(ROOT + '\\', '').replace(/\\/g, '/')}  ${ko} Ko`);
}
console.log(`\ncoût : ${coutApi + coutAbo} jeton(s)`);
console.log(`reste : ${apres.api} (API) + ${apres.abonnement} (abonnement)`);
