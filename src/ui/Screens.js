// Écrans DOM : menu, garage, résultat, pause (§21).

import {
  SHIPS, UPGRADES, MODULES, CONSUMABLES, FUEL, TOWING, COLORS, REPAIR, RACE,
  GARDIAN, STICK, CONVOI, LIGNEE_COLORS, CHASSE, TOUCHES_CONSOMMABLES,
} from '../config/balance.js';
import { computeStats } from '../entities/Player.js';
import { offresConvoi } from '../systems/ConvoiSystem.js';
import { avisDuJour, positionAnnoncee } from '../systems/ChasseSystem.js';
import { fmtNum, fmtDist, fmtTime, fmtRaceTime } from '../core/util.js';
import { t, applyDom, setLang, getLang, LANGS, LANG_LABEL } from '../config/i18n.js';
import { ITEM_ICONS, TAB_ICONS } from './icons.js';
import { SHIP_LIGHTS } from '../config/shipLights.js';
import { raceId } from '../systems/RaceSystem.js';
import { BANNER_SCREENS } from '../config/ads.js';
import { DEV_TOOLS } from '../config/build.js';

const $ = (id) => document.getElementById(id);

// Table inverse de TOUCHES_CONSOMMABLES : id du consommable → lettre AFFICHÉE
// sur la bulle (majuscule). Utilisée pour le badge <kbd> des raccourcis PC.
const TOUCHE_PAR_ITEM = Object.fromEntries(
  Object.entries(TOUCHES_CONSOMMABLES).map(([k, id]) => [id, k.toUpperCase()]),
);

// Drapeaux dessinés en SVG et non en emoji : Windows n'a pas de glyphes de
// drapeaux et afficherait « FR » / « GB » en toutes lettres. Le SVG rend
// pareil sur le poste de dev et sur le téléphone.
const FLAGS = {
  fr: `<svg viewBox="0 0 30 20" aria-hidden="true">
    <rect width="10" height="20" fill="#0055a4"/>
    <rect x="10" width="10" height="20" fill="#f4f4f4"/>
    <rect x="20" width="10" height="20" fill="#ef4135"/></svg>`,
  en: `<svg viewBox="0 0 30 20" aria-hidden="true">
    <rect width="30" height="20" fill="#012169"/>
    <path d="M0,0 L30,20 M30,0 L0,20" stroke="#f4f4f4" stroke-width="4"/>
    <path d="M0,0 L30,20 M30,0 L0,20" stroke="#c8102e" stroke-width="2"/>
    <path d="M15,0 V20 M0,10 H30" stroke="#f4f4f4" stroke-width="6.5"/>
    <path d="M15,0 V20 M0,10 H30" stroke="#c8102e" stroke-width="4"/></svg>`,
};

const LANG_NAME = { fr: 'Français', en: 'English' };

