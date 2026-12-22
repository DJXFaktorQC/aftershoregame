/**
 * La chasse fonctionne-t-elle de bout en bout ?
 *
 *   node tools/chasse-jeu-test.mjs
 *
 * chasse-test.mjs vérifie l'ÉQUILIBRAGE — les rapports qui rendent une traque
 * jouable. Celui-ci vérifie qu'elle TOURNE : l'avis se génère, la cible se
 * pose quand on approche, elle fuit blessée, l'abattre paie, et on ne peut
 * pas encaisser deux fois.
 *
 * Sans navigateur : on fait tourner le vrai GameManager.
 */
import { GameManager, STATE } from '../src/core/GameManager.js';
import { SaveManager } from '../src/core/SaveManager.js';
import { EconomyManager } from '../src/systems/EconomyManager.js';
import { XpSystem } from '../src/systems/XpSystem.js';
import {
  ChasseSystem, avisDuJour, positionAnnoncee, rayonRecherche,
} from '../src/systems/ChasseSystem.js';
import { CHASSE } from '../src/config/balance.js';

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
  save.data.ownedShips = ['scout', 'aegis'];
  save.data.ship = 'aegis';
  save.data.xp = 999999;
  // Verrou du jour remis à zéro : les blocs partagent le même localStorage,
  // et l'avis encaissé par l'un refusait de s'ouvrir pour le suivant. Le
  // bloc « une seule fois par jour » pose lui-même son verrou — les autres
  // doivent partir d'une journée neuve.
  save.data.chasseFaite = 0;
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

console.log('l\'avis du jour');
{
  const a = avisDuJour();
  verifier('un pirate est désigné', !!a.nom, `${a.nom}, ${a.titre}`);
  verifier('il est loin de la station',
    Math.hypot(a.x, a.y) >= CHASSE.distance[0],
    `${Math.hypot(a.x, a.y).toFixed(0)} u`);

  // Déterministe : tout le monde traque le même pirate le même jour, comme
  // le circuit de course. Un temps de chasse devient comparable.
  const b = avisDuJour();
  verifier('le même avis pour tous, le même jour',
    a.nom === b.nom && a.x === b.x, `${a.nom} deux fois`);

  const demain = new Date(Date.now() + 86400000);
  const c = avisDuJour(demain);
  verifier('mais il change de jour en jour', c.jour !== a.jour,
    `jour ${a.jour} puis ${c.jour}`);
}

console.log('\nil faut la chercher');
{
  const a = avisDuJour();
  for (const sc of [0, 4]) {
    const p = positionAnnoncee(a, sc);
    const ecart = Math.hypot(p.x - a.x, p.y - a.y);
    // Le point annoncé est décalé du vrai (sinon le scanner donnerait la
    // réponse) mais reste DANS la zone affichée. Le décalage se mesure en
    // fraction du rayon, pas en unités fixes : à fort scanner la zone est
    // petite, et 100 u d'écart y seraient impossibles. Le code garantit un
    // décalage de 0,35 à 0,85 rayon ; on vérifie cette propriété-là.
    verifier(`scanner ${sc} : le point annoncé est décalé de la cible`,
      ecart >= p.r * 0.3, `${ecart.toFixed(0)} u d'écart (${(ecart / p.r * 100).toFixed(0)} % du rayon ${p.r.toFixed(0)} u)`);
    verifier(`scanner ${sc} : mais il reste dans la zone annoncée`,
      ecart <= p.r, `${ecart.toFixed(0)} u ≤ ${p.r.toFixed(0)} u`);
  }
  verifier('le scanner resserre vraiment la zone',
    rayonRecherche(4) < rayonRecherche(0) * 0.5,
    `${rayonRecherche(0)} u → ${rayonRecherche(4)} u`);
}

console.log('\nla cible se pose quand on approche');
{
  const g = nouveauJeu();
  g.chasse.accepter();
  g.startRun();
  const a = g.chasse.avis;

  // Au départ, loin de la zone : rien ne doit apparaître. Sinon le pirate
  // poursuivrait le joueur pendant toute la collecte.
  g.update(1 / 60);
  verifier('rien au départ', g.chasse.cible === null,
    `à ${Math.hypot(a.x, a.y).toFixed(0)} u de la cible`);

  // On approche.
  g.player.x = a.x; g.player.y = a.y + 400;
  g.update(1 / 60);
  verifier('la cible apparaît près de sa zone', !!g.chasse.cible,
    g.chasse.cible ? `${g.chasse.cible.nom} posé` : 'absente');
  verifier('avec son escorte',
    g.drones.length >= 1 + CHASSE.escorte,
    `${g.drones.length} hostiles`);
  verifier('elle est plus coriace qu\'un drone',
    g.chasse.cible.hp === CHASSE.hp, `${g.chasse.cible.hp} points`);
}

