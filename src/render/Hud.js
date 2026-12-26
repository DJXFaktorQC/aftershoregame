// HUD minimaliste (§21) : vie, soute, valeur, distance, signal. Rien d'autre.

import { COLORS, WORLD, FUEL, GARDIAN, LIGNEE_COLORS } from '../config/balance.js';
import { t } from '../config/i18n.js';
import { TAU, clamp, fmtNum, fmtDist } from '../core/util.js';

const MONO = '"Courier New", monospace';
// Hauteur réservée au bouton pause DOM (42 px + marge) — cf. styles.css.
const PAUSE_CLEARANCE = 46;

export class Hud {
  constructor(ctx, view) {
    this.ctx = ctx;
    this.view = view;
    this.msg = null;
    this.msgTime = 0;
    this.msgFade = 0.35;
  }

  flash(text, color = COLORS.accent, dur = 1.4) {
    this.msg = { text, color };
    this.msgTime = dur;
    // Le fondu ne dépend pas de la durée : un message court reste opaque.
    this.msgFade = Math.min(0.35, dur);
  }

  // `time` et non `t` : `t` est la fonction de traduction importée plus haut.
  /**
   * Manette virtuelle. Partagée par le HUD de jeu et celui de course — elle
   * ne s'affichait que dans le premier, donc le cercle disparaissait dès
   * qu'on lançait une course, au moment précis où le mode fixe sert le plus.
   */
  _stick(g) {
    const st = g.input.stick;
    if (!st) return;
    const { ctx } = this;

    const dx = st.cx - st.ox, dy = st.cy - st.oy;
    const dist = Math.min(st.max, Math.hypot(dx, dy)) || 0;
    const ang = Math.atan2(dy, dx);
    // Poussée 0..1 : elle pilote l'intensité de tout le reste, pour que la
    // manette réagisse au geste au lieu d'être un décor.
    const push = dist / st.max;
    const kx = st.ox + Math.cos(ang) * dist;
    const ky = st.oy + Math.sin(ang) * dist;
    const veille = !!st.idle;
    const base = veille ? 0.34 : 1;

    ctx.save();

    // --- socle : anneau de métal encastré ---------------------------------
    const socle = ctx.createRadialGradient(st.ox, st.oy - 6, st.max * 0.25,
      st.ox, st.oy, st.max);
    socle.addColorStop(0, 'rgba(8,20,38,0.42)');
    socle.addColorStop(0.72, 'rgba(6,16,31,0.55)');
    socle.addColorStop(1, 'rgba(3,10,20,0.16)');
    ctx.globalAlpha = base;
    ctx.fillStyle = socle;
    ctx.beginPath(); ctx.arc(st.ox, st.oy, st.max, 0, TAU); ctx.fill();

    // Bord extérieur, plus vif quand on pousse : le contour se « charge ».
    ctx.globalAlpha = base * (0.3 + push * 0.45);
    ctx.strokeStyle = COLORS.station;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(st.ox, st.oy, st.max, 0, TAU); ctx.stroke();

    // Quatre repères cardinaux : ils donnent une échelle au geste.
    ctx.globalAlpha = base * 0.28;
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2;
      const c = Math.cos(a), s2 = Math.sin(a);
      ctx.beginPath();
      ctx.moveTo(st.ox + c * (st.max - 11), st.oy + s2 * (st.max - 11));
      ctx.lineTo(st.ox + c * (st.max - 3), st.oy + s2 * (st.max - 3));
      ctx.stroke();
    }

    // --- arc de poussée ---------------------------------------------------
    // Un arc suit la direction et s'allonge avec l'intensité : on lit d'un
    // coup d'œil où l'on pousse et à quel point, sans regarder le vaisseau.
    if (push > 0.06) {
      ctx.globalAlpha = base * (0.25 + push * 0.6);
      ctx.strokeStyle = COLORS.accent;
      ctx.lineWidth = 3.5;
      ctx.lineCap = 'round';
      const demi = 0.35 + push * 0.5;
      ctx.beginPath();
      ctx.arc(st.ox, st.oy, st.max - 4, ang - demi, ang + demi);
      ctx.stroke();
    }

    // --- tige : le lien entre le socle et le pouce ------------------------
    if (dist > 3) {
      ctx.globalAlpha = base * 0.5;
      ctx.strokeStyle = 'rgba(120,170,220,0.9)';
      ctx.lineWidth = 9;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(st.ox, st.oy);
      ctx.lineTo(kx, ky);
      ctx.stroke();
    }

    // --- bouton : la partie qu'on tient ------------------------------------
    // Proportionnel a l amplitude : tout le joystick a ete reduit de 10 %,
    // et un pommeau fixe aurait grossi en proportion du socle.
    const R = st.max * 0.24;
    // Ombre portée décalée à l'opposé de la poussée : le bouton semble
    // physiquement incliné dans la direction du geste.
    ctx.globalAlpha = base * 0.45;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.beginPath();
    ctx.arc(kx - Math.cos(ang) * 2 + 1, ky - Math.sin(ang) * 2 + 3, R, 0, TAU);
    ctx.fill();

