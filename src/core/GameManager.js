// Orchestrateur : état de la partie, collisions, extraction, mort (§32).

import {
  WORLD, MINE, DRONE, COLORS, RESOURCES, TUTORIAL, LESSONS, CONSUMABLE_BY_ID,
  FUEL, TOWING, RACE, XP, GARDIAN, SHIPS, CONVOI, CHASSE, SOUFFLE,
  OUVERTURE,
} from '../config/balance.js';
import { t } from '../config/i18n.js';
import { clamp, dist as distance, fmtNum, TAU, rand, mulberry32 } from './util.js';
import { Player, computeStats } from '../entities/Player.js';
import {
  updateAsteroid, updateMine, updateDrone, updateBullet, asteroidDamage,
  createAsteroid, createMine, createBullet,
} from '../entities/Hazards.js';
import { updateLoot } from '../entities/Loot.js';
import { CargoSystem } from '../systems/CargoSystem.js';
import { buildCourse, tierFor } from '../systems/RaceSystem.js';
import { TractorSystem } from '../systems/TractorSystem.js';
import { SpawnManager } from '../systems/SpawnManager.js';
import { Particles } from './Particles.js';
import { Camera } from './Camera.js';
import { GardianSystem } from '../systems/GardianSystem.js';
import { ConvoiSystem, PHASE as CONVOI_PHASE } from '../systems/ConvoiSystem.js';
import { ChasseSystem } from '../systems/ChasseSystem.js';
import { CampagneSystem } from '../systems/CampagneSystem.js';
import { OuvertureSystem, PHASE as OUV_PHASE } from '../systems/OuvertureSystem.js';

export const STATE = {
  MENU: 'menu', PLAYING: 'playing', PAUSED: 'paused', RESULT: 'result',
  // Le récit d'une étape d'histoire : une scène animée avec son texte qui
  // monte. Un état à part entière, et non un écran DOM, parce qu'il se peint
  // sur le canevas comme le jeu lui-même.
  RECIT: 'recit',
};

/**
 * La coque d'essai d'une lignée : la moins chère des deux.
 *
 * C'est celle qu'on prête pendant l'histoire. La moins chère et non la
 * meilleure, pour deux raisons : elle reste le vaisseau qu'on ACHÈTE ensuite
 * (prêter le MAMMOTH tuerait l'envie du MULE), et elle suffit à faire sentir
 * le métier — c'est la lignée qu'on découvre, pas le haut de gamme.
 *
 * Le niveau minimum est ignoré à dessein : pendant la campagne, c'est
 * l'histoire qui décide quand on pilote une coque de police, pas le niveau.
 */
export function coqueDeBase(lignee) {
  return Object.values(SHIPS)
    .filter((s) => s.lignee === lignee)
    .sort((a, b) => a.cost - b.cost)[0]?.id || null;
}

export class GameManager {
  constructor({ save, economy, audio, input, hud, cam, view, xp, stats }) {
    this.save = save;
    this.economy = economy;
    this.xp = xp || null;
    // Statistiques de jeu. Absent (Android, tests) : les appels ne font rien.
    this.stats = stats || { track() {} };
    this.audio = audio;
    this.input = input;
    this.hud = hud;
    this.cam = cam || new Camera();
    this.view = view;

    this.state = STATE.MENU;
    this.player = new Player();
    this.cargo = new CargoSystem();
    this.tractor = new TractorSystem();
    this.spawn = new SpawnManager();
    this.particles = new Particles();

    this.loot = [];
    this.asteroids = [];
    this.mines = [];
    this.drones = [];
    this.bullets = [];
    this.pendingBlasts = [];

    this.decoyTime = 0;      // mines neutralisées par une contre-mesure
    this.beamPause = 0;      // rayon coupé après un répulseur
    this.itemsUsed = 0;
    this.time = 0;
    this.runTime = 0;
    this.valuePulse = 0;
    this.chasedBy = 0;
    this.dockTimer = 0;
    this.tutorialStep = 0;
    this.tutorialText = null;
    this.tutorialAlpha = 0;
    this.movedDist = 0;

    this.onResult = null;   // (data) => void
    this.onRaceResult = null;
    this.onLesson = null;
    this.lesson = null;   // leçon affichée : le jeu est en pause
    // Mode course : null en expédition normale. Le gameplay Scout n'est pas
    // modifié — les systèmes inutiles en course (butin, soute, drones) sont
    // simplement court-circuités.
    this.race = null;
    // Mode Gardian : vagues d'hostiles, XP mise en jeu. Inactif tant que
    // startGardian() n'a pas été appelé.
    this.gardian = new GardianSystem();

    // Mode Convoi : le metier de la lignee TRANSPORT. Inactif tant que
    // startConvoi() n'a pas ete appele.
    this.convoi = new ConvoiSystem();

    // Avis de recherche : la cible qu'on traque. Inactif tant que le joueur
    // n'a pas accepté l'avis du jour.
    this.chasse = new ChasseSystem(save);

    // Campagne : l'histoire, et ce qu'elle demande de faire. Elle transforme
    // les quatre modes en vocabulaire d'un recit au lieu de quatre menus.
    this.campagne = new CampagneSystem(save);

    // Coque prêtée le temps d'une étape d'histoire : { coque, precedente,
    // lignee }, ou null. Volontairement hors sauvegarde — un prêt ne
    // survit pas à la fermeture du jeu, et un plantage en pleine étape ne
    // doit pas laisser le joueur avec un vaisseau qui n'est pas le sien.
    this.pret = null;
    // Une coque prêtée trouvée dans la sauvegarde vient d'une fermeture
    // brutale en pleine étape : on la rend avant que le joueur ne reprenne.
    this.rendreCoque();

    // La dernière course : la scène d'ouverture de l'histoire. Inactive
    // partout ailleurs — une course quotidienne ne se fait pas balayer.
    this.ouverture = new OuvertureSystem();

    // Souffle de coque : secondes avant qu'il ne soit prêt. Toujours prêt au
    // départ — c'est la défense qu'on a même sans un crédit.
    this.souffleReste = 0;

    this.spawn.onSignal = () => {
      this.audio.signal();
      this.hud.flash(t('hud.signalFound'), COLORS.hot, 1.6);
      this.vibrate(35);
    };
    this.spawn.onCache = (sig, trap) => {
      if (trap) {
        this.audio.alarm();
        this.hud.flash(t('hud.trap'), COLORS.hostile, 1.8);
        this.cam.addShake(6);
        this.vibrate([30, 60, 30]);
      } else {
        this.audio.dock();
        this.audio.cheer(2);   // toute la bande crie : c'est le jackpot
        if (this.xp) this.xp.grant(XP.signal, 'signal');
        this.hud.flash(t('hud.cacheFound'), COLORS.accent, 1.6);
        this.vibrate(40);
      }
    };
  }

  vibrate(pattern) {
    if (!this.save.settings.haptics) return;
    if (navigator.vibrate) { try { navigator.vibrate(pattern); } catch (e) { /* ignore */ } }
  }

  // -------------------------------------------------------------------------
  /**
   * Lance une course. Parcours d'obstacles chronométré : pas de butin, pas de
   * soute, pas de drones. Le circuit vient de la date, donc il est le même
   * pour tous les joueurs le même jour.
   *
   * @param kind 'daily' | 'weekly'
   */
  /**
   * Choisit la coque à piloter pour un mode donné.
   *
   * Quatre modes, quatre lignées, deux vaisseaux chacune : il n'y a AUCUNE
   * raison de convoyer avec un vaisseau de course ou de patrouiller avec un
   * collecteur. Le jeu le punissait déjà — mesuré, un MAMMOTH en course
   * n'atteint même pas le bronze, un RAPTOR en convoi gagne moitié moins —
   * mais le joueur ne le découvrait qu'après avoir perdu sa partie.
   *
   * Si le vaisseau actif n'est pas de la bonne lignée, on bascule sur la
   * meilleure coque possédée de cette lignée. Le joueur n'a pas à passer par
   * le garage pour changer de métier.
   *
   * PENDANT LA CAMPAGNE, aucune lignée n'est verrouillée : si le joueur ne
   * possède pas la coque qu'exige l'étape, l'histoire lui en PRÊTE une. Une
   * campagne qui renvoie au garage réclamer 50 000 crédits s'arrête là, et
   * le joueur ne saura jamais ce que fait un MULE. Piloter le vaisseau est
   * le seul argument de vente qui vaille : on essaie, puis on a envie.
   *
   * Le prêt ne donne rien — voir coquePretee() : le vaisseau n'entre pas
   * dans ownedShips, et le garage ne le voit pas.
   *
   * @returns l'identifiant de la coque retenue, ou null si aucune n'est
   *          possédée — le mode est alors verrouillé.
   */
  coqueDuMode(lignee) {
    const d = this.save.data;
    if (SHIPS[d.ship]?.lignee === lignee) return d.ship;
    // La plus chère possédée : c'est l'aboutissement de la lignée.
    const candidates = d.ownedShips
      .filter((id) => SHIPS[id]?.lignee === lignee)
      .sort((a, b) => SHIPS[b].cost - SHIPS[a].cost);
    // Rien de cette lignée : le mode est verrouillé. C'est preterCoque() qui
    // débloque l'histoire, en posant `d.ship` avant d'arriver ici — pas une
    // exception cachée dans cette fonction, qui sert aussi au jeu libre.
    return candidates[0] || null;
  }

  /**
   * Prête la coque d'essai d'une lignée, le temps d'une étape d'histoire.
   *
   * Le prêt est une COUCHE, pas un achat : `ownedShips` n'est pas touché, et
   * `d.ship` est remis en place au retour par rendreCoque(). Sans cette
   * restitution, terminer une étape de convoi laisserait le joueur aux
   * commandes d'un MULE qu'il ne possède pas — et le garage afficherait un
   * vaisseau actif absent de sa flotte.
   *
   * Une étape peut NOMMER la coque qu'elle veut faire piloter. C'est ce qui
   * permet de prêter le MAMMOTH sur une livraison de 560 de fret — que le
   * MULE ne peut pas prendre — ou le TITAN sur cinq vagues de patrouille.
   * Sans ce nom, on ne prêtait que le vaisseau d'essai de chaque lignée, et
   * la moitié de la flotte restait invisible.
   *
   * @param lignee  la lignée exigée par le mode, ou null
   * @param voulue  la coque précise que l'étape demande, ou null
   * @returns la coque prêtée, ou null si le joueur en possédait déjà une.
   */
  preterCoque(lignee, voulue = null) {
    this.pret = null;
    const d = this.save.data;

    // Coque nommée par l'histoire : on la prête dès que le joueur ne la
    // possède pas — même s'il a l'autre coque de la lignée. Le MULE ne
    // remplace pas le MAMMOTH quand la mission exige sa soute.
    if (voulue && SHIPS[voulue]) {
      if (d.ownedShips.includes(voulue)) {
        // Il l'a : on la met simplement aux commandes, sans rien prêter.
        if (d.ship !== voulue) { d.ship = voulue; this.save.save(); }
        return null;
      }
      this.pret = { coque: voulue, precedente: d.ship, lignee: SHIPS[voulue].lignee };
      d.ship = voulue;
      d.pret = { coque: voulue, precedente: this.pret.precedente };
      this.save.save();
      return voulue;
    }

    // Collecte et chasse n'exigent aucune lignée : le SCOUT est gratuit et
    // toujours possédé. Rien à prêter.
    if (!lignee) return null;
    if (this.coqueDuMode(lignee)) return null;   // il a ce qu'il faut

    const coque = coqueDeBase(lignee);
    if (!coque) return null;
    // On note la coque du joueur pour la lui rendre — y compris quand il
    // n'en avait aucune de cette lignée et que d.ship reste inchangé.
    this.pret = { coque, precedente: d.ship, lignee };
    d.ship = coque;
    // Écrit sur le disque : les modes sauvegardent `ship` en démarrant, donc
    // une fermeture brutale en pleine étape laisserait sinon le prêt en
    // place sans trace pour le défaire. Voir rendreCoque() au chargement.
    d.pret = { coque, precedente: this.pret.precedente };
    this.save.save();
    return coque;
  }

