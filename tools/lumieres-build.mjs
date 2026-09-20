/**
 * Assemble src/config/shipLights.js depuis les detections individuelles.
 *
 *   node tools/detect-lumieres.mjs scout     (pour chaque vaisseau)
 *   node tools/lumieres-build.mjs            (puis une fois)
 *
 * Separe de la detection parce que celle-ci demande un navigateur et prend
 * plusieurs secondes par coque : on ne redetecte que le portrait qui change.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ORDRE = ['scout', 'ranger', 'hornet', 'raptor', 'mule', 'mammoth', 'aegis', 'titan'];

const lignes = [];
for (const s of ORDRE) {
  const f = join(ROOT, 'tools', `_lum-${s}.json`);
  if (!existsSync(f)) {
    console.error(`Detection manquante pour ${s} — lancer detect-lumieres.mjs ${s}`);
    process.exit(1);
  }
  const pts = JSON.parse(readFileSync(f, 'utf8'));
  const compact = pts.map(([x, y]) => `[${Math.round(x * 10) / 10},${Math.round(y * 10) / 10}]`).join(',');
  lignes.push(`  ${s}: [${compact}],`);
  console.log(`  ${s.padEnd(9)} ${pts.length} lumieres`);
}

const src = `// Position des témoins lumineux sur chaque portrait de vaisseau.
//
// Coordonnées en POURCENTAGE de la vignette, détectées par
// tools/detect-lumieres.mjs : le script isole les taches vives et ramassées
// de l'image, écarte les longues bandes néon par leur forme, et rend le
// centre de chacune.
//
// À quoi ça sert : le garage pose un petit point animé sur chaque position,
// avec son propre rythme. Sans ces coordonnées on ne peut faire varier que
// l'image entière — le navigateur ne voit qu'une grille de pixels, jamais
// « douze lumières ». C'est ce qui distingue un vaisseau dont les témoins
// vivent chacun leur vie d'une vignette qui pulse en bloc.
//
// Régénérer après un changement de portrait :
//   node tools/detect-lumieres.mjs <vaisseau>
//   node tools/lumieres-build.mjs
export const SHIP_LIGHTS = {
${lignes.join('\n')}
};
`;
writeFileSync(join(ROOT, 'src', 'config', 'shipLights.js'), src, 'utf8');
console.log('\nsrc/config/shipLights.js ecrit.');
