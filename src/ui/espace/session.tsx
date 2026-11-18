import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { ServiceAuth, Utilisateur } from '../../services/auth';
import type { DepotDossiers } from '../../services/dossiers';
import type { Stockage } from '../../services/stockage';
import { EXEMPLES } from '../simulateur/exemples';

export interface Services {
  auth: ServiceAuth;
  dossiers: DepotDossiers;
  stockage: Stockage;
}

interface Session {
  services: Services;
  utilisateur: Utilisateur | null;
  /** Faux tant que la session n'a pas été lue au démarrage. */
  pret: boolean;
  /** Vrai après une déconnexion ou une suppression de compte voulue : l'espace ne redirige pas vers la connexion. */
  sortieVolontaire: boolean;
  connecter(email: string, motDePasse: string): Promise<void>;
  inscrire(nom: string, email: string, motDePasse: string): Promise<void>;
  ouvrirDemo(): Promise<void>;
  deconnecter(): Promise<void>;
  definirUtilisateur(u: Utilisateur): void;
  /** Ferme la session côté interface (après suppression du compte). */
  oublierUtilisateur(): void;
  /** Remet à zéro l'indicateur de sortie volontaire (une fois revenu sur le site public). */
  acquitterSortie(): void;
}

const ContexteSession = createContext<Session | null>(null);

/** Exemples chargés dans le compte de démonstration lors de sa première ouverture. */
const EXEMPLES_DEMO = ['communaute-usufruit', 'communaute-quart', 'representation', 'donation', 'assurance-vie'];

export function FournisseurSession({ services, children }: { services: Services; children: ReactNode }) {
  const [utilisateur, setUtilisateur] = useState<Utilisateur | null>(null);
  const [pret, setPret] = useState(false);
  const [sortieVolontaire, setSortieVolontaire] = useState(false);
  const entrer = useCallback((u: Utilisateur) => {
    setSortieVolontaire(false);
    setUtilisateur(u);
  }, []);

  useEffect(() => {
    let actif = true;
    services.auth
      .utilisateurCourant()
      .then((u) => actif && setUtilisateur(u))
      .finally(() => actif && setPret(true));
    return () => {
      actif = false;
    };
  }, [services]);

  const connecter = useCallback(async (email: string, motDePasse: string) => entrer(await services.auth.connecter(email, motDePasse)), [services, entrer]);
  const inscrire = useCallback(
    async (nom: string, email: string, motDePasse: string) => entrer(await services.auth.inscrire({ nom, email, motDePasse })),
    [services, entrer],
  );
  const ouvrirDemo = useCallback(async () => {
    const u = await services.auth.ouvrirSessionDemo();
    if ((await services.dossiers.lister(u.id)).length === 0) {
      for (const id of EXEMPLES_DEMO) {
        const ex = EXEMPLES.find((e) => e.id === id);
        if (ex) await services.dossiers.creer(u.id, ex.titre, ex.creer());
      }
    }
    entrer(u);
  }, [services, entrer]);
  const oublierUtilisateur = useCallback(() => {
    setSortieVolontaire(true);
    setUtilisateur(null);
  }, []);
  const acquitterSortie = useCallback(() => setSortieVolontaire(false), []);
  const deconnecter = useCallback(async () => {
    await services.auth.deconnecter();
    oublierUtilisateur();
  }, [services, oublierUtilisateur]);

  const valeur = useMemo(
    () => ({ services, utilisateur, pret, sortieVolontaire, connecter, inscrire, ouvrirDemo, deconnecter, definirUtilisateur: entrer, oublierUtilisateur, acquitterSortie }),
    [services, utilisateur, pret, sortieVolontaire, connecter, inscrire, ouvrirDemo, deconnecter, entrer, oublierUtilisateur, acquitterSortie],
  );
  return <ContexteSession.Provider value={valeur}>{children}</ContexteSession.Provider>;
}

export function useSession(): Session {
  const s = useContext(ContexteSession);
  if (!s) throw new Error('useSession doit être utilisé dans <FournisseurSession>');
  return s;
}

/** Utilisateur connecté (à n'utiliser que sous une route protégée). */
export function useUtilisateur(): Utilisateur {
  const { utilisateur } = useSession();
  if (!utilisateur) throw new Error('Aucun utilisateur connecté');
  return utilisateur;
}
