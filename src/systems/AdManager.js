// Publicités — couche unique entre le jeu et le fournisseur (§23 du plan pub).
//
// Le jeu ne parle jamais à AdMob directement : il demande « une pub pour le
// remorquage » et reçoit un verdict. Cette séparation permet de simuler les
// publicités tant que le SDK n'est pas intégré, de tester tous les cas
// d'échec, et de remplacer AdMob plus tard sans toucher au gameplay.
//
// Deux règles du plan sont appliquées ici, pas dans l'appelant :
//
//  §12 — la récompense n'est accordée QUE sur confirmation « reward earned ».
//        Ni au clic, ni au démarrage, ni parce que la pub s'est affichée.
//  §13 — chaque récompense porte un identifiant unique ; une même récompense
//        ne peut jamais être accordée deux fois.

import { ADS_OFF } from '../config/ads.js';

/** États d'une publicité récompensée (§24). */
export const AD = {
  NOT_LOADED: 'not_loaded',
  LOADING: 'loading',
  READY: 'ready',
  SHOWING: 'showing',
  REWARDED: 'rewarded',
  FAILED: 'failed',
};

/** Emplacements. Un identifiant par usage, pour les mesurer séparément (§10). */
export const AD_SLOT = {
  TOW: 'tow',          // remorquage d'urgence en panne sèche
  FUEL: 'fuel',        // complément de carburant 75 % -> 100 %
};

export class AdManager {
  /**
   * @param save      SaveManager — mémorise les récompenses déjà accordées
   * @param provider  implémentation réelle (AdMob). Absent = simulation.
   */
  constructor(save, provider = null) {
    this.save = save;
    this.provider = provider;
    // Identifiants des blocs, remplacés par ceux de production au démarrage
    // de l'application native. Une seule source : src/config/ads.js.
    this.units = { [AD_SLOT.TOW]: '', [AD_SLOT.FUEL]: '', banner: '' };
    this.consent = null;        // null = pas encore demandé
    this._state = {
      [AD_SLOT.TOW]: AD.NOT_LOADED,
      [AD_SLOT.FUEL]: AD.NOT_LOADED,
    };
    // Une seule publicité plein écran à la fois (§24).
    this._showing = false;
  }

  /** Vrai si le fournisseur réel est branché. Faux = tout est simulé. */
  get live() { return !!this.provider; }

  state(slot) { return this._state[slot] || AD.NOT_LOADED; }
  ready(slot) { return this.state(slot) === AD.READY; }

  // --- consentement (§16) ---------------------------------------------------
  /**
   * Demande le consentement avant tout chargement. Sans fournisseur, on
   * considère le consentement accordé : rien n'est réellement collecté.
   */
  async requestConsent() {
    if (!this.provider) { this.consent = 'simulated'; return true; }
    try {
      this.consent = await this.provider.requestConsent();
      return true;
    } catch (e) {
      // Consentement impossible : on continue sans publicité personnalisée
      // plutôt que de bloquer le joueur devant un formulaire cassé.
      console.warn('[pub] consentement indisponible', e);
      this.consent = 'unknown';
      return false;
    }
  }

  // --- bannière (§2) --------------------------------------------------------
  /** Vrai si une vraie bannière est affichée (et non la maquette). */
  get bannerLive() { return !!(this.provider && this.provider.bannerVisible); }

  /**
   * Affiche ou masque la bannière. Sans fournisseur, ne fait rien : c'est la
   * maquette de l'interface qui occupe l'espace.
   */
  async setBanner(voulue) {
    if (!this.provider) return;
    // Un appel par changement d'écran : on ne redemande pas au SDK ce qui est
    // déjà dans l'état voulu.
    if (voulue === this.provider.bannerVisible) return;
    try {
      if (voulue) await this.provider.showBanner();
      else await this.provider.hideBanner();
    } catch (e) {
      // Bannière indisponible (réseau, remplissage) : le jeu continue. Le
      // §14 est clair — le joueur ne doit jamais rester bloqué.
      console.info('[pub] bannière indisponible', e && e.message);
    }
  }

  // --- préchargement (§11) --------------------------------------------------
  /**
   * Charge une publicité à l'avance. Le plan insiste : ne pas attendre la
   * panne sèche pour commencer le chargement, sinon le joueur attend devant
   * un bouton inerte au pire moment.
   */
  async preload(slot) {
    if (ADS_OFF) return;              // version sans publicité : rien à charger
    if (this.state(slot) === AD.LOADING || this.ready(slot)) return;
    this._state[slot] = AD.LOADING;
    if (!this.provider) {
      // Simulation : disponible après un court délai, comme un vrai réseau.
      setTimeout(() => {
        if (this._state[slot] === AD.LOADING) this._state[slot] = AD.READY;
      }, 400);
      return;
    }
    try {
      await this.provider.load(this.units[slot]);
      this._state[slot] = AD.READY;
    } catch (e) {
      this._state[slot] = AD.FAILED;
    }
  }

  // --- affichage et récompense ----------------------------------------------
  /**
   * Montre la publicité et n'accorde la récompense que sur confirmation.
   *
   * @param slot      AD_SLOT.*
   * @param rewardId  identifiant unique de CETTE récompense (§13). Deux appels
   *                  avec le même identifiant n'accordent qu'une récompense.
   * @returns {Promise<{granted: boolean, reason?: string}>}
   */
  async show(slot, rewardId) {
    // Déjà accordée : on ne la redonne pas, même si le joueur relance la pub.
    if (this._alreadyGranted(rewardId)) {
      return { granted: false, reason: 'deja_accordee' };
    }
    if (this._showing) return { granted: false, reason: 'deja_affichee' };

    this._showing = true;
    this._state[slot] = AD.SHOWING;
    try {
      const earned = this.provider
        ? await this.provider.show(this.units[slot])
        : await this._simulate();

      if (!earned) {
        // Fermée avant la fin : pas de récompense, mais pas d'erreur non plus.
        this._state[slot] = AD.NOT_LOADED;
        return { granted: false, reason: 'abandonnee' };
      }

      this._state[slot] = AD.REWARDED;
      this._markGranted(rewardId);
      return { granted: true };
    } catch (e) {
      // §5.2 : un échec technique ne doit pas pénaliser un joueur qui a
      // accepté de regarder. On accorde la récompense — elle coûte moins cher
      // qu'un joueur qui se sent volé.
      console.warn('[pub] échec pendant la lecture, récompense accordée', e);
      this._state[slot] = AD.FAILED;
      this._markGranted(rewardId);
      return { granted: true, reason: 'echec_compense' };
    } finally {
      this._showing = false;
      // La suivante se recharge tout de suite : le joueur peut en redemander
      // une à la prochaine expédition.
      this.preload(slot);
    }
  }

  /** Publicité simulée : deux secondes, toujours complétée. */
  _simulate() {
    return new Promise((resolve) => setTimeout(() => resolve(true), 2000));
  }

  // --- anti-double-récompense (§13) -----------------------------------------
  _grantedList() {
    if (!Array.isArray(this.save.data.adRewards)) this.save.data.adRewards = [];
    return this.save.data.adRewards;
  }

  _alreadyGranted(id) {
    return !!id && this._grantedList().includes(id);
  }

  _markGranted(id) {
    if (!id) return;
    const l = this._grantedList();
    l.push(id);
    // On ne garde que les 40 dernières : la liste sert à empêcher un double
    // clic ou un rejeu, pas à tenir un historique.
    if (l.length > 40) l.splice(0, l.length - 40);
    this.save.save();
  }
}
