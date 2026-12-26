// Point d'entrée : boucle de jeu, câblage des systèmes.

import { SaveManager } from './core/SaveManager.js';
import { AudioManager } from './core/AudioManager.js';
import { Input } from './core/Input.js';
import { Camera } from './core/Camera.js';
import { GameManager, STATE } from './core/GameManager.js';
import { EconomyManager } from './systems/EconomyManager.js';
import { AdManager, AD_SLOT } from './systems/AdManager.js';
import { Telemetry } from './systems/Telemetry.js';
import { XpSystem } from './systems/XpSystem.js';
import { AdMobProvider } from './systems/AdMobProvider.js';
import { ADS } from './config/ads.js';
import { STATS_URL, STATS_VERSION } from './config/stats.js';
import { DEV_TOOLS } from './config/build.js';
import { Renderer } from './render/Renderer.js';
import { Hud } from './render/Hud.js';
import { TopBar } from './ui/TopBar.js';
import { Screens } from './ui/Screens.js';
import { Intro } from './ui/Intro.js';
import { Recit } from './ui/Recit.js';
import { drawStation } from './render/shapes.js';
import { setLang, applyDom, onLangChange, t } from './config/i18n.js';
import { VIEW, FUEL, RACE, GARDIAN, SOUFFLE, TOUCHES_CONSOMMABLES } from './config/balance.js';
import { clamp } from './core/util.js';
import { startDemo, stopDemo, isDemoActive } from './tools/DemoPilot.js';


const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d', { alpha: false });
const view = { w: 0, h: 0, safeTop: 0, safeBottom: 0, safeLeft: 0, safeRight: 0 };

/** Lit les marges sûres (encoche, barre d'état, barre de gestes) en pixels. */
function readSafeAreas() {
  const cs = getComputedStyle(document.documentElement);
  const px = (name) => {
    const v = parseFloat(cs.getPropertyValue(name));
    return Number.isFinite(v) ? v : 0;
  };
  view.safeTop = px('--sat');
  view.safeBottom = px('--sab');
  view.safeLeft = px('--sal');
  view.safeRight = px('--sar');
}

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = canvas.clientWidth || window.innerWidth;
  const h = canvas.clientHeight || window.innerHeight;
  readSafeAreas();
  if (w === view.w && h === view.h) return;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  view.w = w;
  view.h = h;
  // Zoom adaptatif : même surface de monde visible sur tous les écrans.
  applyZoom();
}
// Créée avant le premier resize() : celui-ci règle le zoom de la caméra.
const cam = new Camera();

/**
 * Règle le zoom selon le mode.
 *
 * En course, la caméra recule : à 345 u/s dans un cadre portrait, la vue
 * normale ne laissait que 0,55 s pour éviter un astéroïde arrivant par le
 * côté — moins que le temps de réaction humain. Voir VIEW.raceWorldHeight.
 */
// Vrai pendant une course. Variable dédiée plutôt qu'une lecture de `game` :
// celui-ci est une `const` déclarée plus bas, et le premier resize() a lieu
// avant — même `typeof` lève alors une ReferenceError (zone morte
// temporelle). Une `let` initialisée ici est lisible à tout moment.
let enCourse = false;

function applyZoom() {
  const h = view.h || window.innerHeight;
  const cible = enCourse ? VIEW.raceWorldHeight : VIEW.targetWorldHeight;
  // Le plancher de zoom est levé en course : le limiter à minZoom annulerait
  // le recul qu'on vient d'appliquer.
  cam.zoom = clamp(h / cible, enCourse ? 0.3 : VIEW.minZoom, VIEW.maxZoom);
}

window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 60));
// La première mesure peut tomber avant que la mise en page soit finalisée
// (barre de défilement, chrome du navigateur mobile qui se rétracte) : le
// canvas serait alors étiré et le HUD coupé sur les bords.
if (typeof ResizeObserver !== 'undefined') new ResizeObserver(resize).observe(canvas);
resize();

const save = new SaveManager();

// ?lang=fr / ?lang=en — la page d'accueil du site passe la langue choisie par
// le visiteur. Sans ça, un anglophone lisait un site en anglais puis tombait
// sur un jeu en français, la langue du navigateur ayant décidé à sa place.
// Le choix est enregistré : il tient pour les visites suivantes, y compris
// quand le joueur revient sans le paramètre.
{
  const demandee = new URLSearchParams(location.search).get('lang');
  if (demandee === 'fr' || demandee === 'en') {
    save.settings.lang = demandee;
    save.save();
  }
}

// Langue avant toute construction d'écran : 'auto' suit le téléphone.
setLang(save.settings.lang);
applyDom();

const audio = new AudioManager(save.settings);
const economy = new EconomyManager(save);
// Expérience : elle ne plafonne jamais, contrairement aux crédits.
const xp = new XpSystem(save);
// Publicités : simulées tant qu'AdMob n'est pas branché (§25 du plan pub).
// Le gameplay ne connaît que cette couche, jamais le fournisseur.
// AdMob si l'application native l'expose, simulation sinon — le navigateur de
// développement n'a pas le plugin et continue de fonctionner à l'identique.
const adProvider = new AdMobProvider();
const ads = new AdManager(save);
adProvider.init().then(async (dispo) => {
  if (!dispo) return;                  // navigateur : on reste en simulation
  ads.provider = adProvider;
  ads.units = { tow: ADS.rewardedTow, fuel: ADS.rewardedFuel, banner: ADS.banner };
  // Consentement AVANT toute publicité (§16), puis la bannière prend la place
  // de la maquette si le joueur l'a activée.
  await ads.requestConsent();
  screens.ads = ads;
  screens.applyAdSlot();
});
const input = new Input(canvas);
const hud = new Hud(ctx, view);
const renderer = new Renderer(ctx, view);

