import { StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import './index.css';
import { creerServiceAuthLocal } from './services/auth';
import { creerDepotLocal } from './services/dossiers';
import { stockageNavigateur } from './services/stockage';
import { App } from './ui/App';

// Implémentations locales (navigateur). Pour un backend, fournir d'autres implémentations des mêmes interfaces.
const stockage = stockageNavigateur();
const services = {
  auth: creerServiceAuthLocal(stockage),
  dossiers: creerDepotLocal(stockage),
  stockage,
};

const racine = document.getElementById('root')!;
const app = (
  <StrictMode>
    <App services={services} />
  </StrictMode>
);
// Page pré-générée au build (pages publiques) : on hydrate le HTML existant s'il correspond bien à l'adresse.
const chemin = window.location.pathname.replace(/(.)\/+$/, '$1');
if (racine.dataset.chemin === chemin && racine.hasChildNodes()) {
  hydrateRoot(racine, app);
} else {
  racine.replaceChildren();
  createRoot(racine).render(app);
}
