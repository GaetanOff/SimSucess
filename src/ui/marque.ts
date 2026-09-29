/**
 * Identité du produit — seul endroit où figurent le nom, les coordonnées et les informations légales.
 * Les valeurs entre crochets sont à compléter avant toute mise en ligne.
 */
export const MARQUE = {
  nom: 'SimSuccess',
  accroche: 'La succession, calculée pas à pas.',
  description:
    'Simulateur de succession en droit français : dévolution civile, droits du conjoint, réserve héréditaire et droits de succession, avec le détail de chaque calcul et les articles de loi appliqués.',
  email: 'contact@simsuccess.example',
  editeur: {
    raisonSociale: '[Raison sociale de l’éditeur — à compléter]',
    formeEtCapital: '[Forme juridique et capital — à compléter]',
    siege: '[Adresse du siège — à compléter]',
    rcs: '[RCS / SIREN — à compléter]',
    directeurPublication: '[Directeur de la publication — à compléter]',
  },
  hebergeur: '[Nom, adresse et téléphone de l’hébergeur — à compléter]',
  miseAJourMentions: '29 septembre 2026',
} as const;

export const AVERTISSEMENT = 'Simulation indicative, ne remplace pas l’avis d’un notaire.';
