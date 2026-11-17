import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
import type { SimulationInput } from '../../engine';
import type { Dossier } from '../../services/dossiers';
import { exporterDossier, nomFichierExport } from '../../services/format';
import { telecharger } from '../composants/fichiers';
import { useTitre } from '../composants/useTitre';
import { Bouton, Carte } from '../composants/ui';
import { Simulateur } from '../simulateur/Simulateur';
import { messageErreur } from '../composants/erreurs';
import { formatDateHeure } from './resume';
import { useSession, useUtilisateur } from './session';

const DELAI_ENREGISTREMENT_MS = 600;

export function PageDossier() {
  const { id } = useParams();
  const utilisateur = useUtilisateur();
  const { services } = useSession();
  const [dossier, setDossier] = useState<Dossier | null | undefined>(undefined);

  useEffect(() => {
    let actif = true;
    setDossier(undefined);
    services.dossiers.obtenir(utilisateur.id, id ?? '').then((d) => actif && setDossier(d));
    return () => {
      actif = false;
    };
  }, [services, utilisateur.id, id]);

  useTitre(dossier ? dossier.nom : dossier === null ? 'Dossier introuvable' : 'Dossier');

  if (dossier === undefined) return <p className="text-encre-3">Chargement…</p>;
  if (dossier === null) {
    return (
      <Carte titre="Dossier introuvable">
        <p className="text-sm text-encre-2">Ce dossier n’existe pas ou a été supprimé.</p>
        <Link to="/espace" className="mt-3 inline-block font-medium text-marine underline">
          ← Retour à mes dossiers
        </Link>
      </Carte>
    );
  }
  return <EditeurDossier key={dossier.id} initial={dossier} />;
}

type EtatEnregistrement = 'enregistre' | 'modifie' | 'enregistrement' | 'erreur';

function EditeurDossier({ initial }: { initial: Dossier }) {
  const { services } = useSession();
  const [situation, setSituation] = useState<SimulationInput>(initial.situation);
  const [nom, setNom] = useState(initial.nom);
  const [etat, setEtat] = useState<EtatEnregistrement>('enregistre');
  const [detailErreur, setDetailErreur] = useState('');
  const [modifieLe, setModifieLe] = useState(initial.modifieLe);

  // Dernier état enregistré et état courant, pour n'écrire que les vraies modifications
  // et pour enregistrer ce qui reste en attente si l'on quitte la page.
  const enregistre = useRef(JSON.stringify({ nom: initial.nom, situation: initial.situation }));
  const courant = useRef({ nom, situation });
  courant.current = { nom, situation };

  const enregistrer = useRef(async () => {
    const { nom: n, situation: s } = courant.current;
    const empreinte = JSON.stringify({ nom: n, situation: s });
    if (empreinte === enregistre.current) return;
    setEtat('enregistrement');
    try {
      const d = await services.dossiers.enregistrer({ ...initial, nom: n.trim() || initial.nom, situation: s });
      enregistre.current = empreinte;
      setModifieLe(d.modifieLe);
      setEtat('enregistre');
    } catch (err) {
      setDetailErreur(messageErreur(err, ''));
      setEtat('erreur');
    }
  });

  useEffect(() => {
    if (JSON.stringify({ nom, situation }) === enregistre.current) return;
    setEtat('modifie');
    const t = setTimeout(() => void enregistrer.current(), DELAI_ENREGISTREMENT_MS);
    return () => clearTimeout(t);
  }, [nom, situation]);

  useEffect(() => {
    const avantFermeture = () => void enregistrer.current();
    window.addEventListener('beforeunload', avantFermeture);
    return () => {
      window.removeEventListener('beforeunload', avantFermeture);
      void enregistrer.current();
    };
  }, []);

  const libelleEtat: Record<EtatEnregistrement, string> = {
    enregistre: `Enregistré · ${formatDateHeure(modifieLe)}`,
    modifie: 'Modifications en attente…',
    enregistrement: 'Enregistrement…',
    erreur: `Échec de l’enregistrement${detailErreur ? ` — ${detailErreur}` : ''}`,
  };

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3 print:hidden">
        <div className="min-w-0 flex-1">
          <Link to="/espace" className="text-sm text-encre-3 hover:text-marine">
            ← Mes dossiers
          </Link>
          <label className="mt-1 block">
            <span className="sr-only">Nom du dossier</span>
            <input
              value={nom}
              onChange={(e) => setNom(e.target.value)}
              className="w-full rounded-md border border-transparent bg-transparent px-1 py-0.5 font-serif text-xl sm:text-2xl font-semibold text-marine outline-none hover:border-trait focus:border-marine focus:bg-white"
            />
          </label>
          <p className={`mt-0.5 px-1 text-xs ${etat === 'erreur' ? 'text-erreur' : 'text-encre-3'}`} role="status">
            {libelleEtat[etat]}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to={`/espace/comparer?a=${initial.id}`} className="inline-flex items-center rounded-md border border-trait-fort bg-white px-3.5 py-2 text-sm font-medium text-encre hover:bg-papier">
            Comparer
          </Link>
          <Bouton onClick={() => telecharger(nomFichierExport(nom), exporterDossier(nom, situation))}>Exporter</Bouton>
        </div>
      </div>
      <Simulateur situation={situation} setSituation={setSituation} />
    </div>
  );
}