  /**
   * Rend la coque prêtée et restitue le vaisseau du joueur.
   *
   * Appelée à la fin de chaque mode, à l'abandon, ET au démarrage du jeu :
   * ce dernier cas rattrape une fermeture brutale survenue pendant l'étape.
   */
  rendreCoque() {
    const d = this.save.data;
    const rendu = this.pret || d.pret;
    if (!rendu) return null;
    d.ship = rendu.precedente;
    this.pret = null;
    d.pret = null;
    this.save.save();
    return rendu;
  }

  /**
   * Éteint tous les modes sauf celui qu'on garde.
   *
   * Chaque mode porte un drapeau (`race`, `convoi.actif`, `gardian.actif`) et
   * la TopBar comme le HUD choisissent leur affichage d'après eux. `abandonRun`
   * et la mort ne remettent PAS ces drapeaux à zéro — ils laissent juste l'état
   * repasser au menu. Sans ce nettoyage au départ, lancer une expédition après
   * un convoi (ou une patrouille) abandonné laissait `convoi.actif` à vrai :
   * la barre affichait « convoi » en pleine collecte. Chaque starter appelle
   * donc ceci pour partir d'une ardoise propre.
   *
   * @param {'race'|'convoi'|'gardian'} [garde]  le mode qu'on s'apprête à lancer
   */
  _quitterAutresModes(garde) {
    if (garde !== 'race') this.race = null;
    if (garde !== 'convoi') this.convoi.reset();
    if (garde !== 'gardian') this.gardian.reset();
  }

  startRace(kind = 'daily') {
    this._quitterAutresModes('race');
    // Verrou de fin remis à zéro ici aussi : startRace ne passe pas par
    // startRun, et une course héritant d'un verrou posé ne pourrait plus
    // jamais se terminer.
    this.runFinie = false;
    // « ouverture » est une course d'histoire : le décor de fête, puis
    // l'onde. Le parcours lui-même reste une course ordinaire — c'est ce qui
    // rend la rupture brutale.
    this.ouverture.reinitialiser();
    if (kind === 'ouverture') this.ouverture.demarrer();
    const d = this.save.data;
    // Une course se court avec une coque de course. Voir coqueDuMode().
    const coque = this.coqueDuMode(RACE.lignee);
    if (!coque) return false;
    if (coque !== d.ship) { d.ship = coque; this.save.save(); }
    const stats = computeStats(d.ship, this.economy.shipUpgrades(d.ship), d.modules);
    const course = buildCourse(kind);

    this.loot.length = 0;
    this.mines.length = 0;
    this.drones.length = 0;
    this.bullets.length = 0;
    this.pendingBlasts.length = 0;
    this.particles.clear();

    // Les obstacles du parcours remplacent ceux qu'aurait semés le spawner.
    //
    // On passe par les VRAIS constructeurs : un objet écrit à la main manque
    // toujours un champ — ici `pts`, la silhouette irrégulière, dont l'absence
    // faisait planter le rendu et laissait un écran vide. Puis on impose la
    // position et la taille du parcours, qui doivent rester déterministes.
    this.asteroids = course.asteroids.map((a) => {
      const rng = mulberry32((a.x * 73856093) ^ (a.y * 19349663));
      const obj = createAsteroid(rng, a.x, a.y, 1);
      obj.r = a.r;
      obj.mass = a.r * 1.6;
      obj.vx = 0; obj.vy = 0;      // immobiles : le circuit doit être identique
      obj.spin = a.vr || 0;
      obj.rot = a.rot || 0;
      return obj;
    });
    for (const m of course.mines) {
      const rng = mulberry32((m.x * 83492791) ^ (m.y * 29736159));
      const obj = createMine(rng, m.x, m.y);
      obj.vx = 0; obj.vy = 0;
      this.mines.push(obj);
    }

    // Course ralentie : voir RACE.speedMul. À pleine vitesse dans un cadre
    // portrait, un astéroïde entrant par le côté était percuté avant qu'on
    // puisse réagir. On copie les statistiques plutôt que de modifier celles
    // du vaisseau — le Hornet garde sa vitesse partout ailleurs.
    const statsCourse = { ...stats,
      maxSpeed: stats.maxSpeed * RACE.speedMul,
      accel: stats.accel * RACE.speedMul,
    };

    this.cargo.reset(stats.cargo);
    // Départ à l'origine, face à la première porte : on ne cherche pas le
    // circuit, on court.
    const g0 = course.gates[0];
    this.player.spawn(statsCourse, 0, 0, FUEL.capacity, 1);
    this.player.heading = Math.atan2(g0.y, g0.x);
    // Réservoir illimité : une course se joue au chrono, pas à l'autonomie.
    // `fuelMax = 0` désactive la consommation sans toucher au code du joueur,
    // et doit venir APRÈS spawn() qui le remet à la capacité normale.
    this.player.fuelMax = 0;

    this.race = {
      kind,
      course,
      id: course.id,
      gate: 0,              // prochaine porte à franchir
      time: 0,
      gateTimes: [],
      collisions: 0,
      maxSpeed: 0,
      finished: false,
      // Enregistrement pour le fantôme et la vérification serveur. On
      // échantillonne à intervalle fixe plutôt qu'à chaque frame : 10 Hz
      // suffisent à rejouer un tracé lisible, et divisent le volume par six.
      ghost: [],
      _ghostAcc: 0,
      // Décompte avant le départ : le chronomètre ne tourne pas encore et le
      // vaisseau ne répond pas. Sans lui, la course commençait pendant qu'on
      // cherchait encore la première porte.
      countdown: RACE.countdown,
      _lastBip: -1,
      // Fantôme du meilleur tour : position interpolée entre deux points
      // enregistrés, sinon il avancerait par saccades de 100 ms.
      rival: null,
      delta: null,          // écart au fantôme, en secondes
    };

    // Adversaire : le tracé de son propre record sur ce parcours.
    const record = (this.save.data.races || {})[course.id];
    if (record && Array.isArray(record.ghost) && record.ghost.length > 1) {
      this.race.rival = {
        points: record.ghost,
        best: record.time,
        x: 0, y: 0, heading: this.player.heading,
        visible: false,
        time: 0,
      };
    }

    this.cam.snap(this.player.x, this.player.y);
    this.runTime = 0;
    this.movedDist = 0;
    this.decoyTime = 0;
    this.beamPause = 0;
    this.valuePulse = 0;
    this.chasedBy = 0;
    this.tutorialStep = -1;
    this.tutorialText = null;
    this.run = {
      cargoValue: 0, items: [], maxDist: 0, biggestItem: null,
      itemsCollected: 0, purged: 0,
      dmg: { asteroid: 0, mine: 0, drone: 0, bullet: 0, oob: 0 },
    };

    this.state = STATE.PLAYING;
    this.audio.startMusic();
  }

  // -------------------------------------------------------------------------
  startRun() {
    // Une expédition ne garde aucun mode : on éteint course, convoi ET
    // patrouille, sinon la barre et le HUD affichent celui d'avant.
    this._quitterAutresModes();
    // La scène d'ouverture est RENDUE MUETTE ici aussi.
    //
    // Elle ne s'éteignait jamais d'elle-même : `active` passait à vrai au
    // départ et rien ne le remettait à faux. Une fois la phase FINI atteinte,
    // `blanc()` renvoie 1 — un voile blanc OPAQUE peint par-dessus le monde à
    // chaque image. Seul `startRace()` la réarmait ; une collecte, elle, ne
    // passe pas par là. Le joueur lançait donc sa première expédition et
    // tombait sur un écran entièrement blanc, HUD compris par-dessus — le
    // monde était bien simulé, simplement masqué.
    //
    // On remet à zéro au DÉPART de toute mission, sans se demander dans quel
    // état la scène s'est arrêtée : c'est ce qui rend la correction solide.
    this.ouverture.reinitialiser();
    const d = this.save.data;
    // Statistiques : combien de runs sont lancées, avec quel vaisseau et à
    // quel niveau d'équipement. C'est la base de tout le reste.
    this.stats.track('run_start', {
      ship: d.ship,
      runs: d.stats?.runs || 0,
      lvl: this.xp ? this.xp.level : 0,
    });
    const stats = computeStats(d.ship, this.economy.shipUpgrades(d.ship), d.modules);

    this.loot.length = 0;
    this.asteroids.length = 0;
    this.mines.length = 0;
    this.drones.length = 0;
    this.bullets.length = 0;
    this.pendingBlasts.length = 0;
    this.particles.clear();

    this.cargo.reset(stats.cargo);
    this.spawn.reset((Math.random() * 0xffffffff) >>> 0);

    // Au CENTRE exact de la station. On apparaissait auparavant à 60 unités
    // dans une direction tirée au hasard : le vaisseau surgissait décentré
    // dans l'anneau d'amarrage, et le départ semblait bâclé. La course et la
    // patrouille démarraient déjà en (0,0) — l'expédition était la seule à
    // faire exception, sans raison notée.
    this.player.spawn(stats, 0, 0,
      this.economy.departureFuel(), this.economy.departureHullRatio());
    this.towEta = null;
    this.towDone = false;
    this._towAsked = false;   // l'écran de panne sèche n'a pas encore été montré
    this.runFinie = false;    // verrou de fin de run : voir _extract() et _die()
    this.runFuelStart = this.player.fuel;   // pour afficher la conso à l'arrivée
    this.cam.snap(this.player.x, this.player.y);

    this.runTime = 0;
    this.dockTimer = 0;
    this.canDock = false;
    this.decoyTime = 0;
    this.beamPause = 0;
    this.itemsUsed = 0;
    this.valuePulse = 0;
    this.movedDist = 0;
    this.chasedBy = 0;
    this.run = {
      cargoValue: 0, items: [], maxDist: 0, biggestItem: null, itemsCollected: 0, purged: 0,
      // Analytics (§43) : d'où viennent réellement les dégâts.
      dmg: { asteroid: 0, mine: 0, drone: 0, bullet: 0, oob: 0 },
    };

    // Le tutoriel court sur les DEUX premières expéditions : la première
    // enseigne la boucle, la seconde nomme les jauges et la valeur. Après,
    // seules les leçons ponctuelles subsistent.
    // Numéro de l'expédition en cours. `stats.runs` vient d'être incrémenté
    // plus bas, donc on compte à partir de ce qui est déjà enregistré.
    //
    // Sans plafond : `Math.min(2, ...)` figeait la valeur à 2 dès la
    // deuxième sortie, et le guidage de la deuxième expédition se rejouait à
    // chaque fois — le tutoriel ne se terminait jamais.
    this._tutorialRun = this.save.data.stats.runs + 1;
    const premier = TUTORIAL.findIndex((x) => x.run === this._tutorialRun);
    this.tutorialStep = premier >= 0 ? premier : -1;
    this.tutorialAlpha = 0;
    this.tutorialText = this.tutorialStep >= 0
      ? t('tut.' + TUTORIAL[this.tutorialStep].id) : null;
    this.lesson = null;

    this.save.data.stats.runs++;
    this.save.save();

    this.state = STATE.PLAYING;
    this.audio.startMusic();
  }

