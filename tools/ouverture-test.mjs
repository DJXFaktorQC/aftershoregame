/**
 * La dernière course : la scène s'enchaîne-t-elle comme elle doit ?
 *
 *   node tools/ouverture-test.mjs
 *
 * L'étape 1 de l'histoire est la seule qu'on ne peut pas gagner. Le joueur
 * court une course de fête, l'onde arrive, et elle le prend — c'est le
 * sujet : personne n'a rien pu faire.
 *
 * Ce qui doit tenir, et que ce test surveille :
 *
 *   - l'onde est INÉVITABLE : plus rapide que la meilleure coque de course,
 *     sinon un bon pilote la distance et la catastrophe devient une épreuve
 *     d'adresse ratée ;
 *   - le joueur PILOTE pendant tout l'effondrement, et perd les commandes
 *     seulement à la toute fin ;
 *   - le décor meurt par PALIERS, une marche par vague — on doit voir que
 *     c'est cette vague-là qui vient d'éteindre les lumières ;
 *   - rien de tout ça ne déborde sur une course ordinaire.
 */
import { OuvertureSystem, PHASE } from '../src/systems/OuvertureSystem.js';
import { OUVERTURE, SHIPS, RACE } from '../src/config/balance.js';
import { buildCourse } from '../src/systems/RaceSystem.js';

let echecs = 0;
const verifier = (nom, ok, detail) => {
  if (ok) { console.log(`  ok   ${nom} — ${detail}`); return; }
  console.error(`  ÉCHEC ${nom} — ${detail}`);
  echecs++;
};

/** Fait tourner la scène, en pas de 1/60 s, jusqu'à une condition. */
function avancer(o, secondes) {
  const evenements = [];
  const pas = 1 / 60;
  for (let i = 0; i < Math.round(secondes / pas); i++) {
    const e = o.update(pas);
    if (e) evenements.push(e);
  }
  return evenements;
}

console.log('l\'onde est inévitable');
{
  // Le point de conception le plus important. Si la meilleure coque de
  // course peut distancer le front, l'étape devient une épreuve qu'on rate,
  // et le joueur se croit puni au lieu de comprendre qu'il assiste à la fin
  // d'un monde.
  const coques = Object.values(SHIPS).filter((s) => s.lignee === 'course');
  const plusRapide = Math.max(...coques.map((s) => s.maxSpeed));
  verifier('le front va plus vite que la meilleure coque',
    OUVERTURE.onde.vitesse > plusRapide,
    `onde ${OUVERTURE.onde.vitesse} u/s contre ${plusRapide} u/s`);

  // Et avec une marge franche. 1,6× et non 1,3× : la coque la plus rapide
  // est le RAPTOR à 400 u/s, et à 1,3× un bon pilote en ligne droite se
  // croit capable de tenir. L'onde ne doit laisser aucun espoir — sinon
  // l'étape se lit comme une épreuve ratée, pas comme la fin d'un monde.
  const marge = OUVERTURE.onde.vitesse / plusRapide;
  verifier('avec une marge qui ne laisse aucun espoir', marge >= 1.6,
    `${marge.toFixed(2)}× la vitesse du meilleur vaisseau (${plusRapide} u/s)`);
}

