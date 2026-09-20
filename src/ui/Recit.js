// ---------------------------------------------------------------------------
// LE LECTEUR DE RÉCIT — un générique, pas une page.
//
// Ce qu'il remplace, dans les mots du joueur : « un texte, une image, un
// bouton pour continuer... c'est exactement ce que je n'aime pas. »
//
// Ici le texte MONTE, lentement, par-dessus une scène animée. On ne clique
// pas pour lire la suite : ça se déroule. À la fin du défilement, la mission
// commence — sans écran intermédiaire.
//
// Trois décisions de conception :
//
//   1. TOUT est peint au canvas, décor et texte. Le DOM aurait été plus
//      simple pour le texte, mais alors le texte n'aurait pas pu passer
//      DEVANT une scène qui bouge, ni s'estomper dans les bords.
//
//   2. Le texte s'efface en haut et en bas. Sans ce fondu, les lignes
//      apparaissent et disparaissent d'un coup sur une arête invisible, et
//      l'effet de générique tombe à plat.
//
//   3. Un « PASSER » discret, toujours accessible. Un jeu de sessions de
//      deux minutes ne peut pas retenir qui veut jouer — et celui qui rejoue
//      une étape ratée ne doit pas resubir le récit.
// ---------------------------------------------------------------------------

import { scene } from '../render/recit.js';
import { COLORS } from '../config/balance.js';
import { t } from '../config/i18n.js';

// Vitesse de montée du texte, en pixels par seconde. Assez lent pour lire
// sans effort, assez vif pour qu'un chapitre tienne en une trentaine de
// secondes — mesuré sur les textes existants.
const VITESSE = 26;

// Marge avant que le texte n'entre, et après qu'il soit sorti : le récit ne
// doit pas commencer ni finir sur une ligne collée au bord.
const AVANT = 0.55;    // fraction de la hauteur
const APRES = 220;     // pixels après la dernière ligne