// Statistiques de jeu : inertes tant que STATS_URL est vide (Android, tests).
const stats = new Telemetry(STATS_URL, STATS_VERSION);

const game = new GameManager({ save, economy, audio, input, hud, cam, view, xp, stats });

const screens = new Screens({
  save, economy, audio, stats,
  on: {
    play: () => {
      // Le déverrouillage est asynchrone ; startMusic() est rejoué dedans si
      // la run a démarré avant que le contexte soit prêt.
      tryUnlockAudio();
      // Publicité de remorquage chargée dès le départ, pas au moment de la
      // panne (§11 du plan pub) : quand le réservoir est vide, le joueur ne
      // doit pas attendre devant un bouton inerte.
      ads.preload(AD_SLOT.TOW);
      game.startRun();
      applyStickMode();
      screens.show('game');
    },
    pause: () => { game.pause(); screens.show('pause'); },
    resume: () => { game.resume(); screens.show('game'); },
    abandon: () => { game.abandonRun(); screens.show('menu'); },
    // Le bouton d'action : le canon en patrouille, le souffle de coque
    // partout ailleurs. Le souffle part au CONTACT et non au relâchement —
    // quand la meute se referme, on n'attend pas.
    fire: (on) => {
      if (game.gardian?.actif) { game.setFiring(on); return; }
      if (on) game.souffleCoque();
    },
    beamCut: () => game.couperRayon(),
    // Campagne : « Y ALLER » lance le mode que l'étape demande.
    //
    // C'est ce qui fait la différence avec quatre menus séparés : le joueur
    // ne choisit plus un mode, il suit une histoire qui l'y envoie.
    campagne: (act) => {
      if (act === 'fermer') { screens.refreshMenu(); screens.show('menu'); return; }

      tryUnlockAudio();
      // Un seul chemin pour toute l'histoire : `enchainer` joue les récits
      // purs et lance les missions. La page statique ne sert plus qu'à
      // présenter l'étape courante avant de partir.
      enchainer();
    },
    // Avis de recherche : accepter engage la prochaine expedition.
    chasse: (act) => {
      if (act === 'accepter') game.chasse.accepter();
      else game.chasse.annuler();
      screens.renderChasse();
      // Le bouton du menu porte l'etat du contrat : il doit suivre.
      screens.refreshMenu();
    },
    // Contrat de fret accepte : le convoi part aussitot.
    convoi: (id) => {
      tryUnlockAudio();
      if (game.startConvoi(id)) { applyStickMode(); screens.show('game'); }
    },
    useItem: (id) => {
      if (game.useConsumable(id)) screens.refreshConsumables(true);
    },
    // Démo activée depuis les options : elle ne s'arrête qu'en la
    // désactivant, sinon le moindre contact la couperait pendant qu'on
    // montre le jeu à quelqu'un.
    toggleDemo: (on) => {
      if (on) {
        tryUnlockAudio();
        startDemo(window.VH, { handOverOnTouch: false });
        screens.show('game');
      } else {
        stopDemo(window.VH);
        game.abandonRun();
        screens.show('menu');
      }
      screens.renderSettings();
    },
    // Panne sèche : le joueur a choisi comment rentrer.
    towChoice: async (choix) => {
      if (choix === 'abandon') {
        game.abandonRun();
        screens.show('menu');
        return;
      }
      if (choix === 'reserve') {
        if (game.callTow({ sponsored: false })) screens.show('game');
        return;
      }
      // Publicité : la récompense n'est accordée que sur confirmation, et
      // l'identifiant empêche qu'un même remorquage soit offert deux fois.
      const id = `tow_${save.data.stats.runs}`;
      const r = await ads.show(AD_SLOT.TOW, id);
      if (r.granted) {
        game.callTow({ sponsored: true });
        screens.show('game');
      } else {
        // Refusée ou abandonnée : on ne bloque pas le joueur, il revient à
        // ses autres options.
        screens.showStranded({
          reserve: !!save.data.towing,
          cargoValue: Math.round(game.cargo.value),
          adReady: ads.ready(AD_SLOT.TOW),
        });
      }
    },
    // Prendre la patrouille Gardian.
    gardian: () => {
      tryUnlockAudio();
      // Le vaisseau de patrouille est imposé, comme le HORNET en course :
      // partir en Gardian avec un Scout n'aurait aucun sens, et le canon de
      // l'AEGIS fait partie de l'équipement du métier.
      if (save.data.ship !== GARDIAN.ship) economy.selectShip(GARDIAN.ship);
      game.startGardian();
      applyStickMode();
      screens.show('game');
    },
    // Le joueur a tranché entre deux vagues.
    gardianChoice: (choix) => {
      const bilan = game.gardianChoix(choix);
      if (choix === 'continuer') { screens.show('game'); return; }
      // Rentrer : on enregistre le record avant d'afficher le bilan.
      const rec = save.data.gardianRecord || { vagues: 0, xp: 0 };
      if (bilan.vagues > rec.vagues) {
        save.data.gardianRecord = { vagues: bilan.vagues, xp: bilan.xp };
        save.save();
      }
      screens.showGardianResult({ ...bilan, mort: false });
    },
    // Lancer une course. Le vaisseau homologué est imposé : courir en Mule
    // n'aurait aucun sens et fausserait les temps.
    race: (kind) => {
      tryUnlockAudio();
      if (save.data.ship !== RACE.ship) {
        economy.selectShip(RACE.ship);
      }
      game.startRace(kind);
      applyStickMode();
      screens.show('game');
    },
    // Leçon lue : le jeu reprend là où il s'était arrêté.
    lessonRead: () => {
      game.dismissLesson();
      // Retour à l'écran d'OÙ VENAIT la leçon, pas au jeu systématiquement.
      //
      // « PASSE AU GARAGE » s'affiche par-dessus l'écran de résultat, après
      // l'extraction. Renvoyer au jeu remettait le joueur en vol dans le
      // cercle, avec une run déjà terminée : il ne pouvait plus rentrer et
      // devait abandonner la partie.
      screens.show(game.state === STATE.RESULT ? 'result' : 'game');
    },
    isDemo: isDemoActive,
  },
});