console.log('\nblessée, elle rompt le combat');
{
  const cible = { hp: CHASSE.hp, hpMax: CHASSE.hp };
  verifier('intacte, elle tient position',
    ChasseSystem.enFuite(cible) === false, 'pas encore en fuite');
  cible.hp = CHASSE.hp * (CHASSE.fuiteSeuil - 0.05);
  verifier('sous le seuil, elle fuit',
    ChasseSystem.enFuite(cible) === true,
    `${(CHASSE.fuiteSeuil * 100).toFixed(0)} % de structure`);
}

console.log('\nl\'abattre paie');
{
  const g = nouveauJeu();
  g.chasse.accepter();
  g.startRun();
  const credits0 = g.economy.credits;
  const xp0 = g.xp.total;
  const a = g.chasse.avis;

  g.player.x = a.x; g.player.y = a.y + 400;
  g.update(1 / 60);
  const cible = g.chasse.cible;
  verifier('la cible est là', !!cible, cible ? cible.nom : 'absente');

  // L'abattre par le chemin le plus court : la méthode commune aux deux
  // façons de mourir.
  g._droneAbattu(cible);

  verifier('la prime est versée',
    g.economy.credits === credits0 + CHASSE.prime,
    `${credits0} → ${g.economy.credits} cr`);
  verifier('l\'XP aussi', g.xp.total > xp0, `+${g.xp.total - xp0} XP`);
  verifier('la chasse est close', g.chasse.abattue === true, 'abattue');
}

console.log('\nune seule fois par jour');
{
  const g = nouveauJeu();
  g.chasse.accepter();
  g.startRun();
  const a = g.chasse.avis;
  g.player.x = a.x; g.player.y = a.y + 400;
  g.update(1 / 60);
  g._droneAbattu(g.chasse.cible);
  const apres = g.economy.credits;

  // Une deuxième tentative ne doit rien rapporter.
  const bis = g.chasse.encaisser();
  verifier('on n\'encaisse pas deux fois', bis === null,
    `crédits inchangés à ${apres}`);

  // Et relancer une expédition ne redonne pas l'avis du jour.
  verifier('l\'avis du jour est consommé', g.chasse.dejaFaite() === true,
    'marqué dans la sauvegarde');
  verifier('accepter à nouveau est refusé',
    g.chasse.accepter() === null, 'aucun nouvel avis aujourd\'hui');
}

console.log('\nelle s\'ouvre au bon niveau');
{
  const g = nouveauJeu();
  verifier('un débutant n\'y a pas accès',
    g.chasse.ouverte(CHASSE.minLevel - 1) === false,
    `niveau ${CHASSE.minLevel - 1}`);
  verifier('au niveau requis, elle s\'ouvre',
    g.chasse.ouverte(CHASSE.minLevel) === true,
    `niveau ${CHASSE.minLevel}`);
}

console.log('\nelle ne déborde pas sur les autres modes');
{
  // Course et patrouille ont leur propre monde : une cible de chasse n'y a
  // rien à faire, et son escorte fausserait un chrono ou une vague.
  for (const [nom, lancer] of [
    ['course', (g) => { g.save.data.ownedShips.push('hornet'); g.startRace('daily'); }],
    ['patrouille', (g) => g.startGardian()],
  ]) {
    const g = nouveauJeu();
    g.chasse.accepter();
    lancer(g);
    const a = g.chasse.avis;
    g.player.x = a.x; g.player.y = a.y + 400;
    g.update(1 / 60);
    verifier(`aucune cible en ${nom}`, g.chasse.cible === null,
      'la chasse reste en expédition');
  }
}

console.log();
if (echecs) {
  console.error(`${echecs} vérification(s) en échec.`);
  process.exit(1);
}
console.log('OK — la chasse tourne de bout en bout.');
