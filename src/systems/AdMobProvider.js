// Fournisseur AdMob — la seule partie du code qui parle au SDK.
//
// Elle implémente le contrat attendu par AdManager. Sur un navigateur, le
// plugin est absent : `available()` renvoie faux et AdManager reste en
// simulation. Le jeu ne change pas de comportement, seules les publicités
// deviennent réelles.

import { ADS, ADS_ARE_TEST, TEST_DEVICES, ADS_OFF } from '../config/ads.js';

/** Charge le plugin s'il existe. Renvoie null dans un navigateur. */
async function chargerPlugin() {
  try {
    const m = await import('@capacitor-community/admob');
    return m.AdMob ? m : null;
  } catch (e) {
    return null;                     // pas dans l'application native
  }
}

export class AdMobProvider {
  constructor() {
    this.mod = null;
    this.started = false;
    this.bannerVisible = false;
    this._rewardEarned = false;
  }

  /**
   * Initialise le SDK. À appeler une fois, après le consentement.
   * @returns true si AdMob est réellement disponible.
   */
  async init() {
    if (this.started) return true;
    // Version sans publicité : on ne charge même pas le SDK. Rien à
    // initialiser, rien à consentir, rien qui puisse se déclencher par
    // accident.
    if (ADS_OFF) return false;
    this.mod = await chargerPlugin();
    if (!this.mod) return false;

    await this.mod.AdMob.initialize({
      // Appareils de test : sans cette déclaration, tes propres essais
      // comptent comme de vraies impressions et faussent les statistiques —
      // voire font suspendre le compte.
      initializeForTesting: ADS_ARE_TEST || TEST_DEVICES.length > 0,
      // Les appareils listés ne voient que des publicités de test, même en
      // mode production. Leurs clics ne peuvent donc jamais être pris pour
      // de la fraude — quel que soit le doigt qui appuie.
      testingDevices: TEST_DEVICES,
    });
    this.started = true;
    return true;
  }

  // --- consentement (§16) ---------------------------------------------------
  /**
   * Formulaire Google UMP. Doit précéder tout chargement de publicité dans
   * l'Espace économique européen et au Royaume-Uni.
   */
  async requestConsent() {
    if (!this.mod) return 'unavailable';
    const info = await this.mod.AdMob.requestConsentInfo();
    if (info.isConsentFormAvailable && info.status === 'REQUIRED') {
      await this.mod.AdMob.showConsentForm();
    }
    return info.status || 'unknown';
  }

  // --- bannière (§2) --------------------------------------------------------
  /**
   * Affiche la bannière en bas de l'écran. Le jeu réserve déjà 50 px sous le
   * canvas : la bannière se pose dedans, elle ne recouvre jamais le jeu.
   */
  async showBanner() {
    if (!this.mod || this.bannerVisible) return false;
    const { BannerAdSize, BannerAdPosition } = this.mod;
    await this.mod.AdMob.showBanner({
      adId: ADS.banner,
      adSize: BannerAdSize.BANNER,            // 320 × 50, comme la maquette
      position: BannerAdPosition.BOTTOM_CENTER,
      margin: 0,
      isTesting: ADS_ARE_TEST,
    });
    this.bannerVisible = true;
    return true;
  }

  async hideBanner() {
    if (!this.mod || !this.bannerVisible) return;
    // `hide` garde la bannière en mémoire pour la ré-afficher instantanément ;
    // `remove` la détruirait et la suivante mettrait du temps à charger.
    await this.mod.AdMob.hideBanner();
    this.bannerVisible = false;
  }

  // --- publicités récompensées (§3) -----------------------------------------
  async load(adId) {
    if (!this.mod) throw new Error('AdMob indisponible');
    await this.mod.AdMob.prepareRewardVideoAd({ adId, isTesting: ADS_ARE_TEST });
  }

  /**
   * Montre la publicité et attend le verdict.
   * @returns true UNIQUEMENT si le SDK confirme la récompense (§12).
   */
  async show(adId) {
    if (!this.mod) throw new Error('AdMob indisponible');
    // `showRewardVideoAd` résout avec la récompense quand elle est gagnée, et
    // sans elle si le joueur ferme avant la fin. On ne se fie qu'à ça — ni au
    // clic, ni à l'affichage.
    const reward = await this.mod.AdMob.showRewardVideoAd();
    return !!(reward && (reward.type || reward.amount));
  }
}
