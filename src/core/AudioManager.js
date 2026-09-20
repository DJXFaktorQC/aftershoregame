// Audio 100 % synthétisé (WebAudio) — aucun asset, aucune latence de chargement.
// Musique : basse pulsée + arpège dont l'intensité suit la menace (§22).

import { clamp } from './util.js';

// Niveau du thème d'ouverture. Volontairement bas : il joue sur des écrans
// calmes, souvent au lancement dans une pièce silencieuse, et il n'a pas le
// filtre passe-bas qui adoucit les pistes de jeu.
const MENU_GAIN = 0.42;

export class AudioManager {
  constructor(settings) {
    this.settings = settings;
    this.ctx = null;
    this.ready = false;
    this.intensity = 0;
    this._beamGain = null;
    this._musicTimer = null;
    this._step = 0;
    this._combo = 0;        // ramassages enchaînés : fait monter la hauteur
    this._lastPickup = 0;
    this.playlist = [];        // pistes fournies ; vide = synthèse
    this._track = null;
    this._trackTimer = null;
    this._players = null;
    this._lastTrackIndex = -1;
    // Thème d'ouverture : joué une seule fois par session, jamais bouclé.
    this._menu = null;
    this._menuPause = null;    // mis de côté quand l'app passe en arrière-plan
    this._menuFetched = false; // fichier mis en cache avant le 1er geste
    this._menuDone = false;
  }