export class Screens {
  constructor({ save, economy, audio, on, stats }) {
    this.save = save;
    this.economy = economy;
    this.audio = audio;
    // Statistiques de jeu. Absent (Android, tests) : les appels ne font rien.
    this.stats = stats || { track() {} };
    this.on = on;          // exposé : les tests pilotent le jeu par ici
    this.current = 'menu';
    // Comptoir ouvert dans le garage. Volontairement pas sauvegardé : on
    // revient toujours sur la concession, le point de départ naturel.
    this.garageTab = 'dealer';

    this.el = {
      menu: $('screen-menu'),
      garage: $('screen-garage'),
      result: $('screen-result'),
      pause: $('screen-pause'),
      controls: $('game-controls'),
      fire: $('btn-fire'),
      beam: $('btn-beam'),
      beamModule: $('beam-module'),
      beamTimer: $('beam-timer'),
      menuCredits: $('menu-credits'),
      levelBadge: $('level-badge'),
      garageCredits: $('garage-credits'),
      garageTabs: $('garage-tabs'),
      garageBody: $('garage-body'),
      resultBody: $('result-body'),
      panelRecords: $('panel-records'),
      panelSettings: $('panel-settings'),
      shipLine: $('ship-line'),
      items: $('consumables'),
      adSlot: $('ad-slot'),
      welcome: $('screen-welcome'),
      welcomeBody: $('welcome-body'),
      intro: $('screen-intro'),
      stranded: $('screen-stranded'),
      strandedBody: $('stranded-body'),
      lesson: $('screen-lesson'),
      lessonBody: $('lesson-body'),
      racing: $('screen-racing'),
      racingBody: $('racing-body'),
      racingCredits: $('racing-credits'),
      gardian: $('screen-gardian'),
      gardianBody: $('gardian-body'),
      sheet: $('screen-sheet'),
      sheetBody: $('sheet-body'),
      camp: $('screen-camp'),
      campBody: $('camp-body'),
      chasse: $('screen-chasse'),
      chasseBody: $('chasse-body'),
      chasseCredits: $('chasse-credits'),
      convoi: $('screen-convoi'),
      convoiBody: $('convoi-body'),
      convoiCredits: $('convoi-credits'),
      gardianChoice: $('screen-gardian-choice'),
      gardianChoiceBody: $('gardian-choice-body'),
    };
    this._itemKey = null;

    const click = (id, fn) => $(id).addEventListener('click', () => { this.audio.ui(); fn(); });

    click('btn-play', () => this.on.play());
    click('btn-garage', () => {
      // Entrer par le menu remet la concession : c'est la vitrine du garage.
      // Les raccourcis (« AMÉLIORER » après une run) ouvrent leur rayon.
      this.garageTab = 'dealer';
      this.renderGarage(); this.show('garage');
    });
    click('btn-gardian', () => { this.renderGardian(); this.show('gardian'); });
    click('btn-gardian-back', () => { this.refreshMenu(); this.show('menu'); });
    // HISTOIRE lance directement le chapitre : récit animé, puis mission.
    //
    // Ce bouton ouvrait la page statique — « un texte, une image, un bouton
    // pour continuer », ce que le joueur a rejeté. Elle ne s'affiche plus
    // que quand la campagne est FINIE, pour le dire.
    click('btn-camp', () => {
      if (this.game?.campagne?.finie) { this.renderCampagne(); this.show('camp'); return; }
      this.on.campagne('lu');
    });
    click('btn-chasse', () => { this.renderChasse(); this.show('chasse'); });
    click('btn-chasse-back', () => { this.refreshMenu(); this.show('menu'); });
    click('btn-convoi', () => { this.renderConvoi(); this.show('convoi'); });
    click('btn-convoi-back', () => { this.refreshMenu(); this.show('menu'); });
    click('btn-racing', () => { this.renderRacing(); this.show('racing'); });
    click('btn-racing-back', () => { this.refreshMenu(); this.show('menu'); });
    click('btn-garage-back', () => { this.refreshMenu(); this.show('menu'); });
    click('btn-garage-launch', () => this.on.play());
    click('btn-resume', () => this.on.resume());
    click('btn-abandon', () => this.on.abandon());
    click('btn-pause', () => this.on.pause());
    // Le bouton pause intégré à la TopBar néon (#tb-pause) est généré et câblé
    // par src/ui/TopBar.js (il est recréé à chaque changement de mode), donc on
    // ne le branche plus ici sur un id figé qui n'existe pas encore au boot.
    click('btn-records', () => {
      this.el.panelSettings.classList.add('hidden');
      this.el.panelRecords.classList.toggle('hidden');
      this.renderRecords();
    });
    click('btn-settings', () => {
      this.el.panelRecords.classList.add('hidden');
      this.el.panelSettings.classList.toggle('hidden');
      this.renderSettings();
    });

    // Canon : maintenir enchaîne les salves, relâcher arrête net.
    // pointerdown/up et non click — un « click » ne se déclenche qu'au
    // relâchement, ce qui interdirait toute rafale.
    const feu = (on) => (e) => {
      e.preventDefault();
      // Le pointeur ne doit pas atteindre le canvas : sinon ce doigt
      // prendrait aussi le contrôle du stick de pilotage.
      e.stopPropagation();
      this.on.fire(on);
    };
    this.el.fire.addEventListener('pointerdown', feu(true));
    this.el.fire.addEventListener('pointerup', feu(false));
    this.el.fire.addEventListener('pointercancel', feu(false));
    // Doigt qui glisse hors du bouton : le tir doit s'arrêter, sinon le canon
    // resterait bloqué en position haute jusqu'au prochain appui.
    this.el.fire.addEventListener('pointerleave', feu(false));

    // Coupe-rayon : une impulsion, pas un maintien. Le rayon se rallume seul
    // après un court instant — garder le doigt dessus n'apporterait rien et
    // occuperait la main qui pilote, justement au moment où on manœuvre.
    //
    // À l'appui (pointerdown) et non au « click » : attendre le doigt levé
    // coûte la fraction de seconde qui compte quand une mine arrive sur la
    // coque. Même raisonnement que pour les consommables ci-dessous.
    this.el.beam.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();   // sinon ce doigt prendrait aussi le stick
      this.on.beamCut();
    });
    // Déclenchement à l'appui, pas au relâchement : on utilise un nitro en
    // pleine manœuvre, le pouce toujours sur le stick. Attendre le « click »
    // — donc le doigt levé — coûtait la fraction de seconde qui fait la
    // différence quand une mine colle au train arrière.
    this.el.items.addEventListener('pointerdown', (e) => {
      const b = e.target.closest('[data-use]');
      if (!b) return;
      // Le pointeur ne doit pas descendre jusqu'au canvas, sinon ce doigt
      // prendrait aussi le contrôle du stick.
      e.preventDefault();
      e.stopPropagation();
      this.on.useItem(b.dataset.use);
    });

    // Délégation pour les boutons générés.
    this.el.garageBody.addEventListener('click', (e) => this._garageClick(e));
    this.el.garageTabs.addEventListener('click', (e) => {
      const tab = e.target.closest('[data-tab]');
      if (!tab || tab.dataset.tab === this.garageTab) return;
      this.garageTab = tab.dataset.tab;
      this.audio.ui();
      this.renderGarage();
    });
    this.el.resultBody.addEventListener('click', (e) => this._resultClick(e));
    this.el.welcomeBody.addEventListener('click', (e) => this._welcomeClick(e));
    this.el.strandedBody.addEventListener('click', (e) => this._strandedClick(e));
    this.el.racingBody.addEventListener('click', (e) => this._racingClick(e));
    this.el.sheetBody.addEventListener('click', (e) => this._sheetClick(e));
    this.el.campBody.addEventListener('click', (e) => {
      const b = e.target.closest('[data-camp]');
      if (b) this.on.campagne(b.dataset.camp);
    });
    this.el.chasseBody.addEventListener('click', (e) => {
      const b = e.target.closest('[data-chasse]');
      if (b) this.on.chasse(b.dataset.chasse);
    });
    this.el.convoiBody.addEventListener('click', (e) => {
      const b = e.target.closest('[data-convoi]');
      if (b) this.on.convoi(b.dataset.convoi);
    });
    this.el.gardianBody.addEventListener('click', (e) => {
      if (e.target.closest('[data-gardian-start]')) this.on.gardian();
    });
    this.el.gardianChoiceBody.addEventListener('click', (e) => {
      const b = e.target.closest('[data-choix]');
      if (b) this.on.gardianChoice(b.dataset.choix);
    });
    this.el.lessonBody.addEventListener('click', () => this.on.lessonRead());
    this.el.panelSettings.addEventListener('click', (e) => this._settingsClick(e));
  }

  /** Retraduit tout ce qui est déjà à l'écran. */
  retranslate() {
    applyDom();
    this.refreshMenu();
    if (!this.el.panelRecords.classList.contains('hidden')) this.renderRecords();
    if (!this.el.panelSettings.classList.contains('hidden')) this.renderSettings();
    if (this.current === 'garage') this.renderGarage();
  }

  show(name) {
    for (const k of ['menu', 'garage', 'result', 'pause', 'welcome', 'intro',
      'stranded', 'racing', 'lesson', 'gardian', 'gardianChoice', 'convoi', 'sheet', 'chasse', 'camp']) {
      this.el[k].classList.toggle('hidden', k !== name);
    }
    // Les commandes de vol suivent l'écran — SAUF pendant un récit, qui
    // occupe le canevas comme le jeu mais n'a rien à piloter. Sans cette
    // exception, `show('game')` les rallumait juste après leur masquage, et
    // le bouton pause flottait par-dessus le générique.
    this.el.controls.classList.toggle('hidden', name !== 'game' || this.recitEnCours);
    this.current = name;
    if (name === 'menu') this.refreshMenu();
    this.syncBanner();
  }

  /** Vrai si un écran opaque recouvre entièrement le jeu : inutile — et
   *  coûteux en batterie — de continuer à dessiner le monde derrière. */
  get coversWorld() {
    // On reste dans le jeu : les écrans ouverts DEPUIS LE MENU (garage, gardian,
    // campagne, chasse, convoi, racing, et la fiche vaisseau ouverte depuis le
    // garage) sont des PANNEAUX posés sur le monde. Le monde tourne en mode
    // attract (station + étoiles, branche MENU de la boucle) derrière le panneau
    // centré à 1300px, et l'espace anime les côtés hors-champ.
    //
    // Les écrans de fin de run (résultat, panne sèche, accueil) ne couvrent
    // plus le monde : on y montre l'ATTRACT (station qui tourne), comme au
    // menu — « on reste dans le jeu ». Voir showsAttract ci-dessous et la
    // branche d'attract de la boucle (main.js). Seule l'intro reste couvrante :
    // c'est une scène animée plein écran, pas un panneau posé sur le monde.
    return this.current === 'intro';
  }

  /** Vrai si l'écran affiché est un écran de fin de run / d'accueil, pour
   *  lequel la boucle dessine l'ATTRACT (station + étoiles) à la place de
   *  l'état de jeu figé. Le menu a déjà sa propre branche (game.state=MENU) ;
   *  ici on couvre les écrans où game.state n'est pas MENU mais où montrer le
   *  dernier instant du vol n'aurait pas de sens (épave, position de mort). */
  get showsAttract() {
    return this.current === 'result'
      || this.current === 'stranded'
      || this.current === 'welcome';
  }

  /** Bouton de tir : visible en patrouille seulement. */
  setFireVisible(v) {
    const avant = !this.el.fire.classList.contains('hidden');
    this.el.fire.classList.toggle('hidden', !v);
    // Replacé à l'apparition : `placerBulles` ne tournait qu'au changement
    // d'ancre du stick, et le bouton gardait alors sa position CSS — pile
    // sur le coupe-rayon. Mesuré : ils se recouvraient à 15 px près.
    if (v && !avant) this.placerBulles();
  }

  /** Canon en surchauffe : le bouton devient rouge et inerte. */
  setFireHot(v) { this.el.fire.classList.toggle('hot', !!v); }

  /**
   * Jauge de rechargement du souffle, de 0 (vide) à 1 (prêt).
   *
   * Sans elle, le joueur appuie sur un bouton qui ne répond pas et croit à
   * une panne. Le remplissage se lit d'un coup d'œil, sans chiffre.
   */
  setFireJauge(v) {
    // `setProperty` n'existe pas sur le DOM simulé des tests, où `style` est
    // un objet nu. L'exception cassait la boucle de jeu entière — mesuré,
    // le vaisseau ne parcourait plus une seule unité.
    const s = this.el.fire?.style;
    if (s && typeof s.setProperty === 'function') {
      s.setProperty('--charge', String(Math.max(0, Math.min(1, v))));
    }
  }

  /** Module du rayon : visible en expédition, là où le canon ne l'est pas. */
  setBeamVisible(v) { this.el.beamModule?.classList.toggle('hidden', !v); }

  /**
   * Montre ou cache TOUT ce qui appartient au vol.
   *
   * Le récit et l'épilogue occupent l'écran entier : le bouton pause, le
   * canon et le rayon tracteur y flottaient par-dessus le générique sans
   * rien commander. Ils ne vivent pas tous dans `game-controls`, d'où ce
   * point unique — les masquer un par un au fil du code en oubliait
   * toujours un.
   */
  setVolVisible(v) {
    // Mémorisé : `show('game')` rallume les commandes à chaque appel, et le
    // récit s'affiche justement sur l'écran « game ».
    this.recitEnCours = !v;
    this.el.controls.classList.toggle('hidden', !v);
    this.el.fire?.classList.toggle('hidden', !v);
    this.el.beamModule?.classList.toggle('hidden', !v);
  }

  /**
   * État du module du rayon.
   *
   * @param mine    une mine est happée → le module respire, c'est l'instant d'agir
   * @param restant secondes de coupure restantes, 0 si le rayon fonctionne
   */
  setBeamState(mine, restant) {
    const m = this.el.beamModule;
    if (!m) return;
    const coupe = restant > 0;
    m.classList.toggle('danger', !!mine && !coupe);
    m.classList.toggle('off', coupe);
    // Le décompte dit combien de temps le rayon reste éteint. Sans lui, un
    // bouton qui ne répond plus se lit comme une panne plutôt que comme le
    // délai qu'on vient soi-même de déclencher.
    if (this.el.beamTimer) {
      const txt = coupe ? `${restant.toFixed(1)}s` : '';
      if (this.el.beamTimer.textContent !== txt) this.el.beamTimer.textContent = txt;
    }
  }

  /**
   * Affiche ou masque l'emplacement publicitaire simulé. Le canvas rétrécit
   * en conséquence ; c'est le ResizeObserver de main.js qui recalcule la vue
   * et le zoom de la caméra.
   */
  /**
   * Place les boutons d'action du côté opposé à la main qui pilote. Le pouce
   * de pilotage les accrochait en manœuvrant, et un nitro se perdait sans
   * qu'on l'ait voulu — au moment précis où l'on en avait besoin.
   */
  applyHanded() {
    const frame = document.getElementById('frame');
    if (!frame) return;
    const s = this.save.settings;
    // Quand la manette est FIXE, c'est elle qui décide : les boutons vont à
    // l'opposé, sinon ils se superposeraient à la manette. En mode libre, on
    // se règle sur la main de pilotage — le pouce ne doit pas les accrocher
    // en manœuvrant.
    const fixe = (s.stick || 'fixed') !== 'float';
    const cotePouce = fixe ? (s.stickSide || 'left') : (s.handed || 'right');
    // `left-hand` place les boutons À DROITE : la classe décrit le pouce, pas
    // les boutons.
    frame.classList.toggle('left-hand', cotePouce === 'left');
    this.placerBulles();
  }

  /**
   * Place les bulles de bonus SUR LE CERCLE du stick, en arc.
   *
   * Le pouce pivote autour de son articulation : un arc concentrique suit ce
   * geste, une colonne verticale le contrarie. La version précédente empilait
   * les bulles par des décalages CSS fixes — elles montaient tout droit, sans
   * rapport avec le cercle, et les plus hautes sortaient de l'amplitude du
   * pouce (mesuré : 280 px, pour ~230 utilisables).
   *
   * Les positions viennent de l'ancre RÉELLE du stick, donc elles suivent le
   * côté choisi, la taille de l'écran et la bannière publicitaire.
   */
  placerBulles() {
    const zone = this.el.items;
    // Placement purement visuel : tout ce qui manque ici est sans conséquence
    // sur le jeu. On sort en silence plutôt que de faire tomber le
    // démarrage — c'est ce qui s'est produit, le DOM réduit des tests n'ayant
    // pas de querySelectorAll sur cet élément.
    if (!zone || typeof zone.querySelectorAll !== 'function') return;
    const ancre = this.stickAncre;
    const bulles = [...zone.querySelectorAll('.item-btn')];
    if (!bulles.length) return;

    // Sans ancre — stick flottant — on ne peut suivre aucun cercle : les
    // bulles restent empilées en bas, comme avant.
    if (!ancre) {
      zone.classList.add('libre');
      for (const b of bulles) { b.style.left = ''; b.style.top = ''; }
      return;
    }
    zone.classList.remove('libre');

    const { taille, rayon, depart, pas } = STICK.bulles;
    // L'arc s'ouvre vers l'INTÉRIEUR de l'écran : le stick occupe son bord,
    // les bulles occupent la bande libre qui le sépare de l'autre moitié.
    // Elles ne sont jamais coincées contre le châssis du téléphone.
    const versDroite = ancre.x < (window.innerWidth || 420) / 2;
    for (let i = 0; i < bulles.length; i++) {
      // Repère : 0° = plein côté (à l'horizontale, vers l'intérieur), 90° =
      // midi. Les angles MONTENT avec l'index, donc le premier bonus de la
      // liste — le nitro — occupe le bas de l'arc : la position la plus
      // proche du pouce, pour celui qu'on déclenche en pleine manœuvre.
      //
      // Un premier essai faisait descendre l'arc sous l'horizontale : les
      // bulles plongeaient sous le stick au lieu de le coiffer.
      const rad = ((depart + i * pas) * Math.PI) / 180;
      const dx = Math.cos(rad) * rayon * (versDroite ? 1 : -1);
      const dy = -Math.sin(rad) * rayon;      // écran : y croît vers le bas
      const b = bulles[i];
      b.style.left = `${ancre.x + dx - taille / 2}px`;
      b.style.top = `${ancre.y + dy - taille / 2}px`;
    }

    // Le module du rayon suit le MÊME côté que le stick, en face de lui.
    // Il vivait sur des positions CSS fixes : quand le joueur changeait le
    // côté de la manette dans les options, le stick passait à droite et le
    // module restait planté sous lui.
    const m = this.el.beamModule;
    if (m) {
      const large = m.offsetWidth || 88;
      // À l'opposé du stick, au ras du bord : c'est la seule zone que le
      // pouce de pilotage n'occupe jamais.
      // `versDroite` vaut vrai quand le STICK est à gauche : le module part
      // donc à droite, et inversement.
      const bord = 14;
      m.style.left = versDroite
        ? `${(window.innerWidth || 420) - large - bord}px`
        : `${bord}px`;
      m.style.right = 'auto';
      // Sous la hauteur du stick (STICK.beamY) : le pouce y va en glissant,
      // sans monter, et le module ne mange pas le milieu de la bande basse.
      // Borné au bas de l'écran pour qu'il ne sorte jamais du cadre.
      const haut = m.offsetHeight || 110;
      const y = ancre.y + (STICK.beamY || 0) - haut / 2;
      const plancher = (window.innerHeight || 900) - haut - 8;
      m.style.top = `${Math.min(y, plancher)}px`;
      m.style.bottom = 'auto';
    }

    // Le bouton d'action suit la même règle — canon en patrouille, souffle
    // de coque ailleurs. Il était fixé en bas à GAUCHE : avec le stick du
    // même côté (le défaut), il se posait dessus et avalait le pilotage.
    // Mesuré par boot-test : « le stick virtuel ne fait pas bouger le
    // vaisseau ».
    const f = this.el.fire;
    if (f) {
      const large = f.offsetWidth || 82;
      const bord = 14;
      f.style.left = versDroite
        ? `${(window.innerWidth || 420) - large - bord}px`
        : `${bord}px`;
      f.style.right = 'auto';
      // Au-dessus du coupe-rayon, et SANS le toucher : les deux vivent du
      // même côté. Mesuré, un décalage de 104 px laissait 15 px entre eux —
      // le module du rayon fait 110 px de haut et mangeait l'écart. On se
      // cale donc sur sa hauteur réelle, plus une marge franche.
      const hf = f.offsetHeight || 82;
      const hm = m ? (m.offsetHeight || 110) : 110;
      const yf = ancre.y + (STICK.beamY || 0) - hm / 2 - hf - 18;
      f.style.top = `${Math.max(8, yf)}px`;
      f.style.bottom = 'auto';
    }
  }

  /** Position du stick, ou null s'il flotte. Appelé par main.js. */
  setStickAncre(a) {
    this.stickAncre = a || null;
    this.placerBulles();
  }

  applyAdSlot() {
    const on = !!this.save.settings.adSlot && !this.economy.hasSupporter;
    const frame = document.getElementById('frame');
    if (frame) frame.classList.toggle('with-ad', on);
    // La maquette ne s'affiche que si aucune vraie bannière ne la remplace :
    // les deux occuperaient le même espace et se superposeraient.
    const maquette = on && !(this.ads && this.ads.bannerLive);
    if (this.el.adSlot) this.el.adSlot.classList.toggle('hidden', !maquette);
    // On ne se repose pas sur le ResizeObserver : il est gelé quand l'écran
    // du téléphone est éteint, et la vue resterait alors à l'ancienne taille.
    window.dispatchEvent(new Event('resize'));
    this.syncBanner();
  }

  /**
   * Accorde la bannière à l'écran courant (§2 du plan pub). Appelée à chaque
   * changement d'écran : la bannière n'a rien à faire pendant l'intro ni sur
   * l'écran de panne sèche, où le joueur a une décision à prendre.
   */
  syncBanner() {
    if (!this.ads) return;
    // Le Supporter Pack retire la bannière, et seulement elle : les
    // publicités volontaires — remorquage, complément de carburant — restent
    // disponibles pour qui veut s'en servir (§26.3).
    const voulue = !this.economy.hasSupporter
      && !!this.save.settings.adSlot
      && BANNER_SCREENS[this.current] !== false;
    this.ads.setBanner(voulue);
  }

  /**
   * Boutons de consommables en jeu. Reconstruits uniquement quand les stocks
   * changent : on est dans la boucle de rendu, pas question de refaire du DOM
   * soixante fois par seconde.
   */
  refreshConsumables(force) {
    const counts = CONSUMABLES.map((c) => this.economy.consumableCount(c.id));
    const key = counts.join(',');
    if (!force && key === this._itemKey) return;
    this._itemKey = key;

    this.el.items.innerHTML = CONSUMABLES.map((c, i) => {
      if (counts[i] <= 0) return '';
      // Lettre du raccourci clavier (PC) : affichée dans un <kbd>, masqué sur
      // tactile par CSS (@media hover/pointer). Le aria-label la nomme aussi,
      // pour que la touche soit connue au lecteur d'écran.
      const touche = TOUCHE_PAR_ITEM[c.id];
      const kbd = touche ? `<kbd class="hotkey">${touche}</kbd>` : '';
      const nomTouche = touche ? ` (${touche})` : '';
      return `<button class="item-btn" data-use="${c.id}" style="color:${c.color}"
                      aria-label="${t('item.' + c.id + '.name')}${nomTouche}">
        ${ITEM_ICONS[c.id] || c.glyph}<span class="n">${counts[i]}</span>${kbd}
      </button>`;
    }).join('');
    // Les boutons viennent d'être recréés : replacer sur le cercle. Sans ça,
    // consommer un bonus (donc redessiner la liste) renvoyait les bulles en
    // haut à gauche, hors du stick.
    this.placerBulles();
  }

  // -------------------------------------------------------------------------
  refreshMenu() {
    this.el.menuCredits.textContent = fmtNum(this.economy.credits);
    this.refreshLevel();
    const s = SHIPS[this.save.data.ship];
    this.el.shipLine.textContent = s ? s.name : 'SCOUT';

    // Le bouton des avis dit où en est le contrat du jour.
    //
    // Sans ça, un joueur qui acceptait une chasse revenait au menu et ne
    // savait plus ni qu'il avait un contrat, ni dans quel mode l'accomplir.
    // Le bouton nomme donc la cible, et rappelle que c'est en expédition.
    const b = document.getElementById('btn-chasse');
    if (b) {
      const c = this.game?.chasse;
      const niveau = this.xp ? this.xp.level : 0;
      b.classList.toggle('hidden', niveau < CHASSE.minLevel);
      b.classList.toggle('primary', !!c?.avis);
      b.textContent = c?.avis
        ? t('menu.chasseEnCours', { n: c.avis.nom })
        : (c?.dejaFaite() ? t('menu.chasseFaite') : t('menu.chasse'));
    }
  }

  /**
   * Badge de niveau et progression vers le suivant.
   *
   * Placé au-dessus des crédits parce qu'il compte davantage sur la durée :
   * les crédits plafonnent quand tout est acheté, le niveau non.
   */
  refreshLevel() {
    if (!this.el.levelBadge || !this.xp) return;
    const n = this.xp.level;
    const p = Math.round(this.xp.progress * 100);
    this.el.levelBadge.innerHTML = `
      <div class="lvl-row">
        <span class="lvl-num">${n}</span>
        <div class="lvl-info">
          <div class="lvl-label">${t('xp.level')}</div>
          <div class="lvl-bar"><div class="fill" style="width:${p}%"></div></div>
        </div>
        <span class="lvl-next">${fmtNum(this.xp.toNext)} ${t('xp.short')}</span>
      </div>`;
  }

  renderRecords() {
    const r = this.save.records;
    const st = this.save.stats;
    const runs = Math.max(1, st.runs);
    const rate = Math.round((st.extractions / runs) * 100);
    const rows = [
      [t('rec.best'), `¤ ${fmtNum(r.bestRun)}`],
      [t('rec.total'), `¤ ${fmtNum(r.totalValue)}`],
      [t('rec.biggest'), r.biggestItem ? `¤ ${fmtNum(r.biggestItem)}` : '—'],
      ['  ', r.biggestItemName],
      [t('rec.dist'), fmtDist(r.longestDist)],
      [t('rec.items'), String(r.mostItems)],
      [t('rec.streak'), `${r.bestStreak} ${t('rec.streakUnit')}`],
      [t('rec.runs'), `${st.runs} / ${st.extractions}`],
      [t('rec.rate'), `${rate} %`],
    ];
    this.el.panelRecords.innerHTML =
      `<h3>${t('rec.title')}</h3>` +
      rows.map(([k, v]) => `<div class="kv"><span>${k}</span><b>${v}</b></div>`).join('');
  }

  renderSettings() {
    const s = this.save.settings;
    const demoOn = this.on.isDemo ? this.on.isDemo() : false;
    const tog = (id, label, on) =>
      `<div class="toggle"><span>${label}</span>` +
      `<button data-toggle="${id}" class="${on ? 'on' : ''}">${on ? t('set.on') : t('set.off')}</button></div>`;
    const cur = getLang();
    const flags = LANGS.map((l) =>
      `<button class="flag-btn ${l === cur ? 'on' : ''}" data-setlang="${l}"
               aria-label="${LANG_NAME[l]}" ${l === cur ? 'aria-current="true"' : ''}>
         ${FLAGS[l]}<span>${LANG_LABEL[l]}</span>
       </button>`).join('');

    this.el.panelSettings.innerHTML =
      `<h3>${t('set.title')}</h3>` +
      `<div class="toggle"><span>${t('set.lang')}</span>` +
      `<span class="flags">${flags}</span></div>` +
      tog('sfx', t('set.sfx'), s.sfx) +
      tog('music', t('set.music'), s.music) +
      tog('haptics', t('set.haptics'), s.haptics) +
      tog('fx', t('set.fx'), s.fx) +
      // Main de pilotage : les boutons d'objets se placent à l'opposé.
      `<div class="toggle"><span>${t('set.handed')}</span>` +
      `<span class="flags">` +
      ['right', 'left'].map((h) =>
        `<button class="flag-btn ${s.handed === h ? 'on' : ''}" data-handed="${h}">
           <span>${t('set.handed.' + h)}</span></button>`).join('') +
      `</span></div>` +
      `<p class="legend-note">${t('set.handedNote')}</p>` +
      // Stick de pilotage : flottant sous le doigt, ou fixe en bas.
      `<div class="toggle"><span>${t('set.stick')}</span>` +
      `<span class="flags">` +
      ['auto', 'float', 'fixed'].map((m) =>
        `<button class="flag-btn ${(s.stick || 'auto') === m ? 'on' : ''}" data-stick="${m}">
           <span>${t('set.stick.' + m)}</span></button>`).join('') +
      `</span></div>` +
      `<p class="legend-note">${t('set.stickNote')}</p>` +
      // Côté de la manette : sans objet en mode libre, où elle naît sous le
      // doigt. On ne montre le réglage que quand il sert.
      ((s.stick || 'fixed') !== 'float'
        ? `<div class="toggle"><span>${t('set.stickSide')}</span>`
          + `<span class="flags">`
          + ['left', 'right'].map((c) =>
            `<button class="flag-btn ${(s.stickSide || 'left') === c ? 'on' : ''}"
                     data-stickside="${c}">
               <span>${t('set.handed.' + c)}</span></button>`).join('')
          + `</span></div>`
        : '') +
      // Outils de développement : masqués dans les versions distribuées.
      // La maquette de bannière réserve un espace vide, et le mode démo fait
      // jouer le jeu tout seul — un joueur qui l'active par curiosité croit
      // que ses commandes ont cessé de répondre.
      (DEV_TOOLS
        ? tog('adSlot', t('set.ads'), s.adSlot)
          + `<p class="legend-note">${t('set.adsNote')}</p>`
          // La démo n'est pas une préférence enregistrée : elle repart
          // toujours éteinte au lancement, pour qu'on ne se retrouve jamais
          // devant un jeu qui refuse les commandes sans savoir pourquoi.
          + `<div class="toggle"><span>${t('set.demo')}</span>`
          + `<button data-demo="1" class="${demoOn ? 'on' : ''}">`
          + `${demoOn ? t('set.on') : t('set.off')}</button></div>`
          + `<p class="legend-note">${t('set.demoNote')}</p>`
        : '') +
      // Revoir l'intro : elle ne passe qu'une fois toute seule, mais on veut
      // pouvoir la remontrer à quelqu'un sans effacer sa sauvegarde.
      `<div class="toggle"><span>${t('set.intro')}</span>` +
      `<button data-intro="1">${t('intro.replay')}</button></div>` +
      `<div class="toggle"><span>${t('set.save')}</span>` +
      `<button data-reset="1">${t('set.erase')}</button></div>`;
  }

  _settingsClick(e) {
    const b = e.target.closest('button');
    if (!b) return;
    this.audio.ui();

    const pick = b.dataset.setlang;
    if (pick) {
      if (pick === getLang()) return;          // déjà active
      this.save.settings.lang = pick;
      this.save.save();
      setLang(pick);
      return;                                   // onLangChange déclenche retranslate()
    }
    const cote = b.dataset.stickside;
    if (cote) {
      this.save.settings.stickSide = cote;
      this.save.save();
      this.applyHanded();
      this.onStickMode && this.onStickMode();
      this.renderSettings();
      return;
    }
    const stk = b.dataset.stick;
    if (stk) {
      this.save.settings.stick = stk;
      this.save.save();
      this.applyHanded();
      this.onStickMode && this.onStickMode();
      this.renderSettings();
      return;
    }
    const main = b.dataset.handed;
    if (main) {
      this.save.settings.handed = main;
      this.save.save();
      this.applyHanded();
      this.onStickMode && this.onStickMode();
      this.renderSettings();
      return;
    }
    if (b.dataset.demo) {
      const on = !(this.on.isDemo && this.on.isDemo());
      this.on.toggleDemo(on);
      return;
    }
    if (b.dataset.intro) {
      this.el.panelSettings.classList.add('hidden');
      this.playIntro && this.playIntro();
      return;
    }
    if (b.dataset.reset) {
      if (confirm(t('set.confirmErase'))) {
        this.save.reset();
        this.refreshMenu();
        this.renderSettings();
      }
      return;
    }
    const k = b.dataset.toggle;
    if (!k) return;
    this.save.settings[k] = !this.save.settings[k];
    this.save.save();
    this.audio.applySettings();
    if (k === 'adSlot') this.applyAdSlot();
    this.renderSettings();
  }

  // -------------------------------------------------------------------------
  renderGarage() {
    const d = this.save.data;
    this.el.garageCredits.textContent = fmtNum(this.economy.credits);
    const stats = computeStats(d.ship, this.economy.shipUpgrades(d.ship), d.modules);

    const ships = Object.values(SHIPS).map((s) => {
      const owned = d.ownedShips.includes(s.id);
      const sel = d.ship === s.id;
      // Ce qui bloque, s'il y a quelque chose. Un vaisseau verrouillé par le
      // niveau doit annoncer LE NIVEAU, pas son prix : afficher un montant
      // qu'on peut déjà payer alors que la coque reste inaccessible ne
      // ferait que dérouter.
      const blocage = owned ? null : this.economy.shipBlocker(s.id);
      const label = owned
        ? (sel ? t('garage.active') : t('garage.select'))
        : (blocage && blocage.raison === 'niveau'
          ? t('garage.needLevel', { n: blocage.requis })
          : `¤ ${fmtNum(s.cost)}`);
      // Niveau d'équipement propre au vaisseau : le joueur doit voir d'un
      // coup d'œil que chaque coque se développe séparément.
      const lv = owned
        ? Object.values(this.economy.shipUpgrades(s.id)).reduce((a, b) => a + b, 0)
        : 0;
      const lvMax = UPGRADES.reduce((a, u) => a + u.max, 0);
      const heat = s.heat >= 1.5 ? 'high' : s.heat <= 0.7 ? 'low' : 'mid';
      return `<div class="ship-card ${sel ? 'sel' : ''} ${owned ? '' : 'locked'}
        ${blocage && blocage.raison === 'niveau' ? 'lvlock' : ''}" data-ship="${s.id}">
        <div class="pic">
          <img src="./assets/ships/${s.id}.webp" alt="" loading="lazy">
          <img class="lit" src="./assets/ships/${s.id}.webp" alt="" aria-hidden="true" loading="lazy">
          <!-- Témoins lumineux, un point par lumière détectée sur le
               portrait. Chacun a son rythme et son décalage : c'est ce qui
               fait « machine sous tension » plutôt que « vignette qui
               pulse ». Voir src/config/shipLights.js. -->
          ${(SHIP_LIGHTS[s.id] || []).map(([lx, ly], k) => {
    // Vaisseaux de police : les témoins se répartissent en deux camps, bleu
    // et rouge, selon le CÔTÉ du fuselage. Un gyrophare n'est pas monochrome
    // — c'est l'alternance des deux couleurs qui le fait lire comme tel, et
    // les séparer par côté donne le balayage d'un vrai véhicule d'urgence.
    const police = s.lignee === 'police';
    const froid = police && lx < 50;
    // Rythmes lents et irréguliers, décalages étalés : deux témoins voisins
    // ne doivent jamais battre ensemble, sinon on retombe sur un
    // clignotement d'ensemble. Les durées vont de 5,4 à 9 s — assez lent
    // pour qu'on remarque le mouvement sans le suivre.
    const duree = (5.4 + (k % 7) * 0.6).toFixed(2);
    const retard = (k * 1.13 % 9).toFixed(2);
    return `<i class="lamp${police ? (froid ? ' bleu' : ' rouge') : ''}"`
      + ` style="left:${lx}%;top:${ly}%;`
      + `animation-duration:${duree}s;animation-delay:-${retard}s"></i>`;
  }).join('')}
        </div>
        <div class="n">${s.name}</div>
        <div class="c">${label}</div>
        ${owned ? `<div class="lv">${t('garage.gear')} ${lv}/${lvMax}</div>` : ''}
        <div class="heat ${heat}">${t('garage.heat')} ${'▮'.repeat(heat === 'high' ? 3 : heat === 'mid' ? 2 : 1)}</div>
        <div class="t">${t('ship.' + s.id + '.tag', null, s.tag)}</div>
      </div>`;
    }).join('');

    const upgrades = UPGRADES.map((u) => {
      const lvl = this.economy.upgradeLevel(u.id);
      const cost = this.economy.nextUpgradeCost(u.id);
      const can = cost !== null && this.economy.credits >= cost;
      const pips = Array.from({ length: u.max }, (_, i) =>
        `<div class="pip ${i < lvl ? 'on' : ''}"></div>`).join('');
      const btn = cost === null
        ? `<button class="buy max" disabled>${t('garage.max')}</button>`
        : `<button class="buy" data-up="${u.id}" ${can ? '' : 'disabled'}>¤ ${fmtNum(cost)}</button>`;
      return `<div class="up-row">
        <div class="info">
          <div class="n">${t('up.' + u.id + '.name', null, u.name)}</div>
          <div class="d">${t('up.' + u.id + '.desc', null, u.desc)}</div>
          <div class="pips">${pips}</div>
        </div>${btn}</div>`;
    }).join('');

    const modules = MODULES.map((m) => {
      const owned = d.modules.owned.includes(m.id);
      const eq = d.modules.equipped.includes(m.id);
      const can = this.economy.credits >= m.cost;
      const btn = owned
        ? `<button class="buy ${eq ? 'max' : ''}" data-mod="${m.id}">` +
          `${eq ? t('garage.equipped') : t('garage.equip')}</button>`
        : `<button class="buy" data-modbuy="${m.id}" ${can ? '' : 'disabled'}>¤ ${fmtNum(m.cost)}</button>`;
      return `<div class="up-row mod-row">
        <div class="info">
          <div class="n">${m.name}</div>
          <div class="pro">+ ${t('mod.' + m.id + '.pro', null, m.pro)}</div>
          <div class="con">− ${t('mod.' + m.id + '.con', null, m.con)}</div>
        </div>${btn}</div>`;
    }).join('');

    const sheet = [
      [t('stat.speed'), Math.round(stats.maxSpeed)],
      [t('stat.accel'), Math.round(stats.accel)],
      [t('stat.hull'), stats.hullMax],
      [t('stat.cargo'), stats.cargo],
      [t('stat.beamRange'), Math.round(stats.beamRange)],
      [t('stat.beamPower'), Math.round(stats.beamPower)],
    ].map(([k, v]) => `<div class="kv"><span>${k}</span><b>${v}</b></div>`).join('');

    // --- station-service ---------------------------------------------------
    const fuel = this.economy.fuel;
    const fuelPct = Math.round((fuel / FUEL.capacity) * 100);
    const refill = this.economy.refillCost();
    const solarMark = Math.round(FUEL.solarCap * 100);
    const fuelPanel = `
      <div class="panel fuel-panel">
        <div class="kv"><span>${t('garage.fuelLevel')}</span>
          <b>${Math.round(fuel)} / ${FUEL.capacity}</b></div>
        <div class="fuel-bar">
          <div class="fill" style="width:${fuelPct}%"></div>
          <div class="solar-mark" style="left:${solarMark}%"></div>
        </div>
        <div class="fuel-actions">
          ${refill > 0 ? this._fuelButtons(refill)
            : `<button class="buy max" disabled>${t('garage.tankFull')}</button>`}
        </div>
        <p class="legend-note">${t('garage.fuelNote')}</p>
      </div>`;

    // --- atelier de réparation ---------------------------------------------
    // Même grammaire que la station-service : une jauge, un prix, et de quoi
    // réparer partiellement quand on n'a pas les moyens du neuf.
    const hull = this.economy.hullRatio();
    const hullPct = Math.round(hull * 100);
    const fixCost = this.economy.repairCost(1);
    const abime = hull < REPAIR.warnRatio;
    const minMark = Math.round(REPAIR.minStart * 100);
    const repairPanel = `
      <div class="panel fuel-panel">
        <div class="kv"><span>${t('garage.hullLevel')}</span>
          <b class="${abime ? 'warn' : ''}">${hullPct} %</b></div>
        <div class="fuel-bar">
          <div class="fill ${abime ? 'warn' : 'hull'}" style="width:${hullPct}%"></div>
          <div class="solar-mark" style="left:${minMark}%"></div>
        </div>
        <div class="fuel-actions">
          ${fixCost > 0 ? this._repairButtons(fixCost)
            : `<button class="buy max" disabled>${t('garage.hullFull')}</button>`}
        </div>
        <p class="legend-note">${this.save.data.wrecked
          ? t('garage.wreckNote') : t('garage.hullNote')}</p>
      </div>`;

    // --- remorqueur --------------------------------------------------------
    const hasTow = this.economy.hasTowing;
    const towBtn = hasTow
      ? `<button class="buy max" disabled>${t('garage.towOwned')}</button>`
      : `<button class="buy" data-tow="1" ${this.economy.credits >= TOWING.cost ? '' : 'disabled'}>¤ ${fmtNum(TOWING.cost)}</button>`;
    const towRow = `<div class="up-row">
        <div class="info">
          <div class="n" style="color:${COLORS.station}">⚓ ${t('garage.tow')}</div>
          <div class="d">${t('garage.towDesc')}</div>
        </div>${towBtn}</div>`;

    const items = CONSUMABLES.map((c) => {
      const owned = this.economy.consumableCount(c.id);
      const full = owned >= c.max;
      const can = !full && this.economy.credits >= c.cost;
      const btn = full
        ? `<button class="buy max" disabled>${t('garage.full')}</button>`
        : `<button class="buy" data-item="${c.id}" ${can ? '' : 'disabled'}>¤ ${fmtNum(c.cost)}</button>`;
      const pips = Array.from({ length: c.max }, (_, i) =>
        `<div class="pip ${i < owned ? 'on' : ''}"></div>`).join('');
      return `<div class="up-row">
        <div class="info">
          <div class="n item-title" style="color:${c.color}">
            ${ITEM_ICONS[c.id] || ''}<span>${t('item.' + c.id + '.name')}</span></div>
          <div class="d">${t('item.' + c.id + '.desc')}</div>
          <div class="pips">${pips}</div>
        </div>
        <div class="buy-row">
          <span class="stock"><b>${owned}</b>/${c.max}</span>${btn}
        </div></div>`;
    }).join('');

    // Quatre comptoirs, un seul ouvert. Le garage tenait sur une colonne de
    // six sections : on ne voyait jamais le bas sans faire défiler longtemps.
    // Chaque onglet est maintenant un métier distinct.
    const vues = {
      // Concession : on choisit ou on achète une coque, et on lit sa fiche.
      dealer: `
        <div><div class="section-title">${t('garage.ship')}</div>
          <div class="ships">${ships}</div>
          <!-- Points de position : le débordement de la carte suivante
               suggère qu'on peut faire glisser, mais ne dit pas combien il
               reste de vaisseaux. -->
          <div class="ships-dots">${Object.values(SHIPS).map((s2) =>
    `<i class="${d.ship === s2.id ? 'on' : ''}"></i>`).join('')}</div>
          <p class="legend-note">${t('garage.dealerNote')}</p></div>
        <div><div class="section-title">${t('garage.sheet')} · ${SHIPS[d.ship].name}</div>
          <div class="panel">${sheet}</div></div>`,
      // Pièces : tout ce qui modifie durablement le vaisseau actif.
      parts: `
        <div><div class="section-title">${t('garage.upgrades')} · ${SHIPS[d.ship].name}</div>
          <div class="stack-rows">${upgrades}</div>
          <p class="legend-note">${t('garage.perShip')}</p></div>
        <div><div class="section-title">${t('garage.modules')}</div>
          <div class="stack-rows">${modules}</div></div>`,
      // Station : les deux pleins qu'on refait avant de partir. Carburant et
      // coque partagent le même geste et la même grammaire d'écran — une
      // jauge, un prix — donc le même comptoir. Seuls, ils tenaient chacun
      // sur un quart d'écran.
      fuel: `
        <div><div class="section-title">${t('garage.fuel')}</div>
          ${fuelPanel}</div>
        <div><div class="section-title">${t('garage.hull')}</div>
          ${repairPanel}</div>`,
      // Atelier : ce qu'on installe à bord. Le remorqueur est ici et non avec
      // les consommables : c'est un service souscrit, pas un objet qu'on
      // déclenche en vol.
      workshop: `
        <div><div class="section-title">${t('garage.equipment')}</div>
          <div class="stack-rows">${items}${towRow}</div>
          <p class="legend-note">${t('garage.consumablesNote')}</p></div>`,
    };

    const onglets = [
      ['dealer', t('garage.tabDealer')],
      ['parts', t('garage.tabParts')],
      ['fuel', t('garage.tabFuel')],
      ['workshop', t('garage.tabWorkshop')],
    ].map(([id, label]) => {
      // Une pastille signale ce qui réclame l'attention : réservoir bas ou
      // coque abîmée. Sans elle, l'onglet fermé cache le problème.
      const alerte = id === 'fuel' && (fuelPct <= 25 || abime);
      return `<button class="gtab ${this.garageTab === id ? 'on' : ''}"
        data-tab="${id}">${TAB_ICONS[id]}<span>${label}</span>${
        alerte ? '<i class="dot"></i>' : ''}</button>`;
    }).join('');

    this.el.garageTabs.innerHTML = onglets;
    // Chaque comptoir est enveloppé dans un wrapper de classe (`g-dealer`…)
    // pour que le CSS cible chaque métier séparément sans toucher les autres.
    this.el.garageBody.innerHTML =
      `<div class="g-${this.garageTab}">${vues[this.garageTab] || vues.dealer}</div>`;
    // Chaque comptoir repart du haut : on arrive sur son titre, pas au milieu
    // de la page précédente. (La flotte est une grille entièrement visible, il
    // n'y a plus de position de défilement horizontal à préserver.)
    this.el.garageBody.scrollTop = 0;
  }

  /**
   * Les gestes de la fiche : regarder, choisir, acheter en deux temps.
   *
   * L'achat demande une confirmation qui annonce le solde restant. C'est tout
   * l'objet de cet écran — le clic sur une carte achetait auparavant sans rien
   * demander, et une curiosité coûtait 40 000 crédits.
   */
  _sheetClick(e) {
    const b = e.target.closest('[data-sheet-act]');
    if (!b) return;
    const act = b.dataset.sheetAct;
    const id = this.sheetShip;

    if (act === 'close') {
      this.audio.ui();
      this.renderGarage();
      this.show('garage');
      return;
    }
    if (act === 'ask') {
      // Premier temps : on affiche ce qu'il restera, on ne débite rien.
      this.audio.ui();
      this.renderShipSheet(id, true);
      return;
    }
    if (act === 'cancel') {
      this.audio.ui();
      this.renderShipSheet(id, false);
      return;
    }
    if (act === 'select') {
      if (this.economy.selectShip(id)) this.audio.buy(); else this.audio.deny();
      this.renderGarage();
      this.show('garage');
      return;
    }
    if (act === 'buy') {
      const ok = this.economy.buyShip(id);
      if (ok) {
        // Statistiques : quel vaisseau on achète, et après combien de runs.
        // C'est ce qui dira si les prix sont bien placés — le HORNET à 30k
        // est censé arriver vers la trentième expédition.
        this.stats?.track('ship_buy', {
          ship: id,
          runs: this.save.data.stats?.runs || 0,
        });
        this.economy.selectShip(id);
        this.audio.buy();
        this.renderGarage();
        this.show('garage');
      } else {
        this.audio.deny();
        this.renderShipSheet(id, false);
      }
    }
  }

  _garageClick(e) {
    const card = e.target.closest('[data-ship]');
    if (card) {
      // Le clic OUVRE LA FICHE, il n'achète plus.
      //
      // Avant, il appelait buyShip() directement : un joueur curieux qui
      // voulait simplement regarder le RANGER perdait 40 000 crédits —
      // 44 expéditions — sans question ni explication. Regarder ne doit rien
      // coûter ; l'achat se confirme depuis la fiche.
      this.audio.ui();
      this.renderShipSheet(card.dataset.ship);
      this.show('sheet');
      return;
    }
    const up = e.target.closest('[data-up]');
    if (up) {
      if (this.economy.buyUpgrade(up.dataset.up)) this.audio.buy(); else this.audio.deny();
      this.renderGarage();
      return;
    }
    const fuelBtn = e.target.closest('[data-fuel]');
    if (fuelBtn) {
      const v = fuelBtn.dataset.fuel;
      const units = v === 'full' ? undefined : Number(v);
      if (this.economy.buyFuel(units)) this.audio.buy(); else this.audio.deny();
      this.renderGarage();
      return;
    }
    const fixBtn = e.target.closest('[data-fix]');
    if (fixBtn) {
      const v = fixBtn.dataset.fix;
      const ratio = v === 'full' ? undefined : Number(v);
      if (this.economy.repair(ratio)) this.audio.buy(); else this.audio.deny();
      this.renderGarage();
      return;
    }
    const towBtn = e.target.closest('[data-tow]');
    if (towBtn) {
      if (this.economy.buyTowing()) this.audio.buy(); else this.audio.deny();
      this.renderGarage();
      return;
    }
    const item = e.target.closest('[data-item]');
    if (item) {
      if (this.economy.buyConsumable(item.dataset.item)) this.audio.buy();
      else this.audio.deny();
      this.renderGarage();
      return;
    }
    const mb = e.target.closest('[data-modbuy]');
    if (mb) {
      if (this.economy.buyModule(mb.dataset.modbuy)) {
        this.audio.buy();
        this.economy.toggleModule(mb.dataset.modbuy);
      } else this.audio.deny();
      this.renderGarage();
      return;
    }
    const mt = e.target.closest('[data-mod]');
    if (mt) {
      this.economy.toggleModule(mt.dataset.mod);
      this.audio.ui();
      this.renderGarage();
    }
  }

  // -------------------------------------------------------------------------
  /**
   * Écran de retour : montre ce que les panneaux solaires ont produit pendant
   * l'absence du joueur. C'est la récompense d'être revenu — et la seule
   * raison de rouvrir le jeu demain plutôt que jamais.
   * @param solar résultat de economy.applySolar()
   */
  /**
   * Leçon en arrêt sur image. Le jeu est en pause derrière : c'est tout
   * l'intérêt — un message qui défile pendant qu'une mine fonce sur soi
   * n'est jamais lu.
   *
   * L'écran reste translucide : on voit le danger dont on parle.
   */
  showLesson(l) {
    const c = COLORS[l.color] || COLORS.accent;
    this.el.lessonBody.innerHTML = `
      <div class="panel lesson-panel" style="--lc:${c}">
        <h2 class="lesson-title">${t('lesson.' + l.id + '.title')}</h2>
        <p class="lesson-body">${t('lesson.' + l.id + '.body')}</p>
        <button class="btn primary">${t('lesson.ok')}</button>
      </div>`;
    this.show('lesson');
  }

  // -------------------------------------------------------------------------
  /**
   * Écran RACING. Verrouillé tant que le HORNET n'est pas acheté — et
   * volontairement VISIBLE dans cet état : voir ce qu'on ne peut pas encore
   * faire est ce qui donne envie de l'acheter.
   */
  // -------------------------------------------------------------------------
  /** Briefing avant de prendre la patrouille. */
  /**
   * Les contrats de fret. Le métier de la lignée TRANSPORT.
   *
   * Le joueur choisit son risque AVANT de partir : trois distances, trois
   * densités de menace, trois primes. C'est la décision qui fait le mode —
   * comme « rentrer ou continuer » fait Gardian.
   */
  /**
   * Fiche d'un vaisseau : ce qu'il est, ce qu'il vaut, ce qu'il ouvre.
   *
   * Elle existe parce que cliquer une carte ACHETAIT le vaisseau sur-le-champ,
   * sans question ni explication. Un joueur curieux qui voulait simplement
   * regarder le RANGER perdait 40 000 crédits — l'équivalent de 44 expéditions.
   *
   * Le clic ouvre donc la fiche, et l'achat demande une seconde confirmation
   * qui rappelle ce qu'il restera. Regarder ne coûte plus rien.
   *
   * @param id        vaisseau à présenter
   * @param confirmer vrai quand le joueur a déjà appuyé sur ACHETER
   */
  renderShipSheet(id, confirmer = false) {
    const s = SHIPS[id];
    if (!s) return;
    const d = this.save.data;
    const possede = d.ownedShips.includes(id);
    const actif = d.ship === id;
    const blocage = possede ? null : this.economy.shipBlocker(id);
    const credits = this.economy.credits;

    // Barres comparatives : un chiffre seul ne dit rien, mais une barre par
    // rapport au meilleur de la flotte se lit d'un coup d'œil.
    const toutes = Object.values(SHIPS);
    const max = (champ) => Math.max(...toutes.map((x) => x[champ] || 0));
    const barre = (val, champ, teinte) => {
      const pc = Math.round((val / max(champ)) * 100);
      return `<div class="sheet-bar"><i style="width:${pc}%;background:${teinte}"></i></div>`;
    };
    const teinte = LIGNEE_COLORS[s.lignee] || COLORS.station;

    // Ce que la coque déverrouille : c'est souvent la vraie raison de
    // l'acheter, et ça n'apparaissait nulle part.
    const ouvre = [];
    if (id === RACE.ship) ouvre.push(t('sheet.unlocks.racing'));
    if (id === GARDIAN.ship) ouvre.push(t('sheet.unlocks.gardian'));
    if (id === CONVOI.ship) ouvre.push(t('sheet.unlocks.convoi'));

    const ligne = (nom, valeur, champ) => `
      <div class="sheet-row">
        <span>${nom}</span><b>${valeur}</b>
        ${champ ? barre(s[champ], champ, teinte) : ''}
      </div>`;

    // --- le pied : ce qu'on peut faire depuis ici ---------------------------
    let pied;
    if (actif) {
      pied = `<button class="btn" disabled>${t('sheet.active')}</button>`;
    } else if (possede) {
      pied = `<button class="btn primary" data-sheet-act="select">
        ${t('sheet.select')}</button>`;
    } else if (blocage && blocage.raison === 'niveau') {
      pied = `<button class="btn" disabled>
        ${t('sheet.needLevel', { n: blocage.requis })}</button>`;
    } else if (credits < s.cost) {
      pied = `<button class="btn" disabled>
        ${t('sheet.cantAfford', { n: fmtNum(s.cost - credits) })}</button>`;
    } else if (confirmer) {
      // Deuxième temps : on annonce ce qui restera APRÈS. Un joueur doit
      // pouvoir mesurer la dépense avant de la valider, pas après.
      pied = `
        <p class="sheet-warn">${t('sheet.confirmNote', { n: fmtNum(credits - s.cost) })}</p>
        <button class="btn primary" data-sheet-act="buy">${t('sheet.confirm')}</button>
        <button class="btn" data-sheet-act="cancel">${t('sheet.cancel')}</button>`;
    } else {
      pied = `<button class="btn primary" data-sheet-act="ask">
        ${t('sheet.buy', { n: fmtNum(s.cost) })}</button>`;
    }

    this.el.sheetBody.innerHTML = `
      <div class="sheet-head" style="--lc:${teinte}">
        <div class="sheet-pic"><img src="./assets/ships/${s.id}.webp" alt=""></div>
        <h2 class="sheet-name">${s.name}</h2>
        <div class="sheet-line">${t('sheet.lignee.' + s.lignee)}</div>
        ${possede ? `<div class="sheet-owned">${t('sheet.owned')}</div>` : ''}
      </div>
      <p class="sheet-tag">${t('ship.' + s.id + '.tag', null, s.tag)}</p>

      <div class="panel">
        <div class="section-title">${t('sheet.title')}</div>
        ${ligne(t('sheet.speed'), `${s.maxSpeed} u/s`, 'maxSpeed')}
        ${ligne(t('sheet.accel'), `${s.accel}`, 'accel')}
        ${ligne(t('sheet.turn'), `${s.turn}`, 'turn')}
        ${ligne(t('sheet.hull'), `${s.hull}`, 'hull')}
        ${s.cargo > 0
    ? ligne(t('sheet.cargo'), `${s.cargo}`, 'cargo')
    : `<div class="sheet-row"><span>${t('sheet.cargo')}</span>
         <b class="none">${t('sheet.noCargo')}</b></div>`}
        ${s.beamRange > 0
    ? ligne(t('sheet.beam'), `${s.beamRange}`, 'beamRange')
    : `<div class="sheet-row"><span>${t('sheet.beam')}</span>
         <b class="none">${t('sheet.noBeam')}</b></div>`}
        ${ligne(t('sheet.heat'), `${s.heat}`, 'heat')}
        <p class="legend-note">${t('sheet.heatNote')}</p>
      </div>

      ${ouvre.length ? `<div class="panel">
        <div class="section-title">${t('sheet.unlocks')}</div>
        ${ouvre.map((o) => `<p class="legend-note">${o}</p>`).join('')}
      </div>` : ''}

      ${pied}
      <button class="btn small" data-sheet-act="close">${t('sheet.close')}</button>`;
    this.sheetShip = id;
  }

  /**
   * Le joueur possède-t-il au moins une coque de cette lignée ?
   *
   * On teste la LIGNÉE, pas une coque précise : chaque métier en compte deux,
   * et exiger la première bloquerait un joueur qui posséderait seulement la
   * seconde — le RAPTOR sans le HORNET, par exemple.
   */
  aLaLignee(lignee) {
    return this.save.data.ownedShips.some((id) => SHIPS[id]?.lignee === lignee);
  }

  /**
   * L'avis de recherche du jour.
   *
   * Le joueur avait nommé ce qui manquait au jeu : « pas de pirate recherché
   * qu'on court après ou qu'on cherche ». Un objectif, pas une récolte.
   *
   * L'écran doit donner envie d'y aller ET dire que ce ne sera pas simple :
   * la position n'est qu'approximative, la cible fuit, elle est escortée.
   */
  /**
   * L'écran de récit : une case d'histoire, puis ce qu'elle demande.
   *
   * Le joueur avait dit ce qui manquait : « il faut mettre du contexte,
   * pourquoi je le cherche — une histoire, des graphiques, on lit l'histoire,
   * une fois fait je commence la mission ».
   *
   * Même conception que l'intro : tant qu'une illustration manque, un cadre
   * de composition prend sa place. L'histoire se joue donc en entier avant
   * que la première image existe.
   */
  renderCampagne() {
    const c = this.game?.campagne;
    if (!c) return;

    if (c.finie) {
      this.el.campBody.innerHTML = `
        <h2 class="title">${t('camp.finTitre')}</h2>
        <p class="camp-texte">${t('camp.finTexte')}</p>
        <button class="btn" data-camp="fermer">${t('sheet.close')}</button>`;
      return;
    }

    const e = c.etape;
    const o = c.objectif();
    const p = c.progression;
    const teinte = COLORS[e.accent] || COLORS.station;
    const [objCle, objParams] = [o.cle, o.params];

    // PAS D'ILLUSTRATION. L'écran de récit portait un cadre de composition
    // — un rectangle vide nommé « c1-fete » — en attendant des dessins. Il
    // n'y en aura pas : le beau se joue DANS le jeu, pas sur une planche de
    // bande dessinée. Un cadre qui n'attend plus rien n'est qu'un chantier
    // montré au joueur.
    //
    // Un filet de couleur tient le rôle que l'image tenait : séparer le
    // numéro d'étape du titre, et porter la teinte du chapitre.
    this.el.campBody.innerHTML = `
      <div class="camp-etape">${t('camp.etape', { n: p.fait + 1, t: p.total })}</div>
      <div class="camp-filet" style="--lc:${teinte}"></div>
      <h2 class="camp-titre" style="color:${teinte}">${t('camp.' + e.id + '.titre')}</h2>
      <p class="camp-texte">${t('camp.' + e.id + '.texte')}</p>

      <div class="panel camp-objectif">
        <div class="section-title">${t('camp.objectif')}</div>
        <p class="camp-mission">${t(objCle, objParams)}</p>
      </div>

      <button class="btn primary" data-camp="lu">
        ${o.mode ? t('camp.partir') : t('camp.continuer')}</button>
      <button class="btn small" data-camp="fermer">${t('camp.plusTard')}</button>`;
  }

  /**
   * Retour après un mode : l'objectif est-il atteint ?
   *
   * On ne montre RIEN quand la campagne n'attendait pas ce mode — le joueur
   * peut jouer librement en dehors de l'histoire, et un bandeau à chaque
   * partie serait une nuisance.
   */
  /**
   * Annonce la coque prêtée au départ d'une étape.
   *
   * Sans un mot, le joueur qui lance une livraison et se retrouve aux
   * commandes d'un vaisseau inconnu croit à un bug. Le message dit les deux
   * choses qui comptent : ce qu'il pilote, et que c'est un prêt.
   */
  annoncerPret(pret) {
    if (!pret || !this.game?.hud) return;
    // `preterCoque()` renvoie l'IDENTIFIANT de la coque, pas un objet. Le
    // premier jet lisait `pret.coque` sur une chaîne : le HUD affichait
    // « VAISSEAU PRÊTÉ : » suivi de rien. On accepte les deux formes, parce
    // que le prêt rendu — lui — est bien un objet.
    const id = typeof pret === 'string' ? pret : pret.coque;
    const nom = SHIPS[id]?.name || id;
    this.game.hud.flash(t('camp.pret', { v: nom }), COLORS.accent, 3.2);
  }

  campagneResultat(r) {
    if (!r) return;
    this.dernierCampagne = r;
    // La réussite s'annonce sur l'écran de résultat du mode, qui s'affiche
    // juste après. Un écran de plus couperait le rythme.
    this.campagneFlash = r.reussi
      ? { texte: t('camp.reussi'), teinte: COLORS.green }
      : { texte: t('camp.echoue'), teinte: COLORS.danger };

    // La coque prêtée vient d'être rendue : c'est l'instant où l'envie est
    // la plus vive — le joueur sort d'une livraison réussie en MULE. On le
    // lui dit, plutôt que de reprendre le vaisseau en silence.
    this.pretRendu = r.pretRendu || null;
  }

  /**
   * Le bandeau « tu viens d'essayer ce vaisseau ».
   *
   * Le prêt ne sert à rien s'il passe inaperçu : le joueur doit repartir en
   * sachant CE QU'IL a piloté et où l'acheter. C'est là tout l'argument de
   * vente — il vient de faire une livraison en MULE, il sait ce que ça vaut.
   *
   * Rendu vide quand aucun prêt n'a eu lieu, pour que les écrans de résultat
   * puissent l'insérer sans condition.
   */
  _bandeauPret() {
    const p = this.pretRendu;
    if (!p) return '';
    const s = SHIPS[p.coque];
    if (!s) return '';
    // Consommé : sans ça, le bandeau réapparaîtrait à la partie suivante,
    // pour un essai qui n'a pas eu lieu.
    this.pretRendu = null;
    const possede = this.save?.data?.ownedShips?.includes(p.coque);
    if (possede) return '';   // acheté entre-temps : plus rien à vendre
    return `
      <div class="panel pret-essai" style="--lc:${COLORS.accent}">
        <div class="section-title">${t('camp.pretRendu', { v: s.name })}</div>
        <p class="legend-note">${t('camp.pretEssai', { v: s.name })}</p>
        <div class="kv"><span>${s.name}</span>
          <b style="color:var(--accent)">¤ ${fmtNum(s.cost)}</b></div>
        <button class="btn small" data-act="essai">
          ${t('camp.pretAcheter', { v: s.name })}</button>
      </div>`;
  }

  renderChasse() {
    this.el.chasseCredits.textContent = fmtNum(this.economy.credits);
    const niveau = this.xp ? this.xp.level : 0;

    // Verrou de niveau, comme la Racing League a le sien de vaisseau. On ne
    // lance pas un débutant aux trousses d'un pillard.
    if (niveau < CHASSE.minLevel) {
      this.el.chasseBody.innerHTML = `
        <div class="panel locked-panel">
          <div class="lock-icon">🔒</div>
          <h3>${t('chasse.lockedTitle')}</h3>
          <p class="legend-note">${t('chasse.locked', { n: CHASSE.minLevel })}</p>
          <p class="legend-note" style="margin-top:12px">${t('chasse.lockedNote')}</p>
        </div>`;
      return;
    }

    // Prime déjà encaissée : un seul avis par jour, c'est ce qui en fait un
    // événement plutôt qu'une source de revenu.
    if (this.game?.chasse?.dejaFaite()) {
      this.el.chasseBody.innerHTML = `
        <div class="panel">
          <h3 style="color:var(--green)">${t('chasse.done')}</h3>
          <p class="legend-note">${t('chasse.doneNote')}</p>
        </div>`;
      return;
    }

    const avis = avisDuJour();
    const scanner = this.economy.upgradeLevel('scanner');
    const zone = positionAnnoncee(avis, scanner);
    const enCours = !!this.game?.chasse?.avis;

    this.el.chasseBody.innerHTML = `
      <div class="panel wanted">
        <div class="wanted-tag">${t('chasse.wanted')}</div>
        <div class="wanted-nom">${avis.nom}</div>
        <div class="wanted-titre">${avis.titre}</div>
        <div class="wanted-prime">
          <span>${t('chasse.reward')}</span>
          <b>¤ ${fmtNum(avis.prime)}</b>
        </div>
      </div>

      <div class="panel">
        <div class="section-title">${t('chasse.lastSeen')}</div>
        <div class="kv"><span>${t('convoi.distance')}</span>
          <b>${fmtDist(Math.hypot(avis.x, avis.y))}</b></div>
        <p class="legend-note">${t('chasse.zone', {
    n: fmtDist(zone.r),
  })}</p>
        <p class="legend-note">${t('chasse.scanner')}</p>
      </div>

      <div class="panel">
        <p class="legend-note">${t('chasse.brief')}</p>
      </div>

      ${enCours
    ? `<div class="panel">
         <h3 style="color:var(--accent)">${t('chasse.accepted')}</h3>
         <p class="legend-note">${t('chasse.acceptedNote')}</p>
       </div>
       <button class="btn" data-chasse="annuler">${t('chasse.cancel')}</button>`
    : `<button class="btn primary" data-chasse="accepter">
         ${t('chasse.accept')}</button>`}`;
  }

  renderConvoi() {
    this.el.convoiCredits.textContent = fmtNum(this.economy.credits);

    // Même verrou que la Racing League et Gardian : le mode exige sa coque.
    // On montre le vaisseau manquant plutôt qu'un refus sec — le joueur doit
    // voir ce qu'il lui faut, et pourquoi.
    if (!this.aLaLignee(CONVOI.lignee)) {
      const nav = SHIPS[CONVOI.ship];
      this.el.convoiBody.innerHTML = `
        <div class="panel locked-panel">
          <div class="lock-icon">🔒</div>
          <h3>${t('convoi.lockedTitle')}</h3>
          <p class="legend-note">${t('convoi.locked')}</p>
          <div class="ship-card locked" style="margin-top:14px">
            <div class="pic"><img src="./assets/ships/${nav.id}.webp" alt=""></div>
            <div class="n">${nav.name}</div>
            <div class="c">¤ ${fmtNum(nav.cost)}</div>
            <div class="t">${t('ship.' + nav.id + '.tag', null, nav.tag)}</div>
          </div>
          <p class="legend-note" style="margin-top:12px">${t('convoi.lockedNote')}</p>
        </div>`;
      return;
    }

    const shipId = this.save.data.ship;
    // Un vaisseau de collecte peut techniquement convoyer, mais sa soute est
    // ridicule : les primes suivent le volume, donc le jeu le dit de lui-même
    // sans qu'on ait à l'interdire.
    // Les offres ne dependent que de la config et du vaisseau : pas besoin
    // de tenir une reference au jeu depuis l ecran.
    const offres = offresConvoi(shipId);
    const menaceLabel = (m) => (m <= 0.7 ? t('convoi.dangerLow')
      : m <= 1.1 ? t('convoi.dangerMid') : t('convoi.dangerHigh'));

    this.el.convoiBody.innerHTML = `
      <div class="panel">
        <p class="legend-note">${t('convoi.brief')}</p>
      </div>
      <div class="section-title">${t('convoi.contracts')}</div>
      ${offres.map((o) => `
        <div class="panel contract">
          <div class="contract-head">
            <b>${t('convoi.' + o.id)}</b>
            <span class="contract-pay">¤ ${fmtNum(o.prime)}</span>
          </div>
          <div class="contract-grid">
            <span>${t('convoi.distance')}</span><b>${fmtDist(o.distance)}</b>
            <span>${t('convoi.volume')}</span><b>${fmtNum(o.volume)}</b>
            <span>${t('convoi.delai')}</span><b>${o.delai}s</b>
            <span>${t('convoi.danger')}</span><b>${menaceLabel(o.menace)}</b>
          </div>
          <p class="legend-note contract-note">
            + ¤ ${fmtNum(o.carburant)} ${t('convoi.fuelPaid')} ·
            ${t('convoi.bonus', { n: Math.round(CONVOI.bonusPonctualite * 100) })}
          </p>
          <button class="btn primary wide" data-convoi="${o.id}">
            ${t('convoi.accept')}</button>
        </div>`).join('')}`;
  }

  renderGardian() {
    // Verrou identique à celui de la Racing League : la patrouille exige sa
    // coque. On montre le vaisseau manquant plutôt qu'un simple refus — le
    // joueur doit voir ce qu'il lui faut, et pourquoi.
    if (!this.aLaLignee(GARDIAN.lignee)) {
      const nav = SHIPS[GARDIAN.ship];
      const bloc = this.economy.shipBlocker(GARDIAN.ship);
      this.el.gardianBody.innerHTML = `
        <div class="panel locked-panel">
          <div class="lock-icon">🔒</div>
          <h3>${t('gardian.lockedTitle')}</h3>
          <p class="legend-note">${t('gardian.locked')}</p>
          <div class="ship-card locked" style="margin-top:14px">
            <div class="pic"><img src="./assets/ships/${nav.id}.webp" alt=""></div>
            <div class="n">${nav.name}</div>
            <div class="c">¤ ${fmtNum(nav.cost)}</div>
            <div class="c" style="color:var(--cyan)">
              ${t('garage.needLevel', { n: nav.minLevel })}</div>
            <div class="t">${t('ship.' + nav.id + '.tag', null, nav.tag)}</div>
          </div>
          ${bloc && bloc.raison === 'niveau'
    ? `<p class="legend-note" style="color:var(--cyan);margin-top:10px">
         ${t('garage.needLevel', { n: bloc.requis })} · ${t('xp.level')} ${bloc.actuel}</p>`
    : ''}
          <p class="legend-note" style="margin-top:12px">${t('gardian.lockedNote')}</p>
        </div>`;
      return;
    }

    const rec = this.save.data.gardianRecord || { vagues: 0, xp: 0 };
    const p1 = GARDIAN.primeBase;
    this.el.gardianBody.innerHTML = `
      <div class="panel">
        <p class="legend-note">${t('gardian.brief')}</p>
      </div>
      <div class="panel">
        <div class="kv"><span>${t('gardian.recordWaves')}</span>
          <b>${rec.vagues || '—'}</b></div>
        <div class="kv"><span>${t('gardian.xpAtStake')}</span>
          <b>${fmtNum(rec.xp || 0)} XP</b></div>
      </div>
      <div class="panel">
        <div class="kv"><span>${t('gardian.wave', { n: 1 })}</span>
          <b>${t('gardian.enemies', {
    d: GARDIAN.dronesVague(1), m: GARDIAN.minesVague(1),
  })}</b></div>
        <div class="kv"><span>${t('gardian.xpAtStake')}</span>
          <b>${p1} XP · ¤ ${fmtNum(GARDIAN.creditsVague(1))}</b></div>
      </div>
      <div class="panel">
        <div class="section-title">${t('gardian.pay')}</div>
        <div class="kv"><span>${t('gardian.payTier1')}</span>
          <b>¤ ${fmtNum(GARDIAN.creditsVague(1))}</b></div>
        <div class="kv"><span>${t('gardian.payTier2')}</span>
          <b>¤ ${fmtNum(GARDIAN.creditsVague(4))}</b></div>
        <div class="kv"><span>${t('gardian.payTier3')}</span>
          <b>¤ ${fmtNum(GARDIAN.creditsVague(9))}</b></div>
        <p class="legend-note">${t('gardian.payNote')}</p>
      </div>
      <div class="panel">
        <div class="section-title">${t('gardian.loadout')}</div>
        <p class="legend-note">${t('gardian.loadoutNote')}</p>
      </div>
      <div class="panel">
        <div class="section-title">${t('gardian.radar')}</div>
        <p class="legend-note">${(() => {
    // Le radar vient de l'amélioration SCANNER : sans elle, on patrouille à
    // l'aveugle. Le briefing doit le dire — c'est un équipement du métier,
    // pas un bonus caché.
    const niv = this.economy.upgradeLevel('scanner', GARDIAN.ship);
    const z = GARDIAN.radar.zones[Math.min(niv, GARDIAN.radar.zones.length - 1)];
    return z
      ? t('gardian.radarOn', {
        n: z, p: GARDIAN.radar.portee[Math.min(niv, GARDIAN.radar.portee.length - 1)],
      })
      : t('gardian.radarNone');
  })()}</p>
      </div>
      <button class="btn primary wide" data-gardian-start="1">
        ${t('gardian.start')}</button>`;
  }

  /**
   * Le choix entre deux vagues.
   *
   * Ce qui est en jeu passe avant ce qui attend : le joueur doit d'abord voir
   * ce qu'il risque de perdre, la curiosité pour la vague suivante vient
   * ensuite. C'est là que se joue tout le mode.
   */
  showGardianChoice(c) {
    this.el.gardianChoiceBody.innerHTML = `
      <h2 class="title">${t('gardian.waveCleared', { n: c.vagues })}</h2>
      <div class="panel">
        <div class="kv"><span>${t('gardian.xpAtStake')}</span>
          <b class="warn">${fmtNum(c.xpEnJeu)} XP</b></div>
        <div class="kv"><span>${t('gardian.nextWave')}</span>
          <b>${t('gardian.enemies', {
    d: c.suivante.drones, m: c.suivante.mines,
  })}</b></div>
        <div class="kv"><span>${t('gardian.wave', { n: c.suivante.vague })}</span>
          <b>+${c.suivante.prime} XP · ¤ ${fmtNum(c.suivante.credits)}</b></div>
      </div>
      <button class="btn primary wide" data-choix="rentrer">
        ${t('gardian.goHome', { n: fmtNum(c.xpEnJeu) })}</button>
      <button class="btn danger wide" data-choix="continuer">
        ${t('gardian.pushOn')}</button>
      <p class="legend-note">${t('gardian.riskNote', { n: fmtNum(c.perte) })}</p>`;
    this.show('gardianChoice');
  }

  /**
   * Bilan de patrouille.
   *
   * Deux issues très différentes : rentré vivant, on annonce ce qui est
   * acquis ; tombé, on annonce d'abord ce qui est perdu — mais on rappelle
   * aussitôt que le niveau atteint reste. Perdre une session ne doit jamais
   * ressembler à perdre sa progression.
   */
  /**
   * Bilan d'une livraison.
   *
   * Le règlement est détaillé ligne à ligne parce que c'est là que le joueur
   * apprend le mode : il doit VOIR que sa prime a fondu avec le fret abîmé,
   * et que le carburant lui est remboursé quoi qu'il arrive.
   */
  showConvoiResult(b) {
    const pc = Math.round(b.integrite * 100);
    const teinte = b.integrite > 0.8 ? 'good' : b.integrite > 0.5 ? '' : 'lose';
    this.el.resultBody.innerHTML = `
      <h2 class="title">${t('convoi.arrived')}</h2>
      <div class="panel">
        <div class="kv"><span>${t('convoi.' + b.contrat)}</span>
          <b>${fmtNum(b.volume)} ${t('convoi.hudFret')}</b></div>
        <div class="kv"><span>${t('convoi.integrity')}</span>
          <b class="${teinte}">${pc} %</b></div>
        <div class="kv"><span>${t('convoi.delai')}</span>
          <b class="${b.aLheure ? 'good' : ''}">${Math.round(b.temps)}s / ${b.delai}s
            · ${b.aLheure ? t('convoi.onTime') : t('convoi.late')}</b></div>
      </div>
      <div class="section-title">${t('convoi.payout')}</div>
      <div class="panel">
        <div class="kv"><span>${t('convoi.prime')}</span>
          <b>¤ ${fmtNum(b.prime)}</b></div>
        <div class="kv"><span>${t('convoi.fuelPaid')}</span>
          <b>¤ ${fmtNum(b.carburant)}</b></div>
        <div class="kv total"><span>${t('result.credits')}</span>
          <b class="good">¤ ${fmtNum(b.credits)}</b></div>
        <div class="kv"><span>${t('xp.short')}</span>
          <b class="good">+${fmtNum(b.xp)}</b></div>
      </div>
      ${this._bandeauPret()}
      <button class="btn primary" data-act="convoi">${t('convoi.again')}</button>
      <button class="btn" data-act="menu">${t('result.menu')}</button>`;
    this.show('result');
  }

  showGardianResult(b) {
    const mort = !!b.mort;
    this.el.resultBody.innerHTML = `
      <h2 class="title ${mort ? 'lose' : ''}">
        ${mort ? t('gardian.lost') : t('gardian.survived')}</h2>
      <div class="panel">
        <div class="kv"><span>${t('gardian.waves')}</span><b>${b.vagues}</b></div>
        <div class="kv"><span>${t('gardian.killed')}</span>
          <b>${(b.mines || 0) + (b.drones || 0)}</b></div>
        ${mort
    ? `<div class="kv"><span>${t('gardian.xpKept')}</span>
           <b>${fmtNum(b.xp)} XP</b></div>`
    : `<div class="kv"><span>${t('xp.short')}</span>
           <b class="good">+${fmtNum(b.xp)}</b></div>
       <div class="kv"><span>${t('result.credits')}</span>
           <b>¤ ${fmtNum(b.credits || 0)}</b></div>`}
      </div>
      ${mort ? `<p class="legend-note">${t('gardian.lostNote', {
    n: fmtNum(b.perdu || 0),
  })}</p>` : ''}
      ${this._bandeauPret()}
      <button class="btn primary" data-act="gardian">${t('gardian.again')}</button>
      <button class="btn" data-act="menu">${t('result.menu')}</button>`;
    this.show('result');
  }

  renderRacing() {
    this.el.racingCredits.textContent = fmtNum(this.economy.credits);
    const ouvert = this.aLaLignee(RACE.lignee);

    if (!ouvert) {
      const nav = SHIPS[RACE.ship];
      this.el.racingBody.innerHTML = `
        <div class="panel locked-panel">
          <div class="lock-icon">🔒</div>
          <h3>${t('racing.lockedTitle')}</h3>
          <p class="legend-note">${t('race.locked')}</p>
          <div class="ship-card locked" style="margin-top:14px">
            <div class="pic"><img src="./assets/ships/${nav.id}.webp" alt=""></div>
            <div class="n">${nav.name}</div>
            <div class="c">¤ ${fmtNum(nav.cost)}</div>
            <div class="t">${t('ship.' + nav.id + '.tag', null, nav.tag)}</div>
          </div>
          <p class="legend-note" style="margin-top:12px">${t('racing.lockedNote')}</p>
        </div>`;
      return;
    }

    // Deux courses : celle du jour et celle de la semaine.
    const cartes = ['daily', 'weekly'].map((kind) => {
      const id = raceId(kind);
      const perso = (this.save.data.races || {})[id];
      const nGates = kind === 'weekly' ? RACE.weeklyGates : RACE.gates;
      const mult = kind === 'weekly' ? RACE.weeklyMultiplier : 1;
      const fact = kind === 'weekly' ? RACE.weeklyGates / RACE.gates : 1;

      // Paliers visés, du plus exigeant au plus accessible : le joueur sait
      // ce qu'il vise avant de partir.
      const paliers = RACE.tiers.slice().sort((a, b) => a.time - b.time)
        .map((tr) => {
          const cible = tr.time * fact;
          const atteint = perso && perso.time <= cible;
          return `<div class="tier ${tr.name} ${atteint ? 'done' : ''}">
            <span class="tn">${t('tier.' + tr.name)}</span>
            <span class="tt">${fmtRaceTime(cible)}</span>
            <span class="tc">¤ ${fmtNum(Math.round(tr.credits * mult))}</span>
          </div>`;
        }).join('');

      return `<div class="panel race-card">
        <div class="section-title">${t('race.' + kind)}</div>
        <div class="kv"><span>${t('racing.gates')}</span><b>${nGates}</b></div>
        <div class="kv"><span>${t('race.best')}</span>
          <b class="${perso ? 'has' : ''}">${perso ? fmtRaceTime(perso.time) : '—'}</b></div>
        <div class="tiers">${paliers}</div>
        <button class="btn primary" data-race="${kind}">
          ${perso ? t('race.retry') : t('racing.start')}</button>
      </div>`;
    }).join('');

    const st = this.save.data.raceStats || { runs: 0, gold: 0, silver: 0, bronze: 0 };
    this.el.racingBody.innerHTML = `
      ${cartes}
      <div class="panel">
        <h3>${t('racing.palmares')}</h3>
        <div class="kv"><span>${t('racing.runs')}</span><b>${st.runs}</b></div>
        <div class="kv"><span>${t('tier.or')}</span><b class="or">${st.gold}</b></div>
        <div class="kv"><span>${t('tier.argent')}</span><b class="argent">${st.silver}</b></div>
        <div class="kv"><span>${t('tier.bronze')}</span><b class="bronze">${st.bronze}</b></div>
      </div>
      <p class="legend-note">${t('racing.note')}</p>`;
  }

  /**
   * Résultat de course. Le temps domine l'écran : c'est la seule chose qui
   * compte, et la comparaison avec l'ancien record est ce qui donne envie de
   * recommencer immédiatement.
   */
  showRaceResult(d) {
    this.lastRace = d;
    const titre = d.timeout ? t('result.raceTimeout') : t('result.raceDone');
    const couleur = d.tier ? d.tier.name : null;

    const gain = d.credits > 0
      ? `<div class="kv"><span>${t('result.raceGain')}</span>
           <b class="or">+ ¤ ${fmtNum(d.credits)}</b></div>` : '';
    const ancien = d.previous != null && !d.record
      ? `<div class="kv"><span>${t('result.racePrev')}</span>
           <b>${fmtRaceTime(d.previous)}</b></div>` : '';

    this.el.resultBody.innerHTML = `
      <h2 class="title ${d.tier ? 'win' : 'fail'}">${titre}</h2>
      ${d.record ? `<p class="tagline or">${t('race.newRecord')}</p>` : ''}
      <div class="race-time ${couleur || ''}">${fmtRaceTime(d.time)}</div>
      ${d.tier
        ? `<div class="medal ${d.tier.name}">${t('tier.' + d.tier.name)}</div>`
        : `<p class="tagline">${t('race.noTier')}</p>`}
      <div class="panel">
        ${ancien}
        <div class="kv"><span>${t('racing.gates')}</span>
          <b>${d.gateTimes.length} / ${d.gates}</b></div>
        <div class="kv"><span>${t('result.raceMaxSpeed')}</span>
          <b>${d.maxSpeed} ${t('hud.speedUnit')}</b></div>
        ${d.xp ? `<div class="kv"><span>${t('xp.short')}</span>
          <b class="xp-gain">+ ${fmtNum(d.xp)}</b></div>` : ''}
        ${gain}
      </div>
      ${this._bandeauPret()}
      <button class="btn primary" data-ract="retry">${t('race.retry')}</button>
      <button class="btn" data-ract="racing">${t('result.raceBack')}</button>
      <button class="btn small" data-ract="menu">${t('result.menu')}</button>`;
    this.show('result');
  }

  _racingClick(e) {
    const b = e.target.closest('[data-race]');
    if (!b) return;
    this.audio.ui();
    this.on.race(b.dataset.race);
  }

  /**
   * Panne sèche : le joueur choisit comment rentrer (§4 du plan pub).
   * Trois portes de sortie, jamais zéro — même sans publicité disponible et
   * sans remorqueur acheté, l'abandon reste possible.
   *
   * @param opts.reserve    true si l'assurance remorquage a été achetée
   * @param opts.cargoValue valeur du cargo en jeu, pour mesurer l'enjeu
   * @param opts.adReady    true si une publicité est chargée et prête
   */
  showStranded({ reserve = false, cargoValue = 0, adReady = false } = {}) {
    const adBtn = adReady
      ? `<button class="btn primary" data-tow="ad">${t('stranded.watchAd')}</button>`
      : '';
    const reserveBtn = reserve
      ? `<button class="btn" data-tow="reserve">${t('stranded.useReserve')}</button>`
      : '';

    this.el.strandedBody.innerHTML = `
      <h2 class="title fail">${t('stranded.title')}</h2>
      <p class="tagline">${t('stranded.desc')}</p>
      <div class="big-value" style="color:${COLORS.accent}">¤ ${fmtNum(cargoValue)}</div>
      <p class="footnote">${t('stranded.atStake')}</p>
      ${adBtn}
      ${reserveBtn}
      <button class="btn danger" data-tow="abandon">${t('stranded.abandon')}</button>
      <p class="legend-note">${reserve || adReady
        ? t('stranded.note') : t('stranded.noOption')}</p>`;
    this.show('stranded');
  }

  _strandedClick(e) {
    const b = e.target.closest('[data-tow]');
    if (!b) return;
    this.audio.ui();
    this.on.towChoice(b.dataset.tow);
  }

  showWelcome(solar) {
    const fuel = this.economy.fuel;
    const pct = Math.round((fuel / FUEL.capacity) * 100);
    const heures = solar.hours >= 1
      ? `${Math.floor(solar.hours)} h`
      : `${Math.round(solar.hours * 60)} min`;

    const adBtn = this.economy.adTopUpAvailable()
      ? `<button class="btn primary" data-wact="ad">
           ${t('welcome.watchAd')} <b>+${Math.round(FUEL.capacity - fuel)}</b></button>`
      : '';

    this.el.welcomeBody.innerHTML = `
      <h2 class="title">${t('welcome.title')}</h2>
      <p class="tagline">${t('welcome.away', { h: heures })}</p>
      <div class="big-value" style="color:#7fd0a8">+ ${solar.gained} ${t('welcome.fuelUnit')}</div>
      <div class="panel">
        <div class="kv"><span>${t('garage.fuelLevel')}</span><b>${Math.round(fuel)} / ${FUEL.capacity}</b></div>
        <div class="fuel-bar">
          <div class="fill" style="width:${pct}%"></div>
          <div class="solar-mark" style="left:${Math.round(FUEL.solarCap * 100)}%"></div>
        </div>
        <p class="legend-note">${t('welcome.solarNote', { p: Math.round(FUEL.solarCap * 100) })}</p>
      </div>
      ${adBtn}
      <button class="btn ${adBtn ? '' : 'primary'}" data-wact="close">${t('welcome.continue')}</button>`;
    this.show('welcome');
  }

  /**
   * Boutons d'achat de carburant. Le plein ou rien enfermait le joueur : avec
   * 2 000 crédits et un plein à 7 900, il ne pouvait rien acheter alors que
   * son argent valait parfaitement de quoi repartir. On propose donc des
   * quarts, plus un bouton qui prend tout ce qu'il a en poche.
   */
  /**
   * Boutons de réparation. Comme pour le carburant, on offre une remise en
   * état partielle : un joueur qui vient de mourir n'a souvent pas de quoi
   * payer le neuf, et il doit pouvoir repartir quand même.
   */
  _repairButtons(fixCost) {
    const credits = this.economy.credits;
    const hull = this.economy.hullRatio();
    const btns = [];

    // Ce que le joueur peut se payer, s'il ne peut pas tout remettre à neuf.
    const abordable = this.economy.affordableHullRatio();
    if (abordable > hull + 0.08 && abordable < 0.97) {
      const pct = Math.round(abordable * 100);
      btns.push(`<button class="buy" data-fix="${abordable.toFixed(3)}">
        ${pct} % · ¤ ${fmtNum(this.economy.repairCost(abordable))}</button>`);
    }

    btns.push(`<button class="buy" data-fix="full"
      ${credits >= fixCost ? '' : 'disabled'}>
      ${t('garage.repair')} · ¤ ${fmtNum(fixCost)}</button>`);

    return btns.join('');
  }

  _fuelButtons(refill) {
    const credits = this.economy.credits;
    const manquant = FUEL.capacity - this.economy.fuel;
    const btns = [];

    // Quart de réservoir : la plus petite mise utile.
    const quart = Math.min(manquant, FUEL.capacity * 0.25);
    const prixQuart = Math.round(quart * FUEL.pricePerUnit);
    if (quart > 1 && prixQuart < refill) {
      btns.push(`<button class="buy" data-fuel="${Math.round(quart)}"
        ${credits >= prixQuart ? '' : 'disabled'}>
        +${Math.round(quart)} · ¤ ${fmtNum(prixQuart)}</button>`);
    }

    // Tout ce que le joueur peut se payer — n'apparaît que si ça diffère
    // vraiment des autres options, sinon c'est un bouton de plus pour rien.
    const abordable = Math.min(manquant, Math.floor(credits / FUEL.pricePerUnit));
    if (abordable > quart + 5 && abordable < manquant - 5) {
      btns.push(`<button class="buy" data-fuel="${abordable}">
        +${abordable} · ¤ ${fmtNum(Math.round(abordable * FUEL.pricePerUnit))}</button>`);
    }

    btns.push(`<button class="buy" data-fuel="full"
      ${credits >= refill ? '' : 'disabled'}>
      ${t('garage.refill')} · ¤ ${fmtNum(refill)}</button>`);

    return btns.join('');
  }

  _welcomeClick(e) {
    const b = e.target.closest('[data-wact]');
    if (!b) return;
    this.audio.ui();
    if (b.dataset.wact === 'ad') {
      // Publicité simulée pour l'instant : on ne branche pas AdMob tant que
      // l'équilibrage n'est pas trouvé (§26.1 — récompensée, jamais forcée).
      const gain = this.economy.claimAdTopUp();
      this.audio.cheer(1);
      this.showWelcome({ gained: gain, hours: 0, capped: false });
      return;
    }
    this.show('menu');
  }

  showResult(data) {
    this.lastResult = data;
    const lines = data.breakdown.map((b) =>
      `<div class="res-line">
        <span><i class="res-dot" style="background:${b.color}"></i>${b.name} ×${b.count}</span>
        <b style="color:${b.color}">¤ ${fmtNum(b.value)}</b>
      </div>`).join('')
      || `<div class="res-line"><span style="color:#33527a">${t('result.empty')}</span></div>`;

    const badges = data.newRecords.length
      ? `<div class="badges">${data.newRecords.map((k) => `<span class="badge">${t(k)}</span>`).join('')}</div>`
      : '';

    // Détail des prélèvements : sans lui, le joueur voit un net inexpliqué et
    // la taxe passe pour un vol plutôt que pour une règle du monde.
    const ded = data.success && data.gross > data.credits
      ? `<div class="panel deductions">
          <div class="kv"><span>${t('result.gross')}</span><b>¤ ${fmtNum(data.gross)}</b></div>
          ${data.towFee ? `<div class="kv neg"><span>${t('result.towFee')}</span>
            <b>− ¤ ${fmtNum(data.towFee)}</b></div>` : ''}
          <div class="kv neg"><span>${t('result.guildTax')}</span>
            <b>− ¤ ${fmtNum(data.tax)}</b></div>
          <div class="kv neg"><span>${t('result.fuelUsed')}</span>
            <b>${data.fuelUsed} ${t('welcome.fuelUnit').toLowerCase()}</b></div>
         </div>`
      : '';

    const head = data.success
      ? `<h2 class="title win">${t(data.towed ? 'result.towed' : 'result.win')}</h2>
         <div class="big-value">+ ¤ ${fmtNum(data.credits)}</div>
         ${ded}`
      : `<h2 class="title fail">${t('result.lose')}</h2>
         <div class="big-value" style="color:var(--danger)">− ¤ ${fmtNum(data.lost)}</div>
         <p class="footnote">${t('result.loseNote')}</p>`;

    this.el.resultBody.innerHTML = `
      ${head}
      <div class="panel res-list">${lines}</div>
      <div class="panel">
        <div class="kv"><span>${t('result.score')}</span><b>${fmtNum(data.score)}</b></div>
        <div class="kv"><span>${t('result.maxDist')}</span><b>${fmtDist(data.maxDist)}</b></div>
        <div class="kv"><span>${t('result.items')}</span><b>${data.items.length}</b></div>
        <div class="kv"><span>${t('result.time')}</span><b>${fmtTime(data.time)}</b></div>
        <div class="kv"><span>${t('result.credits')}</span>
          <b style="color:var(--accent)">¤ ${fmtNum(this.economy.credits)}</b></div>
        ${data.xp ? `<div class="kv"><span>${t('xp.short')}</span>
          <b class="xp-gain">+ ${fmtNum(data.xp)}</b></div>` : ''}
      </div>
      ${badges}
      ${this._bandeauPret()}
      <button class="btn primary" data-act="again">
        ${data.success ? t('result.again') : t('result.againDead')}</button>
      <button class="btn" data-act="garage">${t('result.upgrade')}</button>
      <button class="btn small" data-act="menu">${t('result.menu')}</button>`;
    this.show('result');
    // Crochet : permet de déclencher une leçon une fois l'écran affiché.
    this.refreshLevel();
    this.onResultShown && this.onResultShown(data);
  }

  _resultClick(e) {
    // « VOIR LE MULE » après un essai : la CONCESSION, pas le rayon des
    // pièces. Testé avant les boutons de course, sinon le bandeau posé sur
    // un résultat de course tomberait dans la branche [data-ract] et le
    // bouton ne ferait rien.
    const pe = e.target.closest('[data-act="essai"]');
    if (pe) {
      this.audio.ui();
      this.garageTab = 'dealer';
      this.renderGarage();
      this.show('garage');
      return;
    }
    // Résultat de course : ses boutons sont distincts de ceux d'une
    // expédition — on veut pouvoir recommencer immédiatement.
    const rb = e.target.closest('[data-ract]');
    if (rb) {
      this.audio.ui();
      const a = rb.dataset.ract;
      if (a === 'retry') this.on.race(this.lastRace.kind);
      else if (a === 'racing') { this.renderRacing(); this.show('racing'); }
      else { this.refreshMenu(); this.show('menu'); }
      return;
    }
    const b = e.target.closest('[data-act]');
    if (!b) return;
    this.audio.ui();
    const a = b.dataset.act;
    if (a === 'gardian') { this.on.gardian(); return; }
    if (a === 'convoi') { this.renderConvoi(); this.show('convoi'); return; }
    if (a === 'again') this.on.play();
    // « AMÉLIORER » depuis le résultat de run : on ouvre directement le rayon
    // des pièces, pas la concession. Le joueur vient de gagner des crédits et
    // sait déjà ce qu'il veut en faire.
    else if (a === 'garage') { this.garageTab = 'parts'; this.renderGarage(); this.show('garage'); }
    else this.show('menu');
  }
}