    // Corps métallique : clair en haut, sombre en bas.
    const corps = ctx.createLinearGradient(kx, ky - R, kx, ky + R);
    corps.addColorStop(0, veille ? '#22405f' : '#2f5680');
    corps.addColorStop(0.5, '#16324f');
    corps.addColorStop(1, '#0a1c30');
    ctx.globalAlpha = base;
    ctx.fillStyle = corps;
    ctx.beginPath(); ctx.arc(kx, ky, R, 0, TAU); ctx.fill();

    // Anneau lumineux, d'autant plus vif que l'on pousse.
    ctx.globalAlpha = base * (0.55 + push * 0.45);
    ctx.strokeStyle = push > 0.06 ? COLORS.accent : COLORS.station;
    ctx.lineWidth = 2.5;
    if (!veille) { ctx.shadowBlur = 10 + push * 14; ctx.shadowColor = ctx.strokeStyle; }
    ctx.beginPath(); ctx.arc(kx, ky, R, 0, TAU); ctx.stroke();
    ctx.shadowBlur = 0;

    // Reflet en haut à gauche : c'est lui qui donne le volume.
    ctx.globalAlpha = base * 0.3;
    ctx.fillStyle = '#cfe8ff';
    ctx.beginPath();
    ctx.ellipse(kx - R * 0.3, ky - R * 0.38, R * 0.42, R * 0.26, -0.6, 0, TAU);
    ctx.fill();

    // Croix centrale : le repère du pouce.
    ctx.globalAlpha = base * (0.4 + push * 0.4);
    ctx.strokeStyle = push > 0.06 ? COLORS.accent : COLORS.ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(kx - 6, ky); ctx.lineTo(kx + 6, ky);
    ctx.moveTo(kx, ky - 6); ctx.lineTo(kx, ky + 6);
    ctx.stroke();