  init() {
    if (this.ready) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.9;
    this.master.connect(this.ctx.destination);

    this.sfxBus = this.ctx.createGain();
    this.sfxBus.gain.value = this.settings.sfx ? 1 : 0;
    this.sfxBus.connect(this.master);

    this.musicBus = this.ctx.createGain();
    this.musicBus.gain.value = this.settings.music ? 0.5 : 0;
    this.musicBus.connect(this.master);

    // Bruit blanc réutilisable
    const len = this.ctx.sampleRate * 1.2;
    this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

    this._initBeam();
    this.ready = true;
  }

  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); }

  /**
   * Déverrouille l'audio sur un geste utilisateur. À rappeler à CHAQUE geste
   * tant que ce n'est pas « running » : sur mobile, la première tentative
   * peut être refusée, et un écouteur en `once` condamnerait le son pour
   * toute la session.
   * @returns true quand le contexte tourne — l'appelant peut arrêter d'essayer.
   */
  async unlock() {
    this.init();
    if (!this.ctx) return true;          // pas de WebAudio : inutile d'insister
    if (this.ctx.state === 'running') return true;
    // resume() est asynchrone : tester l'état juste après renvoie encore
    // « suspended » et ferait croire à un échec.
    try { await this.ctx.resume(); } catch (e) { /* geste refusé, on réessaiera */ }
    return this.ctx.state === 'running';
  }

  applySettings() {
    if (!this.ready) return;
    this.sfxBus.gain.value = this.settings.sfx ? 1 : 0;
    this.musicBus.gain.value = this.settings.music ? 0.5 : 0;
  }

  // --- briques ------------------------------------------------------------
  _tone(freq, dur, { type = 'square', gain = 0.18, slide = 0, delay = 0, bus = null } = {}) {
    if (!this.ready) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(bus || this.sfxBus);
    o.start(t); o.stop(t + dur + 0.03);
  }

  _noise(dur, { gain = 0.25, freq = 900, q = 1, type = 'lowpass', delay = 0, slide = 0 } = {}) {
    if (!this.ready) return;
    const t = this.ctx.currentTime + delay;
    const s = this.ctx.createBufferSource();
    s.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.sfxBus);
    s.start(t); s.stop(t + dur + 0.02);
  }

  // --- rayon tracteur (bourdonnement continu) -----------------------------
  _initBeam() {
    const o = this.ctx.createOscillator();
    const o2 = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    const f = this.ctx.createBiquadFilter();
    o.type = 'sawtooth'; o.frequency.value = 74;
    o2.type = 'sine'; o2.frequency.value = 111;
    f.type = 'lowpass'; f.frequency.value = 620; f.Q.value = 6;
    g.gain.value = 0.0001;
    o.connect(f); o2.connect(f); f.connect(g); g.connect(this.sfxBus);
    o.start(); o2.start();
    this._beamGain = g;
    this._beamFilter = f;
  }

  beam(activeCount) {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    const target = activeCount > 0 ? clamp(0.02 + activeCount * 0.022, 0, 0.11) : 0.0001;
    this._beamGain.gain.setTargetAtTime(target, t, 0.08);
    this._beamFilter.frequency.setTargetAtTime(520 + activeCount * 140, t, 0.12);
  }

  // --- voix de synthèse ---------------------------------------------------
  /**
   * « Youhou ! » d'enfant, entièrement synthétisé (aucun échantillon).
   * Une voyelle = une source riche filtrée par deux formants. On glisse F2
   * de /u/ vers /o/ pendant que la hauteur monte puis redescend : l'oreille
   * y entend un « you-hou ».
   */
  _voice(base, dur, { gain = 0.13, delay = 0, detune = 0 } = {}) {
    if (!this.ready) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.detune.value = detune;

    // Contour de hauteur : montée vive, petite retombée — l'intonation du cri.
    osc.frequency.setValueAtTime(base * 0.82, t);
    osc.frequency.exponentialRampToValueAtTime(base * 1.45, t + dur * 0.22);
    osc.frequency.exponentialRampToValueAtTime(base * 1.28, t + dur * 0.55);
    osc.frequency.exponentialRampToValueAtTime(base * 0.95, t + dur);

    // Vibrato léger : sans lui la voix sonne robotique.
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    lfo.frequency.value = 5.5;
    lfoGain.gain.value = base * 0.035;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    // Formants : F1 fixe (hauteur de mâchoire), F2 glissant (u -> o).
    const mk = (freq, q, level) => {
      const f = this.ctx.createBiquadFilter();
      f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
      const g = this.ctx.createGain();
      g.gain.value = level;
      osc.connect(f); f.connect(g);
      return { f, g };
    };
    const f1 = mk(330, 7, 1.0);
    const f2 = mk(760, 9, 0.75);
    const f3 = mk(2500, 6, 0.18);
    f2.f.frequency.setValueAtTime(700, t);
    f2.f.frequency.linearRampToValueAtTime(1150, t + dur * 0.3);
    f2.f.frequency.linearRampToValueAtTime(640, t + dur);

    // Enveloppe : attaque douce, chute naturelle.
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(gain, t + 0.05);
    env.gain.setValueAtTime(gain, t + dur * 0.6);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    f1.g.connect(env); f2.g.connect(env); f3.g.connect(env);
    env.connect(this.sfxBus);
    osc.start(t); lfo.start(t);
    osc.stop(t + dur + 0.05); lfo.stop(t + dur + 0.05);
  }

  /** level 0 = un enfant, 1 = deux, 2 = toute la bande. */
  cheer(level = 0) {
    if (!this.ready) return;
    const R = Math.random;
    const base = 300 + R() * 90;
    const dur = 0.42 + R() * 0.16;
    this._voice(base, dur, { gain: 0.14 });
    if (level >= 1) {
      this._voice(base * 1.19, dur * 0.92, { gain: 0.1, delay: 0.05 + R() * 0.05, detune: 18 });
    }
    if (level >= 2) {
      this._voice(base * 0.84, dur * 1.05, { gain: 0.095, delay: 0.02 + R() * 0.07, detune: -22 });
      this._voice(base * 1.5, dur * 0.8, { gain: 0.075, delay: 0.11 + R() * 0.06, detune: 9 });
    }
  }

  // --- effets -------------------------------------------------------------
  /**
   * Ramassage : la hauteur monte à chaque objet pris coup sur coup, comme
   * une série de pièces. Le combo retombe après un court silence.
   */
  pickup(tier = 0) {
    if (!this.ready) return;
    const now = this.ctx.currentTime;
    if (now - this._lastPickup > 1.15) this._combo = 0;
    else this._combo = Math.min(this._combo + 1, 14);
    this._lastPickup = now;

    const step = Math.pow(2, this._combo / 12);
    const base = (505 + tier * 120) * step * (0.98 + Math.random() * 0.04);
    this._tone(base, 0.075, { type: 'square', gain: 0.11 });
    this._tone(base * 1.5, 0.1, { type: 'square', gain: 0.075, delay: 0.045 });
    if (tier >= 3) this._tone(base * 2, 0.18, { type: 'triangle', gain: 0.085, delay: 0.09 });
  }

  bigPickup() {
    this._tone(180, 0.3, { type: 'sawtooth', gain: 0.14, slide: 260 });
    this._noise(0.22, { gain: 0.14, freq: 500 });
  }

  hit(force = 1) {
    this._noise(0.16 + force * 0.1, { gain: 0.22 * force, freq: 340, type: 'lowpass' });
    this._tone(120, 0.16, { type: 'square', gain: 0.14 * force, slide: -70 });
  }

  explode() {
    this._noise(0.7, { gain: 0.38, freq: 1400, type: 'lowpass' });
    this._tone(90, 0.6, { type: 'sawtooth', gain: 0.22, slide: -60 });
  }

  shoot() { this._tone(760, 0.07, { type: 'square', gain: 0.06, slide: -420 }); }

  // --- consommables -------------------------------------------------------
  /** Nitro : souffle de réacteur qui monte. */
  nitro() {
    this._noise(0.6, { gain: 0.3, freq: 2600, type: 'bandpass', q: 1.2 });
    this._tone(150, 0.5, { type: 'sawtooth', gain: 0.17, slide: 480 });
    this._tone(300, 0.45, { type: 'square', gain: 0.07, slide: 420, delay: 0.05 });
  }

  /** Contre-mesure : trois bips descendants, comme un largage de leurres. */
  decoy() {
    [900, 700, 540].forEach((f, i) =>
      this._tone(f, 0.12, { type: 'triangle', gain: 0.12, delay: i * 0.09 }));
    this._noise(0.35, { gain: 0.13, freq: 3200, type: 'highpass', delay: 0.05 });
  }

  /** Répulseur : coup sourd puis onde qui s'éloigne. */
  repulse() {
    this._tone(90, 0.55, { type: 'sine', gain: 0.26, slide: -40 });
    this._noise(0.5, { gain: 0.26, freq: 700, type: 'lowpass' });
    this._tone(420, 0.4, { type: 'triangle', gain: 0.1, slide: -320, delay: 0.04 });
  }

  alarm() {
    this._tone(880, 0.1, { type: 'square', gain: 0.1 });
    this._tone(660, 0.12, { type: 'square', gain: 0.1, delay: 0.12 });
  }

  signal() {
    this._tone(1200, 0.08, { type: 'sine', gain: 0.11 });
    this._tone(1600, 0.08, { type: 'sine', gain: 0.11, delay: 0.1 });
    this._tone(2000, 0.16, { type: 'sine', gain: 0.11, delay: 0.2 });
  }

  dock() {
    [392, 523, 659, 784].forEach((f, i) =>
      this._tone(f, 0.28, { type: 'triangle', gain: 0.13, delay: i * 0.07 }));
  }

  sell(step = 0) {
    this._tone(600 + step * 40, 0.06, { type: 'square', gain: 0.08 });
  }

  buy() {
    this._tone(440, 0.09, { type: 'square', gain: 0.12 });
    this._tone(660, 0.14, { type: 'square', gain: 0.12, delay: 0.07 });
  }

  deny() { this._tone(150, 0.18, { type: 'square', gain: 0.12, slide: -50 }); }

  ui() { this._tone(880, 0.04, { type: 'square', gain: 0.05 }); }

  /**
   * Salve du canon de patrouille.
   *
   * Trois claquements très rapprochés plutôt qu'un seul : l'oreille doit
   * entendre une rafale, pas un coup isolé, sinon la salve ne se distingue
   * pas d'un tir simple. Volume délibérément bas — répété toutes les trois
   * secondes en plein combat, un son moyen devient vite fatigant.
   */
  shot() {
    for (let i = 0; i < 3; i++) {
      this._tone(560 - i * 30, 0.045, {
        type: 'square', gain: 0.04, slide: -280, delay: i * 0.035,
      });
    }
  }

  /**
   * Bip de décompte avant une course. Les trois premiers sont graves et
   * secs ; le départ est aigu et tenu — la convention est universelle, on
   * part au son aigu sans avoir à lire l'écran.
   */
  countdown(depart = false) {
    if (depart) {
      this._tone(1320, 0.42, { type: 'square', gain: 0.13 });
      this._tone(880, 0.38, { type: 'triangle', gain: 0.09, delay: 0.01 });
      return;
    }
    this._tone(660, 0.13, { type: 'square', gain: 0.10 });
  }

  full() { this._tone(260, 0.12, { type: 'square', gain: 0.09, slide: -60 }); }

  // --- musique ------------------------------------------------------------
  /** Note tenue et filtrée : une nappe, pas un bip. */
  _pad(freq, dur, gain) {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const o2 = this.ctx.createOscillator();
    o.type = 'triangle'; o.frequency.value = freq;
    o2.type = 'sine'; o2.frequency.value = freq * 1.003;   // battement léger
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(freq * 5, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(120, freq * 2), t + dur);
    f.Q.value = 1.2;
    const g = this.ctx.createGain();
    // Attaque et extinction longues : c'est ce qui empêche l'effet « bip ».
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + dur * 0.35);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f); o2.connect(f); f.connect(g); g.connect(this.musicBus);
    o.start(t); o2.start(t);
    o.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
  }

  /**
   * Ambiance spatiale (§22) : nappes lentes, notes rares, intensité qui monte
   * avec le danger. L'ancienne version jouait un arpège carré toutes les
   * 0,4 s — au bout de dix secondes ce n'était plus de la musique mais une
   * alarme.
   */
  /**
   * Charge la liste des pistes (assets/music/tracks.json). En flux : rien
   * n'est décodé d'avance, donc cinq morceaux de cinq minutes ne coûtent pas
   * plus de mémoire qu'un seul. Sans fichier, la synthèse reste en place.
   * @returns nombre de pistes disponibles.
   */
  async loadPlaylist(url) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error('manifeste absent');
      const data = await res.json();
      const base = url.slice(0, url.lastIndexOf('/') + 1);
      this.playlist = (data.tracks || [])
        .filter((t) => t && t.src)
        .map((t) => ({ src: base + t.src, head: Number(t.head) || 0, name: t.name || t.src }));
      if (!this.playlist.length) throw new Error('liste vide');
      // Bascule immédiate si la synthèse tournait déjà.
      if (this._musicTimer) { this.stopMusic(); this.startMusic(); }
      return this.playlist.length;
    } catch (e) {
      console.info('[audio] pas de musique fournie, synthèse conservée');
      this.playlist = [];
      return 0;
    }
  }

  /** Piste au hasard, jamais deux fois la même d'affilée. */
  _pickTrack() {
    const n = this.playlist.length;
    if (n === 1) return this.playlist[0];
    let i;
    do { i = Math.floor(Math.random() * n); } while (i === this._lastTrackIndex);
    this._lastTrackIndex = i;
    return this.playlist[i];
  }

  // --- musique des menus ----------------------------------------------------
  // Thème d'ouverture : il joue UNE fois, du lancement du jeu jusqu'à ce qu'on
  // parte en expédition, puis se tait définitivement pour la session. Ce n'est
  // pas une piste de la playlist : celles-ci bouclent et suivent la tension du
  // jeu, alors que ce morceau a un début, une fin, et ne revient pas.

  /**
   * Met le thème en cache avant qu'on en ait besoin. Télécharger un fichier
   * ne demande aucun geste utilisateur, contrairement à sa lecture : au
   * premier contact, le son part alors immédiatement au lieu d'attendre le
   * chargement de près d'un mégaoctet.
   */
  preloadMenuMusic(url) {
    if (this._menuFetched || typeof fetch === 'undefined') return;
    this._menuFetched = true;
    // Préchargement par le réseau, pas par un élément <audio>. Un élément créé
    // hors geste puis branché sur WebAudio se fait refuser la lecture par le
    // WebView Android : l'élément doit naître dans la pile du geste. Le
    // fichier, lui, est mis en cache HTTP — au premier contact, la lecture
    // part du cache sans attendre le réseau.
    fetch(url, { cache: 'force-cache' }).catch(() => {
      // Réseau indisponible : le fichier sera simplement chargé à la lecture.
    });
  }

  /**
   * Lance le thème des menus. Sans effet s'il a déjà joué, s'il joue déjà, ou
   * si la musique est coupée dans les options.
   */
  startMenuMusic(url) {
    if (!this.ready || !this.settings.music) return;
    if (this._menuDone || this._menu) return;

    // Nouvelle tentative après un refus : le lecteur existe déjà, il ne
    // manquait que le geste. Appelé depuis un gestionnaire d'évènement, sans
    // `await` en amont, la lecture passe cette fois.
    if (this._menuRetry) {
      const r = this._menuRetry;
      this._menuRetry = null;
      this._menu = r;
      const t0 = this.ctx.currentTime;
      r.gain.gain.cancelScheduledValues(t0);
      r.gain.gain.setValueAtTime(0.0001, t0);
      r.gain.gain.exponentialRampToValueAtTime(MENU_GAIN, t0 + 0.5);
      r.el.play().catch(() => { this._menuRetry = r; this._menu = null; });
      return;
    }

    // L'élément naît ICI, dans la pile du geste : c'est la condition pour que
    // le WebView Android autorise sa lecture. Le fichier est déjà en cache
    // HTTP grâce à preloadMenuMusic(), donc le son part sans attendre.
    const el = new Audio();
    el.preload = 'auto';
    el.crossOrigin = 'anonymous';
    el.loop = false;                 // une seule fois, c'est tout l'intérêt
    el.src = url;

    const src = this.ctx.createMediaElementSource(el);
    const gain = this.ctx.createGain();
    gain.gain.value = 0.0001;
    src.connect(gain);
    gain.connect(this.musicBus);

    this._menu = { el, gain };
    // Fondu d'entrée court : à 1,6 s on avait l'impression que le son mettait
    // du temps à venir. Le niveau, lui, est nettement sous celui des pistes de
    // jeu : celles-ci passent par un filtre passe-bas qui les adoucit, alors
    // que le thème arrive brut — à volume égal il paraissait beaucoup plus
    // fort.
    const t = this.ctx.currentTime;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(MENU_GAIN, t + 0.6);

    // Arrivé au bout, il ne rejoue pas : on marque le thème comme consommé.
    el.addEventListener('ended', () => { this._menuDone = true; this._menu = null; });
    el.play().catch((err) => {
      // Lecture refusée. `el.play()` passe un contrôle d'autoplay distinct de
      // celui du contexte WebAudio, et il exige d'être appelé DANS la pile
      // d'un vrai geste — ce qu'un `await` fait perdre. Dans l'application
      // Android ce contrôle est levé (voir MainActivity), mais pas forcément
      // dès le premier instant. On garde le lecteur prêt et on retente.
      console.info('[audio] thème refusé, nouvelle tentative plus tard',
        err && err.name);
      this._menuRetry = { el, gain, url };
      this._menu = null;
    });
  }

  /**
   * Coupe le thème des menus. `definitif` marque le thème comme consommé pour
   * la session : c'est ce qui se passe quand on lance une expédition — le
   * morceau ne doit pas reprendre au retour au menu.
   */
  stopMenuMusic({ definitif = true, fondu = 0.6 } = {}) {
    if (definitif) this._menuDone = true;
    if (!this._menu) return;
    const { el, gain } = this._menu;
    // Mise en pause temporaire : on garde le lecteur de côté pour reprendre
    // là où on en était. Un arrêt définitif, lui, libère tout.
    this._menuPause = definitif ? null : this._menu;
    this._menu = null;
    const t = this.ctx.currentTime;
    gain.gain.cancelScheduledValues(t);
    gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + fondu);
    setTimeout(() => { try { el.pause(); } catch (e) { /* déjà arrêté */ } },
      fondu * 1000 + 100);
  }

  /**
   * Reprend le thème là où il s'était arrêté, au retour d'arrière-plan.
   * Sans effet s'il était déjà terminé ou volontairement coupé.
   */
  resumeMenuMusic() {
    if (!this.ready || this._menuDone || this._menu || !this._menuPause) return;
    if (!this.settings.music) return;
    const p = this._menuPause;
    this._menuPause = null;
    this._menu = p;
    const t = this.ctx.currentTime;
    p.gain.gain.cancelScheduledValues(t);
    p.gain.gain.setValueAtTime(0.0001, t);
    p.gain.gain.exponentialRampToValueAtTime(MENU_GAIN, t + 0.5);
    p.el.play().catch(() => { this._menu = null; this._menuPause = p; });
  }

  /** Vrai si le thème des menus joue en ce moment. */
  get menuPlaying() { return !!this._menu; }

  /** Crée les deux lecteurs qui se relaieront en fondu enchaîné. */
  _initPlayers() {
    if (this._players) return;
    this._players = [0, 1].map(() => {
      const el = new Audio();
      el.preload = 'auto';
      el.crossOrigin = 'anonymous';
      const src = this.ctx.createMediaElementSource(el);
      const gain = this.ctx.createGain();
      gain.gain.value = 0;
      src.connect(gain);
      return { el, gain, busy: false };
    });
  }

  /** Courbe de fondu à puissance constante : pas de creux au croisement. */
  _xfCurve(rising, n = 64) {
    const c = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = i / (n - 1);
      c[i] = Math.max(0.0001, rising ? Math.sin(x * Math.PI / 2) : Math.cos(x * Math.PI / 2));
    }
    return c;
  }

  /**
   * Lecture en flux avec bouclage par fondu enchaîné. Une piste générée
   * démarre presque toujours en fondu et finit à plein volume : bouclée
   * telle quelle, elle creuse un trou de ~56 dB à chaque tour. On fait donc
   * repartir un second lecteur au début de la partie musicale pendant que
   * le premier s'éteint — la couture devient inaudible.
   */
  _startTrack() {
    const XF = 4;
    this._initPlayers();

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    filter.Q.value = 0.7;

    const gain = this.ctx.createGain();
    gain.gain.value = 0.85;
    filter.connect(gain);
    gain.connect(this.musicBus);
    for (const p of this._players) p.gain.connect(filter);

    const track = this._pickTrack();
    const state = { filter, gain, track, stopped: false, active: null, fading: false };
    this._track = state;

    const play = (slot, offset, fadeIn) => {
      const p = this._players[slot];
      const t = this.ctx.currentTime;
      if (p.el.src !== track.src) p.el.src = track.src;
      try { p.el.currentTime = offset; } catch (e) { /* pas encore prêt */ }
      p.gain.gain.cancelScheduledValues(t);
      if (fadeIn) {
        p.gain.gain.setValueCurveAtTime(this._xfCurve(true), t, XF);
      } else {
        p.gain.gain.setValueAtTime(1, t);
      }
      const pr = p.el.play();
      if (pr && pr.catch) pr.catch(() => { /* geste manquant : réessai au suivant */ });
      state.active = slot;
      return p;
    };

    play(0, 0, false);   // premier passage : on garde l'intro du morceau

    this._trackTimer = setInterval(() => {
      const s = this._track;
      if (!s || s.stopped || !this.ctx) return;
      const now = this.ctx.currentTime;
      const cur = this._players[s.active];
      const dur = cur.el.duration;

      // Bascule sur l'autre lecteur avant la fin.
      if (!s.fading && Number.isFinite(dur) && dur > 0 && dur - cur.el.currentTime <= XF) {
        s.fading = true;
        cur.gain.gain.cancelScheduledValues(now);
        cur.gain.gain.setValueCurveAtTime(this._xfCurve(false), now, XF);
        const next = s.active === 0 ? 1 : 0;
        play(next, s.track.head, true);
        setTimeout(() => {
          const p = this._players[s.active === 0 ? 1 : 0];
          try { p.el.pause(); } catch (e) { /* ignore */ }
          if (this._track === s) s.fading = false;
        }, XF * 1000 + 200);
      }

      // La musique suit la tension (§22).
      const i = this.intensity;
      s.filter.frequency.setTargetAtTime(700 + i * 6500, now, 0.8);
      s.gain.gain.setTargetAtTime(0.6 + i * 0.4, now, 0.8);
    }, 500);
  }

  startMusic() {
    if (!this.ready) return;
    // Une expédition commence : le thème d'ouverture cède la place et ne
    // revient plus de la session, même en repassant par le menu.
    this.stopMenuMusic();
    if (this.playlist && this.playlist.length) {
      if (this._track) return;
      this._startTrack();
      return;
    }
    if (this._musicTimer) return;
    const SCALE = [0, 3, 5, 7, 10];
    const ROOT = 55; // A1
    this._step = 0;
    const tick = () => {
      const i = this._step++;
      const inten = this.intensity;
      const rate = 1.5 - inten * 0.55;        // 1,5 s au calme, ~0,95 s sous tension

      // Nappe de basse : le socle, toujours présent mais discret.
      if (i % 2 === 0) {
        this._pad(ROOT * (i % 8 < 4 ? 1 : 1.122), rate * 2.1, 0.075 + inten * 0.03);
      }
      // Quinte supérieure quand la tension monte : ça épaissit sans piquer.
      if (inten > 0.35 && i % 4 === 1) {
        this._pad(ROOT * 1.5, rate * 1.7, 0.035 + inten * 0.025);
      }
      // Note mélodique rare et douce, jamais deux fois de suite la même.
      if (inten > 0.5 && i % 3 === 2) {
        const n = SCALE[(i * 7 + this._step) % SCALE.length];
        this._pad(ROOT * 4 * Math.pow(2, n / 12), rate * 1.2, 0.028 + inten * 0.022);
      }
      // Pulsation sourde seulement quand ça chauffe vraiment.
      if (inten > 0.7 && i % 2 === 1) {
        this._noise(0.05, { gain: 0.028 + inten * 0.03, freq: 180, type: 'lowpass' });
      }
      this._musicTimer = setTimeout(tick, rate * 1000);
    };
    tick();
  }

  stopMusic() {
    if (this._musicTimer) { clearTimeout(this._musicTimer); this._musicTimer = null; }
    if (this._trackTimer) { clearInterval(this._trackTimer); this._trackTimer = null; }
    if (this._track) {
      const { gain } = this._track;
      const t = this.ctx.currentTime;
      this._track.stopped = true;
      gain.gain.cancelScheduledValues(t);
      gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);   // fondu de sortie
      const players = this._players || [];
      setTimeout(() => {
        for (const p of players) {
          try { p.el.pause(); } catch (e) { /* ignore */ }
          p.gain.gain.value = 0;
        }
      }, 400);
      this._track = null;
    }
  }

  /** Silence total quand l'application passe en arrière-plan. */
  suspendAll() {
    this.stopMusic();
    // L'application passe en arrière-plan : le thème se tait, mais sans être
    // marqué consommé — on le reprendra là où il en était au retour.
    this.stopMenuMusic({ definitif: false, fondu: 0.25 });
    this.beam(0);
    if (this.ctx && this.ctx.state === 'running') {
      const p = this.ctx.suspend();
      if (p && p.catch) p.catch(() => {});
    }
  }

  setIntensity(v) { this.intensity = clamp(v, 0, 1); }
}
