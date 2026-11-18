/**
 * Point d'entrée de la pré-génération HTML (exécuté au build, sous Node) : rend une page publique
 * en HTML statique, Suspense et chargements différés compris. Voir scripts/prerendre.mjs.
 */
import { prerender } from 'react-dom/static';
import { creerServiceAuthLocal } from './services/auth';
import { creerDepotLocal } from './services/dossiers';
import { stockageMemoire } from './services/stockage';
import { App } from './ui/App';
import { titreComplet } from './ui/composants/useTitre';
import { PAGES_PUBLIQUES } from './ui/site/pagesPubliques';

export { PAGES_PUBLIQUES, titreComplet };

export async function rendre(chemin: string): Promise<string> {
  const stockage = stockageMemoire();
  const services = { auth: creerServiceAuthLocal(stockage), dossiers: creerDepotLocal(stockage), stockage };
  const { prelude } = await prerender(<App services={services} emplacement={chemin} />);
  return new Response(prelude).text();
}