// TopBar néon : barre d'état HTML branchée aux vraies données, un visage par
// mode (cf. src/ui/TopBar.js). Elle pose hud.topbarActive pour que le HUD
// canvas saute ses jauges redondantes. Son bouton pause est généré avec la
// barre, donc on lui passe l'action pause ici plutôt que de la câbler sur un
// id figé. Absente du DOM dans les tests logiques (Node) : on protège.
const topbarEl = (typeof document !== 'undefined') && document.getElementById('topbar');
const topbar = topbarEl ? new TopBar(topbarEl, hud, () => screens.on.pause()) : null;

// Panne sèche : le jeu demande, l'interface propose. La publicité est
// préchargée au départ de chaque expédition, pas au moment de la panne —
// sinon le joueur attend devant un bouton inerte au pire moment (§11).
game.onStranded = ({ reserve, cargoValue }) => {
  game.pause();
  screens.showStranded({ reserve, cargoValue, adReady: ads.ready(AD_SLOT.TOW) });
};

// Leçon : le jeu se met en pause et l'explique, une seule fois.
/**
 * Place l'ancre du stick fixe, du côté de la main qui pilote et assez bas
 * pour que le pouce ne monte jamais dans le champ de jeu.
 *
 * `null` rend le stick flottant : il naît sous le doigt, où qu'on touche.
 */
function applyStickMode() {
  // Le zoom dépend du mode : la course recule la caméra. Recalculé ici parce
  // que toutes les entrées en jeu passent par cette fonction — un appel
  // oublié laisserait la vue serrée de l'expédition pendant une course, ou
  // l'inverse.
  enCourse = !!game.race;
  applyZoom();
  const mode = save.settings.stick || 'fixed';
  // 'auto' : flottant en expédition, fixe en course.
  const fixe = mode === 'fixed' || (mode === 'auto' && !!game.race);
  if (!fixe || !view.w || !view.h) {
    input.setAnchor(null);
    // Les bulles de bonus suivent le cercle du stick : sans ancre, elles
    // reprennent leur empilement en bas d'écran.
    screens.setStickAncre(null);
    return;
  }
  // Le côté de la manette FIXE est un réglage à part, et c'est voulu : on ne
  // pilote pas de la même main selon le mode. En libre, on touche l'écran où
  // l'on veut, souvent de la main dominante. Avec une manette posée en bas,
  // c'est le pouce de la main qui NE tient PAS le téléphone — l'inverse pour
  // beaucoup de joueurs.
  const gauche = (save.settings.stickSide || 'left') === 'left';
  const ancre = {
    x: gauche ? 96 + (view.safeLeft || 0) : view.w - 96 - (view.safeRight || 0),
    y: view.h - 116 - (view.safeBottom || 0),
  };
  input.setAnchor(ancre);
  // Même ancre pour les bulles de bonus : elles se placent en arc sur le
  // cercle du stick. Passer par la valeur calculée ici évite qu'elles se
  // désynchronisent quand la bannière ou la barre de gestes change la
  // hauteur utile.
  screens.setStickAncre(ancre);
}
screens.xp = xp;
// L'ecran des avis lit l'etat de la chasse en cours : contrat accepte ou non,
// prime deja encaissee aujourd'hui.
screens.game = game;
screens.onStickMode = applyStickMode;
// Côté des boutons d'action. Cet appel était enfermé dans le bloc
// d'initialisation d'AdMob : il ne s'exécutait que dans l'application native,
// jamais au navigateur — et les boutons restaient du mauvais côté.
screens.applyHanded();
// Recalculée à CHAQUE redimensionnement : la bannière publicitaire et la
// barre de gestes changent la hauteur utile après le lancement d'une course.
// L'ancre posée avant se retrouvait alors décalée — il fallait rouvrir les
// options pour la forcer à se replacer.
window.addEventListener('resize', applyStickMode);
applyStickMode();

game.onLesson = (l) => { screens.showLesson(l); };

// Décision entre deux vagues : le jeu est déjà figé, on présente le choix.
game.onGardianChoice = (c) => { screens.showGardianChoice(c); };

// Mort en patrouille : le bilan dit ce qui a été perdu.

// Le lecteur de récit : une scène animée et son texte qui monte, peints sur
// le canevas du jeu. Voir ui/Recit.js.
const recit = new Recit(ctx, view);

// « PASSER » : écouteur propre au récit, en phase de CAPTURE, pour passer
// avant celui du joystick — sans quoi l'appui serait avalé par la manette,
// qui écoute le même canevas.
canvas.addEventListener('pointerdown', (e) => {
  if (game.state !== STATE.RECIT) return;
  const r = canvas.getBoundingClientRect();
  if (recit.clic(e.clientX - r.left, e.clientY - r.top)) {
    e.preventDefault();
    e.stopPropagation();
    audio.ui && audio.ui();
  }
}, { capture: true });

// --- récit puis mission ------------------------------------------------------
/**
 * Joue le récit d'une étape, puis enchaîne sur sa mission.
 *
 * L'ancien écran d'histoire était « un texte, une image, un bouton pour
 * continuer » — exactement ce que le joueur du jeu a rejeté. Ici le chapitre
 * se DÉROULE : une scène animée, le texte qui monte par-dessus, et la
 * mission qui démarre à la fin sans écran intermédiaire.
 */
