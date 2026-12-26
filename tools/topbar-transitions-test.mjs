/**
 * Les transitions entre modes laissent-elles le BON mode détecté ?
 *
 *   node tools/topbar-transitions-test.mjs
 *
 * La TopBar choisit son visage avec TopBar.detectMode(game), d'après les flags
 * race / convoi.actif / gardian.actif. Si un starter oublie d'éteindre le mode
 * précédent, la barre affiche le mauvais : on lance une expédition et la barre
 * reste en « convoi » parce que convoi.actif n'a jamais été remis à false.
 *
 * Ce test enchaîne les vraies transitions du GameManager et exige qu'après
 * chaque démarrage, detectMode renvoie exactement le mode lancé. C'est la
 * garantie que les flags d'un mode ne débordent pas sur le suivant.
 *
 * Sans navigateur : on fait tourner le vrai GameManager et la vraie TopBar.
 */
import { GameManager } from '../src/core/GameManager.js';
import { SaveManager } from '../src/core/SaveManager.js';
import { EconomyManager } from '../src/systems/EconomyManager.js';
import { XpSystem } from '../src/systems/XpSystem.js';
import { TopBar } from '../src/ui/TopBar.js';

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
  // Toutes les coques : expédition, course (hornet), convoi (mule), patrouille.
  save.data.ownedShips = ['scout', 'aegis', 'hornet', 'mule', 'raptor', 'titan', 'vortex', 'warden', 'interceptor', 'sentinel'];
  save.data.ship = 'aegis';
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

const mode = (g) => TopBar.detectMode(g);

console.log('chaque démarrage impose son mode');
{
  const g = nouveauJeu();
  g.startRun();
  verifier('expédition au départ', mode(g) === 'expedition', mode(g));

  g.startRace('daily');
  verifier('course après expédition', mode(g) === 'course', mode(g));

  g.startRun();
  verifier('expédition après course', mode(g) === 'expedition', mode(g));
}

console.log('\nun convoi abandonné ne déborde pas sur l\'expédition');
{
  const g = nouveauJeu();
  const id = g.convoi.offres('mule')?.[0]?.id;
  const ok = g.startConvoi(id);
  verifier('le convoi a démarré', ok && mode(g) === 'convoi', `ok=${ok}, mode=${mode(g)}`);

  g.abandonRun();
  g.startRun();
  verifier('expédition propre après convoi abandonné', mode(g) === 'expedition', mode(g));
}

console.log('\nune patrouille abandonnée ne déborde pas sur l\'expédition');
{
  const g = nouveauJeu();
  const ok = g.startGardian();
  verifier('la patrouille a démarré', ok !== false && mode(g) === 'patrouille', `ok=${ok}, mode=${mode(g)}`);

  g.abandonRun();
  g.startRun();
  verifier('expédition propre après patrouille abandonnée', mode(g) === 'expedition', mode(g));
}

console.log('\nenchaînement convoi → patrouille → course → expédition');
{
  const g = nouveauJeu();
  const id = g.convoi.offres('mule')?.[0]?.id;
  g.startConvoi(id);
  verifier('convoi', mode(g) === 'convoi', mode(g));
  g.startGardian();
  verifier('patrouille (convoi éteint)', mode(g) === 'patrouille', mode(g));
  g.startRace('daily');
  verifier('course (patrouille éteinte)', mode(g) === 'course', mode(g));
  g.startRun();
  verifier('expédition (course éteinte)', mode(g) === 'expedition', mode(g));
}

console.log();
if (echecs) { console.error(`${echecs} vérification(s) en échec.`); process.exit(1); }
console.log('OK — chaque mode part sans résidu du précédent.');