  // -------------------------------------------------------------------------
  /**
   * Démarre une session Gardian.
   *
   * Ni butin ni soute : le rôle est de tenir le secteur. L'État paie le
   * carburant et les réparations, donc on part toujours à plein — un gardien
   * ne doit jamais renoncer faute de moyens.
   */
  startGardian() {
    this._quitterAutresModes('gardian');
    const d = this.save.data;
    // On ne tient pas un secteur avec un vaisseau de collecte : la patrouille
    // exige une coque de police. Voir coqueDuMode().
    const coque = this.coqueDuMode(GARDIAN.lignee);
    if (!coque) return false;
    if (coque !== d.ship) { d.ship = coque; this.save.save(); }
    this.gardian.demarrer();
    this.stats.track('gardian_start', {
      ship: d.ship,
      lvl: this.xp ? this.xp.level : 0,
    });
    const stats = computeStats(d.ship, this.economy.shipUpgrades(d.ship), d.modules);

    this.loot.length = 0;
    this.asteroids.length = 0;
    this.mines.length = 0;
    this.drones.length = 0;
    this.bullets.length = 0;
    this.pendingBlasts.length = 0;
    this.particles.clear();

    this.cargo.reset(stats.cargo);
    this.spawn.reset((Math.random() * 0xffffffff) >>> 0);

    // Plein et coque neuve, aux frais de l'État — à chaque patrouille.
    //
    // Rien n'est jamais réécrit dans la sauvegarde à la fin : ni _extract()
    // ni _die() ne passent par là en Gardian. Le vaisseau retrouve donc
    // l'état qu'il avait AVANT la patrouille, quoi qu'il se soit passé
    // dedans. C'est ce qui rend le service réellement gratuit : on peut
    // rentrer d'une patrouille désastreuse sans une facture au garage.
    this.player.spawn(stats, 0, 0, FUEL.capacity, 1);
    this.towEta = null;
    this.towDone = false;
    this._towAsked = false;
    this.runFinie = false;
    this.runFuelStart = this.player.fuel;
    this.cam.snap(this.player.x, this.player.y);

    this.runTime = 0;
    this.dockTimer = 0;
    this.canDock = false;
    this.decoyTime = 0;
    this.beamPause = 0;
    this.itemsUsed = 0;
    this.valuePulse = 0;
    this.movedDist = 0;
    this.chasedBy = 0;
    this.run = {
      cargoValue: 0, items: [], maxDist: 0, biggestItem: null,
      itemsCollected: 0, purged: 0,
      dmg: { asteroid: 0, mine: 0, drone: 0, bullet: 0, oob: 0 },
    };
    // Aucune leçon en Gardian : le joueur y arrive en connaissant le jeu.
    this.tutorialStep = -1;
    this.tutorialText = null;
    this.tutorialAlpha = 0;
    this.lesson = null;

    // Canon prêt et froid : chaque patrouille repart à neuf.
    // Les deux coques de police portent leurs propres bonus : l'AEGIS tient
    // des rafales plus longues, le TITAN frappe plus fort en plus. Seules ces
    // deux-là peuvent patrouiller — voir coqueDuMode().
    const arme = SHIPS[d.ship] || {};
    this.canonChaleurMax = GARDIAN.canon.chaleurMax * (arme.canonChaleur || 1);
    this.canonDegatsMul = arme.canonDegats || 1;
    this.canonChaleur = 0;
    this.canonBloque = 0;
    this.canonDelai = 0;
    this.canonDemande = false;   // vrai tant que le joueur maintient le bouton

    this.state = STATE.PLAYING;
    this.audio.startMusic();
  }

  // -------------------------------------------------------------------------
  /**
   * Lance une livraison. Le métier de la lignée TRANSPORT.
   *
   * Contrairement à l'expédition, la destination est imposée : on ne choisit
   * pas OÙ aller mais COMMENT y aller. Le corridor direct est court et dense,
   * le contournement est sûr et coûte du temps — et le délai vaut un bonus.
   *
   * Le fret occupe la soute et s'abîme aux collisions : c'est là que la coque
   * du MULE prend son sens. Il ne survit pas mieux qu'un SCOUT, il protège
   * son chargement.
   *
   * @param id 'local' | 'regional' | 'longue'
   */
  startConvoi(id) {
    this._quitterAutresModes('convoi');
    const d = this.save.data;
    // Le fret se convoie avec une coque de transport : une soute de RAPTOR
    // rapporterait moitié moins qu'un MULE. Voir coqueDuMode().
    const coque = this.coqueDuMode(CONVOI.lignee);
    if (!coque) return false;
    if (coque !== d.ship) { d.ship = coque; this.save.save(); }
    if (!this.convoi.demarrer(id, d.ship)) return false;

    this.stats.track('convoi_start', {
      ship: d.ship,
      contrat: id,
      lvl: this.xp ? this.xp.level : 0,
    });
    const stats = computeStats(d.ship, this.economy.shipUpgrades(d.ship), d.modules);

    this.loot.length = 0;
    this.asteroids.length = 0;
    this.mines.length = 0;
    this.drones.length = 0;
    this.bullets.length = 0;
    this.pendingBlasts.length = 0;
    this.particles.clear();

    // La soute part PLEINE : le fret est réel, il pèse et il ralentit. C'est
    // ce qui rend la fuite impossible et fait du trajet la seule défense.
    this.cargo.reset(stats.cargo);
    this.cargo.chargerFret(this.convoi.volume);

    this._convoiRng = mulberry32((Math.random() * 0xffffffff) >>> 0);
    this.spawn.reset((Math.random() * 0xffffffff) >>> 0);

    // Le carburant est défrayé par le client : on part toujours le plein
    // fait. La coque, elle, garde ses avaries — le transporteur entretient
    // son propre vaisseau.
    this.player.spawn(stats, 0, 0, FUEL.capacity,
      this.economy.departureHullRatio());
    this.towEta = null;
    this.towDone = false;
    this._towAsked = false;
    this.runFinie = false;
    this.runFuelStart = this.player.fuel;
    this.cam.snap(this.player.x, this.player.y);

    this.runTime = 0;
    this.dockTimer = 0;
    this.canDock = false;
    this.decoyTime = 0;
    this.beamPause = 0;
    this.itemsUsed = 0;
    this.valuePulse = 0;
    this.movedDist = 0;
    this.chasedBy = 0;
    this.run = {
      cargoValue: 0, items: [], maxDist: 0, biggestItem: null,
      itemsCollected: 0, purged: 0,
      dmg: { asteroid: 0, mine: 0, drone: 0, bullet: 0, oob: 0 },
    };
    // Aucune leçon en convoi : le joueur y arrive après 55 expéditions.
    this.tutorialStep = -1;
    this.tutorialText = null;
    this.tutorialAlpha = 0;
    this.lesson = null;

    // Première portion de route posée avant le départ, sinon le convoi part
    // dans le vide et rencontre son premier obstacle trop tard.
    this._convoiPeupler();

    this.state = STATE.PLAYING;
    this.audio.startMusic();
    return true;
  }

  /** Pose les obstacles du segment de route à venir. */
  _convoiPeupler() {
    const lot = this.convoi.peupler(this._convoiRng, this.player.y);
    for (const a of lot.asteroides) this.asteroids.push(a);
    for (const m of lot.mines) this.mines.push(m);
    for (const dr of lot.drones) this.drones.push(dr);
  }

  /** Fait avancer la livraison : route, segments, arrivée. */
  _convoiUpdate(dt) {
    const c = this.convoi;
    if (!c.actif || c.phase !== CONVOI_PHASE.ROUTE) return;
    c.update(dt);

    // La route se découpe en segments : on ne peuple pas tout d'un coup,
    // sinon le téléphone porterait des centaines d'objets hors champ.
    if (c.besoinSegment(this.player.y)) this._convoiPeupler();

    // Arrivé à destination.
    if (c.restant(this.player.x, this.player.y) <= WORLD.stationRadius) {
      this._convoiLivrer();
    }
  }

  /** Le convoi est arrivé : on paie et on affiche le bilan. */
  _convoiLivrer() {
    if (this.runFinie) return;
    this.runFinie = true;
    const bilan = this.convoi.livrer();
    if (!bilan) return;

    this.economy.credits += bilan.credits;
    if (this.xp && bilan.xp > 0) this.xp.grant(bilan.xp, 'convoi');
    this.save.save();

    this.stats.track('convoi_end', {
      contrat: bilan.contrat,
      integrite: Math.round(bilan.integrite * 100),
      temps: Math.round(bilan.temps),
      aLheure: bilan.aLheure,
      credits: bilan.credits,
    });

    this.convoi.finir();
    this.lastConvoi = bilan;
    this.state = STATE.RESULT;
    this.audio.stopMusic();
    if (this.onConvoiFini) this.onConvoiFini(bilan);
  }

  /** Le joueur a tranché sur l'écran de décision. */
  gardianChoix(choix) {
    if (choix === 'continuer') {
      this.gardian.continuer();
      this.state = STATE.PLAYING;
      return null;
    }
    // Rentrer : l'XP accumulée devient acquise.
    const bilan = this.gardian.rentrer();
    if (this.xp && bilan.xp > 0) this.xp.grant(bilan.xp, 'gardian');
    this.economy.credits += bilan.credits;
    this.save.save();
    this.stats.track('gardian_end', {
      ok: 1, vagues: bilan.vagues, xp: bilan.xp,
      mines: this.gardian.minesDetruites, drones: this.gardian.dronesDetruits,
    });
    return bilan;
  }

  pause() {
    if (this.state !== STATE.PLAYING) return;
    this.state = STATE.PAUSED;
    // Arrêt franc : sans ça, la poussée mémorisée reprendrait à la reprise et
    // le vaisseau repartirait tout seul, doigt levé.
    this.input.stop();
    // Sans ça, la boucle de musique et le bourdon du rayon continuaient à
    // tourner en pause et en arrière-plan.
    this.audio.beam(0);
    this.audio.stopMusic();
  }

  resume() {
    if (this.state !== STATE.PAUSED) return;
    this.state = STATE.PLAYING;
    this.audio.startMusic();
  }

  abandonRun() {
    // Quitter en cours de partie = cargo perdu, comme une destruction.
    this.state = STATE.MENU;
    this.audio.stopMusic();
    this.audio.beam(0);
    // Abandonner ne passe pas par la vérification de campagne : sans ce
    // rappel, lancer une étape de convoi puis abandonner laissait le joueur
    // avec un MULE qu'il n'a jamais acheté.
    this.rendreCoque();
  }