function lancerEtape(r) {
  const etape = game.campagne.etape;
  if (!etape) return;
  // L'objectif voyage avec l'étape : il ferme le récit, juste avant l'action.
  etape._objectif = game.campagne.objectif();

  screens.show('game');       // le canevas, pas un écran DOM
  // Les commandes de vol n'ont rien à faire pendant le récit : le bouton
  // pause flottait par-dessus le générique, et il ne commandait rien.
  screens.setVolVisible(false);
  game.state = STATE.RECIT;
  recit.demarrer(etape, () => {
    game.state = STATE.MENU;  // état neutre le temps de démarrer le mode
    demarrerMission(r);
  });
}

/** Démarre le mode que l'étape demande, coque prêtée comprise. */
function demarrerMission(r) {
  // L'histoire prête la coque du métier quand le joueur ne l'a pas. Sans ça,
  // l'étape « convoi » renvoyait au garage réclamer 50 000 crédits, et la
  // campagne s'arrêtait net pour qui débute — celui-là même à qui elle est
  // destinée. Le prêt est rendu au retour.
  const pret = game.preterCoque(r.lignee, r.coque);

  const partie = {
    collecte: () => { ads.preload(AD_SLOT.TOW); game.startRun(); return true; },
    course: () => { game.startRace(r.parcours || 'daily'); return true; },
    gardian: () => game.startGardian() !== false,
    convoi: () => game.startConvoi('regional'),
    // La chasse n'est pas un mode : elle se déroule PENDANT une expédition.
    // On accepte l'avis, puis on part collecter.
    chasse: () => {
      game.chasse.accepter();
      ads.preload(AD_SLOT.TOW);
      game.startRun();
      return true;
    },
  }[r.mode];

  if (!partie || partie() === false) {
    // Le mode a refusé malgré le prêt : on rend la coque, sinon le joueur
    // repart du garage aux commandes d'un vaisseau qui n'est pas le sien.
    game.rendreCoque();
    // Les commandes aussi, sinon elles resteraient masquées par le récit
    // pour toutes les parties suivantes.
    screens.setVolVisible(true);
    screens.garageTab = 'dealer';
    screens.renderGarage();
    screens.show('garage');
    return;
  }
  // La coque prêtée s'annonce : sans un mot, le joueur croit à un bug — il a
  // lancé une livraison et se retrouve dans un vaisseau inconnu.
  if (pret) screens.annoncerPret(pret);
  applyStickMode();
  // Les commandes reviennent : elles étaient masquées pendant le récit.
  screens.setVolVisible(true);
  screens.show('game');
}

// --- campagne ---------------------------------------------------------------
// Chaque mode signale sa fin ; la campagne regarde si l'objectif de l'etape
// en cours est atteint. Un seul point de passage : les modes n'ont pas a
// savoir qu'une histoire existe.
/**
 * Une mission d'histoire vient de finir : on montre ce qu'elle a changé, et
 * on propose la suite.
 *
 * @returns true si l'épilogue prend la main — l'écran de résultat ordinaire
 *          ne doit alors PAS s'afficher par-dessus.
 */
function campagneVerifie(mode, bilan) {
  const r = game.campagne.verifier(mode, bilan);
  // La coque prêtée est rendue ici, et ici seulement : c'est le seul point
  // par où passent TOUTES les fins de mode, réussite comme abandon. La
  // rendre ailleurs laisserait un chemin — la mort, par exemple — où le
  // joueur garderait un vaisseau qu'il ne possède pas.
  const rendu = game.rendreCoque();
  if (!r) return false;

  // L'OUVERTURE NE SE BILANTE PAS. L'onde a blanchi l'écran ; la suite est la
  // vidéo de l'explosion, immédiatement. Un écran « OBJECTIF ATTEINT » entre
  // les deux cassait net la catastrophe en cours — on passait d'une fin du
  // monde à un tableau de résultats avec un bouton. Le joueur l'a dit en
  // voyant l'écran : « ne mets pas cette image, quand ça explose et devient
  // blanc, passe tout de suite à la vidéo ».
  //
  // Rien n'est perdu : `verifier()` a déjà fait avancer l'étape, et
  // `enchainer()` joue le récit suivant — « le silence » — sans repasser par
  // le menu.
  if (bilan && bilan.ouverture) { enchainer(); return true; }

  // Le prêt a servi : on propose la coque à l'achat plutôt que de la
  // reprendre en silence. C'est le moment où l'envie est la plus vive.
  screens.campagneResultat({ ...r, pretRendu: rendu });
  montrerEpilogue(r, bilan);
  return true;
}

/**
 * L'ÉPILOGUE : le manque que le joueur a nommé.
 *
 * « Quand tu finis une étape, il n'y a pas de continuité ! J'ai dû deviner
 * que je devais retourner au menu et encore aller dans Histoire ! Je ne sais
 * pas si j'ai réussi ma mission, à quoi elle servait. »
 *
 * Trois réponses sur un seul écran : le verdict, la preuve chiffrée, ce que
 * la mission a changé — puis un bouton NOMMÉ vers la suite. On ne repasse
 * plus par le menu.
 */
