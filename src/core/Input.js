// Contrôle un pouce : stick virtuel flottant (§3.1) + clavier pour le desktop.

import { clamp } from './util.js';
import { STICK, PC } from '../config/balance.js';

// Amplitude du stick : vit dans balance.js comme tout le reste de
// l'equilibrage. Elle etait codee en dur ici, hors de portee du reglage.
const MAX_RADIUS = STICK.rayon;
const DEADZONE = 0.14;

export class Input {
  constructor(el) {
    this.el = el;
    this.active = false;
    this.pointerId = null;
    this.originX = 0; this.originY = 0;
    this.curX = 0; this.curY = 0;
    this.x = 0; this.y = 0;      // vecteur normalisé -1..1
    this.power = 0;              // 0..1
    this.keys = new Set();
    // Touches d'action déjà « consommées » depuis leur dernier appui : sert à
    // pressed(), qui ne doit déclencher qu'une fois par pression. Vidé au
    // relâchement de la touche, pour qu'un nouvel appui redéclenche.
    this._consumed = new Set();
    this.onFirstTouch = null;
    this.anchor = null;      // null = stick flottant
    this._grabX = 0; this._grabY = 0;
    // Rémanence de poussée : dernier cap tenu, et ce qu'il en reste.
    this._memX = 0; this._memY = 0; this._reste = 0;
    // Dosage clavier : la poussée monte en rampe tant qu'une direction est
    // tenue (0..1), au lieu du tout-ou-rien. Vidé à l'arrêt franc.
    this._ramp = 0;
    // Dernier cap clavier tenu : la poussée y redescend après le relâché.
    this._kdirX = 0; this._kdirY = 0;

    // --- souris (desktop) -----------------------------------------------------
    // La souris contourne entièrement le chemin du stick : clic gauche tenu =
    // avancer vers le curseur, clic droit = tir. mouseActive dit si la souris
    // pilote cette frame ; mouseAimX/Y est la dernière position du curseur, en
    // pixels écran, utilisée par le jeu pour orienter le vaisseau vers lui.
    this.mouseAimX = 0; this.mouseAimY = 0;
    this.mouseHeld = false;   // clic gauche maintenu
    this.fireMouse = false;   // clic droit maintenu
    this.mouseActive = false; // la souris pousse cette frame
    this._shipScreen = null;  // position écran du vaisseau, fournie par le jeu

    el.addEventListener('pointerdown', this._down, { passive: false });
    el.addEventListener('pointermove', this._move, { passive: false });
    el.addEventListener('pointerup', this._up);
    el.addEventListener('pointercancel', this._up);
    el.addEventListener('contextmenu', (e) => e.preventDefault());

    // Un bouton souris relâché HORS du canvas n'y envoie pas de pointerup :
    // sans cet écouteur global, le vaisseau resterait « plein gaz ». On relit
    // le masque e.buttons pour savoir quel bouton tient encore.
    window.addEventListener('pointerup', (e) => {
      if (e.pointerType && e.pointerType !== 'mouse') return;
      this._syncMouseButtons(e.buttons | 0);
    });

    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.keys.add(e.key.toLowerCase());
      if (this.onFirstTouch) { this.onFirstTouch(); this.onFirstTouch = null; }
    });
    window.addEventListener('keyup', (e) => {
      const k = e.key.toLowerCase();
      this.keys.delete(k);
      // La touche est relâchée : on la « ré-arme » pour pressed(), sinon la
      // prochaine pression ne produirait plus d'edge.
      this._consumed.delete(k);
    });
    // Perte de focus : arrêt FRANC. Garder la rémanence ferait repartir le
    // vaisseau tout seul au retour dans l'onglet.
    // On vide AUSSI _consumed : un alt-tab en tenant une touche d'action envoie
    // 'blur' mais souvent aucun 'keyup' (il part sur l'autre fenêtre). Sans ce
    // nettoyage, la touche resterait marquée « consommée » et pressed() ne
    // redonnerait plus d'edge au retour tant qu'on ne l'a pas relâchée.
    window.addEventListener('blur', () => {
      this.keys.clear();
      this._consumed.clear();
      this.stop();
    });
  }

  /**
   * Ancre du stick en mode fixe, ou null en mode flottant.
   *
   * Flottant, le stick naît sous le pouce — pratique, mais le doigt se
   * retrouve au milieu de l'écran et masque ce qui arrive. Supportable en
   * expédition, coûteux en course où l'on va vite et où l'on regarde loin.
   *
   * Fixe, le stick occupe toujours la même zone en bas : le doigt ne monte
   * jamais dans le champ de jeu.
   */
  setAnchor(pos) { this.anchor = pos || null; }

  // Position du curseur dans le canvas (pixels écran), depuis un événement.
  _aimFrom(e) {
    const r = this.el.getBoundingClientRect();
    this.mouseAimX = e.clientX - r.left;
    this.mouseAimY = e.clientY - r.top;
  }

  // Met l'état des boutons souris à partir du masque e.buttons (bit 0 =
  // gauche, bit 1 = droit). Permet de relâcher un bouton sans toucher l'autre,
  // même quand l'événement arrive hors du canvas.
  _syncMouseButtons(buttons) {
    this.mouseHeld = (buttons & 1) !== 0;
    this.fireMouse = (buttons & 2) !== 0;
  }

  _down = (e) => {
    // La souris contourne entièrement le stick : clic gauche = avancer, clic
    // droit = tir. Le chemin tactile (doigt/stylet) reste intact en dessous.
    if (e.pointerType === 'mouse') {
      e.preventDefault();
      this._aimFrom(e);
      this._syncMouseButtons(e.buttons | 0);
      if (this.onFirstTouch) { this.onFirstTouch(); this.onFirstTouch = null; }
      return;
    }
    e.preventDefault();
    // Le dernier doigt posé sur le canvas prend le stick. On jouait à deux
    // doigts — un au pilotage, l'autre sur les consommables — et si le pouce
    // de pilotage se relevait un instant, l'autre doigt déjà posé ne
    // reprenait jamais la main : le vaisseau restait planté.
    this.pointerId = e.pointerId;
    this.active = true;
    const r = this.el.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    if (this.anchor) {
      // Ancre fixe : le centre ne bouge pas, seul le doigt se déplace autour.
      //
      // Le contact démarre AU CENTRE, pas là où le doigt se pose. Sans ça,
      // poser le pouce ailleurs qu'à l'ancre produisait un vecteur maximal
      // instantané : le vaisseau partait à fond dans une direction
      // arbitraire, sans que le doigt ait bougé.
      this.originX = this.anchor.x;
      this.originY = this.anchor.y;
      this.curX = this.anchor.x;
      this.curY = this.anchor.y;
      // Décalage entre le doigt et le centre : les mouvements suivants sont
      // mesurés relativement au point de contact, donc le stick répond au
      // geste où qu'on l'ait posé.
      this._grabX = x;
      this._grabY = y;
    } else {
      this.originX = this.curX = x;
      this.originY = this.curY = y;
    }
    if (this.onFirstTouch) { this.onFirstTouch(); this.onFirstTouch = null; }
  };

  _move = (e) => {
    if (e.pointerType === 'mouse') {
      this._aimFrom(e);
      // Un bouton peut tomber sans pointerup (ex. relâché pendant un drag) :
      // on resynchronise depuis le masque à chaque mouvement.
      this._syncMouseButtons(e.buttons | 0);
      return;
    }
    if (e.pointerId !== this.pointerId) return;
    e.preventDefault();
    const r = this.el.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;

    if (this.anchor) {
      // Le déplacement est relatif au point de contact : le joueur pousse
      // dans une direction depuis là où il a posé le doigt. L'ancre, elle,
      // ne bouge jamais — sinon le stick dériverait vers le haut de l'écran
      // et le pouce se remettrait à masquer la piste.
      this.curX = this.anchor.x + (x - this._grabX);
      this.curY = this.anchor.y + (y - this._grabY);
      return;
    }

    this.curX = x;
    this.curY = y;
    // Le stick « suit » le doigt s'il dépasse l'amplitude max.
    let dx = this.curX - this.originX, dy = this.curY - this.originY;
    const d = Math.hypot(dx, dy);
    if (d > MAX_RADIUS) {
      const k = (d - MAX_RADIUS) / d;
      this.originX += dx * k;
      this.originY += dy * k;
    }
  };

  _up = (e) => {
    if (e.pointerType === 'mouse') {
      this._syncMouseButtons(e.buttons | 0);
      return;
    }
    if (e.pointerId !== this.pointerId) return;
    this.release();
  };

  /**
   * Le doigt quitte le stick. La poussée SURVIT — voir la rémanence dans
   * update() : c'est ce qui permet d'aller toucher une bulle de bonus sans
   * perdre son élan.
   */
  release() {
    this.pointerId = null;
    this.active = false;
  }

  /**
   * Arrêt franc, rémanence comprise. Pour les cas où le jeu reprend la main :
   * fenêtre qui perd le focus, pause, fin de run. Laisser courir la poussée
   * ferait repartir le vaisseau tout seul à la reprise.
   */
  stop() {
    this.release();
    this._reste = 0;
    this._memX = 0; this._memY = 0;
    // La rampe clavier et son cap repartent de zéro : un alt-tab ou une pause
    // en tenant une flèche ne doit pas relancer le vaisseau à la reprise.
    this._ramp = 0; this._kdirX = 0; this._kdirY = 0;
    // Idem pour la souris : un bouton resté enfoncé pendant une pause ne doit
    // pas faire repartir le vaisseau au retour.
    this.mouseHeld = false; this.fireMouse = false; this.mouseActive = false;
    this.x = 0; this.y = 0; this.power = 0;
  }

  /**
   * À appeler une fois par frame avant la logique.
   * @param shipScreen position du vaisseau à l'écran {x,y} en pixels, ou null.
   *        Fournie par le jeu, car le curseur souris est en pixels écran.
   */
  update(dt = 0.016, shipScreen = null) {
    this._shipScreen = shipScreen;
    let vx = 0, vy = 0;
    if (this.active) {
      const dx = this.curX - this.originX, dy = this.curY - this.originY;
      const d = Math.hypot(dx, dy);
      if (d > 0.001) {
        const p = clamp(d / MAX_RADIUS, 0, 1);
        if (p > DEADZONE) {
          const scaled = (p - DEADZONE) / (1 - DEADZONE);
          vx = (dx / d) * scaled;
          vy = (dy / d) * scaled;
        }
      }
      // Mémorisé pour la rémanence : c'est le dernier cap RÉEL, pas celui
      // qu'on aurait au moment où le doigt se lève (souvent parasité par le
      // petit glissement du relâchement).
      if (vx || vy) { this._memX = vx; this._memY = vy; this._reste = STICK.remanence + STICK.fondu; }
    } else if (this._reste > 0) {
      // --- rémanence ---------------------------------------------------------
      // Le doigt a quitté le stick — pour toucher une bulle de bonus, le plus
      // souvent. Couper les moteurs ici ferait payer sa vitesse au joueur
      // chaque fois qu'il utilise un nitro, alors que le nitro sert justement
      // en pleine manœuvre.
      //
      // La poussée tient à plein pendant `remanence`, puis s'éteint en
      // fondu : un arrêt franc se sentirait comme une panne.
      this._reste -= dt;
      const k = this._reste > STICK.fondu
        ? 1
        : Math.max(0, this._reste / STICK.fondu);
      vx = this._memX * k;
      vy = this._memY * k;
    }
    // --- souris : avancer vers le curseur ------------------------------------
    // Couche intermédiaire : au-dessus du stick, sous le clavier (qui écrase).
    // Pousse seulement si le clic gauche est tenu ET le curseur hors de la
    // zone morte ; la puissance se dose avec la distance au vaisseau.
    this.mouseActive = false;
    if (this.mouseHeld && this._shipScreen) {
      const dx = this.mouseAimX - this._shipScreen.x;
      const dy = this.mouseAimY - this._shipScreen.y;
      const d = Math.hypot(dx, dy);
      if (d > PC.zoneMorteSouris) {
        const power = clamp((d - PC.zoneMorteSouris) / (PC.rayonSouris - PC.zoneMorteSouris), 0, 1);
        vx = (dx / d) * power; vy = (dy / d) * power;
        this.mouseActive = true;
        // Pas de rémanence du stick après une poussée souris relâchée.
        this._reste = 0;
      }
    }
    const k = this.keys;
    let kx = 0, ky = 0;
    if (k.has('arrowleft') || k.has('a') || k.has('q')) kx -= 1;
    if (k.has('arrowright') || k.has('d')) kx += 1;
    if (k.has('arrowup') || k.has('w') || k.has('z')) ky -= 1;
    if (k.has('arrowdown') || k.has('s')) ky += 1;
    // Dosage : la rampe monte tant qu'une direction est tenue, descend sinon.
    // Le clavier donnait 100 % dès l'appui — impossible d'ajuster finement.
    const tenue = kx || ky;
    this._ramp = clamp(
      this._ramp + (tenue ? dt / PC.monteeClavier : -dt / PC.descenteClavier),
      0, 1,
    );
    if (tenue) {
      const n = Math.hypot(kx, ky);
      // Direction mémorisée pour que la poussée redescende dans le MÊME cap
      // au relâché, au lieu de se couper net.
      this._kdirX = kx / n; this._kdirY = ky / n;
      // Direction normalisée × rampe : le cap est net, la puissance se dose.
      vx = this._kdirX * this._ramp; vy = this._kdirY * this._ramp;
      // Le clavier n'a pas besoin de rémanence : la touche EST le contact, et
      // la laisser courir ferait dériver le vaisseau après un relâchement.
      this._reste = 0;
    } else if (this._ramp > 0 && (this._kdirX || this._kdirY)) {
      // Touche relâchée mais la rampe n'est pas encore retombée : la poussée
      // décroît dans le dernier cap tenu. Ne touche pas au stick/rémanence,
      // qui n'alimentent pas vx/vy quand une direction clavier vient de finir.
      vx = this._kdirX * this._ramp; vy = this._kdirY * this._ramp;
      this._reste = 0;
    }
    this.x = vx; this.y = vy;
    this.power = Math.hypot(vx, vy);
  }

  /**
   * Edge d'une touche d'ACTION : vrai une seule fois par appui.
   *
   * Pour les gestes ponctuels — souffle, coupe-rayon, pause — qui ne doivent
   * pas se rejouer à chaque frame tant que la touche est tenue. Le pilotage,
   * lui, lit `this.keys` en continu (update()) : une direction se tient.
   *
   * `key` est comparée en minuscules, comme les touches stockées dans
   * `this.keys` (ex. ' ', 'k', 'escape', 'p').
   */
  pressed(key) {
    const k = String(key).toLowerCase();
    if (!this.keys.has(k)) return false;
    if (this._consumed.has(k)) return false;
    this._consumed.add(k);
    return true;
  }

  /**
   * Une direction de pilotage au clavier est-elle tenue cette frame ? Sert au
   * jeu à départager clavier et souris : quand le clavier pilote, la visée
   * souris ne doit pas voler l'orientation.
   */
  get clavierDirectionTenue() {
    const k = this.keys;
    return k.has('arrowleft') || k.has('arrowright') || k.has('arrowup') || k.has('arrowdown')
      || k.has('a') || k.has('d') || k.has('w') || k.has('s') || k.has('q') || k.has('z');
  }

  get stick() {
    if (this.active) {
      return { ox: this.originX, oy: this.originY, cx: this.curX, cy: this.curY, max: MAX_RADIUS };
    }
    // En mode fixe, la zone reste dessinée même sans contact : le joueur
    // sait où poser le pouce sans chercher.
    if (this.anchor) {
      return {
        ox: this.anchor.x, oy: this.anchor.y,
        cx: this.anchor.x, cy: this.anchor.y,
        max: MAX_RADIUS, idle: true,
      };
    }
    return null;
  }
}