console.log('\nla scène s\'enchaîne');
{
  const o = new OuvertureSystem();
  verifier('au repos, elle est inactive', !o.active, `active = ${o.active}`);

  o.demarrer();
  verifier('elle commence par la fête', o.phase === PHASE.FETE, o.phase);
  verifier('les feux éclatent', o.feux === true, 'feux d\'artifice');
  verifier('le décor est intact', o.degats() === 0, `dégâts ${o.degats()}`);
  verifier('le joueur pilote', o.pilotable === true, 'aux commandes');

  // Les premières portes ne déclenchent rien : le joueur doit s'installer.
  let declenche = false;
  for (let g = 1; g < OUVERTURE.onde.porteDeclencheur; g++) {
    if (o.porteFranchie(g)) declenche = true;
  }
  verifier('les premières portes ne déclenchent rien', !declenche,
    `porte ${OUVERTURE.onde.porteDeclencheur} attendue`);

  const decl = o.porteFranchie(OUVERTURE.onde.porteDeclencheur);
  verifier('la porte du scénario déclenche', decl === true,
    `porte ${OUVERTURE.onde.porteDeclencheur}`);
  verifier('le silence tombe', o.phase === PHASE.SILENCE, o.phase);
  verifier('les feux s\'arrêtent', o.feux === false, 'plus de feux');
  // Le bruit d'abord, l'image ensuite : rien n'a encore changé à l'écran.
  verifier('mais l\'image n\'a pas encore changé', o.degats() === 0,
    'le décor est intact pendant le silence');

  const e1 = avancer(o, OUVERTURE.onde.silence + 0.1);
  verifier('l\'onde arrive après le silence',
    e1.some((e) => e.type === 'onde'), `${OUVERTURE.onde.silence}s de silence`);
  verifier('on est dans l\'onde', o.phase === PHASE.ONDE, o.phase);
}

console.log('\ntrois vagues, et le décor meurt par paliers');
{
  const o = new OuvertureSystem();
  o.demarrer();
  o.porteFranchie(OUVERTURE.onde.porteDeclencheur);

  // On compte les vagues depuis le SILENCE, pas depuis l'entrée dans l'onde.
  // La vague 0 est à t=0 : la faire précéder d'un `avancer` jusqu'à l'onde
  // la consommait avant de commencer à compter, et le test accusait le code
  // d'oublier la première vague alors qu'elle partait bien.
  const vues = [];
  const paliers = [];
  const pas = 1 / 60;
  const total = OUVERTURE.onde.silence + OUVERTURE.onde.duree;
  for (let i = 0; i < Math.round(total / pas); i++) {
    const e = o.update(pas);
    if (e && e.type === 'vague') { vues.push(e.index); paliers.push(o.degats()); }
  }
  verifier('les trois vagues frappent', vues.length === OUVERTURE.onde.vagues.length,
    `vagues ${vues.join(', ')}`);
  verifier('dans l\'ordre', vues.every((v, i) => v === i), vues.join(' → '));

  // Par paliers et non en continu : chaque vague doit produire une MARCHE
  // visible, sinon on lit une dégradation floue au lieu d'un choc.
  const croissant = paliers.every((p, i) => i === 0 || p > paliers[i - 1]);
  verifier('chaque vague aggrave les dégâts', croissant,
    paliers.map((p) => p.toFixed(2)).join(' → '));
  verifier('la dernière éteint tout', paliers[paliers.length - 1] === 1,
    `dégâts finaux ${paliers[paliers.length - 1]}`);

  // Et les secousses montent : l'effondrement s'accélère dans les mains.
  const secousses = OUVERTURE.onde.vagues.map((v) => v.secousse);
  verifier('les secousses s\'intensifient',
    secousses.every((s, i) => i === 0 || s > secousses[i - 1]),
    secousses.join(' → '));
}

console.log('\nle joueur pilote jusqu\'au bout');
{
  const o = new OuvertureSystem();
  o.demarrer();
  o.porteFranchie(OUVERTURE.onde.porteDeclencheur);
  avancer(o, OUVERTURE.onde.silence + 0.05);

  // Pendant TOUT l'effondrement, les commandes répondent. C'est la
  // différence entre traverser une catastrophe et regarder une cinématique.
  let perdu = 0;
  const pas = 1 / 60;
  for (let i = 0; i < Math.round((OUVERTURE.onde.duree - 0.2) / pas); i++) {
    o.update(pas);
    if (!o.pilotable) perdu++;
  }
  verifier('les commandes répondent pendant tout l\'effondrement', perdu === 0,
    `${OUVERTURE.onde.duree}s de chaos, toujours aux commandes`);

  const e = avancer(o, 0.5);
  verifier('puis l\'onde le prend', e.some((x) => x.type === 'prise'),
    'phase prise');
  verifier('et les commandes lâchent', o.pilotable === false, 'plus de contrôle');
  verifier('le blanc monte', o.blanc() > 0, `blanc ${o.blanc().toFixed(2)}`);

  const f = avancer(o, OUVERTURE.onde.blanc + 0.2);
  verifier('la scène se termine', f.some((x) => x.type === 'fini'), 'phase fini');
  verifier('le blanc est complet', o.blanc() === 1, 'écran blanc');
}

