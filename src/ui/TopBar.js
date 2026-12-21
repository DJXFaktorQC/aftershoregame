// TopBar néon (mode Expédition)
// ============================================================================
// Barre d'état HTML/CSS/SVG dessinée PAR-DESSUS le canvas, branchée aux vraies
// données du jeu. Elle ne remplace le HUD canvas QUE pour le mode Expédition,
// et seulement pour ses quatre jauges : STRUCTURE (coque), CARBURANT, SOUTE et
// la valeur du BUTIN en cours. Tout le reste du HUD (cadres d'alerte
// périphériques, avertissements centraux, signal rare, distance/vitesse,
// bandeau démo, flashs) reste dessiné sur le canvas par Hud.js.
//
// Pourquoi HTML et pas canvas : JF veut un niveau de finition « néon » (dégradés
// nets, lueurs, typographie, animations d'alerte) coûteux à peindre à la main
// sur un canvas 2D et trivial en CSS. Le canvas garde ce qui borde tout l'écran
// (les cadres d'alerte), que le DOM reproduirait mal.
//
// Couleurs imposées par JF : structure = vert, carburant = orange,
// soute = violet, butin = jaune solaire. Pas de bouclier (le jeu n'en a pas).
//
// Données réelles (cf. GameManager / Player) :
//   g.player.hpRatio     structure 0→1
//   g.player.fuelRatio   carburant 0→1
//   g.cargo.loadRatio    remplissage soute 0→1
//   g.cargo.usedVolume / g.cargo.capacity / g.cargo.count   détail soute
//   g.cargo.value        valeur du butin EN COURS (≠ solde de crédits, qui est
//                        figé pendant le vol — on affiche le butin, vivant).

import { FUEL } from '../config/balance.js';
import { t } from '../config/i18n.js';

export class TopBar {
  /**
   * @param {HTMLElement} root  le conteneur #topbar
   * @param {object} hud        l'instance Hud (pour poser hud.topbarActive)
   */
  constructor(root, hud) {
    this.root = root;
    this.hud = hud;
    this.visible = false;
    // Environnement sans vrai DOM (tests logiques Node, boot-test) : le root
    // n'a pas querySelector. La TopBar reste alors inerte — le HUD canvas
    // garde la main — plutôt que de faire planter le chargement du jeu.
    this.inert = !root || typeof root.querySelector !== 'function';
    if (this.inert) { this.el = {}; return; }

    // Références DOM (lues une fois).
    this.el = {
      coqueVal:  root.querySelector('#tb-coque-val'),
      coqueFill: root.querySelector('#tb-coque-fill'),
      coqueCell: root.querySelector('[data-tb="coque"]'),
      fuelVal:   root.querySelector('#tb-fuel-val'),
      fuelFill:  root.querySelector('#tb-fuel-fill'),
      fuelCell:  root.querySelector('[data-tb="carburant"]'),
      souteVal:  root.querySelector('#tb-soute-val'),
      souteCap:  root.querySelector('#tb-soute-cap'),
      souteFill: root.querySelector('#tb-soute-fill'),
      souteCell: root.querySelector('[data-tb="soute"]'),
      butinVal:  root.querySelector('#tb-butin-val'),
      labels:    root.querySelectorAll('[data-i18n]'),
    };

    // Libellés traduits (STRUCTURE / CARBURANT / SOUTE / BUTIN).
    // On réutilise les clés HUD existantes pour rester cohérent avec le canvas.
    this._labelKeys = {
      'hud.hull':  'hud.hull',
      'hud.fuel':  'hud.fuel',
      'hud.cargo': 'hud.cargo',
      'hud.value': null, // pas de clé dédiée : on garde le texte HTML « BUTIN »
    };
    this._applyLabels();
  }

  _applyLabels() {
    for (const node of this.el.labels) {
      const key = node.getAttribute('data-i18n');
      if (key && key !== 'hud.value') {
        const txt = t(key);
        if (txt && txt !== key) node.textContent = txt;
      }
    }
  }

  /** Expédition = en jeu, hors course / convoi / patrouille Gardian. */
  static isExpedition(g) {
    if (!g || g.state == null) return false;
    if (g.race) return false;
    if (g.convoi?.actif) return false;
    if (g.gardian?.actif) return false;
    return true;
  }

  _show(on) {
    if (on === this.visible) return;
    this.visible = on;
    this.root.classList.toggle('hidden', !on);
    this.root.setAttribute('aria-hidden', on ? 'false' : 'true');
    // Le HUD canvas saute ses jauges redondantes quand la TopBar les porte.
    if (this.hud) this.hud.topbarActive = on;
  }

  /**
   * Appelée chaque frame, avant hud.draw(). Décide de l'affichage et pousse
   * les vraies valeurs dans la barre.
   */
  update(g) {
    if (this.inert) { if (this.hud) this.hud.topbarActive = false; return; }
    const show = TopBar.isExpedition(g);
    this._show(show);
    if (!show) return;

    const p = g.player;
    const cargo = g.cargo;

    // --- structure (coque) ---------------------------------------------------
    const hp = clamp01(p?.hpRatio ?? 1);
    setFill(this.el.coqueFill, hp);
    setText(this.el.coqueVal, Math.round(hp * 100));
    // Alerte quand la coque passe sous le seuil critique canvas (0.22).
    toggleAlert(this.el.coqueCell, hp <= 0.22);

    // --- carburant -----------------------------------------------------------
    const fuel = clamp01(p?.fuelRatio ?? 1);
    setFill(this.el.fuelFill, fuel);
    setText(this.el.fuelVal, Math.round(fuel * 100));
    toggleAlert(this.el.fuelCell, fuel <= FUEL.criticalWarn);

    // --- soute ---------------------------------------------------------------
    const load = clamp01(cargo?.loadRatio ?? 0);
    setFill(this.el.souteFill, load);
    setText(this.el.souteVal, Math.round(cargo?.usedVolume ?? 0));
    setText(this.el.souteCap, `/${cargo?.capacity ?? 0}`);
    // Soute pleine = alerte (on perd son temps à chercher ce qu'on ne peut
    // plus prendre). Même sémantique que le clignotement du HUD canvas.
    toggleAlert(this.el.souteCell, !!cargo?.isFull || load > 0.995);

    // --- butin (valeur en cours) ---------------------------------------------
    setText(this.el.butinVal, fmtCredits(cargo?.value ?? 0));
  }
}

// --- petits utilitaires, locaux au module ----------------------------------

function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }

// La jauge se remplit par scaleX (transform-origin: left) : pas de reflow,
// animation fluide gérée par la transition CSS.
function setFill(node, ratio) {
  if (node) node.style.transform = `scaleX(${clamp01(ratio)})`;
}

function setText(node, value) {
  if (node && node.textContent !== String(value)) node.textContent = String(value);
}

function toggleAlert(cell, on) {
  if (cell) cell.classList.toggle('tb-alert', !!on);
}

// Formatage compact des crédits : 1234 → « 1 234 », 12345 → « 12.3k ».
function fmtCredits(n) {
  n = Math.round(n);
  if (n < 10000) return n.toLocaleString('fr-CA').replace(/\u00a0/g, ' ');
  if (n < 1000000) return `${(n / 1000).toFixed(n < 100000 ? 1 : 0)}k`;
  return `${(n / 1000000).toFixed(1)}M`;
}
