/**
 * Le mode CONVOI fonctionne-t-il de bout en bout ?
 *
 *   node tools/convoi-jeu-test.mjs
 *
 * convoi-test.mjs vérifie l'ÉQUILIBRAGE — les rapports qui font le mode.
 * Celui-ci vérifie que le mode TOURNE : la route se peuple, le fret s'abîme,
 * l'arrivée paie, et mourir perd le chargement.
 *
 * Sans navigateur : on fait tourner le vrai GameManager.
 */
import { GameManager, STATE } from '../src/core/GameManager.js';
import { SaveManager } from '../src/core/SaveManager.js';
import { EconomyManager } from '../src/systems/EconomyManager.js';
import { XpSystem } from '../src/systems/XpSystem.js';
import { CONVOI, SHIPS, WORLD } from '../src/config/balance.js';

// Hors navigateur : la sauvegarde n'a nulle part où écrire.
if (typeof localStorage === 'undefined') {
  const m = new Map();
  globalThis.localStorage = {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
  };
}

let echecs = 0;
const verifier = (nom, ok, detail) => {
  if (ok) { console.log(`  ok   ${nom} — ${detail}`); return; }
  console.error(`  ÉCHEC ${nom} — ${detail}`);
  echecs++;
};

const muet = new Proxy({}, { get: () => () => {} });
function nouveauJeu() {
  const save = new SaveManager();
  save.data.ownedShips = ['scout', 'mule'];
  save.data.ship = 'mule';
  save.data.xp = 999999;
  const economy = new EconomyManager(save);
  const xp = new XpSystem(save);
  return new GameManager({
    save, economy, xp,
    audio: muet, hud: muet, stats: muet,
    input: { update() {}, x: 0, y: 0, power: 0, setAnchor() {}, stop() {} },
    cam: new Proxy({ zoom: 1 }, { get: (o, k) => (k in o ? o[k] : () => {}) }),
    view: { w: 420, h: 900 },
  });
}

console.log('les contrats');
{
  const g = nouveauJeu();
  const offres = g.convoi.offres('mule');
  verifier('trois contrats proposés', offres.length === 3,
    offres.map((o) => o.id).join(', '));
  for (const o of offres) {
    verifier(`${o.id} : le carburant est défrayé`, o.carburant > 0,
      `prime ${o.prime} + carburant ${o.carburant} = ${o.prime + o.carburant} cr`);
  }
  // Le volume suit la soute du vaisseau : le MAMMOTH porte plus par voyage,
  // c'est ce qui en fait une promotion et pas une coque de plus.
  const m = g.convoi.offres('mammoth').find((o) => o.id === 'longue');
  const mu = offres.find((o) => o.id === 'longue');
  verifier('le MAMMOTH emporte plus que le MULE', m.volume > mu.volume,
    `${m.volume} contre ${mu.volume} de volume`);
}

console.log('\nla livraison démarre');
{
  const g = nouveauJeu();
  const ok = g.startConvoi('regional');
  verifier('le convoi part', ok === true && g.convoi.actif, `state = ${g.state}`);
  verifier('au centre de la station', Math.hypot(g.player.x, g.player.y) < 0.001,
    `${Math.hypot(g.player.x, g.player.y).toFixed(3)} u`);

  // La soute part PLEINE : c'est ce qui rend la fuite impossible.
  verifier('la soute est chargée', g.cargo.usedVolume > 0,
    `${g.cargo.usedVolume} de volume, masse ${g.cargo.mass.toFixed(0)}`);
  verifier('le fret pèse vraiment', g.cargo.mass > SHIPS.mule.mass,
    `fret ${g.cargo.mass.toFixed(0)} contre ${SHIPS.mule.mass} à vide`);

  // Et la route est déjà peuplée : partir dans le vide donnerait un premier
  // segment sans aucun obstacle.
  const hostiles = g.mines.length + g.drones.length + g.asteroids.length;
  verifier('la route est peuplée dès le départ', hostiles > 0,
    `${g.asteroids.length} astéroïdes, ${g.mines.length} mines, ${g.drones.length} drones`);
}