function montrerEpilogue(r, bilan) {
  const suivante = game.campagne.etape;      // déjà avancée si réussi
  const actions = [];

  if (r.reussi && suivante) {
    // La suite, nommée par son titre : le joueur voit où il va.
    actions.push({
      action: 'suite',
      texte: t('camp.continuerVers', { v: t('camp.' + suivante.id + '.titre') }),
    });
  } else if (r.reussi) {
    actions.push({ action: 'fin', texte: t('camp.finTitre') });
  } else {
    // Échec : relancer la MÊME étape, sans repasser par le récit ni le menu.
    actions.push({ action: 'reessayer', texte: t('camp.reessayer') });
  }
  actions.push({ action: 'stop', texte: t('camp.arreter') });

  screens.setVolVisible(false);
  screens.show('game');
  game.state = STATE.RECIT;
  recit.epilogue({
    reussi: r.reussi,
    etape: r.etape,
    detail: detailObjectif(r, bilan),
    actions,
  }, (choix) => {
    game.state = STATE.MENU;
    if (choix === 'suite') {
      enchainer();
    } else if (choix === 'reessayer') {
      // On rejoue l'étape SANS son récit : le joueur vient de le lire, et
      // trente secondes de générique avant chaque tentative pèsent lourd
      // dans une session de deux minutes.
      const n = game.campagne.lu();
      if (n && !n.avance) demarrerMission(n);
      else { screens.setVolVisible(true); screens.refreshMenu(); screens.show('menu'); }
    } else {
      // « ARRÊTER ICI » : on rend les commandes de vol, sinon elles
      // resteraient masquées pour toutes les parties suivantes.
      screens.setVolVisible(true);
      screens.refreshMenu();
      screens.show('menu');
    }
  });
}

/**
 * Enchaîne sur l'étape suivante, en JOUANT les récits purs au passage.
 *
 * Une étape de récit se validait en silence et renvoyait le joueur sur la
 * vieille page statique — « un texte, un bouton pour continuer », ce qu'il a
 * rejeté. Ici elle se joue comme les autres : scène animée, texte qui monte,
 * puis la mission suivante. On ne quitte jamais le canevas.
 */
function enchainer() {
  const n = game.campagne.lu();
  if (!n) { screens.refreshMenu(); screens.show('menu'); return; }

  if (n.avance) {
    // Récit pur : on le joue, puis on enchaîne sur ce qui suit.
    if (!n.lue) { screens.refreshMenu(); screens.show('menu'); return; }
    screens.setVolVisible(false);
    screens.show('game');
    game.state = STATE.RECIT;
    n.lue._objectif = null;      // rien à faire : pas d'encart d'objectif
    recit.demarrer(n.lue, () => { game.state = STATE.MENU; enchainer(); });
    return;
  }
  lancerEtape(n);
}

/**
 * La preuve chiffrée : POURQUOI c'est réussi ou raté.
 *
 * « Réessaie » sans dire ce qui manquait est une impasse. On compare ce que
 * l'étape demandait à ce que le joueur a ramené.
 */
function detailObjectif(r, bilan) {
  const e = r.etape;
  const p = e.params || {};
  const b = bilan || {};
  switch (e.objectif) {
    case 'ramener':
    case 'ramenerIntact':
      return t('camp.det.valeur', { a: Math.round(b.gross || 0), b: p.valeur });
    case 'ramenerLoin':
      return t('camp.det.dist', { a: Math.round(b.maxDist || 0), b: Math.round(p.distance) });
    case 'ramenerDeLoin':
      return t('camp.det.loin', {
        a: Math.round(b.maxDist || 0), b: Math.round(p.distance),
        c: Math.round(b.gross || 0), d: p.valeur,
      });
    case 'courirSous':
      return t('camp.det.temps', { a: (b.time || 0).toFixed(1), b: p.temps });
    case 'tenir':
    case 'tenirLongtemps':
      return t('camp.det.vagues', { a: b.vagues || 0, b: p.vagues });
    case 'livrerLourd':
      return t('camp.det.fret', { a: Math.round(b.volume || 0), b: p.volume });
    case 'livrerIntact':
      return t('camp.det.integrite', {
        a: Math.round((b.integrite || 0) * 100), b: Math.round(p.integrite * 100),
      });
    default:
      return '';
  }
}

// L'écran de résultat ordinaire ne s'affiche PAS quand l'épilogue prend la
// main : deux bilans empilés noieraient le fil de l'histoire.
game.onGardianResult = (bilan) => {
  if (!campagneVerifie('gardian', bilan)) screens.showGardianResult(bilan);
};
game.onConvoiFini = (bilan) => {
  if (!campagneVerifie('convoi', bilan)) screens.showConvoiResult(bilan);
};

game.onRaceResult = (data) => {
  if (!campagneVerifie('course', data)) screens.showRaceResult(data);
};

game.onResult = (data) => {
  if (data.success) game.markTutorialDone();
  if (!campagneVerifie('collecte', data)) screens.showResult(data);
};

// La chasse se conclut au moment où la cible tombe, pas au retour : c'est là
// que la prime est encaissée.
game.onChasseAbattue = (bilan) => { campagneVerifie('chasse', bilan); };

// Premier retour avec de quoi dépenser : on explique à quoi sert le garage.
// C'est le moment où l'information est utile — pas au lancement du jeu.
screens.onResultShown = () => {
  if (economy.credits >= 300) game.showLesson('garage');
};

// Changement de langue : tout ce qui est affiché est reconstruit.
onLangChange(() => {
  screens.retranslate();
  if (screens.current === 'result' && screens.lastResult) {
    screens.showResult(screens.lastResult);
  }
});

// Thème d'ouverture : il accompagne l'intro, le menu et le garage, puis se
// tait pour de bon dès qu'on part en expédition. Il ne peut démarrer qu'après
// un geste du joueur — le navigateur refuse tout son avant.
const MENU_THEME = './assets/music/departure-protocol.mp3';

// L'audio ne peut démarrer qu'après un geste utilisateur, et le premier essai
// peut être refusé : on réessaie à chaque geste jusqu'à ce que ça tourne.
// `click` en premier : c'est l'évènement auquel les navigateurs accordent le
// plus sûrement l'« activation utilisateur » qui autorise la lecture média.
// Les autres restent en secours — un glissement sur le canvas ne produit pas
// de click, et il faut quand même y déverrouiller le son.
const UNLOCK_EVENTS = ['click', 'pointerdown', 'touchend', 'keydown'];

