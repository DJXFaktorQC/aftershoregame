// Répare un fichier dont les accents ont été doublement encodés.
//
//   node tools/fix-mojibake.mjs src/config/balance.js
//
// Cause : lire un fichier UTF-8 comme du Latin-1 puis le réécrire en UTF-8.
// Chaque caractère accentué devient deux caractères (é -> Ã©). L'opération
// est réversible tant qu'elle n'a été appliquée qu'une fois : on relit les
// octets comme du Latin-1 et on les réinterprète en UTF-8.

import { readFileSync, writeFileSync } from 'node:fs';

const file = process.argv[2];
if (!file) {
  console.error('Usage : node tools/fix-mojibake.mjs <fichier>');
  process.exit(1);
}

const brut = readFileSync(file);
// Un BOM ajouté au passage doit partir : il ferait échouer les analyseurs.
const sansBom = brut[0] === 0xEF && brut[1] === 0xBB && brut[2] === 0xBF
  ? brut.subarray(3) : brut;

const compte = (s) => (s.match(/Ã.|â€|Å"|Â./g) || []).length;

let texte = sansBom.toString('utf8');
const avantN = compte(texte);
let passes = 0;

// La corruption peut avoir été appliquée plusieurs fois : chaque
// aller-retour PowerShell en rajoute une couche. On dépile tant que ça
// s'améliore, jamais au-delà.
while (passes < 5) {
  const essai = Buffer.from(texte, 'latin1').toString('utf8');
  if (essai.includes('�')) break;      // on sortirait du cas réversible
  if (compte(essai) >= compte(texte)) break;
  texte = essai;
  passes++;
}

if (passes === 0) {
  console.error('Aucune amélioration possible. Rien n’a été modifié.');
  process.exit(1);
}

writeFileSync(file, texte, 'utf8');
console.log(`${file} : ${avantN} séquences corrompues -> ${compte(texte)} `
  + `(${passes} passe${passes > 1 ? 's' : ''} de décodage)`);
