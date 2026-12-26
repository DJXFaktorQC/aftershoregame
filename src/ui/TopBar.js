// TopBar néon — un visage par mode de jeu
// ============================================================================
// Barre d'état HTML/CSS/SVG dessinée PAR-DESSUS le canvas, branchée aux vraies
// données du jeu. Elle n'est plus réservée à l'Expédition : CHAQUE mode a son
// jeu de cellules.
//
//   Expédition  COQUE · CARBURANT · SOUTE · BUTIN
//   Course      COQUE · CARBURANT · CHRONO · PORTE · VITESSE
//   Convoi      COQUE · CARBURANT · FRET (intégrité) · DISTANCE · DÉLAI
//   Patrouille  COQUE · VAGUE · XP
//
// La COQUE est le dénominateur commun : on se fait tirer dessus dans tous les
// modes, et mourir est toujours l'alerte prioritaire. Le reste change de métier
// avec le mode. Le bouton pause reste à droite partout.
//
// Les cellules sont GÉNÉRÉES EN JS (pas figées dans le HTML) : quand le mode
// change, la barre se reconstruit. Avantages : DRY (une fabrique de cellule),
// testable sans navigateur, et extensible (ajouter un mode = une entrée de
// table). Le #topbar de index.html n'a plus besoin de contenu figé — on le
// remplit ici.
//
// Pourquoi HTML et pas canvas : JF veut un niveau de finition « néon »
// (dégradés nets, lueurs, typographie, animations d'alerte) coûteux à peindre
// à la main sur un canvas 2D et trivial en CSS. Le canvas garde ce qui borde
// tout l'écran (cadres d'alerte périphériques), que le DOM reproduirait mal.
//
// Couleurs : coque = vert, carburant = orange, soute = violet, butin = jaune.
// Côtés mode : chrono/porte/distance = cyan, fret = bleu, vague = rose, xp =
// jaune, vitesse = blanc. Pas de bouclier (le jeu n'en a pas).

import { FUEL } from '../config/balance.js';
import { t } from '../config/i18n.js';

// --- icônes SVG (chaînes opaques, insérées telles quelles) ------------------
const ICONS = {
  coque: '<path d="M12 2 L20 7 L17 20 L7 20 L4 7 Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M12 2 L12 20 M4 7 L20 7" stroke="currentColor" stroke-width="1.4" opacity="0.6"/>',
  carburant: '<rect x="4" y="3" width="10" height="18" rx="1.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M14 8 L18 8 L18 16 Q18 18 16 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><rect x="6" y="5" width="6" height="5" fill="currentColor" opacity="0.5"/>',
  soute: '<path d="M12 2 L21 7 L21 17 L12 22 L3 17 L3 7 Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M3 7 L12 12 L21 7 M12 12 L12 22" fill="none" stroke="currentColor" stroke-width="1.4" opacity="0.6"/>',
  butin: '<ellipse cx="12" cy="6" rx="8" ry="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M4 6 L4 14 Q4 17 12 17 Q20 17 20 14 L20 6 M4 10 Q4 13 12 13 Q20 13 20 10" fill="none" stroke="currentColor" stroke-width="2"/>',
  chrono: '<circle cx="12" cy="13" r="8" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 9 L12 13 L15 15 M9 2 L15 2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  porte: '<path d="M5 4 L5 20 M19 4 L19 20" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M5 8 L19 8 M5 16 L19 16" stroke="currentColor" stroke-width="1.4" opacity="0.4"/>',
  vitesse: '<path d="M12 14 a2 2 0 100-4 2 2 0 000 4z" fill="currentColor"/><path d="M12 10 L16 6 M4 20 a9 9 0 0116 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  integrite: '<path d="M12 2 L21 7 L21 17 L12 22 L3 17 L3 7 Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M3 7 L12 12 L21 7 M12 12 L12 22" fill="none" stroke="currentColor" stroke-width="1.4" opacity="0.6"/>',
  dist: '<path d="M12 21 s7-6 7-11 a7 7 0 10-14 0 c0 5 7 11 7 11z" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="10" r="2.5" fill="none" stroke="currentColor" stroke-width="2"/>',
  vague: '<path d="M2 13 c2-3 4-3 6 0 s4 3 6 0 4-3 6 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M2 18 c2-3 4-3 6 0 s4 3 6 0 4-3 6 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" opacity="0.5"/>',
  xp: '<path d="M12 3 L14.5 9 L21 9.5 L16 13.8 L17.6 20.2 L12 17 L6.4 20.2 L8 13.8 L3 9.5 L9.5 9 Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
};

