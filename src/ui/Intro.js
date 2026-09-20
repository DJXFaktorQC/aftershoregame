// Lecteur de l'intro BD : huit cases, une à la fois, en plein écran.
//
// Deux exigences ont dicté la conception :
//
// 1. L'intro doit être jouable AVANT que les illustrations existent. Chaque
//    case sait se dessiner en cadre de composition — titre, texte, et le
//    rappel de ce que l'image doit montrer. On valide donc le rythme et les
//    textes tout de suite, et les images arrivent ensuite sans toucher au code.
//
// 2. Elle ne doit jamais retenir le joueur contre son gré. Un appui n'importe
//    où avance ; « passer » sort immédiatement. Un jeu de sessions de deux
//    minutes ne peut pas imposer huit écrans à qui veut juste jouer.

import { PANELS, panelImages } from './introPanels.js';
import { t } from '../config/i18n.js';
import { COLORS } from '../config/balance.js';

export class Intro {
  /**
   * @param el      section plein écran qui accueille l'intro
   * @param onDone  appelé à la fin ou à l'abandon, avec { skipped }
   */
  constructor(el, { onDone, audio } = {}) {
    this.el = el;
    this.onDone = onDone;
    this.audio = audio;
    this.index = 0;
    this.running = false;
    this._sources = new Map();   // image -> url résolue, ou null si aucune

    // Un seul écouteur, posé une fois : l'intro se rejoue depuis les options,
    // et rebrancher à chaque lecture accumulait les gestionnaires.
    this.el.addEventListener('click', (e) => this._click(e));
  }

  /** Démarre l'intro à la première case. */
  start() {
    this.index = 0;
    this.running = true;
    this._render();
    // Les cases suivantes se chargent pendant qu'on lit la première : sans
    // ça, chaque avance montrerait un trou blanc le temps du téléchargement.
    this._preload();
  }

  stop({ skipped = false } = {}) {
    if (!this.running) return;
    this.running = false;
    this.onDone && this.onDone({ skipped });
  }

  // --------------------------------------------------------------------------
  _click(e) {
    if (!this.running) return;
    if (e.target.closest('[data-intro-skip]')) {
      this.audio && this.audio.ui();
      this.stop({ skipped: true });
      return;
    }
    // Reculer d'une case : utile quand on lit trop vite, et sur mobile où un
    // appui part facilement tout seul.
    if (e.target.closest('[data-intro-back]')) {
      this.audio && this.audio.ui();
      if (this.index > 0) { this.index--; this._render(); }
      return;
    }
    this.next();
  }

  next() {
    this.audio && this.audio.ui();
    if (this.index >= PANELS.length - 1) { this.stop({ skipped: false }); return; }
    this.index++;
    this._render();
  }

  // --------------------------------------------------------------------------
  /**
   * Cherche la première image existante pour une case. Résultat mémorisé, y
   * compris l'absence : sans ça, chaque rendu relancerait quatre requêtes
   * vouées à échouer.
   */
  _resolve(panel) {
    if (this._sources.has(panel.image)) return this._sources.get(panel.image);
    if (typeof Image === 'undefined') return null;        // hors navigateur

    this._sources.set(panel.image, null);
    const urls = panelImages(panel);
    const essayer = (i) => {
      if (i >= urls.length) return;
      const img = new Image();
      img.onload = () => {
        if (img.naturalWidth > 0) {
          this._sources.set(panel.image, urls[i]);
          // Si la case est à l'écran, on la redessine avec son illustration.
          if (this.running && PANELS[this.index] === panel) this._render();
        } else essayer(i + 1);
      };
      img.onerror = () => essayer(i + 1);
      img.src = urls[i];
    };
    essayer(0);
    return null;
  }

  _preload() {
    for (const p of PANELS) this._resolve(p);
  }

  // --------------------------------------------------------------------------
  _render() {
    const i = this.index;
    const panel = PANELS[i];
    const src = this._resolve(panel);
    const derniere = i === PANELS.length - 1;

    const points = PANELS.map((_, n) =>
      `<div class="intro-dot ${n === i ? 'on' : ''}"></div>`).join('');

    const a = t(`intro.${panel.id}.a`);
    const b = t(`intro.${panel.id}.b`);
    // Toutes les cases n'ont pas de texte secondaire ; une clé absente revient
    // telle quelle et n'a rien à faire à l'écran.
    const bVisible = b && b !== `intro.${panel.id}.b`;

    const visuel = src
      ? `<img class="intro-img" src="${src}" alt="">`
      : this._placeholder(panel);

    this.el.innerHTML = `
      <div class="intro-frame">
        ${visuel}
        <div class="intro-veil"></div>
        <div class="intro-text${panel.logo ? ' with-logo' : ''}">
          ${panel.logo ? `<div class="intro-logo">
            <img src="./assets/brand/logo.webp" alt="AFTERSHORE">
            <img class="glow" src="./assets/brand/logo.webp" alt="" aria-hidden="true">
          </div>` : ''}
          <p class="intro-a">${a}</p>
          ${bVisible ? `<p class="intro-b">${b}</p>` : ''}
          ${panel.logo ? `<p class="intro-studio">${t('app.studio')}</p>` : ''}
        </div>
        <div class="intro-nav">
          <button class="intro-back" data-intro-back
            ${i === 0 ? 'disabled' : ''}>←</button>
          <div class="intro-dots">${points}</div>
          <button class="intro-skip" data-intro-skip>
            ${derniere ? t('intro.begin') : t('intro.skip')}</button>
        </div>
      </div>`;
  }

  /**
   * Cadre de composition affiché tant que l'illustration manque. Il montre
   * exactement ce que l'image doit contenir et sous quel nom la déposer :
   * l'intro se joue et se juge complètement avant qu'une seule image existe.
   */
  _placeholder(panel) {
    const couleur = COLORS[panel.accent] || COLORS.accent;
    return `
      <div class="intro-ph" style="--ph:${couleur}">
        <div class="intro-ph-in">
          <div class="intro-ph-n">${this.index + 1} / ${PANELS.length}</div>
          <div class="intro-ph-t">${t(`intro.${panel.id}.brief`)}</div>
          <code class="intro-ph-f">assets/story/${panel.image}.jpg</code>
        </div>
      </div>`;
  }
}
