import { MARQUE } from '../marque';

/** Descriptions (balise meta) des pages publiques. */
export const DESCRIPTIONS = {
  fonctionnalites:
    'Ce que calcule le simulateur : liquidation du régime matrimonial, dévolution légale, options du conjoint, réserve, rapport des donations, droits de succession et assurance-vie.',
  guide: 'Fiches pratiques sur les successions en droit français : ordres d’héritiers, conjoint survivant, réserve, représentation, droits de succession.',
  faq: 'Réponses aux questions fréquentes sur le simulateur de succession : fiabilité, barèmes 2026, données personnelles, limites du calcul.',
  contact: 'Contacter l’équipe du simulateur de succession.',
  mentionsLegales: `Mentions légales du site ${MARQUE.nom}.`,
  confidentialite: `Politique de confidentialité de ${MARQUE.nom} : données traitées, stockage dans le navigateur, droits des personnes.`,
  conditions: `Conditions générales d’utilisation du site ${MARQUE.nom} et de son simulateur de succession.`,
  avertissement: 'Portée et limites du simulateur : une estimation indicative qui ne remplace pas l’avis d’un notaire.',
} as const;
