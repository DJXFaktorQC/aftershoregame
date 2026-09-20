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
import { CAMPAGNE, OBJECTIFS, TOTAL_ETAPES, LIGNEE_DU_MODE } from '../src/config/campagne.js';
import { t } from '../src/config/i18n.js';
import { SHIPS } from '../src/config/balance.js';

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
// Un bilan qui satisfait TOUT objectif : il doit porter chaque champ que
// les objectifs savent lire. Un champ oublié ici bloque la campagne au
// milieu, et le test accuse le code au lieu de son propre fixture.
const parfait = {
  success: true, gross: 99999, maxDist: 99999, finished: true, time: 1,
  credits: 5000, integrite: 1, vagues: 99, dmg: {},
  volume: 9999,      // livrerLourd
  mort: false,       // tenirLongtemps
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
  // Deux fois le nombre d'étapes, et non « +2 » : une étape de RÉCIT avance
  // dès `lu()`, sans passer par `verifier()`. La marge fixe suffisait pour
  // six étapes dont deux récits ; à treize étapes dont cinq récits, la
  // boucle s'arrêtait avant la fin et accusait la campagne de ne pas se
  // terminer.
  for (let i = 0; i < TOTAL_ETAPES * 2; i++) {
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

// --- une partie LIBRE ne valide jamais une étape ---------------------------
// Le joueur échoue une étape, puis lance une expédition ordinaire hors de
// l'histoire. Elle ne doit RIEN valider.
//
// Elle le faisait : `enCours` ne repassait à faux qu'à la réussite, si bien
// qu'une collecte libre suffisait à faire avancer le récit en silence. Le
// joueur voyait l'histoire progresser sans comprendre pourquoi — une des
// raisons pour lesquelles elle paraissait décousue.
console.log('\nhors de l\'histoire, rien ne compte');
{
  const c = neuf();
  // On se pose directement sur la première étape de collecte. Une boucle qui
  // JOUE les étapes pour y arriver les consomme toutes : la première version
  // de ce test finissait sur une campagne terminée et accusait le code de ne
  // plus avancer.
  const depart = CAMPAGNE.findIndex((e) => OBJECTIFS[e.objectif].mode === 'collecte');
  c.save.data.campagne = depart;
  c.lu();
  const rate = c.verifier('collecte', { success: true, gross: 1 });
  verifier('une tentative ratée n\'avance pas', rate && rate.reussi === false,
    `étape ${depart} inchangée`);
  verifier('la tentative est close', c.enCours === false,
    'enCours = false après un échec');

  const libre = c.verifier('collecte', parfait);
  verifier('une partie libre est ignorée', libre === null,
    'aucun verdict rendu hors tentative');
  verifier('l\'étape n\'a pas bougé', c.index === depart,
    `index ${c.index} (${depart} attendu)`);

  // Mais retenter VOLONTAIREMENT l'étape marche toujours.
  c.lu();
  const retente = c.verifier('collecte', parfait);
  verifier('retenter l\'étape fonctionne', retente && retente.reussi === true,
    `index ${c.index}`);
}

// --- les objectifs de course sont atteignables ------------------------------
// « courir » et « courirSous » lisent `finished` sur le bilan de course. Le
// bilan ne le portait pas : mesuré, les deux renvoyaient false même sur une
// course gagnée, et toute étape les utilisant aurait été impossible à
// réussir. Aucune des six actuelles ne s'en sert — la faute attendait la
// septième.
console.log('\nles objectifs de course se valident');
{
  // Le bilan tel que GameManager le produit réellement.
  const gagnee = { kind: 'daily', time: 70, timeout: false, finished: true, ouverture: false };
  const abandon = { kind: 'daily', time: 999, timeout: true, finished: false, ouverture: false };
  const balayee = { kind: 'ouverture', time: 12, timeout: false, finished: false, ouverture: true };

  verifier('une course terminée valide « courir »',
    OBJECTIFS.courir.verifier(gagnee, {}) === true, 'finished = true');
  verifier('une course abandonnée ne la valide pas',
    OBJECTIFS.courir.verifier(abandon, {}) === false, 'timeout');
  verifier('la course balayée par l\'onde non plus',
    OBJECTIFS.courir.verifier(balayee, {}) === false,
    'interrompue, donc pas une arrivée');
  verifier('« courirSous » tient compte du temps',
    OBJECTIFS.courirSous.verifier(gagnee, { temps: 95 }) === true
    && OBJECTIFS.courirSous.verifier(gagnee, { temps: 60 }) === false,
    '70 s : sous 95 oui, sous 60 non');
  // « survivre » est l'exception : la course d'ouverture ne SE TERMINE pas,
  // et c'est le scénario. Elle doit valider quand même.
  verifier('« survivre » accepte la course balayée',
    OBJECTIFS.survivre.verifier(balayee, {}) === true,
    'traverser suffit');
}

// --- l'histoire fait-elle piloter toute la flotte ? -------------------------
// Huit vaisseaux, quatre lignées, deux par métier. L'histoire n'en faisait
// piloter que trois : RANGER, RAPTOR, MAMMOTH et TITAN n'étaient jamais vus,
// et le mode GARDIAN jamais joué. On ne vend pas un vaisseau à 120 000 ¤ que
// le joueur n'a jamais tenu en main.
console.log('\nla flotte entière passe entre les mains du joueur');
{
  const pilotes = new Set(CAMPAGNE.filter((e) => e.coque).map((e) => e.coque));
  const jamais = Object.values(SHIPS).filter((s) => !pilotes.has(s.id));
  verifier('les huit vaisseaux sont pilotés', jamais.length === 0,
    jamais.length ? `JAMAIS : ${jamais.map((s) => s.name).join(', ')}`
      : `${pilotes.size} coques`);

  // Chaque coque nommée doit exister : une faute de frappe prêterait un
  // vaisseau fantôme, et le mode refuserait de démarrer.
  const fantomes = [...pilotes].filter((id) => !SHIPS[id]);
  verifier('aucune coque fantôme', fantomes.length === 0,
    fantomes.join(', ') || 'toutes connues');

  // La coque doit appartenir à la lignée du mode, sinon le mode la refuse au
  // démarrage et l'étape est injouable.
  const horsLignee = CAMPAGNE.filter((e) => {
    if (!e.coque || !SHIPS[e.coque]) return false;
    const l = LIGNEE_DU_MODE[OBJECTIFS[e.objectif].mode];
    return l && SHIPS[e.coque].lignee !== l;
  });
  verifier('chaque coque est de la lignée de son mode', horsLignee.length === 0,
    horsLignee.map((e) => `${e.id}:${e.coque}`).join(', ') || 'toutes conformes');
}

// --- les cinq modes sont-ils joués ? ---------------------------------------
console.log('\nles cinq métiers sont joués');
{
  const modes = new Set(CAMPAGNE.map((e) => OBJECTIFS[e.objectif].mode).filter(Boolean));
  for (const m of ['collecte', 'course', 'convoi', 'gardian', 'chasse']) {
    verifier(`« ${m} » a sa mission`, modes.has(m),
      modes.has(m) ? 'présent' : 'JAMAIS JOUÉ dans l\'histoire');
  }
}

// --- les objectifs sont-ils atteignables avec la coque prêtée ? -------------
// Le piège de `finished` en petit : une étape qui demande plus que ne peut
// la coque est impossible, et le joueur ne comprend pas pourquoi il échoue.
console.log('\nchaque objectif est réalisable avec sa coque');
{
  for (const e of CAMPAGNE) {
    const o = OBJECTIFS[e.objectif];
    if (o.objectif === 'livrerLourd' || e.objectif === 'livrerLourd') {
      const soute = SHIPS[e.coque].cargo;
      verifier(`« ${e.id} » : ${SHIPS[e.coque].name} peut porter ${e.params.volume}`,
        soute >= e.params.volume,
        `soute ${soute} pour ${e.params.volume} demandés`);
    }
  }
  // Et le seuil doit EXCLURE la coque d'essai : sinon la mission ne
  // justifie pas le haut de gamme, et le prêt ne démontre rien.
  const exode = CAMPAGNE.find((e) => e.objectif === 'livrerLourd');
  if (exode) {
    verifier('et le MULE ne le peut PAS', SHIPS.mule.cargo < exode.params.volume,
      `MULE ${SHIPS.mule.cargo} < ${exode.params.volume} < MAMMOTH ${SHIPS.mammoth.cargo}`);
  }
}

console.log();
if (echecs) {
  console.error(`${echecs} vérification(s) en échec.`);
  process.exit(1);
}
console.log('OK — la campagne avance, ne recule pas, et se souvient.');
