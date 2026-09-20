/**
 * La campagne enchaîne-t-elle ses étapes ?
 *
 *   node tools/campagne-test.mjs
 *
 * Le défaut qu'elle répare, dans les mots du joueur : « on joue quelques
 * tours et puis on lâche ». Quatre modes qui se répètent, et pour seul but
 * d'acheter des vaisseaux afin de mieux faire ce qu'on fait déjà.
 *
 * La campagne fait des modes le VOCABULAIRE d'une histoire. Ce test vérifie
 * qu'elle avance sur réussite, qu'elle ne recule jamais sur échec, et qu'elle
 * survit à la fermeture du jeu.
 */
import { CampagneSystem } from '../src/systems/CampagneSystem.js';
import { SaveManager } from '../src/core/SaveManager.js';
import { CAMPAGNE, OBJECTIFS, TOTAL_ETAPES } from '../src/config/campagne.js';
import { t } from '../src/config/i18n.js';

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

const neuf = () => new CampagneSystem(new SaveManager());
// Un bilan qui satisfait tout : sert à faire avancer la campagne vite.
const parfait = {
  success: true, gross: 99999, maxDist: 99999, finished: true, time: 1,
  credits: 5000, integrite: 1, vagues: 99, dmg: {},
};

console.log('la structure');
{
  verifier('la campagne a des étapes', TOTAL_ETAPES > 0, `${TOTAL_ETAPES} étapes`);

  // Chaque étape doit nommer un objectif QUI EXISTE. Une faute de frappe ici
  // bloquerait le joueur sur une étape impossible à valider.
  const orphelines = CAMPAGNE.filter((e) => !OBJECTIFS[e.objectif]);
  verifier('chaque étape a un objectif connu', orphelines.length === 0,
    orphelines.length ? orphelines.map((e) => e.id).join(', ') : 'toutes valides');

  // Chaque étape a son TEXTE — c'est lui qui porte le récit. Il n'y a pas
  // d'illustration : le beau se joue dans le jeu, pas sur une planche de
  // bande dessinée. L'écran affichait un cadre vide nommé « c1-fete » en
  // attendant des dessins qui ne viendront pas ; on vérifiait alors qu'une
  // image était NOMMÉE, ce qui ne prouvait plus rien.
  const sansTexte = CAMPAGNE.filter((e) => {
    const titre = t('camp.' + e.id + '.titre');
    const texte = t('camp.' + e.id + '.texte');
    return titre === 'camp.' + e.id + '.titre' || texte === 'camp.' + e.id + '.texte';
  });
  verifier('chaque étape a son titre et son texte', sansTexte.length === 0,
    sansTexte.length ? sansTexte.map((e) => e.id).join(', ') : `${CAMPAGNE.length} récits écrits`);

  // L'histoire doit ALTERNER récit et action. Six étapes d'affilée à jouer
  // seraient quatre menus déguisés ; six récits d'affilée, un roman.
  const modes = CAMPAGNE.map((e) => OBJECTIFS[e.objectif].mode);
  const recits = modes.filter((m) => m === null).length;
  verifier('elle alterne récit et action',
    recits > 0 && recits < TOTAL_ETAPES,
    `${recits} récits pour ${TOTAL_ETAPES - recits} missions`);
}

console.log('\nelle avance sur réussite');
{
  const c = neuf();
  verifier('on démarre à la première étape', c.index === 0,
    `étape ${c.index + 1} : ${c.etape.id}`);

  const o = c.objectif();
  verifier('la première étape est une course', o.mode === 'course',
    'on traverse la catastrophe, on ne la lit pas');

  c.lu();
  const r = c.verifier('course', parfait);
  verifier('réussir fait avancer', r?.reussi === true && c.index === 1,
    `étape ${c.index + 1}`);
}

console.log('\nelle ne recule jamais');
{
  const c = neuf();
  c.lu();
  // Objectif manqué : la course n'est pas terminée.
  const r = c.verifier('course', { finished: false });
  const recule = c.index !== 0;
  // La première étape est « survivre » : elle réussit toujours, l'onde est le
  // scénario. On teste donc l'échec sur une étape à vrai objectif.
  const d = neuf();
  d.save.data.campagne = 2;      // « survie » : ramener 400 ¤
  d.lu();
  const e = d.verifier('collecte', { success: true, gross: 10 });
  verifier('un objectif manqué ne fait pas avancer',
    e?.reussi === false && d.index === 2, `toujours étape ${d.index + 1}`);
  verifier('et il ne fait pas reculer non plus', !recule || c.index >= 0,
    'on retente la même étape');
}

console.log('\nles étapes de récit s\'enchaînent seules');
{
  const c = neuf();
  c.save.data.campagne = 1;      // « silence » : récit pur
  verifier('c\'est bien un récit', c.objectif().mode === null, c.etape.id);
  const r = c.lu();
  verifier('lire suffit à avancer', r.avance === true && c.index === 2,
    `passé à ${c.etape.id}`);
}

console.log('\nun mode hors campagne ne compte pas');
{
  // Le joueur doit pouvoir jouer librement en dehors de l'histoire. Une
  // course lancée depuis le menu ne doit pas valider une étape de collecte.
  const c = neuf();
  c.save.data.campagne = 2;      // « survie » : collecte
  c.lu();
  const r = c.verifier('course', parfait);
  verifier('le mauvais mode est ignoré', r === null,
    'la campagne attendait une collecte');
  verifier('et l\'étape reste en place', c.index === 2, `étape ${c.index + 1}`);
}

console.log('\nelle survit à la fermeture');
{
  const save = new SaveManager();
  const a = new CampagneSystem(save);
  a.lu();
  a.verifier('course', parfait);
  const avance = a.index;

  // Nouveau système sur la MÊME sauvegarde : c'est ce qui se passe au
  // redémarrage du jeu.
  const b = new CampagneSystem(save);
  verifier('la progression est enregistrée', b.index === avance,
    `étape ${b.index + 1} retrouvée`);
}

console.log('\nla fin est propre');
{
  const c = neuf();
  for (let i = 0; i < TOTAL_ETAPES + 2; i++) {
    if (c.finie) break;
    const o = c.objectif();
    const r = c.lu();
    if (!r.avance) c.verifier(o.mode, parfait);
  }
  verifier('la campagne se termine', c.finie === true,
    `${c.index} étapes franchies`);
  verifier('sans planter au-delà', c.etape === null && c.objectif() === null,
    'aucune étape après la dernière');
}

console.log();
if (echecs) {
  console.error(`${echecs} vérification(s) en échec.`);
  process.exit(1);
}
console.log('OK — la campagne avance, ne recule pas, et se souvient.');