/** (Ré)arme l'écoute des gestes. Idempotent : un même écouteur n'est pas
 *  ajouté deux fois pour un même type d'évènement. */
function armAudioUnlock() {
  // PAS de `{ passive: true }` : un gestionnaire passif ne compte pas toujours
  // comme activation utilisateur sur le WebView Android, et la lecture du
  // thème s'y faisait refuser en silence. On ne fait appel à aucun
  // preventDefault ici, donc rien n'est perdu à l'abandonner.
  UNLOCK_EVENTS.forEach((e) => document.addEventListener(e, tryUnlockAudio));
}

async function tryUnlockAudio() {
  // Le thème est lancé AVANT tout `await` : sur Android, `<audio>.play()`
  // passe un contrôle d'autoplay distinct de celui du contexte WebAudio et
  // exige d'être appelé dans la pile du geste. Après un `await`, ce lien est
  // rompu et la lecture est refusée en silence — c'est pourquoi le thème
  // restait muet sur le téléphone alors qu'il jouait au navigateur.
  // `init()` est synchrone : il crée le contexte sans attendre sa reprise,
  // ce qui suffit à brancher le lecteur.
  audio.init();
  if (game.state !== STATE.PLAYING) audio.startMenuMusic(MENU_THEME);

  if (!(await audio.unlock())) return;
  UNLOCK_EVENTS.forEach((e) => document.removeEventListener(e, tryUnlockAudio));
  // La run a pu démarrer avant le premier geste (donc avant que l'audio
  // existe) : sans ce rattrapage, la musique restait muette toute la partie.
  if (game.state === STATE.PLAYING) audio.startMusic();
  else audio.startMenuMusic(MENU_THEME);
}
armAudioUnlock();
input.onFirstTouch = tryUnlockAudio;

// Le manifeste musical se charge dès le démarrage : lire un JSON ne demande
// aucun geste utilisateur, contrairement au contexte audio. Ainsi la musique
// est prête pour la toute première run au lieu de commencer en synthèse.
// Fichier absent : le jeu fonctionne exactement comme avant.
audio.loadPlaylist('./assets/music/tracks.json');

// Le thème est téléchargé dès l'ouverture, avant même le premier contact :
// charger un fichier ne demande aucun geste, seule sa lecture en exige un.
// Sans ça, le son mettait une seconde ou deux à venir après le tap.
audio.preloadMenuMusic(MENU_THEME);

// Tentative immédiate, sans attendre de geste. Elle réussit dans l'application
// Android — MainActivity y désactive l'exigence d'interaction, la page étant
// l'application elle-même et non un site inconnu. Dans un navigateur elle est
// refusée, et le thème repart alors au premier contact : le code est le même,
// seule la permission change.
// Plusieurs tentatives échelonnées : au chargement du module, puis une fois
// la page prête. Le réglage natif qui autorise la lecture sans geste
// (MainActivity) n'est pas forcément appliqué au tout premier instant, et un
// seul essai raté condamnerait le thème jusqu'au premier tap.
function tenterThemeSansGeste() {
  audio.init();
  audio.resume();        // le contexte naît suspendu quand aucun geste n'a eu lieu
  audio.startMenuMusic(MENU_THEME);
}
tenterThemeSansGeste();
if (document.readyState !== 'complete') {
  window.addEventListener('load', () => setTimeout(tenterThemeSansGeste, 60), { once: true });
} else {
  setTimeout(tenterThemeSansGeste, 60);
}
setTimeout(tenterThemeSansGeste, 400);

// Rétablit la maquette de bannière si elle était active à la session passée.
screens.applyAdSlot();

// Pause automatique si l'app passe en arrière-plan.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (game.state === STATE.PLAYING) {
      game.pause();
      screens.show('pause');
    }
    // Coupe le contexte audio : sinon le jeu continue de jouer dans le dos
    // du joueur quand il change d'application.
    audio.suspendAll();
    // Horodatage de départ : sans ça, une session de deux heures serait
    // comptée comme une absence de deux heures au prochain lancement.
    save.data.lastSeen = Date.now();
    save.save();
  } else {
    // De retour au premier plan : le contexte est suspendu et les écouteurs
    // de déverrouillage ont été retirés. Sans ce réarmement, la partie se
    // poursuivrait définitivement muette.
    armAudioUnlock();
    // Le thème d'ouverture reprend là où il s'était arrêté — il n'avait pas
    // fini de jouer, on ne le lui vole pas.
    audio.resumeMenuMusic();
  }
});

// Recharge solaire accumulée pendant l'absence. L'écran de retour ne
// s'affiche que s'il y a vraiment quelque chose à annoncer — sinon ce n'est
// qu'un clic de plus entre le joueur et sa partie.
// Correction des améliorations dupliquées par une version antérieure : le
// joueur récupère la valeur de ce qu'il n'a jamais payé. Une seule fois.
const remboursement = economy.claimUpgradeRefund();
if (remboursement) {
  console.info(`[save] ${remboursement.credits} crédits rendus `
    + `(${remboursement.ships.join(', ')})`);
}

const solar = economy.applySolar();

/** Ce qu'on affiche une fois l'intro passée, ou quand il n'y en a pas. */
function afterIntro() {
  if (solar.gained >= 20) screens.showWelcome(solar);
  else screens.show('menu');
}

const intro = new Intro(document.getElementById('screen-intro'), {
  audio,
  onDone: () => {
    // Vue une fois, elle ne revient plus d'elle-même — même si le joueur l'a
    // passée : la lui réimposer à chaque lancement serait pire.
    save.data.introSeen = true;
    save.save();
    afterIntro();
  },
});
screens.playIntro = () => { screens.show('intro'); intro.start(); };

