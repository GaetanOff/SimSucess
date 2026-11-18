/**
 * Identité du produit — seul endroit où figurent le nom, les coordonnées et les informations légales.
 * Les valeurs entre crochets sont à compléter avant toute mise en ligne.
 */
export const MARQUE = {
  nom: 'SimSuccess',
  accroche: 'La succession, calculée pas à pas.',
  description:
    'Simulateur de succession en droit français : dévolution civile, droits du conjoint, réserve héréditaire et droits de succession, avec le détail de chaque calcul et les articles de loi appliqués.',
  /** Adresse de contact réelle à renseigner (une adresse en .example est considérée comme non configurée). */
  email: 'contact@simsuccess.example',
  /** Mentions obligatoires de l'éditeur (LCEN, art. 1-1). */
  editeur: {
    raisonSociale: '[Raison sociale de l’éditeur — à compléter]',
    formeEtCapital: '[Forme juridique et capital — à compléter]',
    siege: '[Adresse du siège — à compléter]',
    telephone: '[Téléphone — à compléter]',
    rcs: '[RCS / SIREN — à compléter]',
    tva: '[N° de TVA intracommunautaire, si l’éditeur y est assujetti — à compléter]',
    directeurPublication: '[Directeur de la publication — à compléter]',
  },
  hebergeur: {
    nom: '[Nom ou raison sociale de l’hébergeur — à compléter]',
    adresse: '[Adresse de l’hébergeur — à compléter]',
    telephone: '[Téléphone de l’hébergeur — à compléter]',
  },
  miseAJourMentions: '17 novembre 2026',
} as const;

/** Vrai si une valeur de MARQUE reste à renseigner (entre crochets, ou adresse en .example). */
export const aCompleter = (valeur: string): boolean => valeur.startsWith('[') || /\.example$/i.test(valeur);

export const AVERTISSEMENT = 'Simulation indicative, ne remplace pas l’avis d’un notaire.';