    ctx.restore();
  }


  /** Message central temporaire. Partagé par le HUD de jeu et celui de course. */
  _flashes(dt) {
    if (this.msgTime <= 0) return;
    const { ctx, view } = this;
    this.msgTime -= dt;
    ctx.save();
    ctx.globalAlpha = clamp(this.msgTime / (this.msgFade || 0.35), 0, 1);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.font = `700 20px ${MONO}`;
    ctx.fillStyle = this.msg.color;
    ctx.shadowBlur = 14;
    ctx.shadowColor = this.msg.color;
    ctx.fillText(this.msg.text, view.w / 2, view.h * 0.42);
    ctx.restore();
  }

  /**
   * HUD de course. Volontairement dépouillé : le chronomètre, la porte en
   * cours, et la structure. Rien d'autre — en course on regarde le vaisseau,
   * pas l'interface.
   */
  /**
   * HUD du convoi. Trois questions, trois réponses lisibles d'un coup d'œil :
   *
   *   où je vais       distance restante et barre de progression
   *   dans quel état   l'intégrité du fret, ce qui décide de la prime
   *   dans quel temps  le chrono contre le délai
   *
   * Sans lui, le joueur volait vers un point invisible sans savoir combien il
   * lui restait ni ce que ses collisions venaient de lui coûter.
   */
  drawConvoi(g, dt, time) {
    const { ctx, view } = this;
    const p = g.player;
    const c = g.convoi;
    const padX = 14 + (view.safeLeft || 0);
    const pad = 14 + (view.safeTop || 0);
    // Le bord DROIT doit garder la même marge que le gauche : sans elle, les
    // valeurs alignées à droite (« 100 % », la distance) se collaient au bord
    // et se retrouvaient coupées à l'écran.
    const w = view.w - (view.safeRight || 0) - 14;
    const large = w - padX;

    // La structure reste l'alerte prioritaire : mourir perd tout le fret.
    if (p.hpRatio <= 0.22) {
      this._alertFrame(p.hpRatio / 0.22 * FUEL.criticalWarn, time, COLORS.hostile);
    }

    ctx.save();
    ctx.textBaseline = 'top';

    // La TopBar HTML (src/ui/TopBar.js) reprend, en convoi, la structure, le
    // carburant, l'état du fret, la distance restante et le délai. Quand elle
    // est active on saute ici tout ce bloc texte pour éviter le doublon ; le
    // cadre d'alerte structure (ci-dessus), la manette et les flashs (ci-
    // dessous) restent dessinés par le canvas.
    if (!this.topbarActive) {
    // --- structure ----------------------------------------------------------
    ctx.font = `700 11px ${MONO}`;
    ctx.textAlign = 'left';
    ctx.fillStyle = COLORS.dim;
    ctx.fillText(t('hud.hull'), padX, pad);
    this._bar(padX, pad + 16, large, 8, p.hpRatio,
      p.hpRatio > 0.35 ? COLORS.hull : COLORS.danger);

    // --- état du fret -------------------------------------------------------
    // C'est LE chiffre du mode : la prime est proportionnelle. Un joueur qui
    // ne le voit pas ne comprend pas pourquoi sa livraison paie mal.
    const yFret = pad + 36;
    ctx.fillStyle = COLORS.dim;
    ctx.fillText(t('convoi.integrity'), padX, yFret);
    const teinte = c.integrite > 0.8 ? LIGNEE_COLORS.transport
      : c.integrite > 0.5 ? COLORS.accent : COLORS.danger;
    this._bar(padX, yFret + 16, large, 8, c.integrite, teinte);
    ctx.textAlign = 'right';
    ctx.fillStyle = teinte;
    ctx.fillText(`${Math.round(c.integrite * 100)} %`, w, yFret);

    // --- progression --------------------------------------------------------
    const yRoute = pad + 72;
    const reste = c.restant(p.x, p.y);
    ctx.textAlign = 'left';
    ctx.fillStyle = COLORS.dim;
    ctx.fillText(t('convoi.hudTo'), padX, yRoute);
    ctx.textAlign = 'right';
    ctx.fillStyle = COLORS.accent;
    ctx.font = `700 13px ${MONO}`;
    ctx.fillText(fmtDist(reste), w, yRoute - 1);
    this._bar(padX, yRoute + 18, large, 6, c.progression(p.x, p.y), COLORS.accent);

    // --- chrono contre délai ------------------------------------------------
    // Le délai n'est pas un couperet : rater l'heure coûte le bonus, jamais
    // le contrat. L'affichage doit donc informer sans affoler — il ne vire au
    // rouge qu'une fois le délai dépassé, et rien ne clignote.
    const yTemps = pad + 100;
    const s = Math.floor(c.temps);
    const chrono = `${String(Math.floor(s / 60)).padStart(2, '0')}:`
      + `${String(s % 60).padStart(2, '0')}`;
    const delai = c.contrat ? c.contrat.delai : 0;
    const aLheure = c.temps <= delai;
    ctx.textAlign = 'left';
    ctx.font = `700 11px ${MONO}`;
    ctx.fillStyle = COLORS.dim;
    ctx.fillText(t('convoi.delai'), padX, yTemps);
    ctx.textAlign = 'right';
    ctx.font = `700 13px ${MONO}`;
    ctx.fillStyle = aLheure ? COLORS.station : COLORS.danger;
    const dl = `${String(Math.floor(delai / 60)).padStart(2, '0')}:`
      + `${String(delai % 60).padStart(2, '0')}`;
    ctx.fillText(`${chrono} / ${dl}`, w, yTemps - 1);
    }

    ctx.restore();
    // La manette et les retours de dégâts, comme dans tous les autres modes.
    // Les oublier laissait un stick INVISIBLE en convoi : il répondait au
    // doigt, mais rien ne le dessinait — on pilotait à l'aveugle.
    this._stick(g);
    this._flashes(dt);
  }

  drawRace(g, dt, time) {
    const { ctx, view } = this;
    const p = g.player;
    const r = g.race;
    const padX = 14 + (view.safeLeft || 0);
    const pad = 14 + (view.safeTop || 0);
    const w = view.w - (view.safeRight || 0);

    // La structure reste la seule alerte : percuter un astéroïde à pleine
    // vitesse peut encore détruire le vaisseau.
    if (p.hpRatio <= 0.22) {
      this._alertFrame(p.hpRatio / 0.22 * FUEL.criticalWarn, time, COLORS.hostile);
    }

    ctx.save();
    ctx.textBaseline = 'top';

    // --- décompte de départ ------------------------------------------------
    if (r.countdown > 0) {
      const n = Math.ceil(r.countdown);
      // Le chiffre grossit et s'efface à chaque seconde : l'œil suit le
      // rythme sans avoir à lire.
      const phase = 1 - (r.countdown - Math.floor(r.countdown));
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.globalAlpha = Math.max(0, 1 - phase * 0.75);
      ctx.font = `700 ${Math.round(88 + phase * 36)}px ${MONO}`;
      ctx.fillStyle = n <= 1 ? COLORS.accent : COLORS.station;
      ctx.shadowBlur = 30;
      ctx.shadowColor = ctx.fillStyle;
      ctx.fillText(String(Math.max(1, n)), view.w / 2, view.h * 0.42);
      ctx.restore();
    }

    // La TopBar HTML (src/ui/TopBar.js) reprend, en course, le chrono (avec
    // l'écart au record), la porte en cours, la structure et la vitesse. Quand
    // elle est active on saute ici tout ce bloc texte pour éviter le doublon ;
    // le décompte de départ (ci-dessus) et le marqueur de porte en bord d'écran
    // (ci-dessous) restent dessinés par le canvas.
    if (!this.topbarActive) {
    // --- chronomètre, en gros et centré ------------------------------------
    const cs = Math.floor(r.time);
    const cx = Math.floor((r.time - cs) * 100);
    const chrono = `${String(Math.floor(cs / 60)).padStart(2, '0')}:`
      + `${String(cs % 60).padStart(2, '0')}.${String(cx).padStart(2, '0')}`;
    ctx.textAlign = 'center';
    ctx.font = `700 30px ${MONO}`;
    ctx.fillStyle = COLORS.accent;
    ctx.fillText(chrono, w / 2, pad);

    // --- écart au fantôme --------------------------------------------------
    // Sous le chronomètre : vert si l'on est devant son record, rouge sinon.
    // C'est l'information qui fait recommencer — pas le temps absolu, mais
    // le fait de savoir qu'on peut encore gagner ces deux dixièmes.
    if (r.delta !== null && r.delta !== undefined && r.gate > 0) {
      const avance = r.delta > 0;
      ctx.textAlign = 'center';
      ctx.font = `700 15px ${MONO}`;
      ctx.fillStyle = avance ? COLORS.green : COLORS.danger;
      const v = Math.abs(r.delta);
      ctx.fillText((avance ? '−' : '+') + v.toFixed(2), w / 2, pad + 34);
      ctx.font = `700 11px ${MONO}`;
    }

    // --- progression -------------------------------------------------------
    ctx.font = `700 11px ${MONO}`;
    ctx.fillStyle = COLORS.dim;
    const yProg = (r.delta !== null && r.delta !== undefined && r.gate > 0)
      ? pad + 54 : pad + 36;
    ctx.fillText(`${t('race.gate')} ${Math.min(r.gate + 1, r.course.gates.length)}`
      + ` / ${r.course.gates.length}`, w / 2, yProg);

    // Suite de tirets : d'un coup d'œil, on sait combien il en reste.
    const n = r.course.gates.length;
    const largeur = Math.min(200, w * 0.5);
    const pas = largeur / n;
    const x0 = w / 2 - largeur / 2;
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = i < r.gate ? COLORS.accent : '#1c4570';
      ctx.fillRect(x0 + i * pas + 1, yProg + 18, pas - 2, 3);
    }

    // --- structure ---------------------------------------------------------
    const hp = p.hpRatio;
    ctx.textAlign = 'left';
    ctx.fillStyle = COLORS.dim;
    ctx.fillText(t('hud.hull'), padX, pad);
    this._bar(padX, pad + 15, Math.min(120, w * 0.3), 6, hp,
      hp > 0.55 ? COLORS.hull : hp > 0.25 ? COLORS.accent : COLORS.danger,
      hp < 0.25 && Math.sin(time * 12) > 0);

    // --- vitesse : c'est la donnée qui compte quand on court ---------------
    ctx.textAlign = 'right';
    ctx.font = `700 15px ${MONO}`;
    ctx.fillStyle = COLORS.ink;
    ctx.fillText(String(Math.round(p.speed)), w - padX, pad + 12);
    ctx.font = `700 9px ${MONO}`;
    ctx.fillStyle = COLORS.dim;
    ctx.fillText(t('hud.speedUnit'), w - padX, pad + 30);
    }

    // --- direction de la porte suivante ------------------------------------
    // Repère en bordure d'écran, comme celui de la station. Le trait
    // pointillé au sol ne suffisait pas : quand la porte sort du cadre, on
    // perdait le fil quelques secondes — cher payé sur un chrono.
    const suivante = r.course.gates[r.gate];
    if (suivante && r.countdown <= 0) {
      const dist = Math.hypot(suivante.x - p.x, suivante.y - p.y);
      this._marker(g.cam, suivante.x, suivante.y, COLORS.accent,
        `${t('race.gate')} ${r.gate + 1} · ${Math.round(dist)}`);
    }

    ctx.restore();
    this._stick(g);
    this._flashes(dt);
  }

  draw(g, dt, time) {
    // En course, le HUD change de métier : le chronomètre et la progression
    // remplacent la soute et le carburant, qui n'existent pas.
    if (g.race) { this.drawRace(g, dt, time); return; }
    // En convoi non plus le HUD ordinaire ne convient pas : la soute est
    // pleine de fret impose, et ce qui compte est la destination, l'etat du
    // chargement et le delai.
    if (g.convoi?.actif) { this.drawConvoi(g, dt, time); return; }
    const { ctx, view } = this;
    const p = g.player;
    // Décalé sous la barre d'état / l'encoche du téléphone.
    const padX = 14 + (view.safeLeft || 0);
    const pad = 14 + (view.safeTop || 0);
    const w = view.w - (view.safeRight || 0);

    // Cadre d'alerte périphérique : il se voit du coin de l'œil, sans qu'on
    // ait à quitter le vaisseau des yeux pour lire une jauge. La structure
    // basse prime sur le carburant — mourir maintenant l'emporte sur tomber
    // en panne tout à l'heure.
    // Priorité : mourir maintenant l'emporte sur tomber en panne tout à
    // l'heure, qui l'emporte sur une soute pleine. Un seul cadre à la fois —
    // deux couleurs superposées ne diraient plus rien.
    if (p.hpRatio <= 0.22) {
      this._alertFrame(p.hpRatio / 0.22 * FUEL.criticalWarn, time, COLORS.hostile);
    } else if (p.fuelRatio <= FUEL.lowWarn) {
      this._alertFrame(p.fuelRatio, time, null);
    } else if (g.cargo.isFull) {
      // Soute pleine : le cadre rose du butin, pas le rouge du danger. Rien
      // ne menace le joueur — il perd simplement son temps à chercher ce
      // qu'il ne peut plus prendre.
      this._alertFrame(FUEL.criticalWarn * 0.9, time, COLORS.hot);
    }

    ctx.save();
    ctx.textBaseline = 'top';
    ctx.font = `700 11px ${MONO}`;

    // La TopBar HTML (src/ui/TopBar.js) reprend, selon le mode, les jauges
    // qu'elle porte : en Expédition structure / soute / carburant / butin ; en
    // patrouille structure / vague / XP. Quand elle est active on saute ici les
    // éléments qu'elle couvre pour éviter le doublon ; tout le reste du HUD
    // canvas (cadres d'alerte, avertissements centraux, signal, distance,
    // vitesse, démo, flashs) continue de se dessiner.
    // En patrouille la soute devient la chaleur du canon : la TopBar ne la
    // couvre PAS, donc ce bloc-là reste dessiné par le canvas même barre active.
    const patrouille = !!g.gardian?.actif;
    const htmlBar = this.topbarActive;

    // --- structure --------------------------------------------------------
    const barW = Math.min(190, w * 0.44);
    const hp = p.hpRatio;
    if (!htmlBar) {
    ctx.fillStyle = COLORS.dim;
    ctx.textAlign = 'left';
    ctx.fillText(t('hud.hull'), padX, pad);
    this._bar(padX, pad + 15, barW, 8, hp,
      hp > 0.55 ? COLORS.hull : hp > 0.25 ? COLORS.accent : COLORS.danger,
      hp < 0.25 && Math.sin(time * 12) > 0);
    }

    // --- soute ------------------------------------------------------------
    const load = g.cargo.loadRatio;
    ctx.fillStyle = COLORS.dim;
    // En patrouille, la soute reste vide et le rayon est coupé : la jauge
    // n'apprendrait rien. Le canon prend sa place — c'est la ressource qu'on
    // surveille vraiment quand on se bat.
    if (patrouille) {
      // Maximum lu sur le jeu, pas sur la configuration : les coques de
      // police allongent la jauge, et une barre calée sur la valeur de base
      // paraîtrait pleine alors qu'il reste des rafales.
      const maxChaleur = g.canonChaleurMax || GARDIAN.canon.chaleurMax;
      const chaud = Math.min(1, (g.canonChaleur || 0) / maxChaleur);
      const bloque = (g.canonBloque || 0) > 0;
      const cl = bloque && Math.sin(time * 9) > -0.2;
      ctx.fillStyle = bloque ? (cl ? COLORS.danger : COLORS.dim)
        : chaud > 0.75 ? COLORS.accent : COLORS.dim;
      ctx.fillText(t(bloque ? 'hud.canonHot' : 'hud.canon'), padX, pad + 32);
      this._segBar(padX, pad + 47, barW, 8, bloque ? 1 : chaud,
        bloque ? COLORS.danger : chaud > 0.75 ? COLORS.accent : COLORS.station,
        bloque && !cl);
    } else if (!htmlBar) {

    // Soute pleine : la jauge clignote, en permanence. L'avertissement ne
    // s'affichait que si le rayon tentait d'attraper quelque chose — un
    // joueur qui vole sans rien viser ne voyait donc rien, et continuait à
    // chercher du butin qu'il ne pouvait plus prendre.
    const full = g.cargo.isFull || load > 0.995;
    const clign = full && Math.sin(time * 7) > -0.2;
    ctx.fillStyle = full ? (clign ? COLORS.hot : COLORS.dim) : COLORS.dim;
    ctx.fillText(full ? t('hud.cargoFullShort') : t('hud.cargo'), padX, pad + 32);
    this._segBar(padX, pad + 47, barW, 8, load,
      full ? COLORS.hot : (load > 0.92 ? COLORS.accent : COLORS.station),
      full && !clign);
    ctx.font = `700 10px ${MONO}`;
    ctx.fillStyle = full ? COLORS.hot : (load > 0.92 ? COLORS.accent : COLORS.dim);
    ctx.fillText(
      `${Math.round(g.cargo.usedVolume)}/${g.cargo.capacity}  ·  ${g.cargo.count} ${t('hud.obj')}`,
      padX, pad + 59);
    }

    // --- carburant --------------------------------------------------------
    // Troisième jauge, au même rang que la structure et la soute : c'est une
    // ressource de survie, pas une statistique de garage.
    const fuel = p.fuelRatio;
    const dry = fuel <= 0;
    const lowFuel = fuel <= FUEL.criticalWarn;
    if (!htmlBar) {
    ctx.font = `700 11px ${MONO}`;
    ctx.fillStyle = dry ? COLORS.hostile : lowFuel ? COLORS.danger
      : fuel <= FUEL.lowWarn ? COLORS.accent : COLORS.dim;
    ctx.fillText(t('hud.fuel'), padX, pad + 76);
    // Même code couleur que le cadre périphérique : vert, puis ambre au
    // quart, puis rouge au dixième. Deux signaux qui se contredisent ne
    // valent pas mieux qu'aucun signal.
    this._bar(padX, pad + 91, barW, 8, fuel,
      dry ? COLORS.hostile : lowFuel ? COLORS.danger
        : fuel > FUEL.lowWarn ? '#7fd0a8' : COLORS.accent,
      lowFuel && Math.sin(time * 10) > 0);
    }

    // --- valeur + distance ------------------------------------------------
    // Décalé vers le bas : le bouton pause (DOM) occupe le coin haut-droit.
    const ry = pad + PAUSE_CLEARANCE;
    ctx.textAlign = 'right';
    if (!htmlBar) {
    ctx.font = `700 22px ${MONO}`;
    ctx.fillStyle = COLORS.accent;
    ctx.shadowBlur = g.valuePulse > 0 ? 16 : 0;
    ctx.shadowColor = COLORS.accent;
    ctx.fillText(`¤ ${fmtNum(g.cargo.value)}`, w - 14, ry);
    ctx.shadowBlur = 0;
    }

    const dStation = Math.hypot(p.x, p.y);
    ctx.font = `700 11px ${MONO}`;
    ctx.fillStyle = dStation > WORLD.softLimit ? COLORS.danger : COLORS.dim;
    ctx.fillText(`${t('hud.station')}  ${fmtDist(dStation)}`, w - 14, ry + 27);

    ctx.font = `700 10px ${MONO}`;
    ctx.fillStyle = COLORS.dim;
    ctx.fillText(`${Math.round(p.speed)} ${t('hud.speedUnit')}`, w - 14, ry + 43);

    // --- avis de recherche en cours ---------------------------------------
    // Sans cette ligne, accepter un contrat ne changeait RIEN à l'écran : le
    // joueur partait en expédition ordinaire sans savoir qu'il avait une
    // cible, ni où la chercher. Il faut le lui rappeler pendant qu'il vole.
    if (g.chasse?.avis) {
      const c = g.chasse;
      const cible = c.trouvee ? g.drones.find((d) => d.chasse) : null;
      const d = cible
        ? Math.hypot(cible.x - p.x, cible.y - p.y)
        : Math.hypot(c.avis.x - p.x, c.avis.y - p.y);
      ctx.font = `700 11px ${MONO}`;
      // Rouge vif une fois la cible repérée : on ne cherche plus, on chasse.
      ctx.fillStyle = c.trouvee ? COLORS.danger : COLORS.hot;
      ctx.fillText(`${c.avis.nom}  ${fmtDist(d)}`, w - 14, ry + 59);
    }

    // --- bandeau démo -----------------------------------------------------
    // Sans lui, on croit que le jeu ne répond pas aux commandes.
    if (g.demo) {
      ctx.textAlign = 'center';
      ctx.font = `700 11px ${MONO}`;
      const pulse = 0.5 + 0.5 * Math.sin(time * 2.2);
      ctx.globalAlpha = 0.45 + pulse * 0.4;
      ctx.fillStyle = COLORS.hot;
      ctx.fillText(`◈ ${t('hud.demo')} ◈`, view.w / 2, view.h - 26 - (view.safeBottom || 0));
      ctx.globalAlpha = 1;
    }

    // --- signal rare ------------------------------------------------------
    const sig = g.spawn.signal;
    if (sig) {
      const d = Math.hypot(sig.x - p.x, sig.y - p.y);
      const blink = Math.sin(time * 5) > -0.3;
      ctx.textAlign = 'center';
      ctx.font = `700 12px ${MONO}`;
      ctx.fillStyle = blink ? COLORS.hot : 'rgba(255,59,157,0.35)';
      ctx.fillText(`◈ ${t('hud.unknownSignal')} — ${fmtDist(d)}`, view.w / 2, pad + 108);
    }
    // Bande haute occupée par le HUD : les libellés des repères l'évitent.
    // La colonne de gauche descend maintenant jusqu'à la jauge de carburant.
    // La colonne de gauche descend jusqu'à la jauge de carburant (pad+99),
    // et la ligne du signal s'affiche à pad+108. Le repère doit passer sous
    // les deux, sinon il chevauche l'un ou l'autre.
    this._topReserved = pad + (sig ? 128 : 112);

    // --- avertissements ---------------------------------------------------
    let warnY = view.h * 0.30;
    // Le carburant passe avant tout : c'est le seul avertissement qui annonce
    // une mort certaine si on l'ignore. Le joueur doit pouvoir décider de
    // rentrer pendant qu'il en a encore les moyens (§46).
    if (dry) {
      this._warn(t('hud.stranded'), COLORS.hostile, warnY, time);
      warnY += 26;
    } else if (fuel <= FUEL.criticalWarn) {
      this._warn(t('hud.fuelCritical'), COLORS.danger, warnY, time);
      warnY += 26;
    } else if (fuel <= FUEL.lowWarn) {
      this._warn(t('hud.fuelLow'), COLORS.accent, warnY, time);
      warnY += 26;
    }
    // Le rayon happe aussi les mines (§6.2) : c'est le piège le plus vicieux
    // du jeu, il doit être annoncé, pas deviné.
    if (g.tractor.pullingMine) {
      this._warn(t('hud.mineInBeam'), COLORS.hostile, warnY, time);
      warnY += 26;
    }
    if (g.dockPrompt) {
      this._warn(t('hud.slowDown'), COLORS.station, warnY, time);
      warnY += 26;
    }
    // Message central dès que la soute est pleine, sans attendre que le rayon
    // bute sur un objet : c'est l'information la plus utile du moment — il
    // faut rentrer, ou purger.
    if (g.cargo.isFull || g.tractor.blockedFull) {
      this._warn(t('hud.cargoFull'), COLORS.hot, warnY, time);
      warnY += 26;
    }
    if (dStation > WORLD.softLimit) {
      this._warn(t('hud.outOfBounds'), COLORS.danger, warnY, time);
      warnY += 26;
    }
    if (g.chasedBy > 0) {
      const msg = g.chasedBy === 1 ? t('hud.chaseOne') : t('hud.chaseMany', { n: g.chasedBy });
      this._warn(msg, '#ff7a3d', warnY, time);
    }

    // --- patrouille Gardian -------------------------------------------------
    // Deux chiffres, et deux seulement : la vague en cours et l'XP en jeu.
    // C'est tout ce qui compte pour décider de continuer, et le HUD est déjà
    // chargé — ajouter le reste (mines détruites, crédits) le rendrait
    // illisible au moment où il faut réagir vite.
    // La TopBar porte ces deux chiffres quand elle est active : on ne les
    // redessine alors pas sur le canvas, pour éviter le doublon.
    if (g.gardian && g.gardian.actif && !htmlBar) {
      const gx = view.w / 2;
      // Sous les jauges, pas à côté : centré en haut, « VAGUE n » passait
      // par-dessus la barre de structure et les deux devenaient illisibles.
      const gy = pad + 92;
      ctx.textAlign = 'center';
      ctx.font = `700 12px ${MONO}`;
      ctx.fillStyle = COLORS.hostile;
      ctx.fillText(t('gardian.wave', { n: g.gardian.vague }), gx, gy + 10);
      // L'XP en jeu pulse doucement : elle rappelle en permanence qu'elle
      // n'est pas acquise.
      const puls = 0.72 + Math.sin(time * 2.4) * 0.28;
      ctx.font = `700 15px ${MONO}`;
      ctx.globalAlpha = puls;
      ctx.fillStyle = COLORS.accent;
      ctx.fillText(`${Math.round(g.gardian.xpSession)} XP`, gx, gy + 28);
      ctx.globalAlpha = 1;

    }

    // --- message central --------------------------------------------------
    this._flashes(dt);

    // --- tutoriel ---------------------------------------------------------
    if (g.tutorialText) {
      ctx.textAlign = 'center';
      ctx.font = `700 14px ${MONO}`;
      ctx.globalAlpha = clamp(g.tutorialAlpha, 0, 1);
      const lines = g.tutorialText.split('\n');
      const y0 = view.h * 0.63;
      // Bandeau sombre limité au texte : sur toute la largeur il barrait
      // l'écran et masquait le champ de débris.
      const largeur = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 34;
      ctx.fillStyle = 'rgba(4,16,31,0.72)';
      ctx.fillRect((view.w - largeur) / 2, y0 - 16, largeur, lines.length * 20 + 10);
      ctx.fillStyle = COLORS.ink;
      ctx.shadowBlur = 10;
      ctx.shadowColor = COLORS.bg;
      lines.forEach((l, i) => ctx.fillText(l, view.w / 2, y0 + i * 20));
      ctx.shadowBlur = 0;
      ctx.globalAlpha = 1;
    }

    // --- repères directionnels -------------------------------------------
    this._placedLabels = [];
    this._marker(g.cam, 0, 0, COLORS.station, t('hud.station'));
    if (sig) this._marker(g.cam, sig.x, sig.y, COLORS.hot, t('hud.signal'));

    // --- stick virtuel ----------------------------------------------------
    this._stick(g);

    ctx.restore();
  }

  /**
   * Cadre lumineux sur tout le pourtour de l'écran quand le carburant baisse.
   * Deux paliers : ambre au quart, rouge au douzième, puis fixe en panne.
   * Le clignotement s'accélère à mesure que ça empire — l'urgence se lit à la
   * cadence avant même qu'on ait identifié la couleur.
   */
  _alertFrame(ratio, time, forcedColor) {
    if (ratio > FUEL.lowWarn) return;
    const { ctx, view } = this;

    const dry = ratio <= 0;
    const critical = ratio <= FUEL.criticalWarn;
    const color = forcedColor || (dry || critical ? COLORS.danger : COLORS.accent);
    const cadence = dry ? 0 : critical ? 7.5 : 3.2;
    // En panne, le cadre reste allumé en continu : ce n'est plus un
    // avertissement, c'est un état.
    const pulse = dry ? 1 : 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(time * cadence));

    // Épaisseur croissante : discret au premier palier, envahissant à la fin.
    const thickness = dry ? 34 : critical ? 26 : 16;

    ctx.save();
    const grad = (x0, y0, x1, y1) => {
      const g = ctx.createLinearGradient(x0, y0, x1, y1);
      g.addColorStop(0, color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      return g;
    };
    ctx.globalAlpha = pulse * (dry ? 0.5 : 0.42);
    ctx.fillStyle = grad(0, 0, 0, thickness);
    ctx.fillRect(0, 0, view.w, thickness);
    ctx.fillStyle = grad(0, view.h, 0, view.h - thickness);
    ctx.fillRect(0, view.h - thickness, view.w, thickness);
    ctx.fillStyle = grad(0, 0, thickness, 0);
    ctx.fillRect(0, 0, thickness, view.h);
    ctx.fillStyle = grad(view.w, 0, view.w - thickness, 0);
    ctx.fillRect(view.w - thickness, 0, thickness, view.h);

    // Liseré net sur le bord : sans lui le dégradé seul se perd sur un fond
    // clair comme la station.
    ctx.globalAlpha = pulse * 0.8;
    ctx.strokeStyle = color;
    ctx.lineWidth = dry ? 3 : 2;
    ctx.strokeRect(1, 1, view.w - 2, view.h - 2);
    ctx.restore();
  }

  _bar(x, y, w, h, ratio, color, blink) {
    const { ctx } = this;
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = blink ? '#ffffff' : color;
    ctx.fillRect(x, y, w * clamp(ratio, 0, 1), h);
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  }

  _segBar(x, y, w, h, ratio, color, eteint = false) {
    const { ctx } = this;
    // `eteint` : phase basse du clignotement. On garde les segments visibles
    // mais atténués — les faire disparaître complètement donnerait
    // l'impression d'un affichage cassé.
    if (eteint) { ctx.save(); ctx.globalAlpha = 0.35; }
    const segs = 12;
    const gap = 2;
    const sw = (w - gap * (segs - 1)) / segs;
    const filled = ratio * segs;
    for (let i = 0; i < segs; i++) {
      const f = clamp(filled - i, 0, 1);
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(x + i * (sw + gap), y, sw, h);
      if (f > 0) {
        ctx.fillStyle = color;
        ctx.fillRect(x + i * (sw + gap), y, sw * f, h);
      }
    }
    if (eteint) ctx.restore();
  }

  _warn(text, color, y, time) {
    const { ctx, view } = this;
    ctx.textAlign = 'center';
    ctx.font = `700 13px ${MONO}`;
    ctx.globalAlpha = 0.55 + 0.45 * Math.sin(time * 8);
    ctx.fillStyle = color;
    ctx.fillText(text, view.w / 2, y);
    ctx.globalAlpha = 1;
  }

  /** Chevron collé au bord de l'écran pointant vers une cible hors champ. */
  _marker(cam, wx, wy, color, label) {
    const { ctx, view } = this;
    const s = cam.toScreen(wx, wy, view);
    const margin = 34;
    const inside = s.x > margin && s.x < view.w - margin && s.y > margin && s.y < view.h - margin;
    if (inside) return;

    const cx = view.w / 2, cy = view.h / 2;
    const dx = s.x - cx, dy = s.y - cy;
    const ang = Math.atan2(dy, dx);
    const rx = view.w / 2 - margin, ry = view.h / 2 - margin;
    // Intersection avec le rectangle intérieur.
    const scale = Math.min(rx / Math.abs(Math.cos(ang) || 1e-6), ry / Math.abs(Math.sin(ang) || 1e-6));
    const px = cx + Math.cos(ang) * scale;
    const py = cy + Math.sin(ang) * scale;

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(ang);
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.moveTo(11, 0); ctx.lineTo(-7, -7); ctx.lineTo(-7, 7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.globalAlpha = 0.6;
    ctx.fillStyle = color;
    ctx.font = `700 9px ${MONO}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // Marge assez large pour que le libellé centré ne soit pas rogné au bord,
    // et bande supérieure réservée : sinon il se superpose au HUD.
    const lx = clamp(px - Math.cos(ang) * 24, 36, view.w - 36);
    // Colonne de droite : valeur du cargo, distance et vitesse descendent
    // jusqu'à ~115 px sous la marge haute. Le repère doit passer dessous.
    const topGuard = Math.max(
      this._topReserved || 0,
      (lx > view.w * 0.55 ? 132 : 96) + (this.view.safeTop || 0));
    const botGuard = view.h - 14 - (this.view.safeBottom || 0);
    let ly = clamp(py - Math.sin(ang) * 24, topGuard, botGuard);

    // Deux repères dans la même direction : on empile les libellés au lieu de
    // les superposer (« SIGNAStATION »).
    const placed = this._placedLabels || (this._placedLabels = []);
    for (const q of placed) {
      if (Math.abs(q.x - lx) < 62 && Math.abs(q.y - ly) < 12) {
        ly = clamp(q.y + 13 <= botGuard ? q.y + 13 : q.y - 13, topGuard, botGuard);
      }
    }
    placed.push({ x: lx, y: ly });

    ctx.fillText(label, lx, ly);
    ctx.restore();
  }
}