// Première ouverture : l'intro plante le décor avant le tutoriel. Ensuite
// elle reste accessible depuis les options.
if (!save.data.introSeen) screens.playIntro();
else afterIntro();

// --- commandes clavier (jeu web PC) ------------------------------------------
/**
 * Actions in-game au clavier, lues une fois par frame pendant le jeu.
 *
 * Le PILOTAGE (flèches / WASD / ZQSD) est géré en continu dans Input.update().
 * Ici on ne traite que les gestes PONCTUELS, en réutilisant EXACTEMENT les
 * mêmes appels que les boutons tactiles — aucune règle de jeu nouvelle :
 *
 *   Espace / J : action (canon tenu en patrouille, souffle de coque ailleurs)
 *   K          : couper le rayon tracteur
 *   Échap / P  : pause
 *
 * `input.pressed()` ne déclenche qu'une fois par appui (voir Input.pressed) :
 * un souffle ou une coupure ne se rejoue pas à chaque frame tant que la touche
 * est tenue. Le canon, lui, se tient — on lit alors l'état continu des touches.
 */
function lireActionsClavier() {
  // Pause : même effet que le bouton ❙❙.
  if (input.pressed('escape') || input.pressed('p')) {
    game.pause();
    screens.show('pause');
    return;                      // le jeu est en pause : rien d'autre à lire
  }

  if (game.gardian?.actif) {
    // Patrouille : le canon se TIENT. Espace ou J enfoncées = feu continu,
    // comme maintenir le bouton de tir. Le clic DROIT de la souris tire aussi :
    // c'est un état tenu (input.fireMouse), relayé ici chaque frame pour qu'il
    // arme ET désarme le canon.
    const feu = input.keys.has(' ') || input.keys.has('j') || input.fireMouse;
    game.setFiring(feu);
    // On consomme l'edge de ces touches pendant la patrouille : sans ça, finir
    // une patrouille en TENANT Espace déclencherait un souffle de coque
    // involontaire à la frame suivante, quand on repasse dans la branche
    // « souffle » ci-dessous avec un edge jamais consommé.
    input.pressed(' '); input.pressed('j');
  } else if (input.pressed(' ') || input.pressed('j')) {
    // Partout ailleurs : le souffle de coque, au CONTACT (un edge), pas en
    // continu. La garde (souffle disponible) est gérée en aval.
    game.souffleCoque();
  }

  // Coupe-rayon : geste ponctuel d'urgence.
  if (input.pressed('k')) game.couperRayon();

  // Consommables au clavier (Z=Boost, X=Leurre, C=Repulse) : même effet qu'un
  // clic sur la bulle. Un appui = une activation (edge), et useConsumable gère
  // la garde (en avoir en stock). On rafraîchit les bulles seulement si une
  // charge a réellement été dépensée, comme le fait le clic (on.useItem).
  for (const touche in TOUCHES_CONSOMMABLES) {
    if (input.pressed(touche) && game.useConsumable(TOUCHES_CONSOMMABLES[touche])) {
      screens.refreshConsumables(true);
    }
  }
}

