import { useEffect } from 'react';
import { MARQUE } from '../marque';

/** Titre complet de l'onglet : « Page — Marque », ou le titre de la marque pour l'accueil. */
export function titreComplet(titre: string | null): string {
  return titre ? `${titre} — ${MARQUE.nom}` : `${MARQUE.nom} — Simulateur de succession`;
}

function definirMeta(attribut: 'name' | 'property', cle: string, contenu: string) {
  let meta = document.head.querySelector<HTMLMetaElement>(`meta[${attribut}="${cle}"]`);
  if (!meta) {
    meta = document.createElement('meta');
    meta.setAttribute(attribut, cle);
    document.head.appendChild(meta);
  }
  meta.content = contenu;
}

/** Titre de l'onglet et description de la page (balises meta description et Open Graph). */
export function useTitre(titre: string | null, description: string = MARQUE.description) {
  useEffect(() => {
    const complet = titreComplet(titre);
    document.title = complet;
    definirMeta('name', 'description', description);
    definirMeta('property', 'og:title', complet);
    definirMeta('property', 'og:description', description);
  }, [titre, description]);
}
