import { useEffect } from 'react';
import { MARQUE } from '../marque';

/** Titre de l'onglet : « Page — Marque ». */
export function useTitre(titre: string | null) {
  useEffect(() => {
    document.title = titre ? `${titre} — ${MARQUE.nom}` : `${MARQUE.nom} — Simulateur de succession`;
  }, [titre]);
}
