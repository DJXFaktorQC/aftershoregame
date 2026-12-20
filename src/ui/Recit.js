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
import { chargerVideo, chargerImage } from '../render/videoScene.js';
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

// Durée maximale d'une cinématique, en secondes. Les vidéos font 5 s ; au
// double, quelque chose ne va pas et on passe au récit sans attendre.
const CINEMA_MAX = 12;

// Durée du passage de la vidéo à l'image, en secondes. La vidéo tremble et
// s'efface, l'image apparaît dessous avec le texte. Assez long pour qu'on
// sente la secousse, assez court pour ne pas faire attendre.
const TRANSIT = 1.1;

export class Recit {
  /**
   * @param canvas  le canevas du jeu — le récit s'y peint comme le reste
   * @param view    { w, h } en pixels CSS
   */
  /**
   * @param ctx   le contexte 2D DÉJÀ créé par main.js
   * @param view  { w, h } en pixels CSS
   *
   * On REÇOIT le contexte, on ne le recrée pas. `main.js` l'ouvre avec
   * `{ alpha: false }` ; redemander `getContext('2d')` sans les mêmes
   * options renvoie null sur la WebView d'Android — le jeu se lançait, on
   * entendait le son, et l'écran restait blanc. Le Renderer et le Hud
   * reçoivent le leur de la même façon.
   */
  constructor(ctx, view) {
    this.ctx = ctx;
    this.canvas = ctx.canvas;
    this.view = view;
    this.actif = false;
    this.t = 0;
    this.defile = 0;
    this.etape = null;
    this.lignes = [];
    this.fini = false;
    this.onFini = null;
    this._scene = null;
    this.cinema = false;
    this.transit = 0;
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
    this.bilan = null;
    this._scene = scene(etape.id);
    // Vidéo de l'étape, si elle en a une. La scène peinte reste chargée :
    // elle sert de repli tant que la vidéo n'a pas décodé sa première image,
    // et définitivement si le fichier manque.
    this._libererVideo();
    this._video = chargerVideo(etape.id);
    // L'image qui prend le relais quand la cinématique est finie : la vidéo
    // montre la catastrophe, l'image ce qu'elle a laissé. Chargée tout de
    // suite pour qu'elle soit prête à l'instant du basculement.
    this._image = chargerImage(etape.id);
    // La vidéo se joue D'ABORD, seule et en plein écran — c'est un
    // ÉVÉNEMENT, pas un décor. Le texte n'entre qu'une fois qu'elle est
    // finie, sur son image figée. Une vidéo qui tourne en boucle derrière
    // un texte n'est plus qu'un fond d'écran.
    this.cinema = !!this._video;
    this.transit = 0;
    this.lignes = this._decouper();
  }

  /** Coupe la vidéo en cours, et lâche l'image de fond. */
  _libererVideo() {
    if (this._video) { this._video.liberer(); this._video = null; }
    this._image = null;
  }