// ---------------------------------------------------------------------------
let last = performance.now();
let clock = 0;
let lastCovered = null;

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  clock += dt;

  game.update(dt, clock);

  const fx = save.settings.fx;

  // Garage / résultat recouvrent tout l'écran. On masque réellement le canvas
  // plutôt que de simplement cesser de le peindre : selon le compositing du
  // navigateur, un canvas laissé visible peut être composité PAR-DESSUS
  // l'interface et faire réapparaître la station à travers les menus.
  // Bonus : plus aucun rendu pendant qu'on est dans le garage (§48).
  const covered = screens.coversWorld;
  if (covered !== lastCovered) {
    canvas.style.visibility = covered ? 'hidden' : 'visible';
    lastCovered = covered;
  }
  if (covered) {
    requestAnimationFrame(frame);
    return;
  }

  // Le récit prend l'écran entier : sa scène animée remplace le monde, et
  // son texte monte par-dessus. Traité avant tout le reste — rien du jeu ne
  // doit apparaître derrière, ni station, ni HUD.
  if (game.state === STATE.RECIT) {
    recit.update(dt);
    recit.draw();
    requestAnimationFrame(frame);
    return;
  }

  renderer.clear();

  // L'attract (station qui tourne, étoiles) se dessine au menu ET derrière les
  // écrans de fin de run (résultat, panne sèche, accueil) : « on reste dans le
  // jeu ». Montrer l'état figé du vol derrière un écran de fin n'aurait pas de
  // sens (épave, position de mort) — l'attract est calme et cohérent avec le
  // menu. Les panneaux de fin sont centrés à 1300px, l'espace anime les côtés.
  const attract = game.state === STATE.MENU || screens.showsAttract;

  if (attract) {
    // Mode attract : la station tourne doucement dans le vide.
    cam.x = Math.cos(clock * 0.09) * 260;
    cam.y = Math.sin(clock * 0.07) * 220;
    renderer.stars(cam);
    ctx.save();
    cam.apply(ctx, view);
    renderer.distanceRings(cam, fx);
    drawStation(ctx, clock, fx);
    ctx.restore();
  } else {
    renderer.stars(cam);
    ctx.save();
    cam.apply(ctx, view);
    renderer.distanceRings(cam, fx);
    renderer.world(game, clock, fx);
    ctx.restore();

    if (game.state === STATE.PLAYING) {
      game.demo = isDemoActive();
      lireActionsClavier();
      // TopBar néon (Expédition) : décide de l'affichage, pousse les vraies
      // valeurs et pose hud.topbarActive AVANT hud.draw, pour que le HUD
      // canvas saute ses jauges redondantes dans la même frame.
      if (topbar) topbar.update(game);
      else hud.topbarActive = false;
      hud.draw(game, dt, clock);
      // Le bouton d'action porte DEUX choses selon le métier : le canon en
      // patrouille, le SOUFFLE DE COQUE partout ailleurs.
      //
      // Le joueur n'avait aucune défense sans crédits — « mine, drone de
      // partout, aucun moyen de défense ou pour éviter ». Le souffle est
      // gratuit et se recharge ; il occupe le bouton déjà en place plutôt
      // qu'un troisième, car l'écran d'un téléphone n'a pas la place.
      const enPatrouille = !!game.gardian?.actif;
      // Le bouton d'action et le coupe-rayon partagent la même place, et
      // plusieurs tentatives de les décaler ont échoué — le CSS reprend la
      // main. Le souffle n'apparaît donc QUE là où le coupe-rayon n'est pas :
      // en convoi et en course. En collecte, le rayon reste prioritaire —
      // c'est le geste du métier.
      const rayonVisible = !enPatrouille && !game.race
        && game.player.stats.beamRange > 0 && !game.convoi?.actif;
      screens.setFireVisible(enPatrouille || (!game.race && !rayonVisible));
      screens.setFireHot(enPatrouille
        ? (game.canonBloque || 0) > 0
        : game.souffleReste > 0);
      screens.setFireJauge(enPatrouille ? 0
        : 1 - Math.min(1, game.souffleReste / SOUFFLE.recharge));
      // Coupe-rayon : ni en patrouille — où le bouton de tir occupe la même
      // place et où l'AEGIS n'a aucun rayon — ni en COURSE, où le rayon est
      // désormais coupé (rien à ramasser sur un parcours). Un bouton qui ne
      // commande plus rien est pire qu'absent.
      // Il devient rouge dès qu'une mine est happée : l'alerte est sur le
      // geste qui la résout.
      screens.setBeamVisible(rayonVisible);
      screens.setBeamState(game.tractor.pullingMine, Math.max(0, game.tractor.coupe));
      screens.refreshConsumables();
    }

    // L'onde passe PAR-DESSUS TOUT, interface comprise : elle traverse le
    // vaisseau, les jauges, le chronomètre. Un phénomène qui s'arrêterait
    // poliment derrière le HUD ne ferait pas peur.
    //
    // En espace écran et non dans le monde : à l'échelle d'une onde
    // stellaire, la perspective n'a plus de sens.
    if (game.ouverture?.active) {
      for (const f of game.ouverture.fronts()) {
        renderer.front(view, f.avance, f.teinte, f.force);
      }
      renderer.blanc(view, game.ouverture.blanc());
    }
  }

  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Utile pendant l'équilibrage.
window.VH = {
  game, save, economy, audio, screens, view, canvas, cam, ads, renderer, hud, topbar, input, xp,
  recit,
  play: () => { game.startRun(); screens.show('game'); },
};

// Crochets de capture d'écran (§61). Aucun effet sans paramètre d'URL, et
// entièrement retirés des versions distribuées : « ?credits=99999 » donnerait
// sinon une fortune à n'importe quel visiteur, et « ?screen=... » ouvrirait
// des écrans hors de leur contexte.
if (DEV_TOOLS) {
  const q = new URLSearchParams(location.search);

  // ?credits=5000 — pour montrer un garage où l'on peut réellement acheter.
  const credits = Number(q.get('credits'));
  if (credits > 0) { economy.credits = credits; screens.refreshMenu(); }

  // ?ads=1 — force la maquette de bannière (captures et comparaisons).
  if (q.has('ads')) {
    save.settings.adSlot = q.get('ads') !== '0';
    screens.applyAdSlot();
  }

  // ?fuel=0.2 — force un niveau de carburant (captures et vérification des
  // paliers d'alerte, qui ne se produisent pas sur commande en jeu).
  const fuelSet = q.get('fuel');
  if (fuelSet !== null) {
    const f = Math.max(0, Math.min(1, Number(fuelSet)));
    economy.fuel = f * FUEL.capacity;
    if (game.player.stats) { game.player.fuel = economy.fuel; game.player.stranded = f <= 0; }
  }

  // ?items=2 — remplit l'inventaire de consommables (captures d'écran).
  const items = Number(q.get('items'));
  if (items > 0) {
    for (const k of Object.keys(save.data.consumables)) {
      save.data.consumables[k] = Math.min(3, items);
    }
    screens.refreshConsumables(true);
  }

  // ?screen=garage — ouvre un écran directement.
  const screen = q.get('screen');
  if (screen === 'garage') { screens.renderGarage(); screens.show('garage'); }
  else if (screen === 'records') { document.getElementById('btn-records').click(); }
  else if (screen === 'settings') { document.getElementById('btn-settings').click(); }

  // ?hidecanvas — masque le rendu du jeu, pour isoler l'interface lors des
  // comparaisons d'écran (sert à détecter un canvas qui « traverse » l'UI).
  if (q.has('hidecanvas')) canvas.style.display = 'none';

  // ?demo — équivalent en URL de l'interrupteur des options. Ici le premier
  // contact rend la main : un onglet resté en démo donnerait un jeu qui
  // ignore le joueur, et il se croirait devant un bug.
  if (q.has('demo')) {
    startDemo(window.VH, { handOverOnTouch: true });
    // La run vient de démarrer avec un plein : on réapplique le niveau
    // demandé, sinon le paramètre serait sans effet.
    if (fuelSet !== null && game.player.stats) {
      const f = Math.max(0, Math.min(1, Number(fuelSet)));
      game.player.fuel = f * FUEL.capacity;
      game.player.stranded = f <= 0;
    }
  }
}