  // -------------------------------------------------------------------------
  update(dt, t) {
    this.time = t;
    if (this.state !== STATE.PLAYING) {
      this.particles.update(dt);
      return;
    }

    this.runTime += dt;
    // Mode Gardian : c'est le système de vagues qui décide quand peupler et
    // quand présenter le choix. Le reste de la boucle ne change pas — mines
    // et drones se comportent exactement comme en expédition.
    if (this.gardian?.actif) {
      this._gardianUpdate(dt);
      // Radar : calculé ici, dessiné par le Renderer. Le niveau vient de
      // l'amélioration SCANNER, qui ne servait à rien en patrouille — elle y
      // devient le radar plutôt que d'ajouter une neuvième amélioration.
      // this.player et non `p` : la constante locale est déclarée plus bas
      // dans la boucle, et l'utiliser ici levait une ReferenceError avalée
      // en silence — le radar restait éteint sans le moindre message.
      this.radarZones = this.gardian.radar(
        this.player.x, this.player.y, this.player.heading, this.mines, this.drones,
        this.economy.upgradeLevel('scanner', this.save.data.ship), dt,
      );
      // Le canon n'existe qu'en patrouille : ailleurs, on récupère, on ne se
      // bat pas. C'est ce qui donne son identité au mode.
      this._canonUpdate(dt);
      this._canonImpacts();
    } else if (this.radarZones) {
      // Hors patrouille : pas de radar. Sans ça, l'anneau resterait affiché
      // en expédition, où il n'a aucune raison d'être.
      this.radarZones = null;
    }

    const p = this.player;
    const px = p.x, py = p.y;

    // Position écran du vaisseau : la souris vise en pixels écran, mais le
    // vaisseau vit en coordonnées monde. On la fournit à l'entrée pour qu'elle
    // calcule le vecteur « vers le curseur ».
    const shipScreen = this.cam.toScreen(p.x, p.y, this.view);
    this.input.update(dt, shipScreen);
    // Cap de visée souris : le vaisseau s'oriente vers le curseur quand le
    // joueur agit à la souris, mais pas n'importe quand :
    //  - clic gauche (avancer) : toujours ;
    //  - clic droit (tirer) : seulement en PATROUILLE, là où le canon existe
    //    — ailleurs le clic droit « ne fait rien », orientation comprise ;
    //  - jamais si une direction clavier est tenue (le clavier pilote, la
    //    souris ne doit pas lui voler l'orientation) ;
    //  - jamais au simple survol (sinon le vaisseau pivoterait tout seul
    //    quand on repasse au clavier) ni pendant la vrille.
    const viseSouris = this.input.mouseHeld
      || (this.input.fireMouse && !!this.gardian?.actif);
    let aim = null;
    if (shipScreen && viseSouris && !this.input.clavierDirectionTenue) {
      aim = Math.atan2(this.input.mouseAimY - shipScreen.y, this.input.mouseAimX - shipScreen.x);
    }
    // L'onde a pris le vaisseau : les commandes ne répondent plus, il part
    // en vrille. Jusque-là — pendant tout l'effondrement — le joueur pilote.
    const auxCommandes = !this.ouverture.active || this.ouverture.pilotable;
    if (auxCommandes) {
      p.update(dt, this.input.x, this.input.y, this.cargo, this.particles, aim);
    } else {
      p.update(dt, 0, 0, this.cargo, this.particles);  // vrille : pas de visée
      p.heading += dt * 2.6;          // la vrille
    }
    this.movedDist += distance(px, py, p.x, p.y);
    // Le souffle de coque se recharge tout seul, en vol uniquement.
    if (this.souffleReste > 0) this.souffleReste = Math.max(0, this.souffleReste - dt);

    // --- contre-mesure active : les mines s'éloignent ---------------------
    // « Berner » ne suffit pas à les neutraliser : il faut aussi qu'elles
    // s'écartent. Une mine simplement désarmée resterait collée au vaisseau
    // et exploserait à la seconde où l'effet se termine.
    if (this.decoyTime > 0) {
      this.decoyTime -= dt;
      const c = CONSUMABLE_BY_ID.decoy;
      for (const m of this.mines) {
        const d = distance(m.x, m.y, p.x, p.y);
        if (d > c.radius) continue;
        m.armed = Math.max(m.armed, Math.min(this.decoyTime + 0.8, c.duration));
        // Poussée d'autant plus forte que la mine est proche.
        const f = (1 - d / c.radius) * 220 * dt;
        m.vx += ((m.x - p.x) / (d || 1)) * f;
        m.vy += ((m.y - p.y) / (d || 1)) * f;
        // Les mines n'ont aucun frottement : sans plafond, elles partiraient
        // comme des balles. On veut une retraite ferme, pas un tir.
        const sp = Math.hypot(m.vx, m.vy);
        if (sp > 190) { m.vx *= 190 / sp; m.vy *= 190 / sp; }
      }
    }

    // --- rayon tracteur ---------------------------------------------------
    // Aucun rayon en patrouille NI EN COURSE : dans les deux cas il n'y a rien
    // à ramasser, et il attirerait mines et astéroïdes vers le vaisseau — un
    // handicap pur.
    //
    // En course c'est le pire des deux : le parcours porte 26 astéroïdes et
    // 10 mines, aucun butin, et le rayon freinait le pilote tout en le tirant
    // hors de sa trajectoire. Personne ne court avec un aimant à cailloux.
    // Le gardien a son canon ; le coureur n'a que sa ligne.
    if (this.gardian?.actif || this.race) {
      this.tractor.targets.length = 0;
      this.tractor.blockedFull = false;
      this.tractor.pullingMine = false;
      this.audio.beam(0);
    } else if (this.beamPause > 0) {
      // Après un répulseur, le rayon se tait : sinon tout ce qu'on vient de
      // repousser revient immédiatement dans les bras du joueur.
      this.beamPause -= dt;
      this.tractor.targets.length = 0;
      this.tractor.blockedFull = false;
      this.tractor.pullingMine = false;
      this.audio.beam(0);
    } else {
      const picked = this.tractor.update(dt, p, this.cargo, this.loot, this.mines, this.particles);
      for (const it of picked) this._collect(it);
      this.audio.beam(this.tractor.targets.length);
    }

    // --- entités ----------------------------------------------------------
    for (const it of this.loot) updateLoot(it, dt);
    for (const a of this.asteroids) updateAsteroid(a, dt);
    for (const m of this.mines) updateMine(m, dt);

    // En panne sèche, l'épave dérivante attire les charognards : la signature
    // grimpe. C'est ce qui rend la panne mortelle plutôt qu'ennuyeuse.
    const heat = p.stranded ? p.stats.heat * FUEL.strandedHeat : p.stats.heat;
    const env = {
      player: p, cargoValue: this.cargo.value, bullets: this.bullets,
      audio: this.audio, rng: this.spawn.rng, heat,
      safeZone: WORLD.safeZone,
    };
    this.heatNow = heat;
    // --- avis de recherche ------------------------------------------------
    // La cible n'est posée que quand le joueur approche de sa zone. La créer
    // au départ la ferait poursuivre le joueur depuis l'autre bout de la
    // carte, et son escorte harcèlerait toute la collecte. Elle n'existe
    // qu'une fois qu'on vient la chercher.
    if (this.chasse?.avis && !this.race && !this.gardian?.actif) {
      const lot = this.chasse.peupler(this.spawn.rng, p.x, p.y);
      if (lot) {
        this.drones.push(lot.cible);
        for (const g of lot.escorte) this.drones.push(g);
      }
    }

    this.chasedBy = 0;
    for (const d of this.drones) {
      updateDrone(d, dt, env);
      if (d.state === 'chase') this.chasedBy++;
      // Le pirate blessé rompt le combat et cherche à sortir du champ.
      // Sans ça il mourrait sur place, et la chasse se réduirait à un duel.
      if (d.chasse && ChasseSystem.enFuite(d)) {
        const dx = d.x - p.x, dy = d.y - p.y;
        const dd = Math.hypot(dx, dy) || 1;
        d.vx += (dx / dd) * CHASSE.accel * CHASSE.fuiteVitesse * dt;
        d.vy += (dy / dd) * CHASSE.accel * CHASSE.fuiteVitesse * dt;
      }
      // Repérage : le premier contact visuel déclenche l'annonce.
      if (d.chasse && !this.chasse.trouvee
          && Math.hypot(d.x - p.x, d.y - p.y) < 520) {
        if (this.chasse.reperer()) {
          this.audio.alarm();
          this.vibrate([30, 50, 30]);
          this.onChasseReperee?.(d);
        }
      }
    }
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      updateBullet(b, dt);
      if (b.life <= 0) this.bullets.splice(i, 1);
    }

    // En course : ni carburant, ni apparition d'épaves, ni amarrage, ni
    // limite de zone. Le parcours EST la contrainte.
    if (this.race) {
      this._pendingBlasts(dt);
      this._collisions(dt);
      this._raceUpdate(dt);
    } else if (this.convoi?.actif) {
      // Le convoi a sa propre route : ni spawner, ni limite de zone, ni
      // amarrage. La destination EST la contrainte, comme le parcours l'est
      // en course. Laisser l'amarrage actif terminerait la livraison au
      // premier passage près de la station de départ.
      this._towing(dt);
      this._pendingBlasts(dt);
      this._collisions(dt);
      this._convoiUpdate(dt);
    } else {
      this._towing(dt);
      this.spawn.update(dt, this);
      this._pendingBlasts(dt);
      this._collisions(dt);
      this._boundary(dt);
      this._docking(dt);
      this._tutorial(dt);
    }

    // --- suivi de run -----------------------------------------------------
    const dStation = Math.hypot(p.x, p.y);
    this.run.maxDist = Math.max(this.run.maxDist, dStation);
    this.run.cargoValue = this.cargo.value;
    if (this.valuePulse > 0) this.valuePulse -= dt;

    // --- ambiance ---------------------------------------------------------
    const threat = clamp(
      this.cargo.value / 2200 + this.chasedBy * 0.28 + (1 - p.hpRatio) * 0.35 + dStation / 4200,
      0, 1);
    this.audio.setIntensity(threat);

    this.cam.follow(p, dt);
    this.particles.update(dt);

