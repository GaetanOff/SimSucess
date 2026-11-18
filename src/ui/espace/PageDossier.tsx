import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
import type { HypothesesSecondDeces, SimulationInput } from '../../engine';
import { ErreurConflit, type Dossier } from '../../services/dossiers';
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
  // Dossier chargé pour un identifiant donné : tant que l'identifiant courant diffère, on est en chargement.
  const [charge, setCharge] = useState<{ id: string | undefined; dossier: Dossier | null } | null>(null);
  const dossier = charge && charge.id === id ? charge.dossier : undefined;

  useEffect(() => {
    let actif = true;
    services.dossiers.obtenir(utilisateur.id, id ?? '').then((d) => actif && setCharge({ id, dossier: d }));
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

type EtatEnregistrement = 'enregistre' | 'modifie' | 'enregistrement' | 'erreur' | 'conflit';

/** Contenu enregistré du dossier, sérialisé pour détecter les vraies modifications. */
const empreinte = (c: { nom: string; situation: SimulationInput; hypotheses: HypothesesSecondDeces }) => JSON.stringify(c);

function EditeurDossier({ initial }: { initial: Dossier }) {
  const { services } = useSession();
  const [situation, setSituation] = useState<SimulationInput>(initial.situation);
  const [hypotheses, setHypotheses] = useState<HypothesesSecondDeces>(initial.hypothesesSecondDeces);
  const [nom, setNom] = useState(initial.nom);
  const [etat, setEtat] = useState<EtatEnregistrement>('enregistre');
  const [detailErreur, setDetailErreur] = useState('');
  const [modifieLe, setModifieLe] = useState(initial.modifieLe);

  // Dernier état enregistré et état courant, pour n'écrire que les vraies modifications
  // et pour enregistrer ce qui reste en attente si l'on quitte la page.
  const enregistre = useRef(empreinte({ nom: initial.nom, situation: initial.situation, hypotheses: initial.hypothesesSecondDeces }));
  // Date de la version enregistrée sur laquelle s'appuient les modifications (contrôle de concurrence).
  const versionLue = useRef(initial.modifieLe);
  const courant = useRef({ nom, situation, hypotheses });
  useEffect(() => {
    courant.current = { nom, situation, hypotheses };
  });

  const conflit = useRef(false);
  const enregistrer = useRef(async (forcer = false) => {
    if (conflit.current && !forcer) return;
    const { nom: n, situation: s, hypotheses: h } = courant.current;
    const e = empreinte(courant.current);
    if (e === enregistre.current && !forcer) return;
    setEtat('enregistrement');
    try {
      if (forcer) {
        // Écrase la version de l'autre onglet : on repart de sa date de modification.
        const stocke = await services.dossiers.obtenir(initial.proprietaireId, initial.id);
        if (stocke) versionLue.current = stocke.modifieLe;
      }
      const d = await services.dossiers.enregistrer({
        ...initial,
        modifieLe: versionLue.current,
        nom: n.trim() || initial.nom,
        situation: s,
        hypothesesSecondDeces: h,
      });
      versionLue.current = d.modifieLe;
      enregistre.current = e;
      conflit.current = false;
      setModifieLe(d.modifieLe);
      setEtat('enregistre');
    } catch (err) {
      if (err instanceof ErreurConflit) {
        conflit.current = true;
        setEtat('conflit');
        return;
      }
      setDetailErreur(messageErreur(err, ''));
      setEtat('erreur');
    }
  });

  useEffect(() => {
    // En conflit, rien n'est enregistré automatiquement tant que l'utilisateur n'a pas choisi.
    if (conflit.current || empreinte({ nom, situation, hypotheses }) === enregistre.current) return;
    setEtat('modifie');
    const t = setTimeout(() => void enregistrer.current(), DELAI_ENREGISTREMENT_MS);
    return () => clearTimeout(t);
  }, [nom, situation, hypotheses]);

  useEffect(() => {
    const avantFermeture = () => void enregistrer.current();
    window.addEventListener('beforeunload', avantFermeture);
    return () => {
      window.removeEventListener('beforeunload', avantFermeture);
      // Lecture voulue de la dernière version au démontage : enregistre ce qui reste en attente.
      // oxlint-disable-next-line react-hooks/exhaustive-deps
      void enregistrer.current();
    };
  }, []);

  const libelleEtat: Record<EtatEnregistrement, string> = {
    enregistre: `Enregistré · ${formatDateHeure(modifieLe)}`,
    modifie: 'Modifications en attente…',
    enregistrement: 'Enregistrement…',
    erreur: `Échec de l’enregistrement${detailErreur ? ` — ${detailErreur}` : ''}`,
    conflit: 'Ce dossier a été modifié dans un autre onglet : vos dernières modifications ne sont pas enregistrées.',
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
          <p className={`mt-0.5 px-1 text-xs ${etat === 'erreur' || etat === 'conflit' ? 'text-erreur' : 'text-encre-3'}`} role="status">
            {libelleEtat[etat]}
          </p>
          {etat === 'conflit' && (
            <div className="mt-1 flex flex-wrap gap-2 px-1">
              <Bouton onClick={() => window.location.reload()}>Recharger la version enregistrée</Bouton>
              <Bouton variante="danger" onClick={() => void enregistrer.current(true)}>
                Écraser avec ma version
              </Bouton>
            </div>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to={`/espace/comparer?a=${initial.id}`} className="inline-flex items-center rounded-md border border-trait-fort bg-white px-3.5 py-2 text-sm font-medium text-encre hover:bg-papier">
            Comparer
          </Link>
          <Bouton onClick={() => telecharger(nomFichierExport(nom), exporterDossier(nom, situation, hypotheses))}>Exporter</Bouton>
        </div>
      </div>
      <Simulateur situation={situation} setSituation={setSituation} hypotheses={hypotheses} setHypotheses={setHypotheses} />
    </div>
  );
}
