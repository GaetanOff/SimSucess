import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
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

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App services={services} />
  </StrictMode>,
);
