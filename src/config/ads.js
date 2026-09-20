// Identifiants publicitaires — le SEUL fichier à modifier au moment de la
// mise en production (§25, étape 17 du plan pub).
//
// Rien d'autre dans le code ne connaît un identifiant AdMob : ni le gameplay,
// ni l'interface. Passer en production revient à remplir PROD ci-dessous et à
// basculer MODE.

/**
 * 'off'   — aucune publicité, nulle part. Le jeu fonctionne exactement pareil
 *           mais rien n'est chargé et le SDK n'est même pas initialisé.
 *           C'est la version qu'on garde sur son propre téléphone, et c'est
 *           aussi ce que débloquera le Supporter Pack (§26.3 du plan).
 * 'test'  — identifiants publics de Google. À utiliser pendant TOUT le
 *           développement : afficher ses vraies publicités à répétition fait
 *           suspendre le compte AdMob (§15).
 * 'prod'  — les identifiants réels, une fois l'application publiée.
 */
export const MODE = 'test';

/** Vrai quand la publicité est entièrement désactivée. */
export const ADS_OFF = MODE === 'off';

// Identifiants de test publiés par Google. Ils fonctionnent immédiatement,
// sans compte, et affichent des publicités factices.
const TEST = {
  appId: 'ca-app-pub-3940256099942544~3347511713',
  banner: 'ca-app-pub-3940256099942544/9214589741',
  rewardedTow: 'ca-app-pub-3940256099942544/5224354917',
  rewardedFuel: 'ca-app-pub-3940256099942544/5224354917',
};

// À remplir depuis la console AdMob. Voir docs/ADMOB.md pour la marche à
// suivre et les noms de blocs recommandés (§10 du plan pub).
//
//   appId  : Paramètres de l'application — format ca-app-pub-XXXX~YYYY (tilde)
//   blocs  : Blocs d'annonces          — format ca-app-pub-XXXX/YYYY (barre)
const PROD = {
  appId: '',
  banner: '',
  rewardedTow: '',
  rewardedFuel: '',
};

// Bascule automatique en test si la production est incomplète : mieux vaut des
// publicités factices qu'un écran vide ou un plantage chez le joueur.
const complet = (c) => c.appId && c.banner && c.rewardedTow && c.rewardedFuel;
export const ADS = MODE === 'prod' && complet(PROD) ? PROD : TEST;
export const ADS_ARE_TEST = ADS === TEST;

// --- appareils de développement --------------------------------------------
// Identifiants publicitaires des appareils qui ne doivent JAMAIS voir de
// vraie publicité, même en mode production. Un appareil déclaré ici reçoit
// des publicités de test : ses clics ne comptent pas, ne rapportent rien, et
// ne peuvent pas être pris pour de la fraude.
//
// C'est une protection distincte du MODE, et c'est voulu : le jour où l'on
// bascule en 'prod' pour une dernière vérification avant publication, le
// téléphone de développement doit rester inoffensif.
//
// Un clic accidentel sur une vraie publicité — un enfant, un collègue à qui
// l'on montre le jeu — suffit à faire suspendre un compte AdMob, sans
// recours. Ce n'est pas une précaution théorique.
//
// Pour trouver l'identifiant d'un appareil : lancer l'application, ouvrir une
// publicité, et chercher dans le journal Android la ligne
//   « Use RequestConfiguration.Builder.setTestDeviceIds(...) »
// Elle contient un identifiant à recopier ici.
export const TEST_DEVICES = [
  // 'ABCDEF0123456789ABCDEF0123456789',   // S25 de développement
];

// --- où la bannière s'affiche (§2 du plan pub) -----------------------------
// Le plan la prévoit partout sauf intro et tutoriel. Le gameplay reste
// discutable : 50 px sur un écran portrait, c'est 6 % de la hauteur de jeu,
// au moment où chaque pixel compte. Le réglage est ici pour qu'on puisse
// trancher après l'avoir vue plutôt qu'en théorie.
export const BANNER_SCREENS = {
  menu: true,
  garage: true,
  result: true,
  records: true,      // panneau du menu
  settings: true,     // panneau du menu
  game: true,         // à réévaluer une fois testé sur le téléphone
  intro: false,       // §2 : jamais pendant la narration
  stranded: false,    // moment de tension, pas de publicité passive
  welcome: false,     // l'écran porte déjà une offre de publicité récompensée
};