export class Recit {
  /**
   * @param canvas  le canevas du jeu — le récit s'y peint comme le reste
   * @param view    { w, h } en pixels CSS
   */
  constructor(canvas, view) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.view = view;
    this.actif = false;
    this.t = 0;
    this.defile = 0;
    this.etape = null;
    this.lignes = [];
    this.fini = false;
    this.onFini = null;
    this._scene = null;
  }

  /**
   * Démarre le récit d'une étape.
   *
   * @param etape   l'entrée de CAMPAGNE
   * @param onFini  appelé quand le texte est sorti, ou quand on passe
   */
  demarrer(etape, onFini) {
    this.etape = etape;
    this.onFini = onFini;
    this.actif = true;
    this.fini = false;
    this.t = 0;
    this.defile = 0;
    this._scene = scene(etape.id);
    this.lignes = this._decouper();
  }

  /**
   * Découpe le récit en lignes prêtes à peindre.
   *
   * Le texte vient d'i18n avec ses sauts de paragraphe. On mesure chaque mot
   * pour habiller à la largeur de l'écran : une largeur en caractères aurait
   * donné des lignes bancales, la police n'étant pas à chasse fixe partout.
   */
  _decouper() {
    const { ctx, view } = this;
    const large = view.w - 56;
    const out = [];

    const titre = t('camp.' + this.etape.id + '.titre');
    ctx.font = '700 21px ui-monospace, monospace';
    out.push({ texte: titre, titre: true, h: 34 });
    out.push({ texte: '', h: 22 });

    const corps = t('camp.' + this.etape.id + '.texte');
    ctx.font = '400 15px ui-monospace, monospace';
    for (const para of corps.split('\n')) {
      if (!para.trim()) { out.push({ texte: '', h: 16 }); continue; }
      let ligne = '';
      for (const mot of para.split(' ')) {
        const essai = ligne ? ligne + ' ' + mot : mot;
        if (ctx.measureText(essai).width > large && ligne) {
          out.push({ texte: ligne, h: 25 });
          ligne = mot;
        } else {
          ligne = essai;
        }
      }
      if (ligne) out.push({ texte: ligne, h: 25 });
      out.push({ texte: '', h: 14 });
    }

    // L'objectif ferme le récit : c'est la transition vers l'action.
    const o = this.etape._objectif;
    if (o) {
      out.push({ texte: '', h: 26 });
      out.push({ texte: t('camp.objectif'), petit: true, h: 24 });
      ctx.font = '400 15px ui-monospace, monospace';
      out.push({ texte: t(o.cle, o.params), accent: true, h: 26 });
    }
    return out;
  }

  /** Hauteur totale du texte, pour savoir quand il est sorti. */
  get hauteur() {
    return this.lignes.reduce((s, l) => s + l.h, 0);
  }

  update(dt) {
    if (!this.actif || this.fini) return;
    this.t += dt;
    this.defile += VITESSE * dt;
    // Sorti par le haut : le récit est lu.
    if (this.defile > this.view.h * AVANT + this.hauteur + APRES) {
      this.terminer();
    }
  }

  /** Sortir du récit — fin naturelle ou « PASSER ». */
  terminer() {
    if (this.fini) return;
    this.fini = true;
    this.actif = false;
    const f = this.onFini;
    this.onFini = null;
    f && f();
  }

  /** Le geste « PASSER » : un appui dans la zone du bouton. */
  clic(x, y) {
    if (!this.actif) return false;
    const b = this.zonePasser();
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
      this.terminer();
      return true;
    }
    return false;
  }

  /** La zone du bouton « PASSER », en pixels écran. */
  zonePasser() {
    const w = 108, h = 34;
    return { x: this.view.w - w - 16, y: this.view.h - h - 20, w, h };
  }

  draw() {
    if (!this.actif) return;
    const { ctx, view } = this;
    const teinte = COLORS[this.etape.accent] || COLORS.station;

    // --- le fond : noir, puis la scène animée ------------------------------
    ctx.save();
    ctx.fillStyle = '#04101f';
    ctx.fillRect(0, 0, view.w, view.h);
    this._scene(ctx, view, this.t);
    ctx.restore();

    // --- un voile sombre sous le texte -------------------------------------
    // Sans lui, le texte se perd dès qu'une étoile ou un débris passe
    // derrière. Le décor doit rester lisible, le texte davantage.
    const v = ctx.createLinearGradient(0, 0, 0, view.h);
    v.addColorStop(0, 'rgba(4,16,31,0.72)');
    v.addColorStop(0.5, 'rgba(4,16,31,0.45)');
    v.addColorStop(1, 'rgba(4,16,31,0.72)');
    ctx.save();
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, view.w, view.h);
    ctx.restore();

    // --- le texte qui monte -------------------------------------------------
    ctx.save();
    ctx.textAlign = 'center';
    let y = view.h * AVANT - this.defile;
    for (const l of this.lignes) {
      y += l.h;
      // Hors champ : on saute, sans mesurer ni peindre.
      if (y < -40 || y > view.h + 40) continue;
      if (!l.texte) continue;

      // Fondu aux deux bords : c'est ce qui fait le générique. Une ligne qui
      // apparaît d'un coup sur une arête invisible casse l'illusion.
      const hautFondu = Math.min(1, Math.max(0, (y - 10) / 90));
      const basFondu = Math.min(1, Math.max(0, (view.h - 70 - y) / 110));
      ctx.globalAlpha = Math.min(hautFondu, basFondu);

      if (l.titre) {
        ctx.font = '700 21px ui-monospace, monospace';
        ctx.fillStyle = teinte;
        ctx.shadowBlur = 18;
        ctx.shadowColor = teinte;
      } else if (l.petit) {
        ctx.font = '700 11px ui-monospace, monospace';
        ctx.fillStyle = 'rgba(140,175,210,0.9)';
        ctx.shadowBlur = 0;
      } else if (l.accent) {
        ctx.font = '700 15px ui-monospace, monospace';
        ctx.fillStyle = teinte;
        ctx.shadowBlur = 10;
        ctx.shadowColor = teinte;
      } else {
        ctx.font = '400 15px ui-monospace, monospace';
        ctx.fillStyle = '#dCe8f5';
        ctx.shadowBlur = 0;
      }
      ctx.fillText(l.texte, view.w / 2, y);
    }
    ctx.restore();

    // --- « PASSER », discret mais toujours là -------------------------------
    const b = this.zonePasser();
    ctx.save();
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = 'rgba(160,195,230,0.55)';
    ctx.lineWidth = 1;
    ctx.strokeRect(b.x, b.y, b.w, b.h);
    ctx.font = '700 11px ui-monospace, monospace';
    ctx.fillStyle = 'rgba(190,215,240,0.95)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(t('camp.passer'), b.x + b.w / 2, b.y + b.h / 2 + 1);
    ctx.restore();
  }
}
