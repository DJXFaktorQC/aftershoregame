// Vérifie le système d'expérience.
//
//   node tools/xp-test.mjs
//
// Deux règles structurantes :
//   · le niveau ne donne AUCUN avantage de jeu — c'est un titre, pas une
//     puissance, sinon un joueur assidu écraserait les autres en course
//   · perdre de l'XP ne fait jamais redescendre de niveau : on perd la
//     progression d'une session, jamais un titre acquis

const store = {};
globalThis.localStorage = {
  getItem:(k)=>store[k]??null, setItem:(k,v)=>{store[k]=String(v);}, removeItem:(k)=>{delete store[k];},
};
const { SaveManager } = await import('../src/core/SaveManager.js');
const { XpSystem, levelFor } = await import('../src/systems/XpSystem.js');
const { XP } = await import('../src/config/balance.js');
const save = new SaveManager();
const xp = new XpSystem(save);

console.log('=== depart ===');
console.log('  niveau', xp.level, '· XP', xp.total, '· prochain dans', xp.toNext);

console.log('');
console.log('=== gains ===');
const r1 = xp.grant(XP.extract, 'extract');
console.log('  extraction  : +' + r1.gained + ' -> niveau ' + r1.level);
const r2 = xp.grant(XP.droneKill * 3, 'droneKill');
console.log('  3 drones    : +' + r2.gained + ' -> niveau ' + r2.level);

console.log('');
console.log('=== montee de niveau ===');
xp.grant(XP.totalFor(5) - xp.total, 'test');
console.log('  apres saut  : niveau', xp.level, '(attendu 5)');
console.log('  annonce     :', xp.takeLevelUp() || 'aucune');
console.log('  progression :', Math.round(xp.progress * 100) + '%');

console.log('');
console.log('=== perte (mode Gardien) ===');
xp.grant(400, 'gardien');
const avant = xp.total, niv = xp.level;
const perdu = xp.forfeit(100000);   // on tente de tout perdre
console.log('  perdu       :', perdu, 'XP');
console.log('  niveau      :', xp.level, niv === xp.level ? '(inchange — OK)' : '*** RETROGRADE ***');
console.log('  -> on perd la progression d\'une session, jamais un titre acquis');

const ok = xp.level === niv && perdu > 0 && levelFor(XP.totalFor(10)) === 10;
console.log('');
console.log(ok ? '  SYSTEME XP CORRECT' : '  *** PROBLEME ***');
process.exitCode = ok ? 0 : 1;