console.log('\nles fronts se chevauchent');
{
  // Plusieurs vagues à l'écran en même temps : c'est ce qui fait un
  // déferlement plutôt qu'un clignotement.
  const o = new OuvertureSystem();
  o.demarrer();
  o.porteFranchie(OUVERTURE.onde.porteDeclencheur);
  avancer(o, OUVERTURE.onde.silence + 0.05);

  let maxSimultanes = 0;
  const pas = 1 / 60;
  for (let i = 0; i < Math.round(OUVERTURE.onde.duree / pas); i++) {
    o.update(pas);
    maxSimultanes = Math.max(maxSimultanes, o.fronts().length);
  }
  verifier('plusieurs fronts se croisent', maxSimultanes >= 2,
    `${maxSimultanes} fronts simultanés au plus fort`);
}

console.log('\nle parcours d\'ouverture est le même pour tous');
{
  // C'est un moment de récit : tout le monde court le même tracé. Une
  // graine du jour aurait donné une scène différente à chaque joueur.
  const a = buildCourse('ouverture', new Date('2026-01-01'));
  const b = buildCourse('ouverture', new Date('2027-08-15'));
  const memeTrace = JSON.stringify(a.gates) === JSON.stringify(b.gates);
  verifier('le tracé ne dépend pas de la date', memeTrace,
    `${a.gates.length} portes, identiques à 19 mois d'écart`);

  // Et il reste franchissable : c'est une vraie course, pas un décor.
  verifier('il a bien des portes', a.gates.length === RACE.gates,
    `${a.gates.length} portes`);

  // Le déclencheur doit tomber DANS le parcours, sinon l'onde ne vient
  // jamais et le joueur tourne en rond jusqu'au délai.
  verifier('la porte déclencheur existe',
    OUVERTURE.onde.porteDeclencheur < a.gates.length,
    `porte ${OUVERTURE.onde.porteDeclencheur} sur ${a.gates.length}`);
}

console.log('\nrien ne déborde sur une course ordinaire');
{
  const o = new OuvertureSystem();
  // Jamais démarrée : c'est l'état d'une course quotidienne.
  verifier('inactive par défaut', !o.active, 'aucune scène');
  verifier('aucun front', o.fronts().length === 0, '0 front');
  verifier('aucun dégât', o.degats() === 0, 'décor intact');
  verifier('aucun blanc', o.blanc() === 0, 'pas de voile');
  verifier('les portes ne déclenchent rien', o.porteFranchie(99) === false,
    'porte 99 ignorée');
  verifier('update ne fait rien', o.update(1 / 60) === null, 'aucun évènement');

  // Et le parcours quotidien, lui, change bien avec la date.
  const j1 = buildCourse('daily', new Date('2026-01-01'));
  const j2 = buildCourse('daily', new Date('2026-01-02'));
  verifier('la course du jour change chaque jour',
    JSON.stringify(j1.gates) !== JSON.stringify(j2.gates),
    'deux tracés différents');
}

console.log(echecs
  ? `\n${echecs} échec(s)`
  : '\nla dernière course : on la traverse, on ne peut pas la gagner.');
process.exit(echecs ? 1 : 0);
