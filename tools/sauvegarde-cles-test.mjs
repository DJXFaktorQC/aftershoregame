/**
 * La sauvegarde garde-t-elle TOUT ce que le jeu y écrit ?
 *
 *   node tools/sauvegarde-cles-test.mjs
 *
 * Le piège, trouvé en cherchant pourquoi une étape d'histoire imposée
 * revenait à zéro : la fusion au chargement parcourt les clés du MODÈLE
 * (`_deepMerge` itère `Object.keys(base)`). Une clé écrite par le jeu mais
 * absente de DEFAULT est donc relue... puis jetée, en silence.
 *
 * Quatre clés étaient dans ce cas. `campagne` remettait la campagne à la
 * première étape à chaque ouverture. `chasseFaite`, pire, est le verrou
 * « un avis de recherche par jour » : sans lui, il suffisait de relancer le
 * jeu pour réencaisser la prime.
 *
 * Aucun test ne pouvait attraper ça au cas par cas — c'est la CLASSE de bug
 * qu'on verrouille ici : toute clé que le code écrit doit survivre à un
 * aller-retour sur le disque.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

if (typeof localStorage === 'undefined') {
  const m = new Map();
  globalThis.localStorage = {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
  };
}
const { SaveManager } = await import('../src/core/SaveManager.js');

let echecs = 0;
const verifier = (nom, ok, detail) => {
  if (ok) { console.log(`  ok   ${nom} — ${detail}`); return; }
  console.error(`  ÉCHEC ${nom} — ${detail}`);
  echecs++;
};

// --- toutes les clés que le code écrit -------------------------------------
function fichiers(dir) {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? fichiers(p) : (p.endsWith('.js') ? [p] : []);
  });
}
const ecrites = new Set();
for (const f of fichiers('src')) {
  const src = readFileSync(f, 'utf8');
  // `save.data.x =` et `this.save.data.x =` : les écritures, pas les
  // lectures — une lecture d'une clé absente est inoffensive.
  for (const m of src.matchAll(/save\.data\.([a-zA-Z_][\w]*)\s*(?:=[^=]|\|\|=|\?\?=)/g)) {
    ecrites.add(m[1]);
  }
}

console.log('les clés écrites par le jeu');
verifier('le code écrit bien dans la sauvegarde', ecrites.size > 5,
  `${ecrites.size} clés repérées`);

// --- chacune survit-elle à un aller-retour ? -------------------------------
const modele = new Set(Object.keys(new SaveManager().data));
const absentes = [...ecrites].filter((k) => !modele.has(k));
verifier('chaque clé écrite figure dans le modèle', absentes.length === 0,
  absentes.length
    ? `ABSENTES (effacées au rechargement) : ${absentes.join(', ')}`
    : 'toutes présentes dans DEFAULT');

// --- la preuve par l'aller-retour, pas seulement par la liste --------------
// Une clé peut figurer dans DEFAULT et se perdre quand même (type
// incompatible, dictionnaire particulier). On écrit, on relit, on compare.
console.log('\nl\'aller-retour sur le disque');
{
  const s = new SaveManager();
  const temoins = {
    campagne: 4,
    chasseFaite: 20260909,
    gardianRecord: { vagues: 7, xp: 1234 },
    pret: { coque: 'mule', precedente: 'scout' },
    credits: 4242,
    ship: 'hornet',
  };
  Object.assign(s.data, temoins);
  s.data.ownedShips = ['scout', 'hornet'];
  s.save();

  const relu = new SaveManager();
  for (const [k, v] of Object.entries(temoins)) {
    const got = relu.data[k];
    const pareil = JSON.stringify(got) === JSON.stringify(v);
    verifier(`« ${k} » survit au rechargement`, pareil,
      `écrit ${JSON.stringify(v)} · relu ${JSON.stringify(got)}`);
  }
  verifier('la flotte survit aussi',
    JSON.stringify(relu.data.ownedShips) === JSON.stringify(['scout', 'hornet']),
    JSON.stringify(relu.data.ownedShips));
}

console.log(echecs
  ? `\n${echecs} échec(s) — des données de joueur se perdent`
  : '\nrien ne se perd entre deux ouvertures du jeu.');
process.exit(echecs ? 1 : 0);
