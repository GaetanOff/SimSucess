import { MARQUE } from '../marque';
import { DESCRIPTIONS } from './descriptions';
import { ARTICLES } from './guide/articles';

/** Pages publiques indexables : titre et description, partagés par l'interface et la pré-génération HTML. */
export interface PagePublique {
  chemin: string;
  titre: string | null;
  description: string;
}


export const PAGES_PUBLIQUES: PagePublique[] = [
  { chemin: '/', titre: null, description: MARQUE.description },
  { chemin: '/fonctionnalites', titre: 'Fonctionnalités', description: DESCRIPTIONS.fonctionnalites },
  { chemin: '/guide', titre: 'Guide des successions', description: DESCRIPTIONS.guide },
  ...ARTICLES.map((a) => ({ chemin: `/guide/${a.slug}`, titre: a.titre, description: a.resume })),
  { chemin: '/faq', titre: 'Questions fréquentes', description: DESCRIPTIONS.faq },
  { chemin: '/contact', titre: 'Contact', description: DESCRIPTIONS.contact },
  { chemin: '/mentions-legales', titre: 'Mentions légales', description: DESCRIPTIONS.mentionsLegales },
  { chemin: '/confidentialite', titre: 'Confidentialité', description: DESCRIPTIONS.confidentialite },
  { chemin: '/avertissement', titre: 'Avertissement', description: DESCRIPTIONS.avertissement },
  { chemin: '/conditions-utilisation', titre: 'Conditions d’utilisation', description: DESCRIPTIONS.conditions },
];