// --- catalogue des cellules -------------------------------------------------
// Chaque cellule : sa clé data-tb, son icône, son libellé (clé i18n ou texte),
// si elle porte une jauge, si c'est une cellule « valeur » (sans jauge, collée
// à droite), si elle est « focale » (valeur agrandie), et une fonction read(g)
// qui en lit l'état à chaque frame.
//
// read(g) renvoie { val, sub?, fill?, alert?, hint? } :
//   val   texte principal (dans <b>)
//   sub   petit texte accolé (<small>), ex. « /280 », « /02:00 »
//   fill  0→1 pour la jauge
//   alert true = la cellule pulse en rouge
//   hint  ligne de sous-titre discrète sous la valeur (ex. écart au record)

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const pct = (v) => Math.round(clamp01(v) * 100);

// Chrono mm:ss. Les centièmes, quand ils sont voulus, vont dans le sous-texte
// (`sub`) de la cellule, pas ici — c'est pourquoi ce format s'arrête aux
// secondes.
function fmtChrono(s) {
  const sec = Math.floor(s);
  const mm = String(Math.floor(sec / 60)).padStart(2, '0');
  const ss = String(sec % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

function fmtCredits(n) {
  n = Math.round(n);
  if (n < 10000) return n.toLocaleString('fr-CA').replace(/\u00a0/g, ' ');
  if (n < 1000000) return `${(n / 1000).toFixed(n < 100000 ? 1 : 0)}k`;
  return `${(n / 1000000).toFixed(1)}M`;
}

const CELLULES = {
  coque: {
    icon: 'coque', color: 'coque', label: 'hud.hull', fallback: 'COQUE', gauge: true,
    read: (g) => { const r = clamp01(g.player?.hpRatio ?? 1); return { val: String(pct(r)), sub: '%', fill: r, alert: r <= 0.22 }; },
  },
  carburant: {
    icon: 'carburant', color: 'carburant', label: 'hud.fuel', fallback: 'CARBURANT', gauge: true,
    read: (g) => { const r = clamp01(g.player?.fuelRatio ?? 1); return { val: String(pct(r)), sub: '%', fill: r, alert: r <= FUEL.criticalWarn }; },
  },
  soute: {
    icon: 'soute', color: 'soute', label: 'hud.cargo', fallback: 'SOUTE', gauge: true,
    read: (g) => { const c = g.cargo; const r = clamp01(c?.loadRatio ?? 0);
      return { val: String(Math.round(c?.usedVolume ?? 0)), sub: `/${c?.capacity ?? 0}`, fill: r, alert: !!c?.isFull || r > 0.995 }; },
  },
  butin: {
    icon: 'butin', color: 'butin', label: null, fallback: 'BUTIN', value: true, big: true,
    read: (g) => ({ val: fmtCredits(g.cargo?.value ?? 0) }),
  },
  // --- course --------------------------------------------------------------
  chrono: {
    icon: 'chrono', color: 'cyan', label: 'race.chrono', fallback: 'CHRONO', focal: true,
    read: (g) => {
      const r = g.race || {};
      const sec = Math.floor(r.time ?? 0);
      const cs = Math.floor(((r.time ?? 0) - sec) * 100);
      // Écart au record (fantôme) sous le chrono : vert si devant, rouge sinon.
      // C'est l'info qui fait recommencer — pas le temps absolu, mais les deux
      // dixièmes qu'on peut encore gagner.
      const hint = (r.delta != null && r.gate > 0)
        ? { txt: `${r.delta > 0 ? '−' : '+'}${Math.abs(r.delta).toFixed(2)}`, good: r.delta > 0 }
        : null;
      return { val: fmtChrono(r.time ?? 0), sub: `.${String(cs).padStart(2, '0')}`, hint };
    },
  },
  porte: {
    icon: 'porte', color: 'cyan', label: 'race.gate', fallback: 'PORTE', gauge: true, gaugeColor: 'porte',
    read: (g) => { const r = g.race; const n = r?.course?.gates?.length ?? 0;
      const cur = Math.min((r?.gate ?? 0) + 1, Math.max(1, n));
      return { val: String(cur), sub: `/${n}`, fill: n ? (r?.gate ?? 0) / n : 0 }; },
  },
  vitesse: {
    icon: 'vitesse', color: 'vitesse', label: 'hud.speedUnit', fallback: 'VITESSE', value: true,
    read: (g) => ({ val: String(Math.round(g.player?.speed ?? 0)), sub: ' u/s' }),
  },
  // --- convoi --------------------------------------------------------------
  integrite: {
    icon: 'integrite', color: 'integrite', label: 'topbar.fret', fallback: 'FRET', gauge: true, gaugeColor: 'integrite', focal: true,
    read: (g) => { const c = g.convoi; const r = clamp01(c?.integrite ?? 1);
      return { val: String(pct(r)), sub: '%', fill: r, alert: r <= 0.35 }; },
  },
  delai: {
    icon: 'chrono', color: 'cyan', label: 'convoi.delai', fallback: 'DÉLAI', value: true,
    read: (g) => { const c = g.convoi; const delai = c?.contrat?.delai ?? 0;
      const aLheure = (c?.temps ?? 0) <= delai;
      return { val: fmtChrono(c?.temps ?? 0), sub: ` / ${fmtChrono(delai)}`, alert: !aLheure }; },
  },
  dist: {
    icon: 'dist', color: 'cyan', label: 'convoi.hudTo', fallback: 'DISTANCE', gauge: true, gaugeColor: 'porte',
    read: (g) => { const c = g.convoi; const p = g.player;
      const reste = c?.restant ? c.restant(p?.x ?? 0, p?.y ?? 0) : 0;
      const prog = c?.progression ? c.progression(p?.x ?? 0, p?.y ?? 0) : 0;
      return { val: String(Math.round(reste)), sub: ' m', fill: clamp01(prog) }; },
  },
  // --- patrouille ----------------------------------------------------------
  vague: {
    icon: 'vague', color: 'vague', label: 'gardian.waveShort', fallback: 'VAGUE', focal: true,
    read: (g) => ({ val: String(g.gardian?.vague ?? 0) }),
  },
  xp: {
    icon: 'xp', color: 'xp', label: 'gardian.xpAtStake', fallback: 'XP EN JEU', value: true,
    read: (g) => ({ val: String(Math.round(g.gardian?.xpSession ?? 0)) }),
  },
};

// --- composition des modes --------------------------------------------------
const MODES = {
  expedition: ['coque', 'carburant', 'soute', 'butin'],
  course: ['coque', 'carburant', 'chrono', 'porte', 'vitesse'],
  convoi: ['coque', 'carburant', 'integrite', 'dist', 'delai'],
  patrouille: ['coque', 'vague', 'xp'],
};

export class TopBar {
  /**
   * @param {HTMLElement} root     le conteneur #topbar
   * @param {object} hud           l'instance Hud (pour poser hud.topbarActive)
   * @param {Function} [onPause]   action à déclencher au clic sur le bouton pause
   */
  constructor(root, hud, onPause) {
    this.root = root;
    this.hud = hud;
    this.onPause = onPause;
    this.visible = false;
    this.mode = null;       // mode actuellement rendu (null = rien construit)
    this.cells = {};        // références des cellules rendues, par clé
    // Environnement sans vrai DOM (tests logiques Node, boot-test) : le root
    // n'a pas querySelector. La TopBar reste alors inerte — le HUD canvas garde
    // la main — plutôt que de faire planter le chargement du jeu.
    this.inert = !root || typeof root.querySelector !== 'function'
      || typeof document === 'undefined' || typeof document.createElement !== 'function';
    if (this.inert) return;

    // Le bouton pause est permanent : on le fabrique une fois (avec son
    // écouteur) et on le réinsère à chaque reconstruction, pour ne pas perdre
    // le lien au clic.
    this.pauseBtn = this._makePause();
  }

  /** Quel mode affiche-t-on ? */
  static detectMode(g) {
    if (!g || g.state == null) return null;
    if (g.race) return 'course';
    if (g.convoi?.actif) return 'convoi';
    if (g.gardian?.actif) return 'patrouille';
    return 'expedition';
  }

  _makePause() {
    const b = document.createElement('button');
    b.id = 'tb-pause';
    b.className = 'tb-pause';
    b.setAttribute('aria-label', 'Pause');
    b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="4" width="4" height="16" rx="1" fill="currentColor"/><rect x="14" y="4" width="4" height="16" rx="1" fill="currentColor"/></svg>';
    if (typeof b.addEventListener === 'function' && this.onPause) {
      b.addEventListener('click', () => this.onPause());
    }
    return b;
  }

  /** (Re)construit les cellules pour un mode donné. */
  _build(mode) {
    this.root.innerHTML = '';
    this.cells = {};
    for (const key of MODES[mode]) {
      const spec = CELLULES[key];
      const cell = this._makeCell(key, spec);
      this.root.append(cell.el);
      this.cells[key] = cell;
    }
    this.root.append(this.pauseBtn);
    this.mode = mode;
  }

  _makeCell(key, spec) {
    const el = document.createElement('div');
    el.className = spec.value ? 'tb-cell tb-cell--value' : 'tb-cell';
    el.setAttribute('data-tb', key);

    const ico = document.createElement('svg');
    ico.setAttribute('class', 'tb-ico');
    ico.setAttribute('viewBox', '0 0 24 24');
    ico.setAttribute('aria-hidden', 'true');
    ico.innerHTML = ICONS[spec.icon] || '';

    const body = document.createElement('div');
    body.className = 'tb-body';

    const label = document.createElement('span');
    label.className = 'tb-label';
    const txt = spec.label ? t(spec.label) : null;
    label.textContent = (txt && txt !== spec.label) ? txt : spec.fallback;

    const val = document.createElement('span');
    val.className = 'tb-val' + (spec.big ? ' tb-val--big' : '') + (spec.focal ? ' tb-val--focal' : '');
    const b = document.createElement('b');
    b.id = `tb-${key}-val`;
    const small = document.createElement('small');
    small.id = `tb-${key}-sub`;
    val.append(b, small);

    body.append(label, val);

    let fill = null, hint = null;
    if (spec.gauge) {
      const gauge = document.createElement('div');
      gauge.className = 'tb-gauge';
      fill = document.createElement('i');
      fill.id = `tb-${key}-fill`;
      if (spec.gaugeColor) fill.className = `fill-${spec.gaugeColor}`;
      gauge.append(fill);
      body.append(gauge);
    }
    if (spec.focal) {
      hint = document.createElement('span');
      hint.id = `tb-${key}-hint`;
      hint.className = 'tb-hint';
      body.append(hint);
    }

    el.append(ico, body);
    return { el, spec, b, small, fill, hint };
  }

  _show(on) {
    if (on === this.visible) return;
    this.visible = on;
    this.root.classList.toggle('hidden', !on);
    this.root.setAttribute('aria-hidden', on ? 'false' : 'true');
    if (this.hud) this.hud.topbarActive = on;
  }

  /**
   * Appelée chaque frame, avant hud.draw(). Détecte le mode, reconstruit la
   * barre si le mode a changé, pousse les vraies valeurs.
   */
  update(g) {
    if (this.inert) { if (this.hud) this.hud.topbarActive = false; return; }
    const mode = TopBar.detectMode(g);
    this._show(!!mode);
    if (!mode) return;
    if (mode !== this.mode) this._build(mode);

    for (const key of MODES[mode]) {
      const cell = this.cells[key];
      if (!cell) continue;
      const s = cell.spec.read(g) || {};
      setText(cell.b, s.val ?? '');
      setText(cell.small, s.sub ?? '');
      if (cell.fill) cell.fill.style.transform = `scaleX(${clamp01(s.fill ?? 0)})`;
      toggleAlert(cell.el, !!s.alert);
      if (cell.hint) this._setHint(cell.hint, s.hint);
    }
  }

  _setHint(node, hint) {
    if (!hint) { node.textContent = ''; node.classList.remove('good', 'bad'); return; }
    node.textContent = hint.txt;
    node.classList.toggle('good', !!hint.good);
    node.classList.toggle('bad', !hint.good);
  }
}

// --- utilitaires ------------------------------------------------------------
function setText(node, value) {
  if (node && node.textContent !== String(value)) node.textContent = String(value);
}
function toggleAlert(cell, on) {
  if (cell) cell.classList.toggle('tb-alert', !!on);
}