console.log('\nle fret s\'abîme');
{
  const g = nouveauJeu();
  g.startConvoi('regional');
  verifier('il part intact', g.convoi.integrite === 1, 'intégrité 1.00');

  g.convoi.abimer('choc');
  const apresChoc = g.convoi.integrite;
  verifier('une collision l\'entame', apresChoc < 1,
    `intégrité ${apresChoc.toFixed(2)}`);

  g.convoi.abimer('mine');
  verifier('une mine coûte plus cher qu\'un choc',
    1 - apresChoc < apresChoc - g.convoi.integrite,
    `choc -${(1 - apresChoc).toFixed(2)}, mine -${(apresChoc - g.convoi.integrite).toFixed(2)}`);

  // On livre TOUJOURS quelque chose : rentrer les mains vides après deux
  // minutes de vol est la punition qui fait fermer le jeu.
  for (let i = 0; i < 50; i++) g.convoi.abimer('mine');
  verifier('mais jamais rien', g.convoi.integrite >= CONVOI.fretMinimum,
    `plancher à ${g.convoi.integrite.toFixed(2)}`);
}

console.log('\narriver paie');
{
  const g = nouveauJeu();
  const credits0 = g.economy.credits;
  const xp0 = g.xp.total;
  g.startConvoi('local');
  const contrat = g.convoi.contrat;

  // Téléporter le convoi à destination : on teste la livraison, pas le vol.
  g.player.y = -contrat.distance;
  g.update(1 / 60);

  verifier('la livraison se conclut', g.state === STATE.RESULT,
    `état = ${g.state}`);
  const bilan = g.lastConvoi;
  verifier('un bilan est produit', !!bilan, bilan ? `${bilan.credits} cr` : 'aucun');
  if (bilan) {
    verifier('les crédits sont versés', g.economy.credits === credits0 + bilan.credits,
      `${credits0} -> ${g.economy.credits}`);
    verifier('l\'XP aussi', g.xp.total > xp0, `+${g.xp.total - xp0} XP`);
    verifier('le carburant est remboursé', bilan.carburant > 0,
      `${bilan.carburant} cr de défraiement`);
    verifier('livré intact, la prime est pleine', bilan.integrite === 1,
      `intégrité ${bilan.integrite}`);
  }
}

console.log('\nun fret abîmé paie moins');
{
  const plein = (abimer) => {
    const g = nouveauJeu();
    g.startConvoi('local');
    for (let i = 0; i < abimer; i++) g.convoi.abimer('mine');
    g.player.y = -g.convoi.contrat.distance;
    g.update(1 / 60);
    return g.lastConvoi;
  };
  const intact = plein(0);
  const casse = plein(4);
  verifier('un chargement saccagé rapporte nettement moins',
    casse.credits < intact.credits,
    `${casse.credits} contre ${intact.credits} cr`);
  verifier('l\'écart est significatif',
    intact.prime / casse.prime >= 1.5,
    `prime ${intact.prime} contre ${casse.prime} (×${(intact.prime / casse.prime).toFixed(1)})`);
}

console.log('\nmourir perd le fret');
{
  const g = nouveauJeu();
  const credits0 = g.economy.credits;
  g.startConvoi('longue');
  g.player.hp = 0; g.player.alive = false;
  g._die();
  verifier('le convoi est perdu', !g.convoi.actif, `phase = ${g.convoi.phase}`);
  verifier('aucune prime', g.economy.credits === credits0,
    `${credits0} -> ${g.economy.credits} cr`);
  verifier('le fret ne se revend pas', g.cargo.usedVolume === 0,
    `soute à ${g.cargo.usedVolume}`);
  verifier('un ecran de fin est presente', g.state !== 'playing', `etat = ${g.state}`);
}

console.log('\nla ponctualité est un bonus, pas un couperet');
{
  const g = nouveauJeu();
  g.startConvoi('local');
  // Dépasser largement le délai.
  g.convoi.temps = g.convoi.contrat.delai + 100;
  g.player.y = -g.convoi.contrat.distance;
  g.update(1 / 60);
  const bilan = g.lastConvoi;
  verifier('en retard, la livraison compte quand même', !!bilan && bilan.credits > 0,
    `${bilan.credits} cr malgré ${Math.round(bilan.temps)}s pour ${bilan.delai}s`);
  verifier('mais sans le bonus', bilan.aLheure === false, 'ponctualité manquée');
}

console.log();
if (echecs) {
  console.error(`${echecs} vérification(s) en échec.`);
  process.exit(1);
}
console.log('OK — le convoi fonctionne de bout en bout.');
