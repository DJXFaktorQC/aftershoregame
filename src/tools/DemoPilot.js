// Mode démo : un pilote automatique joue tout seul et enchaîne les runs.
// Sert à montrer le jeu sans y toucher, et aux captures d'écran (§61).
//
// La sauvegarde passe en lecture seule pendant la démo : les parties du
// pilote ne doivent pas fausser les records ni le taux d'extraction, les
// seules données d'équilibrage qui comptent (§45).

import { WORLD, FUEL } from '../config/balance.js';

// Les fonctions d'origine sont mémorisées AU NIVEAU DU MODULE, une seule
// fois. Sans ça, un second startDemo capturait les fonctions déjà remplacées
// par le premier comme « originales » : l'arrêt ne défaisait qu'une couche et
// le pilote restait branché pour toujours, avec son verrou d'écriture — la
// partie du joueur cessait alors d'être enregistrée sans aucun signe.
let session = null;
let origin = null;

export function isDemoActive() { return session !== null; }

/**
 * @param VH  l'objet exposé par main.js
 * @param handOverOnTouch  rendre la main au premier contact. Vrai pour le
 *        mode ?demo (où le joueur peut se croire face à un jeu cassé), faux
 *        quand la démo a été activée volontairement depuis les options.
 */
export function startDemo(VH, { handOverOnTouch = false } = {}) {
  if (session) return session;

  const game = VH.game;
  const input = game.input;
  let next = 0;
  let stopped = false;

  // Première activation seulement : on garde les vraies fonctions du jeu.
  if (!origin) {
    origin = {
      update: input.update,
      onResult: game.onResult,
      readOnly: VH.save.readOnly,
    };
  }
  const originalOnResult = origin.onResult;
  VH.save.readOnly = true;

  const stop = () => {
    if (stopped) return;
    stopped = true;
    if (origin) {
      input.update = origin.update;
      game.onResult = origin.onResult;
      VH.save.readOnly = origin.readOnly;
      origin = null;
    }
    // On ne retire que ce qu'on a posé : sans démo interruptible au toucher,
    // aucun écouteur n'a été enregistré.
    if (handOverOnTouch) {
      window.removeEventListener('pointerdown', onTouch);
      window.removeEventListener('keydown', onTouch);
    }
    session = null;
  };

  const onTouch = () => { if (handOverOnTouch) stop(); };
  if (handOverOnTouch) {
    window.addEventListener('pointerdown', onTouch);
    window.addEventListener('keydown', onTouch);
  }

  // Le pilote écrit directement le vecteur de direction, à la place du stick.
  input.update = function () {
    const t = game.runTime;
    if (t < next) return;
    next = t + 0.12;

    const p = game.player;
    if (!p.stats) return;

    // Marge de carburant pour le retour : sans ce calcul, la démo finissait
    // systématiquement en panne sèche sous le feu des drones.
    const carburantRetour = Math.hypot(p.x, p.y) * 2.6 * FUEL.perUnit;

    const goHome =
      p.fuel < carburantRetour ||
      game.cargo.loadRatio > 0.95 ||
      p.hpRatio < 0.35 ||
      (game.chasedBy >= 2 && game.cargo.loadRatio > 0.7);

    let tx, ty;
    if (goHome) {
      tx = 0; ty = 0;
    } else {
      let best = null, bestScore = -Infinity;
      for (const it of game.loot) {
        const d = Math.hypot(it.x - p.x, it.y - p.y);
        if (d > 900 || !game.cargo.canFit(it)) continue;
        const s = it.value / (1 + d * 0.02);
        if (s > bestScore) { bestScore = s; best = it; }
      }
      if (best) { tx = best.x; ty = best.y; }
      else { tx = Math.cos(t * 0.3) * 700; ty = Math.sin(t * 0.37) * 700; }
      if (Math.hypot(p.x, p.y) > WORLD.softLimit - 200) { tx = 0; ty = 0; }
    }

    const dx = tx - p.x, dy = ty - p.y;
    const d = Math.hypot(dx, dy) || 1;

    if (goHome && d < WORLD.stationRadius) {
      const s = p.speed || 1;
      if (p.speed > WORLD.dockSpeed * 0.7) { this.x = -p.vx / s; this.y = -p.vy / s; }
      else { this.x = 0; this.y = 0; }
      this.power = Math.hypot(this.x, this.y);
      return;
    }

    let sx = dx / d, sy = dy / d;

    // Esquive des deux menaces les plus proches.
    const threats = [];
    const consider = (o, reach, w) => {
      const od = Math.hypot(p.x - o.x, p.y - o.y) || 1;
      const range = reach + (o.r || 0);
      if (od < range) threats.push({ o, od, range, w });
    };
    for (const a of game.asteroids) consider(a, 110, 1);
    for (const m of game.mines) consider(m, 170, 1.6);
    for (const b of game.bullets) consider(b, 70, 1.2);
    threats.sort((a, b) => a.od / a.range - b.od / b.range);
    for (const th of threats.slice(0, 2)) {
      const f = (1 - th.od / th.range) * th.w * 1.9;
      sx += ((p.x - th.o.x) / th.od) * f;
      sy += ((p.y - th.o.y) / th.od) * f;
    }

    const l = Math.hypot(sx, sy) || 1;
    this.x = sx / l;
    this.y = sy / l;
    this.power = 1;
  };

  // Enchaîne les runs : une démo laissée seule doit continuer à tourner.
  game.onResult = (data) => {
    originalOnResult && originalOnResult(data);
    setTimeout(() => { if (!stopped) VH.play(); }, 2500);
  };

  session = { stop };
  VH.play();

  // ?demo&warm=25 : avance la simulation sans rien dessiner. Nécessaire pour
  // les captures (un navigateur sans fenêtre ne produit que quelques frames).
  const warm = Number(new URLSearchParams(location.search).get('warm')) || 0;
  if (warm > 0) {
    const steps = Math.min(60 * 300, Math.round(warm * 60));
    for (let i = 0; i < steps && game.state === 'playing'; i++) game.update(1 / 60, i / 60);
    console.log(`[demo] avance rapide ${warm}s — ` +
      `soute ${Math.round(game.cargo.loadRatio * 100)}%, ` +
      `${game.cargo.count} objets, vie ${Math.round(game.player.hpRatio * 100)}%`);
  }

  return session;
}

/**
 * Arrête la démo. Sûr même si l'état interne a dérivé : si des fonctions
 * d'origine sont encore mémorisées, on les remet en place quoi qu'il arrive.
 */
export function stopDemo(VH) {
  if (session) { session.stop(); return; }
  if (origin && VH) {
    VH.game.input.update = origin.update;
    VH.game.onResult = origin.onResult;
    VH.save.readOnly = origin.readOnly;
    origin = null;
  }
}