    if (!p.alive) this._die();
  }

  // -------------------------------------------------------------------------
  _collect(it) {
    if (!this.cargo.add(it)) return;
    // Chaque objet compte, même le plus modeste : c'est le volume qui fait
    // monter, pas un geste isolé.
    if (this.xp) {
      this.xp.grant(it.res === 'artifact' ? XP.pickupRare : XP.pickup, 'pickup');
    }
    const i = this.loot.indexOf(it);
    if (i >= 0) this.loot.splice(i, 1);

    this.run.itemsCollected++;
    if (!this.run.biggestItem || it.value > this.run.biggestItem.value) this.run.biggestItem = it;

    const res = RESOURCES[it.res];
    this.particles.spark(it.x, it.y, it.color, 10, 150, 0.45, 2);
    this.particles.ring(it.x, it.y, it.color, it.r * 1.4, 0.35, 2);
    this.particles.text(it.x, it.y - it.r, `+${fmtNum(it.value)}`, it.color, 13 + res.tier * 2);
    this.valuePulse = 0.35;

    if (it.vol >= 16 || res.tier >= 3) {
      this.audio.bigPickup();
      // Plus la prise est grosse ou rare, plus il y a de voix qui crient.
      const level = res.tier >= 4 ? 2 : (res.tier >= 3 || it.vol >= 26) ? 1 : 0;
      this.audio.cheer(level);
      this.cam.addShake(res.tier >= 3 ? 3 : 2);
      this.vibrate(res.tier >= 4 ? [20, 40, 20] : 18);
      if (res.tier >= 4) {
        const resName = t('res.' + it.res, null, res.name).toUpperCase();
        this.hud.flash(`${it.name.toUpperCase()} · ${resName}`, it.color, 1.4);
      }
    } else {
      this.audio.pickup(res.tier);
    }

    if (this.cargo.isFull) this.hud.flash(t('hud.cargoFull'), COLORS.hot, 1.2);
  }

  // --- consommables (§13 : un avantage net, payé cher) --------------------
  /**
   * Déclenche un objet à usage unique. Renvoie false si on n'en a pas, si la
   * partie n'est pas en cours, ou si un usage est déjà en train de jouer.
   */
  useConsumable(id) {
    if (this.state !== STATE.PLAYING || !this.player.alive) return false;
    const c = CONSUMABLE_BY_ID[id];
    if (!c || !this.economy.spendConsumable(id)) {
      this.audio.deny();
      return false;
    }

    const p = this.player;
    if (id === 'nitro') {
      p.boost = c.duration;
      p.boostMul = c.speedMul;
      p.boostRelief = c.ignoreMass;
      // Une poussée immédiate : l'effet doit se sentir à l'instant de l'appui.
      const a = p.heading;
      p.vx += Math.cos(a) * 190;
      p.vy += Math.sin(a) * 190;
      this.audio.nitro();
      this.cam.addShake(5);
      this.particles.ring(p.x, p.y, c.color, 60, 0.4, 3);
      this.hud.flash(t('item.nitro.name'), c.color, 1.1);
      this.vibrate(35);

    } else if (id === 'decoy') {
      this.decoyTime = c.duration;
      // Neutralisées ET repoussées d'emblée : celles déjà collées à la coque
      // doivent décoller tout de suite, pas dans trois secondes.
      for (const m of this.mines) {
        const d = distance(m.x, m.y, p.x, p.y);
        if (d >= c.radius) continue;
        m.armed = c.duration;
        const f = (1 - d / c.radius) * 260;
        m.vx += ((m.x - p.x) / (d || 1)) * f;
        m.vy += ((m.y - p.y) / (d || 1)) * f;
      }
      // Et les drones perdent ta trace.
      for (const d of this.drones) {
        if (distance(d.x, d.y, p.x, p.y) < c.breakLock) {
          d.state = 'patrol';
          d.rest = c.duration;
          d.chaseTime = 0;
        }
      }
      this.audio.decoy();
      this.particles.ring(p.x, p.y, c.color, c.radius * 0.5, 0.9, 3);
      this.hud.flash(t('item.decoy.name'), c.color, 1.3);
      this.vibrate([20, 40, 20]);

    } else if (id === 'repulse') {
      this.souffler(c, t('item.repulse.name'), 11);
    }

    return true;
  }

  /** Jeter l'objet le moins rentable pour faire de la place. */
  purge() {
    if (this.state !== STATE.PLAYING) return;
    const it = this.cargo.worstItem();
    if (!it) return;
    this.cargo.remove(it);
    const p = this.player;
    const a = p.heading + Math.PI + rand(Math.random, -0.4, 0.4);
    it.x = p.x + Math.cos(a) * (p.stats.r + it.r + 6);
    it.y = p.y + Math.sin(a) * (p.stats.r + it.r + 6);
    it.vx = Math.cos(a) * 190 + p.vx * 0.4;
    it.vy = Math.sin(a) * 190 + p.vy * 0.4;
    it.beamed = 1.2;   // grâce : ne le reprend pas immédiatement
    this.loot.push(it);
    this.run.purged++;
    this.audio.full();
    this.particles.text(p.x, p.y - 24, `-${fmtNum(it.value)}`, COLORS.dim, 12);
  }

  // -------------------------------------------------------------------------
  _collisions(dt) {
    const p = this.player;
    const pr = p.stats.r;

    // Astéroïdes
    for (const a of this.asteroids) {
      const dx = a.x - p.x, dy = a.y - p.y;
      const d = Math.hypot(dx, dy);
      const min = a.r + pr;
      if (d >= min) continue;
      const nx = dx / (d || 1), ny = dy / (d || 1);
      const rel = Math.hypot(p.vx - a.vx, p.vy - a.vy);
      const dmg = asteroidDamage(rel, a);
      const applied = p.takeDamage(dmg);
      this.run.dmg.asteroid += applied;
      // En convoi, le fret encaisse aussi : c'est LUI qu'on paie a l'arrivee.
      // Un choc serieux seulement — sinon froler un caillou couterait autant
      // qu'une vraie collision.
      if (applied > 0) this.convoi?.abimer('choc');

      // Séparation + rebond
      const overlap = min - d;
      p.x -= nx * overlap * 0.7;
      p.y -= ny * overlap * 0.7;
      const push = Math.min(340, rel * 0.65 + 70);
      p.vx -= nx * push * 0.55;
      p.vy -= ny * push * 0.55;
      a.vx += nx * push * 0.2 * (p.mass / (a.mass + p.mass));
      a.vy += ny * push * 0.2 * (p.mass / (a.mass + p.mass));
      a.hitFlash = 0.15;

      if (applied > 0.5) {
        this.audio.hit(clamp(applied / 22, 0.3, 1.4));
        this.cam.addShake(clamp(applied * 0.35, 2, 12));
        this.particles.spark(p.x + nx * pr, p.y + ny * pr, '#ffffff', 12, 220, 0.4, 2.2);
        this.particles.text(p.x, p.y - pr - 8, `-${Math.round(applied)}`, COLORS.danger, 14);
        this.vibrate(Math.min(80, 20 + applied * 2));
      }
    }

    // Mines : proximité du joueur, ou choc contre un astéroïde (§6.3).
    // On repère d'abord, on fait sauter ensuite : une explosion en chaîne
    // retire des mines du tableau pendant qu'on l'inspecte.
    let toBlow = null;
    for (const m of this.mines) {
      if (m.armed > 0) continue;
      let blow = distance(m.x, m.y, p.x, p.y) < MINE.trigger + pr;
      if (!blow) {
        for (const a of this.asteroids) {
          if (distance(m.x, m.y, a.x, a.y) < a.r + m.r) { blow = true; break; }
        }
      }
      if (blow) (toBlow || (toBlow = [])).push(m);
    }
    if (toBlow) {
      for (const m of toBlow) {
        const i = this.mines.indexOf(m);
        if (i < 0) continue;   // déjà détruite par une chaîne
        this.mines.splice(i, 1);
        // Détruire une mine compte, mais pas en course : elles y sont du
        // décor, et on ne veut pas récompenser le fait de les percuter.
        if (this.xp && !this.race) this.xp.grant(XP.mineKill, 'mineKill');
        this._explode(m.x, m.y, MINE.blastRadius, MINE.damage, 0);
      }
    }

    // Drones : contact
    for (const d of this.drones) {
      if (distance(d.x, d.y, p.x, p.y) < d.r + pr) {
        const applied = p.takeDamage(DRONE.contactDamage);
        this.run.dmg.drone += applied;
        const nx = (d.x - p.x), ny = (d.y - p.y);
        const l = Math.hypot(nx, ny) || 1;
        p.vx -= (nx / l) * 190; p.vy -= (ny / l) * 190;
        d.vx += (nx / l) * 260; d.vy += (ny / l) * 260;
        if (applied > 0) {
          this.audio.hit(0.8);
          this.cam.addShake(5);
          this.particles.spark(p.x, p.y, '#ff9f43', 10, 200, 0.4);
          this.vibrate(30);
        }
      }
    }

    // Projectiles
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      // Les tirs du gardien traversent son propre vaisseau : sans ce test,
      // le canon se tuerait lui-même dès le premier coup.
      if (b.ami) continue;
      if (distance(b.x, b.y, p.x, p.y) < pr + b.r) {
        this.bullets.splice(i, 1);
        const applied = p.takeDamage(DRONE.bulletDamage, true);
        this.run.dmg.bullet += applied;
        if (applied > 0) {
          this.audio.hit(0.5);
          this.cam.addShake(3);
          this.particles.spark(b.x, b.y, '#ff9f43', 8, 170, 0.35);
          this.particles.text(p.x, p.y - pr - 8, `-${Math.round(applied)}`, '#ff9f43', 12);
          this.vibrate(15);
        }
        continue;
      }
      // Les astéroïdes servent de couverture.
      for (const a of this.asteroids) {
        if (distance(b.x, b.y, a.x, a.y) < a.r + b.r) {
          this.bullets.splice(i, 1);
          this.particles.spark(b.x, b.y, '#ff9f43', 5, 120, 0.3);
          break;
        }
      }
    }
  }

  /**
   * Canon de patrouille : tir automatique droit devant, avec surchauffe.
   *
   * Réservé au mode Gardian. En expédition on récupère, on ne se bat pas —
   * c'est ce qui donne au mode son identité, et à la mine tractée sa raison
   * d'exister ailleurs.
   *
   * Le tir est automatique et non déclenché : le jeu se joue à un doigt, et
   * ajouter un bouton sous le pouce reproduirait le défaut des consommables
   * qu'on perdait en manœuvrant. Viser revient à orienter le vaisseau.
   */
  _canonUpdate(dt) {
    const C = GARDIAN.canon;
    const p = this.player;

    // Refroidissement, puis blocage éventuel.
    if (this.canonBloque > 0) {
      this.canonBloque -= dt;
      this.canonChaleur = Math.max(0, this.canonChaleur - C.refroidissement * dt * 2);
      return;
    }
    this.canonChaleur = Math.max(0, this.canonChaleur - C.refroidissement * dt);
    this.canonDelai -= dt;
    if (this.canonDelai > 0) return;

    // Tir MANUEL : rien ne part sans que le joueur l'ait demandé. Le tir
    // automatique décidait à sa place et vidait le combat de son sel —
    // choisir son moment fait partie du jeu.
    if (!this.canonDemande) return;

    this.canonDelai = C.cadence;
    this.canonChaleur += C.chaleurParTir;
    if (this.canonChaleur >= this.canonChaleurMax) {
      this.canonChaleur = this.canonChaleurMax;
      this.canonBloque = C.blocage;
      this.audio.deny();
    }

    // Éventail centré sur le cap : avec 3 balles, une part droit devant et
    // les deux autres l'encadrent. La vitesse du vaisseau est reportée sur
    // les projectiles, sinon tirer en marche arrière donnerait des balles
    // qui semblent reculer.
    const n = C.ballesParSalve;
    for (let i = 0; i < n; i++) {
      const offset = (i - (n - 1) / 2) * C.ecartSalve;
      const a = p.heading + offset + (Math.random() - 0.5) * C.dispersion;
      const b = createBullet(
        p.x + Math.cos(a) * (p.stats.r + 6),
        p.y + Math.sin(a) * (p.stats.r + 6),
        Math.cos(a) * C.vitesse + p.vx * 0.3,
        Math.sin(a) * C.vitesse + p.vy * 0.3,
      );
      b.ami = true;          // ne blesse jamais le joueur
      b.life = C.portee / C.vitesse;
      this.bullets.push(b);
    }
    this.audio.shot?.();
  }

  /**
   * Le joueur appuie ou relâche le bouton de tir.
   *
   * Maintenir enchaîne les salves à la cadence du canon ; relâcher arrête
   * net. C'est ce qui permet de tirer par rafales courtes pour ménager la
   * chaleur, au lieu de subir un tir continu.
   */
  setFiring(on) {
    this.canonDemande = !!on;
  }

  /**
   * Coupe l'alimentation du rayon tracteur un court instant.
   *
   * Le rayon est automatique — c'est ce qui rend le jeu jouable à un doigt —
   * mais il attire aussi les mines, et sa force est ce qu'on améliore. Un
   * joueur qui montait son rayon happait donc les mines de plus loin et plus
   * fort : il payait pour aggraver son problème, sans aucun geste pour s'en
   * sortir. Ce bouton est ce geste.
   *
   * Il lâche TOUT, butin compris. C'est ce qui en fait une décision plutôt
   * qu'un bouton gratuit qu'on martèlerait en permanence.
   */
  /**
   * Un drone vient d'être détruit : effets, et prime s'il était recherché.
   *
   * Un seul point de passage pour les deux façons de mourir — le canon et le
   * souffle d'une mine. Chacun avait sa propre version de ce code, et le
   * pirate aurait été oublié dans l'une des deux : abattu à la mine, il
   * n'aurait rien rapporté.
   */
  _droneAbattu(d) {
    this.particles.debrisBurst(d.x, d.y, '#ff9f43', 10);
    if (!d.chasse) {
      this.particles.text(d.x, d.y, t('hud.droneDown'), '#ff7a3d', 11);
      return;
    }
    // C'était la cible recherchée.
    const bilan = this.chasse?.encaisser();
    if (!bilan) return;
    this.economy.credits += bilan.prime;
    if (this.xp) this.xp.grant(bilan.xp, 'chasse');
    this.save.save();
    // Il lâche sa cargaison : de quoi rentrer les mains pleines, et une
    // raison d'avoir gardé de la place dans la soute.
    this.run.cargoValue += bilan.butinValeur;
    this.particles.debrisBurst(d.x, d.y, COLORS.accent, 24);
    this.particles.text(d.x, d.y, `+${fmtNum(bilan.prime)} ¤`, COLORS.accent, 16);
    this.audio.buy();
    this.vibrate([60, 40, 60, 40, 90]);
    this.stats.track('chasse_kill', { nom: bilan.nom, prime: bilan.prime });
    this.onChasseAbattue?.(bilan);
  }

  /**
   * Le souffle : tout ce qui est proche est repoussé.
   *
   * Partagé par le consommable REPULSE (puissant, payant) et la capacité de
   * coque (gratuite, moitié moins forte). Un seul chemin pour les deux :
   * deux copies auraient divergé au premier réglage.
   *
   * @param c      { radius, force, beamPause, color, degats? }
   * @param nom    ce qui s'affiche au HUD
   * @param shake  secousse de caméra
   */
  souffler(c, nom, shake = 11) {
    const p = this.player;
    this.beamPause = c.beamPause;
    const push = (o, scale) => {
      const d = distance(o.x, o.y, p.x, p.y);
      if (d > c.radius) return;
      const f = (1 - d / c.radius) * c.force * scale / Math.max(1, o.mass || 1);
      o.vx += ((o.x - p.x) / (d || 1)) * f;
      o.vy += ((o.y - p.y) / (d || 1)) * f;
    };
    for (const o of this.loot) push(o, 1);
    for (const o of this.asteroids) push(o, 0.55);
    for (const o of this.mines) push(o, 1.4);
    for (const o of this.drones) push(o, 1.1);

    // Dégâts aux drones, si la capacité en inflige : le souffle de coque
    // doit pouvoir DÉGAGER, pas seulement bousculer.
    if (c.degats) {
      for (let i = this.drones.length - 1; i >= 0; i--) {
        const d = this.drones[i];
        if (distance(d.x, d.y, p.x, p.y) > c.radius) continue;
        d.hp = (d.hp || 0) - c.degats;
        if (d.hp <= 0) this._droneAbattu(d);
      }
    }

    // Les projectiles en vol sont balayés eux aussi.
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      if (distance(this.bullets[i].x, this.bullets[i].y, p.x, p.y) < c.radius * 0.7) {
        this.bullets.splice(i, 1);
      }
    }
    const teinte = c.color || COLORS.hot;
    this.audio.repulse();
    this.cam.addShake(shake);
    this.particles.ring(p.x, p.y, teinte, c.radius * 0.42, 0.75, 5);
    this.particles.spark(p.x, p.y, teinte, 26, 420, 0.6, 2.5);
    if (nom) this.hud.flash(nom, teinte, 1.3);
    this.vibrate([40, 30, 60]);
  }

  /**
   * Le souffle de coque : gratuit, rechargeable, toujours disponible.
   *
   * @returns true s'il a été déclenché, false s'il recharge encore
   */
  souffleCoque() {
    if (this.state !== STATE.PLAYING) return false;
    if (this.souffleReste > 0) return false;
    this.souffleReste = SOUFFLE.recharge;
    this.souffler(SOUFFLE, t('hud.souffle'), 8);
    return true;
  }

  couperRayon() {
    if (this.state !== STATE.PLAYING) return false;
    if (this.tractor.coupe > 0) return false;      // déjà coupé
    if (this.player.stats.beamRange <= 0) return false;  // vaisseau sans rayon
    // Le rayon est déjà coupé d'office en course et en patrouille : la
    // commande n'a rien à couper. Le HORNET a bien un rayon dans sa fiche,
    // mais il ne s'allume pas sur un parcours.
    if (this.race || this.gardian?.actif) return false;
    this.tractor.couper();
    this.vibrate(18);
    return true;
  }

  /** Impacts des tirs amis sur les hostiles. */
  _canonImpacts() {
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      if (!b.ami) continue;

      let touche = false;
      // Drones : ils encaissent selon leur endurance de vague.
      for (let j = this.drones.length - 1; j >= 0; j--) {
        const d = this.drones[j];
        if (distance(b.x, b.y, d.x, d.y) > d.r + b.r) continue;
        d.hp -= GARDIAN.canon.degats * (this.canonDegatsMul || 1);
        d.hitFlash = 0.12;
        touche = true;
        if (d.hp <= 0) {
          this.drones.splice(j, 1);
          this._droneAbattu(d);
          this.gardian?.compterKill('drone');
        } else {
          this.particles.spark(b.x, b.y, '#ffcc00', 5, 140, 0.25);
        }
        break;
      }
      // Mines : un seul coup les fait sauter, et le souffle enchaîne.
      if (!touche) {
        for (let j = this.mines.length - 1; j >= 0; j--) {
          const m = this.mines[j];
          if (distance(b.x, b.y, m.x, m.y) > m.r + b.r) continue;
          this.mines.splice(j, 1);
          this.gardian?.compterKill('mine');
          this.pendingBlasts.push({
            x: m.x, y: m.y, radius: MINE.blastRadius, damage: MINE.damage,
            depth: 1, delay: 0,
          });
          touche = true;
          break;
        }
      }
      if (touche) this.bullets.splice(i, 1);
    }
  }

  _explode(x, y, radius, damage, depth) {
    const p = this.player;
    this.audio.explode();
    this.particles.ring(x, y, COLORS.danger, radius * 0.55, 0.55, 4);
    this.particles.spark(x, y, '#ffcc00', 24, 380, 0.7, 3);
    this.particles.debrisBurst(x, y, '#ff4d6d', 14);
    this.cam.addShake(14);

    const d = distance(x, y, p.x, p.y);
    if (d < radius) {
      const falloff = 1 - d / radius;
      const applied = p.takeDamage(damage * falloff, true);
      this.run.dmg.mine += applied;
      // Une mine coute trois fois un choc ordinaire : c'est ce qui rend le
      // contournement du corridor rentable malgre le temps perdu.
      if (applied > 0) this.convoi?.abimer('mine');
      const nx = (p.x - x) / (d || 1), ny = (p.y - y) / (d || 1);
      p.vx += nx * 340 * falloff;
      p.vy += ny * 340 * falloff;
      if (applied > 0) {
        this.particles.text(p.x, p.y - p.stats.r - 8, `-${Math.round(applied)}`, COLORS.danger, 16);
        this.vibrate([25, 30, 45]);
      }
    }

    // Souffle sur le butin
    for (const it of this.loot) {
      const dd = distance(x, y, it.x, it.y);
      if (dd < radius * 1.3) {
        const f = (1 - dd / (radius * 1.3)) * 420 / Math.max(1, it.mass * 0.5);
        it.vx += ((it.x - x) / (dd || 1)) * f;
        it.vy += ((it.y - y) / (dd || 1)) * f;
      }
    }

    // Drones détruits par le souffle
    for (let i = this.drones.length - 1; i >= 0; i--) {
      const dr = this.drones[i];
      if (distance(x, y, dr.x, dr.y) < radius * 0.8) {
        this.drones.splice(i, 1);
        this._droneAbattu(dr);
        if (this.xp) this.xp.grant(XP.droneKill, 'droneKill');
      }
    }

    // Chaîne : différée mais pilotée par la boucle de jeu (pas de setTimeout,
    // sinon ça pourrait exploser pendant la pause).
    if (depth < 3) {
      for (let i = this.mines.length - 1; i >= 0; i--) {
        const m = this.mines[i];
        if (distance(x, y, m.x, m.y) < radius * 0.8) {
          this.mines.splice(i, 1);
          this.pendingBlasts.push({
            x: m.x, y: m.y, radius: radius * 0.9, damage: damage * 0.8,
            depth: depth + 1, delay: 0.11,
          });
        }
      }
    }
  }

  _pendingBlasts(dt) {
    if (!this.pendingBlasts.length) return;
    for (let i = this.pendingBlasts.length - 1; i >= 0; i--) {
      const b = this.pendingBlasts[i];
      b.delay -= dt;
      if (b.delay <= 0) {
        this.pendingBlasts.splice(i, 1);
        this._explode(b.x, b.y, b.radius, b.damage, b.depth);
      }
    }
  }

  /**
   * Remorqueur : assurance achetée d'avance. En panne sèche il part
   * automatiquement, mais il met du temps à arriver — il faut survivre à la
   * dérive pendant ce délai, avec une signature triplée. C'est ce qui en fait
   * un sauvetage tendu et non un bouton « annuler ».
   */
  /**
   * Lance le remorquage après le choix du joueur en panne sèche.
   * @param sponsored true = payé par une publicité, l'assurance n'est pas
   *        consommée. false = remorqueur en réserve.
   */
  callTow({ sponsored = false } = {}) {
    if (!this.player.stranded || this.towDone || this.towEta !== null) return false;
    if (!sponsored && !this.save.data.towing) return false;
    this._towSponsored = sponsored;
    this.towEta = TOWING.delay;
    this.audio.signal();
    this.hud.flash(t('hud.towCalled'), COLORS.station, 2);
    this.vibrate(40);
    return true;
  }

  /**
   * Boucle de course : franchissement des portes, chronomètre, arrivée.
   *
   * Une porte est franchie quand on entre dans son rayon, et seulement la
   * SUIVANTE compte : viser la porte 5 avant la 3 ne sert à rien, ce qui
   * empêche de couper le circuit.
   */
  /**
   * Fait vivre une session Gardian : peuple les vagues, présente le choix.
   *
   * Le système de vagues ne connaît pas le monde du jeu ; c'est ici qu'on
   * traduit ses décisions en mines et en drones réellement posés sur la
   * carte, autour du joueur.
   */
  _gardianUpdate(dt) {
    const restants = this.mines.length + this.drones.length;
    const action = this.gardian.update(dt, restants);

    if (action === 'spawn') {
      const rng = mulberry32((Math.random() * 0xffffffff) >>> 0);
      const { mines, drones } = this.gardian.peupler(rng, this.player.x, this.player.y);
      this.mines.push(...mines);
      this.drones.push(...drones);
      this.audio.alarm?.();
      return;
    }

    if (action === 'decision') {
      // On fige la partie : l'écran de décision doit être un vrai temps
      // d'arrêt, pas une case à cocher pendant qu'un drone approche.
      this.state = STATE.PAUSED;
      this.audio.beam(0);
      this.onGardianChoice?.({
        vagues: this.gardian.vague,
        xpEnJeu: Math.round(this.gardian.xpSession),
        perte: this.gardian.perteSiMort(),
        suivante: this.gardian.apercu(),
      });
    }
  }

  _raceUpdate(dt) {
    const r = this.race;
    if (!r || r.finished) return;
    const p = this.player;

    // La dernière course : le décor s'effondre pendant qu'on pilote.
    if (this.ouverture.active) this._ouvertureUpdate(dt);

    // --- décompte ---------------------------------------------------------
    if (r.countdown > 0) {
      r.countdown -= dt;
      const reste = Math.ceil(r.countdown);
      if (reste !== r._lastBip) {
        r._lastBip = reste;
        this.audio.countdown(reste <= 0);
        this.vibrate(reste <= 0 ? [50] : 20);
      }
      // Le vaisseau reste immobile : partir avant le signal n'avantage
      // personne, et le chronomètre ne tourne pas encore.
      p.vx = 0; p.vy = 0;
      if (r.countdown <= 0) {
        r.countdown = 0;
        this.hud.flash(t('race.go'), COLORS.accent, 0.8);
      }
      return;
    }

    r.time += dt;
    r.maxSpeed = Math.max(r.maxSpeed, p.speed);

    // Tracé du fantôme, échantillonné à 10 Hz : assez pour rejouer un tracé
    // lisible, six fois plus léger qu'un point par frame.
    r._ghostAcc += dt;
    if (r._ghostAcc >= 0.1) {
      r._ghostAcc -= 0.1;
      r.ghost.push([
        Math.round(p.x), Math.round(p.y), Math.round(p.heading * 100) / 100,
      ]);
    }

    // --- fantôme ----------------------------------------------------------
    if (r.rival) this._updateRival(r, dt);

    const porte = r.course.gates[r.gate];
    if (porte && distance(p.x, p.y, porte.x, porte.y) <= porte.r) {
      r.gateTimes.push(Math.round(r.time * 1000) / 1000);
      r.gate++;
      this.audio.signal();
      this.particles.ring(porte.x, porte.y, COLORS.accent, porte.r, 0.4, 3);
      this.vibrate(25);

      // La dernière course : c'est une porte qui déclenche l'onde, et non un
      // chrono — le joueur doit s'être installé, confiant, dans sa course.
      if (this.ouverture.active && this.ouverture.porteFranchie(r.gate)) {
        this.audio.stopMusic();
        // Le BRUIT d'abord, l'image ensuite : c'est l'ordre qui fait peur.
        this.audio.alarm();
        this.vibrate([90, 40, 90]);
        this.hud.flash(t('camp.onde.bruit'), COLORS.hostile, 1.5);
        return;                // pas de fin de course pendant la scène
      }

      if (r.gate >= r.course.gates.length) { this._raceFinish(); return; }
      if (r.gate === r.course.gates.length - 1) {
        this.hud.flash(t('race.lastGate'), COLORS.accent, 1.4);
      }
    }

    // Filet de sécurité : un joueur qui renonce en vol ne reste pas coincé.
    if (r.time > RACE.timeLimit) this._raceFinish({ timeout: true });
  }

  /**
   * Avance le fantôme sur son tracé enregistré.
   *
   * Les points sont espacés de 100 ms : on interpole entre les deux plus
   * proches, sinon l'adversaire avancerait par saccades bien visibles.
   */
  _updateRival(r, dt) {
    const g = r.rival;
    g.time = (g.time || 0) + dt;
    const i = g.time * 10;             // 10 points par seconde
    const a = Math.floor(i);
    const b = a + 1;
    const pts = g.points;

    if (b >= pts.length) {
      // Le fantôme a fini son tour : il disparaît plutôt que de rester figé
      // sur la ligne d'arrivée, ce qui serait trompeur.
      g.visible = false;
      return;
    }
    const f = i - a;
    g.x = pts[a][0] + (pts[b][0] - pts[a][0]) * f;
    g.y = pts[a][1] + (pts[b][1] - pts[a][1]) * f;
    // Cap : on interpole par le chemin le plus court, sinon le vaisseau
    // pivote d'un tour complet en passant par ±π.
    let d = pts[b][2] - pts[a][2];
    while (d > Math.PI) d -= TAU;
    while (d < -Math.PI) d += TAU;
    g.heading = pts[a][2] + d * f;
    g.visible = true;

    // Écart au joueur, en secondes : c'est l'information qui compte, pas la
    // distance. Positif = le joueur est devant.
    const p = this.player;
    const porteJoueur = r.gate;
    const tempsRival = this._rivalGateTime(r, porteJoueur);
    r.delta = tempsRival !== null ? tempsRival - r.time : null;
  }

  /** À quel moment le fantôme avait-il franchi cette porte ? */
  _rivalGateTime(r, gate) {
    const rec = (this.save.data.races || {})[r.id];
    if (!rec || !Array.isArray(rec.gateTimes)) return null;
    return gate > 0 ? rec.gateTimes[gate - 1] ?? null : null;
  }

  /** Arrivée : palier atteint, récompense, meilleur temps. */
  /**
   * La dernière course : fait avancer la scène et traduit ses évènements en
   * secousses, en sons et en fin de course.
   *
   * Le joueur garde les commandes pendant tout l'effondrement. Il ne peut
   * pas s'en sortir — l'onde va 520 u/s, le HORNET 300 — mais il pilote
   * jusqu'au dernier instant. C'est la différence entre subir une cinématique
   * et traverser une catastrophe.
   */
  _ouvertureUpdate(dt) {
    const e = this.ouverture.update(dt);
    if (!e) return;

    if (e.type === 'vague') {
      // Chaque vague secoue plus fort que la précédente : l'effondrement
      // s'accélère, et le joueur le sent dans ses mains avant de le lire.
      this.cam.addShake(e.vague.secousse);
      this.vibrate([40, 30, 70]);
      this.audio.alarm();

      // LES AUTRES COUREURS EXPLOSENT. Sans ça ils disparaissaient en
      // silence d'une image à l'autre — on ne comprenait pas qu'ils venaient
      // de mourir. C'est le moment où la course devient une catastrophe.
      const C = OUVERTURE.coureurs;
      if (C) {
        const avant = e.index === 0 ? C.n : (C.survivants[e.index - 1] ?? C.n);
        const apres = C.survivants[Math.min(e.index, C.survivants.length - 1)] ?? 0;
        const perdus = Math.max(0, avant - apres);
        const p = this.player;
        const rng = mulberry32(5150 + e.index);
        for (let i = 0; i < perdus; i++) {
          // Autour du joueur : les coureurs suivent le même tracé que lui, et
          // seuls ceux qu'il peut VOIR comptent — une explosion hors champ
          // ne raconte rien.
          const a = rng() * TAU;
          const d = 220 + rng() * 420;
          const x = p.x + Math.cos(a) * d;
          const y = p.y + Math.sin(a) * d;
          this.particles.spark(x, y, C.reacteur, 30, 520, 0.85, 3);
          this.particles.ring(x, y, COLORS.hostile, 70, 0.6, 4);
        }
        if (perdus > 0) this.audio.explode();
      }

      const messages = ['camp.onde.v1', 'camp.onde.v2', 'camp.onde.v3'];
      this.hud.flash(t(messages[e.index] || messages[2]), COLORS.hostile, 1.8);
      return;
    }

    if (e.type === 'prise') {
      // Le blanc. Les commandes ne répondent plus.
      this.cam.addShake(26);
      this.vibrate([200]);
      this.audio.beam(0);
      return;
    }

    if (e.type === 'fini') {
      // La course ne se « termine » pas : elle est interrompue. On passe par
      // _raceFinish avec le drapeau d'ouverture pour que l'écran de résultat
      // parle de survie et non de chronomètre.
      this._raceFinish({ ouverture: true });
    }
  }

  _raceFinish({ timeout = false, ouverture = false } = {}) {
    const r = this.race;
    if (r.finished) return;
    r.finished = true;

    const temps = Math.round(r.time * 1000) / 1000;
    const palier = timeout ? null : tierFor(temps, r.kind);

    // Meilleur temps conservé par parcours. La récompense n'est versée que
    // sur une AMÉLIORATION de palier : on rejoue autant qu'on veut pour
    // gratter des dixièmes, jamais pour accumuler des crédits.
    const anciens = this.save.data.races || (this.save.data.races = {});
    const avant = anciens[r.id];
    const record = !timeout && (!avant || temps < avant.time);
    let gain = 0;

    if (!timeout && palier) {
      const dejaVerse = (avant && avant.credits) || 0;
      gain = Math.max(0, palier.credits - dejaVerse);
      if (gain > 0) this.economy.credits += gain;
    }

    if (record) {
      anciens[r.id] = {
        time: temps,
        tier: palier ? palier.name : null,
        credits: Math.max(palier ? palier.credits : 0, (avant && avant.credits) || 0),
        gateTimes: r.gateTimes,
        ship: this.save.data.ship,
        at: Date.now(),
        // Le tracé du meilleur tour, rejoué à la tentative suivante. C'est
        // ce qui transforme une course solo en compétition contre soi-même.
        // ~11 Ko pour une minute : on ne garde que le meilleur, jamais tous.
        ghost: r.ghost,
      };
    }

    const st = this.save.data.raceStats
      || (this.save.data.raceStats = { runs: 0, gold: 0, silver: 0, bronze: 0 });
    st.runs++;
    if (palier) {
      const k = { or: 'gold', argent: 'silver', bronze: 'bronze' }[palier.name];
      if (k) st[k]++;
    }
    this.save.save();

    this.state = STATE.RESULT;
    this.audio.stopMusic();
    this.audio.beam(0);
    if (palier) { this.audio.dock(); this.audio.cheer(palier.name === 'or' ? 2 : 1); }
    else this.audio.deny();

    // XP de course : terminer compte, le palier compte davantage. Contrairement
    // aux crédits, elle est versée à CHAQUE tentative — c'est le temps passé
    // qui progresse, pas seulement le record.
    let gainXp = 0;
    if (this.xp && !timeout) {
      gainXp = this.xp.grant(
        XP.raceFinish + (palier ? (XP.raceTier[palier.name] || 0) : 0),
        'race',
      ).gained;
    }

    this.onRaceResult && this.onRaceResult({
      kind: r.kind, id: r.id, time: temps, timeout, xp: gainXp,
      // `finished` : la course a-t-elle été MENÉE À SON TERME ?
      //
      // Les objectifs d'histoire « courir » et « courirSous » le testent, et
      // le bilan ne le portait pas : mesuré, ils renvoyaient false même sur
      // une course gagnée. Toute étape les utilisant aurait été impossible à
      // réussir. Aucune des six actuelles ne s'en sert — la faute attendait
      // la septième.
      //
      // `timeout` marque l'abandon sur la limite de temps ; `ouverture`, la
      // course que l'onde interrompt. Ni l'une ni l'autre n'est une arrivée.
      finished: !timeout && !ouverture,
      ouverture,
      tier: palier, credits: gain, record,
      previous: avant ? avant.time : null,
      gateTimes: r.gateTimes, gates: r.course.gates.length,
      maxSpeed: Math.round(r.maxSpeed), collisions: r.collisions,
      ghost: r.ghost,
    });
  }

  _towing(dt) {
    if (!this.player.stranded || this.towDone) return;

    // Panne sèche : on propose UNE fois les options du joueur (§4 du plan
    // pub) — remorquage sponsorisé, remorqueur en réserve, ou abandon. Le
    // remorquage ne part plus tout seul : regarder une publicité est une
    // décision, et l'assurance mérite d'être dépensée sciemment.
    if (this.towEta === null && !this._towAsked) {
      this._towAsked = true;
      if (this.onStranded) {
        this.onStranded({
          reserve: !!this.save.data.towing,
          cargoValue: Math.round(this.cargo.value),
        });
        return;
      }
    }

    if (this.towEta === null) {
      if (!this.save.data.towing) return;          // pas d'assurance : on dérive
      this.towEta = TOWING.delay;
      this.audio.signal();
      this.hud.flash(t('hud.towCalled'), COLORS.station, 2);
      this.vibrate(40);
      return;
    }

    this.towEta -= dt;
    if (this.towEta > 0) return;

    // Arrivée : l'assurance est consommée et le sauvetage prélève sa part.
    this.towDone = true;
    this.save.data.towing = false;
    this.save.save();
    this.audio.dock();
    this.hud.flash(t('hud.towArrived'), COLORS.accent, 2);
    this.particles.ring(this.player.x, this.player.y, COLORS.station, 130, 1, 5);
    this._extract({ towed: true });
  }

  _boundary(dt) {
    const p = this.player;
    const d = Math.hypot(p.x, p.y);
    if (d > WORLD.hardLimit) {
      const applied = p.takeDamage(WORLD.outOfBoundsDps * dt, true);
      this.run.dmg.oob += applied;
      if (applied > 0 && Math.random() < 0.25) {
        this.particles.spark(p.x, p.y, COLORS.danger, 4, 90, 0.4);
      }
      // Poussée de retour : on ne peut pas s'échapper indéfiniment.
      p.vx -= (p.x / d) * 220 * dt;
      p.vy -= (p.y / d) * 220 * dt;
    }
  }

  _docking(dt) {
    const p = this.player;
    const d = Math.hypot(p.x, p.y);
    if (d > WORLD.stationRadius) {
      this.dockTimer = 0;
      this.dockPrompt = false;
      this.canDock = true;   // il faut d'abord quitter la station
      return;
    }
    // Sans ce verrou, hésiter au décollage déclenche une extraction à vide.
    if (!this.canDock) return;

    // FREIN D'APPROCHE : la station ralentit ce qui entre dans sa zone.
    //
    // Sans lui, un joueur qui rentrait sans lâcher le stick TRAVERSAIT sans
    // jamais s'amarrer : moins d'une seconde de traversée à 265 u/s, pour
    // 0,35 s d'immobilité requise. Le message « RALENTIS » n'avait pas le
    // temps d'être lu, et le problème EMPIRAIT avec les améliorations de
    // moteur — plus on progressait, plus rentrer devenait difficile.
    //
    // Le frein agit sur la vitesse EXCÉDENTAIRE seulement : arriver posément
    // ne change rien, foncer se fait cueillir par les amarres. C'est aussi
    // ce que ferait une vraie station.
    // LES AMARRES SAISISSENT LE VAISSEAU dès qu'il entre dans la zone.
    //
    // Un seuil de vitesse ne marchait pas. Le joueur qui rentre garde le
    // doigt sur le stick : il traversait la zone à 265 u/s sans jamais
    // s'amarrer, et le message « RALENTIS » n'avait pas le temps d'être lu.
    // Freiner ne suffisait pas non plus — il réaccélérait entre deux images,
    // le chrono d'amarrage montait à 0,03 s puis retombait, indéfiniment.
    //
    // La station capture donc, au lieu d'exiger. C'est aussi ce que ferait un
    // vrai poste d'amarrage : on n'attend pas du cargo qu'il se pose au
    // millimètre, on l'attrape et on le ralentit.
    //
    // Le geste de rentrer redevient ce qu'il doit être : viser la station.
    // Pas se garer.
    if (p.speed > WORLD.dockSpeed) {
      const k = Math.exp(-WORLD.dockBrake * dt);
      p.vx *= k; p.vy *= k;
      // Le chrono court PENDANT la capture : arriver vite coûte le temps du
      // freinage, rien de plus.
      this.dockPrompt = true;   // le HUD affiche « RALENTIS »
    } else {
      this.dockPrompt = false;
    }
    this.dockTimer += dt;
    if (this.dockTimer > 0.12) {
      this.particles.ring(p.x, p.y, COLORS.station, 26 + Math.sin(this.time * 8) * 6, 0.25, 2);
    }
    if (this.dockTimer >= WORLD.dockTime) this._extract();
  }

  // -------------------------------------------------------------------------
  _extract({ towed = false } = {}) {
    // Une run ne se termine qu'une fois. L'extraction est atteignable par
    // deux chemins — l'amarrage et le remorquage — et rien n'empêchait le
    // second de repasser derrière le premier. Les vraies données du 31 août
    // portent la trace : deux « run_end » identiques à une seconde d'écart,
    // qui faussaient le taux de survie et le compte des extractions.
    if (this.runFinie) return;
    this.runFinie = true;

    // Le carburant restant est reporté d'une expédition à l'autre : c'est ce
    // qui fait qu'on peut partir à sec et devoir surveiller sa réserve.
    this.economy.fuel = this.player.fuel;
    // La coque aussi : les bosses rapportées se paient au garage.
    this.economy.setHullRatio(this.player.hpRatio);
    const before = { ...this.save.records };
    this.run.items = [...this.cargo.items];
    this.run.cargoValue = this.cargo.value;
    const score = this.economy.score(this.run);
    const credits = this.economy.sell(this.run, { towed });
    // Statistiques : une run terminée vivant. La distance et la durée disent
    // si l'équilibrage tient ; le nombre d'objets, si la soute est bien
    // dimensionnée.
    this.stats.track('run_end', {
      ok: 1,
      towed: towed ? 1 : 0,
      dist: Math.round(this.run.maxDist || 0),
      secs: Math.round(this.runTime || 0),
      items: this.run.items.length,
      value: Math.round(this.run.cargoValue || 0),
      credits: Math.round(credits),
      ship: this.save.data.ship,
    });
    // XP : l'extraction elle-même, plus une part de ce qu'on a rapporté.
    const gainXp = this.xp
      ? this.xp.grant(XP.extract + credits * XP.perValue, 'extract').gained : 0;

    this.audio.dock();
    // Retour au bercail : la fête est proportionnelle au butin rapporté.
    const joy = this.run.cargoValue > 4000 ? 2 : this.run.cargoValue > 1200 ? 1 : 0;
    setTimeout(() => this.audio.cheer(joy), 260);
    this.cam.addShake(4);
    this.vibrate([30, 40, 60]);
    this.particles.ring(this.player.x, this.player.y, COLORS.accent, 120, 0.9, 5);

    this.state = STATE.RESULT;
    this.audio.stopMusic();
    this.audio.beam(0);

    this.onResult && this.onResult({
      success: true,
      credits,
      score,
      items: this.run.items,
      breakdown: this.economy.breakdown(this.run.items),
      maxDist: this.run.maxDist,
      time: this.runTime,
      purged: this.run.purged,
      newRecords: this._newRecords(before),
      dmg: { ...this.run.dmg },
      cause: this.cause(),
      gross: this.run.gross ?? Math.round(this.run.cargoValue),
      tax: this.run.tax ?? 0,
      towFee: this.run.towFee ?? 0,
      towed,
      fuelUsed: Math.round(this.runFuelStart - this.player.fuel),
      hp: this.player.hpRatio,
      xp: gainXp,
    });
  }

  _die() {
    // Même verrou qu'à l'extraction : mourir pendant une extraction en cours,
    // ou deux collisions dans la même image, ne doit produire qu'une fin.
    if (this.runFinie) return;
    this.runFinie = true;

    // Gardian : la session s'arrête ici et 80 % de l'XP accumulée part en
    // fumée. Le reste du bilan — cargo, épave, réparations — ne s'applique
    // pas : l'État paie, et il n'y avait pas de cargo.
    if (this.gardian?.actif) {
      const bilan = this.gardian.mourir();
      if (this.xp && bilan.perdu > 0) this.xp.forfeit(bilan.perdu);
      this.save.save();
      this.stats.track('gardian_end', {
        ok: 0, vagues: bilan.vagues, xp: bilan.xp, perdu: bilan.perdu,
        mines: this.gardian.minesDetruites, drones: this.gardian.dronesDetruits,
      });
      this.audio.explode();
      this.cam.addShake(24);
      this.vibrate([40, 60, 120]);
      this.state = STATE.RESULT;
      this.onGardianResult?.({ ...bilan, mort: true });
      return;
    }

    // Convoi : le fret part avec le vaisseau. Aucune prime, et le contrat est
    // perdu — c'est ce qui donne son poids au choix de route. En revanche le
    // transporteur reste chez lui : il paie sa propre épave, comme après une
    // expédition ratée, donc le bilan ordinaire s'applique ensuite.
    if (this.convoi?.actif) {
      this.convoi.perdre();
      this.stats.track('convoi_end', {
        contrat: this.convoi.contrat?.id,
        integrite: Math.round(this.convoi.integrite * 100),
        temps: Math.round(this.convoi.temps),
        mort: 1, credits: 0,
      });
      this.lastConvoi = null;
      // Le fret n'est pas du butin : il ne doit rien rapporter à la revente.
      this.cargo.reset(this.cargo.capacity);
    }

    // Le carburant restant est reporté d'une expédition à l'autre : c'est ce
    // qui fait qu'on peut partir à sec et devoir surveiller sa réserve.
    this.economy.fuel = this.player.fuel;
    // Épave : la coque tombe à zéro et la remise en état est majorée. On
    // repart tout de même avec le minimum garanti — mourir coûte cher, mais
    // n'enferme jamais le joueur dehors.
    this.save.data.wrecked = true;
    this.economy.setHullRatio(0);
    const before = { ...this.save.records };
    this.run.items = [...this.cargo.items];
    this.run.cargoValue = this.cargo.value;
    const score = this.economy.score(this.run);
    // Statistiques : où et quand on meurt. C'est le chiffre qui dira si le
    // jeu est trop dur — et à quelle distance les joueurs décrochent.
    this.stats.track('run_end', {
      ok: 0,
      dist: Math.round(this.run.maxDist || 0),
      secs: Math.round(this.runTime || 0),
      items: this.run.items.length,
      value: Math.round(this.run.cargoValue || 0),
      ship: this.save.data.ship,
    });
    this.economy.die(this.run);

    const p = this.player;
    this.audio.explode();
    this.cam.addShake(24);
    this.vibrate([60, 50, 120]);
    this.particles.debrisBurst(p.x, p.y, COLORS.accent, 26);
    this.particles.ring(p.x, p.y, '#ffffff', 90, 0.7, 5);
    this.particles.spark(p.x, p.y, '#ff4d6d', 30, 420, 0.9, 3);

    this.state = STATE.RESULT;
    this.audio.stopMusic();
    this.audio.beam(0);

    this.onResult && this.onResult({
      success: false,
      credits: 0,
      lost: Math.round(this.run.cargoValue),
      score,
      items: this.run.items,
      breakdown: this.economy.breakdown(this.run.items),
      maxDist: this.run.maxDist,
      time: this.runTime,
      purged: this.run.purged,
      newRecords: this._newRecords(before),
      dmg: { ...this.run.dmg },
      cause: this.cause(),
      gross: this.run.gross ?? Math.round(this.run.cargoValue),
      tax: this.run.tax ?? 0,
      towFee: this.run.towFee ?? 0,
      fuelUsed: Math.round(this.runFuelStart - this.player.fuel),
      hp: 0,
    });
  }

  /** Source de dégâts dominante — « cause de mort » pour les analytics (§43). */
  cause() {
    const d = this.run.dmg;
    let best = 'aucune', v = 0;
    for (const k of Object.keys(d)) if (d[k] > v) { v = d[k]; best = k; }
    return best;
  }

  /** Renvoie des clés i18n : l'écran de résultat les traduit à l'affichage. */
  _newRecords(before) {
    const now = this.save.records;
    const out = [];
    if (now.bestRun > before.bestRun) out.push('rec.best');
    if (now.longestDist > before.longestDist) out.push('rec.dist');
    if (now.mostItems > before.mostItems) out.push('rec.items');
    if (now.biggestItem > before.biggestItem) out.push('rec.biggest');
    if (now.bestStreak > before.bestStreak) out.push('rec.streak');
    return out;
  }

  // -------------------------------------------------------------------------
  _tutorial(dt) {
    // Les leçons priment : quand une s'affiche, le jeu est en pause et rien
    // d'autre ne doit avancer.
    this._lessons();
    if (this.tutorialStep < 0) return;
    const step = TUTORIAL[this.tutorialStep];
    if (!step) return;
    this.tutorialText = t('tut.' + step.id);
    this.tutorialAlpha = Math.min(1, this.tutorialAlpha + dt * 2);

    let done = false;
    switch (step.id) {
      case 'move': done = this.movedDist > 260; break;
      case 'collect': done = this.run.itemsCollected >= 1; break;
      case 'cargo': done = this.cargo.loadRatio > 0.28 || this.run.itemsCollected >= 5; break;
      case 'return': done = false; break;   // se termine à l'extraction
      // Deuxième expédition : on nomme ce que le joueur voit déjà à l'écran.
      case 'gauges': done = this.runTime > 7; break;
      case 'value': done = this.run.itemsCollected >= 2; break;
      case 'fuel': done = this.runTime > 26 || this.cargo.loadRatio > 0.4; break;
      case 'return2': done = false; break;
    }
    if (done) {
      this.tutorialStep++;
      this.tutorialAlpha = 0;
      // On ne passe pas à l'expédition suivante en cours de route : les
      // étapes marquées `run: 2` attendent la deuxième sortie.
      const suivante = TUTORIAL[this.tutorialStep];
      if (!suivante || suivante.run !== this._tutorialRun) {
        this.tutorialStep = -1;
        this.tutorialText = null;
      }
    }
  }

  /**
   * Leçons en arrêt sur image : la PREMIÈRE fois qu'un danger apparaît, le
   * jeu se met en pause et l'explique. Le joueur reprend quand il a lu.
   *
   * Un message qui défile pendant qu'une mine fonce sur soi n'est pas lu —
   * c'est justement le moment où l'on regarde ailleurs.
   */
  _lessons() {
    if (this.lesson) return;                      // une leçon est déjà à l'écran
    // Aucune leçon en patrouille : on y arrive en connaissant le jeu, et une
    // fenêtre qui gèle l'écran au milieu d'une vague est pire qu'inutile —
    // elle fait perdre l'XP qu'on venait de mettre en jeu.
    if (this.gardian?.actif) return;
    const vues = this.save.data.lessonsSeen || (this.save.data.lessonsSeen = {});
    const p = this.player;

    const declencheurs = {
      // Une mine assez proche pour être vue et comprise comme une menace.
      mine: () => this.mines.some((m) =>
        distance(m.x, m.y, p.x, p.y) < 420),
      drone: () => this.chasedBy > 0,
      signal: () => !!this.spawn.signal,
      cargoFull: () => this.cargo.isFull,
      damage: () => p.hpRatio < 0.8,
      // Le joueur tracte une mine : c'est le moment de lui dire ce qu'il
      // peut en faire, pas quand il en meurt.
      minetow: () => this.tractor.pullingMine,
      garage: () => false,                        // déclenchée à l'extraction
    };

    for (const l of LESSONS) {
      if (vues[l.id]) continue;
      const f = declencheurs[l.id];
      if (!f || !f()) continue;
      this.showLesson(l.id);
      return;
    }
  }

  /**
   * Affiche une leçon et met le jeu en pause. Appelable de l'extérieur : le
   * retour au garage en déclenche une, hors de la boucle de jeu.
   */
  showLesson(id) {
    const l = LESSONS.find((x) => x.id === id);
    if (!l) return false;
    const vues = this.save.data.lessonsSeen || (this.save.data.lessonsSeen = {});
    if (vues[id]) return false;

    this.lesson = l;
    // On ne met en pause QUE si une partie est en cours.
    //
    // La leçon « PASSE AU GARAGE » se déclenche sur l'écran de RÉSULTAT, donc
    // après l'extraction. Elle écrasait alors STATE.RESULT par STATE.PAUSED,
    // et dismissLesson() renvoyait le joueur en PLAYING : il se retrouvait en
    // vol, dans le cercle, avec une run déjà terminée et `canDock` consommé.
    // Plus moyen de rentrer — il fallait abandonner la partie.
    this._lessonPaused = this.state === STATE.PLAYING;
    if (this._lessonPaused) this.state = STATE.PAUSED;
    this.audio.beam(0);
    this.audio.alarm();
    this.vibrate([40, 60, 40]);
    this.onLesson && this.onLesson(l);
    return true;
  }

  /** Le joueur a lu : on note et on reprend. */
  dismissLesson() {
    if (!this.lesson) return;
    const vues = this.save.data.lessonsSeen || (this.save.data.lessonsSeen = {});
    vues[this.lesson.id] = true;
    this.save.save();
    this.lesson = null;
    // On ne reprend QUE si c'est bien la leçon qui avait mis en pause. Sinon
    // une leçon affichée par-dessus l'écran de résultat renvoyait le joueur
    // en vol au lieu du garage.
    if (this._lessonPaused && this.state === STATE.PAUSED) {
      this.state = STATE.PLAYING;
      this.audio.startMusic();
    }
    this._lessonPaused = false;
  }

  markTutorialDone() {
    if (!this.save.data.tutorialDone) {
      this.save.data.tutorialDone = true;
      this.save.save();
    }
  }
}
