/**
 * Chaque mode dessine-t-il tout ce qu'un mode doit dessiner ?
 *
 *   node tools/hud-modes-test.mjs
 *
 * Le HUD a une variante par mode — expédition, course, convoi — et chacune
 * doit terminer par les mêmes gestes : dessiner la manette, et les retours de
 * dégâts. Le convoi les avait oubliés : le stick RÉPONDAIT au doigt mais rien
 * ne le dessinait, et on pilotait à l'aveugle.
 *
 * Un test qui ne regarderait qu'un mode ne verrait rien. Celui-ci les compare
 * ENTRE EUX : ce que fait la variante de référence, les autres doivent le
 * faire aussi.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const source = readFileSync(join(ROOT, 'src', 'render', 'Hud.js'), 'utf8');

let echecs = 0;
const verifier = (nom, ok, detail) => {
  if (ok) { console.log(`  ok   ${nom} — ${detail}`); return; }
  console.error(`  ÉCHEC ${nom} — ${detail}`);
  echecs++;
};

/** Corps d'une méthode, de sa signature à l'accolade de même niveau. */
function corps(nom) {
  const debut = source.indexOf(`  ${nom}(`);
  if (debut < 0) return null;
  let profondeur = 0, i = source.indexOf('{', debut);
  const ouvre = i;
  for (; i < source.length; i++) {
    if (source[i] === '{') profondeur++;
    else if (source[i] === '}') { profondeur--; if (!profondeur) break; }
  }
  return source.slice(ouvre, i + 1);
}

// Les trois variantes du HUD. `draw` est la référence : c'est le mode le plus
// ancien et le plus complet.
const MODES = [
  { nom: 'draw', libelle: 'expédition' },
  { nom: 'drawRace', libelle: 'course' },
  { nom: 'drawConvoi', libelle: 'convoi' },
];

// Ce qu'un HUD doit faire quel que soit le mode. Chaque entrée dit POURQUOI :
// sans ça, un futur mode reproduirait l'oubli en croyant bien faire.
const OBLIGATOIRE = [
  { appel: '_stick(', quoi: 'dessine la manette',
    pourquoi: 'sinon le stick répond au doigt sans être visible' },
  { appel: '_flashes(', quoi: 'dessine les retours de dégâts',
    pourquoi: 'sinon encaisser un choc ne se voit pas' },
];

console.log('les trois variantes du HUD\n');
for (const m of MODES) {
  const c = corps(m.nom);
  if (!c) {
    verifier(`${m.libelle} : la méthode existe`, false, `${m.nom} introuvable`);
    continue;
  }
  for (const o of OBLIGATOIRE) {
    verifier(`${m.libelle} ${o.quoi}`, c.includes(o.appel),
      c.includes(o.appel) ? o.appel.replace('(', '') : o.pourquoi);
  }
}

// --- et le dispatch doit atteindre chaque variante --------------------------
// Une variante parfaite mais jamais appelée ne sert à rien : c'est exactement
// ce qui est arrivé au rendu de la route du convoi.
console.log('\nle dispatch atteint chaque mode');
{
  const d = corps('draw') || '';
  verifier('la course a sa sortie', /g\.race/.test(d) && /drawRace/.test(d),
    'draw() renvoie vers drawRace');
  verifier('le convoi a la sienne', /convoi/.test(d) && /drawConvoi/.test(d),
    'draw() renvoie vers drawConvoi');
}

console.log();
if (echecs) {
  console.error(`${echecs} vérification(s) en échec — un mode ne dessine pas`);
  console.error('tout ce qu\'il doit dessiner.');
  process.exit(1);
}
console.log('OK — les trois HUD dessinent la manette et les dégâts.');