  /**
   * L'ÉPILOGUE : ce que la mission vient de changer, et ce qui suit.
   *
   * Le manque que le joueur a nommé : « quand tu finis une étape, il n'y a
   * pas de continuité, j'ai dû deviner que je devais retourner au menu ».
   * Il ne savait ni s'il avait réussi, ni à quoi la mission servait.
   *
   * L'épilogue répond aux trois à la fois — verdict, conséquence, suite —
   * sur la scène animée du chapitre, et propose la mission suivante d'un
   * seul geste. On ne repasse plus jamais par le menu.
   *
   * @param bilan { reussi, etape, suivante, detail, actions }
   */
  epilogue(bilan, onFini) {
    this.etape = bilan.etape;
    this.onFini = onFini;
    this.actif = true;
    this.fini = false;
    this.t = 0;
    this.defile = 0;
    this.bilan = bilan;
    this._scene = scene(bilan.etape.id);
    // PAS de vidéo sur l'épilogue : la cinématique est un événement qui
    // n'arrive qu'une fois. La rejouer au retour de mission ferait exploser
    // le monde une seconde fois, et détruirait ce qu'elle raconte.
    this._libererVideo();
    // L'IMAGE, elle, reste : c'est le même lieu, juste après. Seule la
    // cinématique ne se rejoue pas.
    this._image = chargerImage(bilan.etape.id);
    this.cinema = false;
    this.transit = 0;
    this.lignes = this._decouperBilan();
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

  /**
   * Le texte de l'épilogue : verdict, conséquence, suite.
   *
   * Trois choses que le joueur ne savait pas en sortant d'une mission — il
   * ignorait s'il avait réussi, à quoi elle servait, et ce qu'il devait
   * faire ensuite. On répond aux trois, dans cet ordre, et brièvement : il
   * vient de jouer, il ne veut pas lire une page.
   */
  _decouperBilan() {
    const { ctx, view } = this;
    const b = this.bilan;
    const large = view.w - 56;
    const out = [];

    // 1. LE VERDICT, en grand. C'est la première question.
    ctx.font = '700 21px ui-monospace, monospace';
    out.push({
      texte: t(b.reussi ? 'camp.reussi' : 'camp.echoue'),
      titre: true, verdict: true, h: 36,
    });

    // 2. LA PREUVE : le chiffre qui dit pourquoi. En cas d'échec surtout —
    // « réessaie » sans dire ce qui manquait est une impasse.
    if (b.detail) {
      out.push({ texte: '', h: 10 });
      ctx.font = '400 14px ui-monospace, monospace';
      for (const l of this._habiller(b.detail, large, '400 14px ui-monospace, monospace')) {
        out.push({ texte: l, petit: true, h: 22 });
      }
    }

    // 3. LA CONSÉQUENCE : ce que la mission a changé dans le monde. C'est
    // elle qui donne un sens à ce qu'on vient de faire.
    const cle = `camp.${b.etape.id}.${b.reussi ? 'apres' : 'rate'}`;
    const texte = t(cle);
    if (texte !== cle) {
      out.push({ texte: '', h: 20 });
      ctx.font = '400 15px ui-monospace, monospace';
      for (const para of texte.split('\n')) {
        if (!para.trim()) { out.push({ texte: '', h: 14 }); continue; }
        for (const l of this._habiller(para, large, '400 15px ui-monospace, monospace')) {
          out.push({ texte: l, h: 25 });
        }
      }
    }

    return out;
  }

  /** Découpe un paragraphe en lignes qui tiennent dans la largeur donnée. */
  _habiller(para, large, police) {
    this.ctx.font = police;
    const out = [];
    let ligne = '';
    for (const mot of para.split(' ')) {
      const essai = ligne ? ligne + ' ' + mot : mot;
      if (this.ctx.measureText(essai).width > large && ligne) {
        out.push(ligne);
        ligne = mot;
      } else {
        ligne = essai;
      }
    }
    if (ligne) out.push(ligne);
    return out;
  }

  /** Hauteur totale du texte, pour savoir quand il est sorti. */
  get hauteur() {
    return this.lignes.reduce((s, l) => s + l.h, 0);
  }

  update(dt) {
    if (!this.actif || this.fini) return;
    this.t += dt;

    // L'ÉPILOGUE ne défile pas et ne se termine JAMAIS tout seul : il
    // s'affiche en place et attend que le joueur choisisse. C'est là toute
    // la continuité — un épilogue qui s'en irait laisserait le joueur devant
    // le menu, à deviner quoi faire, ce qu'il reprochait au jeu.
    //
    // La scène derrière continue de vivre (`this.t` avance) : on attend, on
    // ne fige pas.
    if (this.bilan) return;

    // Pendant la cinématique, le texte attend : la vidéo se joue seule, en
    // plein écran. On passe au récit quand elle est finie — ou tout de
    // suite si elle échoue, pour ne jamais bloquer le joueur.
    if (this.cinema) {
      // Filet de sécurité : au-delà de CINEMA_MAX on passe au récit quoi
      // qu'il arrive. Une vidéo qui ne rend jamais la main — réseau coupé,
      // décodage bloqué — laisserait le joueur devant un écran mort.
      if (this._video && !this._video.finie && this.t < CINEMA_MAX) return;
      // La vidéo est finie : on n'y coupe pas net. Le TRANSIT fait trembler
      // la dernière image, la fait disparaître en fondu, et l'image de
      // l'après apparaît dessous avec le texte. Une coupure franche donnait
      // l'impression d'un changement d'écran, pas d'une suite.
      this.cinema = false;
      this.transit = TRANSIT;
    }

    // Le transit s'écoule : pendant ce temps, le texte n'avance pas encore.
    if (this.transit > 0) {
      this.transit = Math.max(0, this.transit - dt);
      return;
    }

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
    // La vidéo continuerait de décoder en arrière-plan — inutile, et coûteux
    // en batterie sur un téléphone.
    this._libererVideo();
    const f = this.onFini;
    this.onFini = null;
    f && f();
  }

  /** Un appui : « PASSER » pendant un récit, une action sur un épilogue. */
  clic(x, y) {
    if (!this.actif) return false;

    if (this.bilan) {
      for (const b of this.boutons()) {
        if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
          this.fini = true;
          this.actif = false;
          this._libererVideo();
          const f = this.onFini;
          this.onFini = null;
          f && f(b.action);
          return true;
        }
      }
      return false;
    }

    const b = this.zonePasser();
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
      this.terminer();
      return true;
    }
    return false;
  }

  /**
   * Les boutons de l'épilogue, empilés en bas de l'écran.
   *
   * Le premier est NOMMÉ par ce qu'il fait — « CONTINUER — METTRE LES
   * RÉSERVES À L'ABRI » et non « suivant ». C'est ce qui remplace le retour
   * au menu : le joueur voit la suite de l'histoire et l'atteint d'un geste,
   * sans avoir à deviner qu'il doit rouvrir HISTOIRE.
   */
  boutons() {
    const actions = (this.bilan && this.bilan.actions) || [];
    const marge = 16, h = 46, ecart = 9;
    const bas = this.view.h - 22;
    return actions.map((a, i) => ({
      ...a,
      x: marge,
      y: bas - (actions.length - i) * (h + ecart) + ecart,
      w: this.view.w - marge * 2,
      h,
    }));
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

    // --- le fond : noir, puis la vidéo ou la scène animée -------------------
    // La vidéo remplace la scène peinte quand elle a décodé une image. Le
    // repli est automatique : fichier manquant, décodage refusé, ou simple
    // latence au premier affichage — on ne montre jamais de trou noir.
    ctx.save();
    ctx.fillStyle = '#04101f';
    ctx.fillRect(0, 0, view.w, view.h);
    // Trois décors possibles, dans cet ordre de priorité :
    //   - pendant la cinématique : la VIDÉO ;
    //   - une fois finie : l'IMAGE de l'après, si elle existe ;
    //   - à défaut : la scène peinte, qui ne manque jamais.
    let fond;
    if (this.cinema) {
      fond = this._video && this._video.dessiner(ctx, view);
    } else if (this.transit > 0) {
      // TRANSIT : l'image dessous, la vidéo par-dessus qui tremble et
      // s'efface. C'est le souffle de l'explosion qui retombe.
      const p = 1 - this.transit / TRANSIT;      // 0 → 1
      fond = this._image && this._image.dessiner(ctx, view);
      if (this._video) {
        ctx.save();
        // La secousse s'atténue à mesure que la vidéo disparaît : elle est
        // violente au premier instant, nulle à la fin.
        const force = (1 - p) * 26;
        ctx.translate(
          Math.sin(this.t * 61) * force,
          Math.cos(this.t * 47) * force,
        );
        ctx.globalAlpha = 1 - p;
        if (this._video.dessiner(ctx, view)) fond = true;
        ctx.restore();
      }
    } else {
      fond = (this._image && this._image.dessiner(ctx, view))
        || (this._video && this._video.dessiner(ctx, view));
    }
    if (!fond) this._scene(ctx, view, this.t);
    ctx.restore();

    // CINÉMATIQUE : la vidéo occupe tout l'écran, sans voile, sans texte,
    // sans bouton. C'est un événement qu'on regarde — pas un décor sur
    // lequel on lit. Le récit commence quand elle est finie.
    if (this.cinema) return;

    // Le texte apparaît EN FONDU pendant le transit, en même temps que la
    // vidéo s'efface. Surgir d'un coup au dernier instant ferait un saut.
    const entree = this.transit > 0 ? 1 - this.transit / TRANSIT : 1;

    // --- un voile sombre sous le texte -------------------------------------
    // Sans lui, le texte se perd dès qu'une étoile ou un débris passe
    // derrière. Le décor doit rester lisible, le texte davantage.
    // Derrière une VIDÉO, presque pas de voile : on ne masque pas une image
    // qu'on a fait produire. Un voile à 82 % la réduisait à une ambiance
    // floue — c'était protéger le texte au prix de ce qu'on veut montrer.
    //
    // La lisibilité passe alors par le TEXTE lui-même : contour sombre et
    // ombre portée, comme un sous-titre de film. Il reste lisible sur
    // n'importe quelle image, sans rien cacher.
    // Une image de fond appelle le même traitement qu'une vidéo : voile
    // léger, et texte qui porte sa propre lisibilité par son contour.
    const video = !!((this._video && this._video.pret)
      || (this._image && this._image.pret));
    const v = ctx.createLinearGradient(0, 0, 0, view.h);
    if (video) {
      // Juste de quoi asseoir les bords : le centre reste franc.
      v.addColorStop(0, 'rgba(4,16,31,0.42)');
      v.addColorStop(0.45, 'rgba(4,16,31,0.10)');
      v.addColorStop(1, 'rgba(4,16,31,0.42)');
    } else {
      v.addColorStop(0, 'rgba(4,16,31,0.72)');
      v.addColorStop(0.5, 'rgba(4,16,31,0.45)');
      v.addColorStop(1, 'rgba(4,16,31,0.72)');
    }
    ctx.save();
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, view.w, view.h);
    ctx.restore();

    // --- le texte qui monte -------------------------------------------------
    ctx.save();
    ctx.textAlign = 'center';
    // L'épilogue se place en HAUT et reste : il attend une décision, il ne
    // traverse pas l'écran. Le récit, lui, monte depuis le bas.
    let y = this.bilan ? view.h * 0.16 : view.h * AVANT - this.defile;
    for (const l of this.lignes) {
      y += l.h;
      // Hors champ : on saute, sans mesurer ni peindre.
      if (y < -40 || y > view.h + 40) continue;
      if (!l.texte) continue;

      // Fondu aux deux bords : c'est ce qui fait le générique. Une ligne qui
      // apparaît d'un coup sur une arête invisible casse l'illusion.
      //
      // L'épilogue en est exempté : son texte ne bouge pas, et l'atténuer
      // rendrait le verdict pâle — or c'est la première chose que le joueur
      // doit lire.
      if (this.bilan) {
        ctx.globalAlpha = entree;
      } else {
        const hautFondu = Math.min(1, Math.max(0, (y - 10) / 90));
        const basFondu = Math.min(1, Math.max(0, (view.h - 70 - y) / 110));
        ctx.globalAlpha = Math.min(hautFondu, basFondu) * entree;
      }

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

      // Sur une vidéo, le texte porte SA PROPRE lisibilité : un contour
      // sombre et une ombre portée, comme un sous-titre de film. C'est ce
      // qui permet de retirer le voile au lieu de noyer l'image derrière.
      if (video) {
        const remplissage = ctx.fillStyle;
        const flou = ctx.shadowBlur;
        const teinteOmbre = ctx.shadowColor;
        // L'ombre d'abord, portée par le contour : elle détache le texte de
        // ce qui passe derrière, même sur une zone claire.
        ctx.shadowBlur = 6;
        ctx.shadowColor = 'rgba(0,0,0,0.9)';
        ctx.lineWidth = 3.5;
        ctx.lineJoin = 'round';
        ctx.strokeStyle = 'rgba(2,8,18,0.92)';
        ctx.strokeText(l.texte, view.w / 2, y);
        // Puis le texte, avec son halo de couleur d'origine.
        ctx.shadowBlur = flou;
        ctx.shadowColor = teinteOmbre;
        ctx.fillStyle = remplissage;
      }
      ctx.fillText(l.texte, view.w / 2, y);
    }
    ctx.restore();

    // --- les actions de l'épilogue -----------------------------------------
    // Le premier bouton est mis en avant : c'est la suite de l'histoire, et
    // le joueur doit pouvoir la prendre sans réfléchir. Les autres sont
    // discrets — s'arrêter là reste possible, mais ce n'est pas le chemin
    // que le jeu propose.
    if (this.bilan) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      this.boutons().forEach((b, i) => {
        const fort = i === 0;
        ctx.globalAlpha = 1;
        ctx.fillStyle = fort ? rgbaTeinte(teinte, 0.16) : 'rgba(10,24,44,0.75)';
        ctx.fillRect(b.x, b.y, b.w, b.h);
        ctx.strokeStyle = fort ? teinte : 'rgba(150,185,220,0.45)';
        ctx.lineWidth = fort ? 2 : 1;
        ctx.strokeRect(b.x, b.y, b.w, b.h);
        ctx.font = fort ? '700 13px ui-monospace, monospace'
          : '700 11px ui-monospace, monospace';
        ctx.fillStyle = fort ? teinte : 'rgba(190,215,240,0.9)';
        if (fort) { ctx.shadowBlur = 12; ctx.shadowColor = teinte; }
        ctx.fillText(b.texte, b.x + b.w / 2, b.y + b.h / 2 + 1);
        ctx.shadowBlur = 0;
      });
      ctx.restore();
      return;
    }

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

/** Un « #rrggbb » en rgba(), pour le fond translucide d'un bouton. */
function rgbaTeinte(hex, a) {
  if (!hex || hex[0] !== '#') return `rgba(80,150,220,${a})`;
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
