// Statistiques de jeu (web uniquement).
//
// Objectif : savoir si le jeu tient debout entre les mains d'inconnus. Pas
// qui joue, mais COMMENT on y joue — combien de runs, combien meurent, à
// quelle distance, quel vaisseau on achète, où l'on décroche.
//
// Trois principes tenus ici :
//
//  1. Anonyme. Aucun nom, aucun compte, aucune adresse. Un identifiant de
//     session aléatoire, régénéré à chaque visite, sert seulement à relier
//     les événements d'une même partie entre eux.
//
//  2. Silencieux. Une erreur réseau ne doit JAMAIS gêner le jeu. Tout est
//     enveloppé, tout échoue sans bruit, rien n'est jamais attendu.
//
//  3. Discret. Les événements sont regroupés et envoyés par paquets, pas un
//     par un. Sur mobile, une requête par ramassage viderait la batterie.
//
// Désactivé hors du web : l'application Android n'envoie rien, ce qui
// éviterait d'avoir à le déclarer dans la fiche Play Store.

const CLE_SESSION = 'aftershore.sid';
const MAX_LOT = 20;          // au-delà, on envoie sans attendre
const DELAI = 15000;         // sinon, toutes les 15 s

export class Telemetry {
  /**
   * @param url      point de collecte. Vide = désactivé.
   * @param version  version du jeu, pour séparer les mesures d'une build à
   *                 l'autre : un changement d'équilibrage rend les anciennes
   *                 incomparables.
   */
  constructor(url, version = '0.9') {
    this.url = url || '';
    this.version = version;
    this.file = [];
    this.timer = null;
    // Hors navigateur (tests, Android) : tout devient inerte.
    this.actif = !!url && typeof window !== 'undefined'
      && typeof fetch === 'function';
    if (!this.actif) return;

    this.session = this._session();
    // Envoi de ce qui reste quand l'onglet part : c'est le seul moment où
    // l'on peut connaître la durée réelle d'une visite.
    window.addEventListener('pagehide', () => this._vider(true));
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this._vider(true);
    });
  }

  /** Identifiant de visite, aléatoire et non persistant entre sessions. */
  _session() {
    try {
      let s = sessionStorage.getItem(CLE_SESSION);
      if (!s) {
        s = Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
        sessionStorage.setItem(CLE_SESSION, s);
      }
      return s;
    } catch {
      // Navigation privée, stockage refusé : on reste anonyme sans mémoire.
      return 'x' + Math.random().toString(36).slice(2, 10);
    }
  }

  /**
   * Note un événement. Ne renvoie rien et ne peut pas échouer bruyamment.
   *
   * @param nom     identifiant court : 'run_start', 'run_end', 'ship_buy'…
   * @param donnees valeurs chiffrées ou courtes chaînes. Jamais de texte
   *                libre venant du joueur.
   */
  track(nom, donnees = {}) {
    if (!this.actif) return;
    try {
      this.file.push({ e: nom, t: Math.round(performance.now() / 1000), ...donnees });
      if (this.file.length >= MAX_LOT) { this._vider(); return; }
      if (!this.timer) {
        this.timer = setTimeout(() => this._vider(), DELAI);
      }
    } catch { /* jamais au détriment du jeu */ }
  }

  _vider(final = false) {
    if (!this.actif || !this.file.length) return;
    const lot = this.file;
    this.file = [];
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }

    const charge = JSON.stringify({
      s: this.session,
      v: this.version,
      // Résolution d'écran : utile pour savoir si l'interface tient sur les
      // appareils réellement utilisés. Rien d'identifiant.
      w: window.innerWidth,
      h: window.innerHeight,
      ev: lot,
    });

    try {
      // sendBeacon survit à la fermeture de l'onglet, contrairement à fetch.
      if (final && navigator.sendBeacon) {
        navigator.sendBeacon(this.url, new Blob([charge], { type: 'application/json' }));
        return;
      }
      fetch(this.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: charge,
        keepalive: true,
      }).catch(() => { /* hors ligne, bloqueur, serveur muet : sans importance */ });
    } catch { /* idem */ }
  }
}
