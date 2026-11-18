import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { formatEuros, situationVierge } from '../../engine';
import type { Dossier } from '../../services/dossiers';
import { CLE_SIMULATION_V1, exporterDossier, importerDossier, lireSimulationV1, nomFichierExport } from '../../services/format';
import { messageErreur } from '../composants/erreurs';
import { lireFichierTexte, telecharger } from '../composants/fichiers';
import { Modale } from '../composants/Modale';
import { useTitre } from '../composants/useTitre';
import { Bouton, Carte, ChampTexte, Choix } from '../composants/ui';
import { EXEMPLES } from '../simulateur/exemples';
import { formatDateHeure, resumer } from './resume';
import { useSession, useUtilisateur } from './session';

type Modal = { type: 'nouveau' } | { type: 'renommer'; dossier: Dossier } | { type: 'supprimer'; dossier: Dossier } | null;

export function TableauDeBord() {
  useTitre('Mes dossiers');
  const utilisateur = useUtilisateur();
  const { services } = useSession();
  const naviguer = useNavigate();
  const [dossiers, setDossiers] = useState<Dossier[] | null>(null);
  const [modal, setModal] = useState<Modal>(null);
  const [message, setMessage] = useState<{ ton: 'ok' | 'erreur'; texte: string } | null>(null);
  const [heritage, setHeritage] = useState(() => lireSimulationV1(services.stockage));
  const fichier = useRef<HTMLInputElement>(null);

  const recharger = useCallback(async () => setDossiers(await services.dossiers.lister(utilisateur.id)), [services, utilisateur.id]);
  useEffect(() => {
    let actif = true;
    services.dossiers.lister(utilisateur.id).then((d) => actif && setDossiers(d));
    return () => {
      actif = false;
    };
  }, [services, utilisateur.id]);

  const resumes = useMemo(() => new Map((dossiers ?? []).map((d) => [d.id, resumer(d.situation)])), [dossiers]);

  /** Exécute une action sur les dossiers et affiche l'éventuel échec (stockage plein…). */
  const tenter = async (action: () => Promise<void>) => {
    try {
      await action();
    } catch (err) {
      setModal(null);
      setMessage({ ton: 'erreur', texte: messageErreur(err) });
    }
  };

  const creer = (nom: string, modele: string) =>
    tenter(async () => {
      const ex = EXEMPLES.find((x) => x.id === modele);
      const d = await services.dossiers.creer(utilisateur.id, nom, ex ? ex.creer() : situationVierge());
      naviguer(`/espace/dossiers/${d.id}`);
    });

  const importer = async (f: File) => {
    try {
      const { nom, situation, hypothesesSecondDeces } = importerDossier(await lireFichierTexte(f));
      const d = await services.dossiers.creer(utilisateur.id, nom, situation, hypothesesSecondDeces);
      await recharger();
      setMessage({ ton: 'ok', texte: `Dossier « ${d.nom} » importé.` });
    } catch (err) {
      setMessage({ ton: 'erreur', texte: messageErreur(err, 'Import impossible : fichier illisible.') });
    }
  };

  const reprendreHeritage = () =>
    tenter(async () => {
      if (!heritage) return;
      const d = await services.dossiers.creer(utilisateur.id, 'Simulation récupérée', heritage);
      services.stockage.supprimer(CLE_SIMULATION_V1);
      setHeritage(null);
      naviguer(`/espace/dossiers/${d.id}`);
    });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl font-semibold text-marine">Mes dossiers</h1>
          <p className="text-sm text-encre-3">Bonjour {utilisateur.nom}. Chaque dossier est une simulation enregistrée automatiquement.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Bouton onClick={() => fichier.current?.click()}>Importer un fichier</Bouton>
          <Bouton variante="primaire" onClick={() => setModal({ type: 'nouveau' })}>
            + Nouveau dossier
          </Bouton>
          <input
            ref={fichier}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) void importer(f);
            }}
          />
        </div>
      </div>

      {message && (
        <p role="status" className={`rounded-md px-4 py-2.5 text-sm ${message.ton === 'ok' ? 'bg-marine-clair text-marine' : 'bg-erreur-fond text-erreur'}`}>
          {message.texte}
        </p>
      )}

      {heritage && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-or/30 bg-or-clair px-4 py-3 text-sm">
          <span>Une simulation saisie avec la version précédente du simulateur a été trouvée dans ce navigateur.</span>
          <div className="flex gap-2">
            <Bouton variante="discret" onClick={() => (services.stockage.supprimer(CLE_SIMULATION_V1), setHeritage(null))}>
              Ignorer
            </Bouton>
            <Bouton variante="primaire" onClick={reprendreHeritage}>
              La reprendre dans un dossier
            </Bouton>
          </div>
        </div>
      )}

      {dossiers === null ? (
        <p className="text-encre-3">Chargement…</p>
      ) : dossiers.length === 0 ? (
        <Carte>
          <div className="flex flex-col items-center gap-3 py-8 text-center">
            <p className="font-serif text-xl font-semibold text-marine">Aucun dossier pour l’instant</p>
            <p className="max-w-md text-sm text-encre-2">Créez votre première simulation, à partir d’une situation vierge ou d’un exemple.</p>
            <Bouton variante="primaire" onClick={() => setModal({ type: 'nouveau' })}>
              Créer un dossier
            </Bouton>
          </div>
        </Carte>
      ) : (
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {dossiers.map((d) => {
            const r = resumes.get(d.id)!;
            return (
              <li key={d.id} className="flex flex-col rounded-lg border border-trait bg-carte">
                <Link to={`/espace/dossiers/${d.id}`} className="group flex-1 px-5 pt-4">
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="font-serif text-lg font-semibold text-marine group-hover:underline">{d.nom}</h2>
                    {!r.valide ? (
                      <span className="shrink-0 rounded bg-erreur-fond px-2 py-0.5 text-xs text-erreur">Saisie incomplète</span>
                    ) : r.horsPerimetre ? (
                      <span className="shrink-0 rounded bg-hors-fond px-2 py-0.5 text-xs text-hors">Élément non géré</span>
                    ) : null}
                  </div>
                  <p className="mt-0.5 text-xs text-encre-3">Modifié le {formatDateHeure(d.modifieLe)}</p>
                  {r.valide ? (
                    <dl className="chiffre mt-3 grid grid-cols-3 gap-2 text-sm">
                      <div>
                        <dt className="text-xs text-encre-3">Actif net</dt>
                        <dd className="font-medium text-encre">{formatEuros(r.actifNet)}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-encre-3">Bénéficiaires</dt>
                        <dd className="font-medium text-encre">{r.nbBeneficiaires}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-encre-3">Droits</dt>
                        <dd className="font-medium text-encre">{formatEuros(r.totalDroits)}</dd>
                      </div>
                    </dl>
                  ) : (
                    <p className="mt-3 text-sm text-encre-2">{r.nbErreurs} point(s) à corriger avant de pouvoir calculer.</p>
                  )}
                </Link>
                <div className="mt-4 flex flex-wrap gap-1 border-t border-trait px-3 py-2">
                  <Bouton variante="discret" onClick={() => naviguer(`/espace/dossiers/${d.id}`)}>
                    Ouvrir
                  </Bouton>
                  <Bouton variante="discret" onClick={() => setModal({ type: 'renommer', dossier: d })}>
                    Renommer
                  </Bouton>
                  <Bouton
                    variante="discret"
                    onClick={() =>
                      tenter(async () => {
                        await services.dossiers.dupliquer(utilisateur.id, d.id);
                        await recharger();
                        setMessage({ ton: 'ok', texte: `Copie de « ${d.nom} » créée : modifiez-la puis comparez les deux scénarios.` });
                      })
                    }
                  >
                    Dupliquer
                  </Bouton>
                  <Bouton variante="discret" onClick={() => naviguer(`/espace/comparer?a=${d.id}`)}>
                    Comparer
                  </Bouton>
                  <Bouton variante="discret" onClick={() => telecharger(nomFichierExport(d.nom), exporterDossier(d.nom, d.situation, d.hypothesesSecondDeces))}>
                    Exporter
                  </Bouton>
                  <Bouton variante="danger" className="ml-auto" onClick={() => setModal({ type: 'supprimer', dossier: d })}>
                    Supprimer
                  </Bouton>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {/* Remontée à chaque ouverture : le formulaire repart vide sans effet de réinitialisation. */}
      <ModaleNouveau key={modal?.type === 'nouveau' ? 'ouverte' : 'fermee'} ouverte={modal?.type === 'nouveau'} onFermer={() => setModal(null)} onCreer={creer} />
      {modal?.type === 'renommer' && (
        <ModaleRenommer
          dossier={modal.dossier}
          onFermer={() => setModal(null)}
          onValider={(nom) =>
            tenter(async () => {
              await services.dossiers.enregistrer({ ...modal.dossier, nom });
              setModal(null);
              await recharger();
            })
          }
        />
      )}
      <Modale
        ouverte={modal?.type === 'supprimer'}
        titre="Supprimer le dossier"
        onFermer={() => setModal(null)}
        actions={
          <>
            <Bouton onClick={() => setModal(null)}>Annuler</Bouton>
            <Bouton
              variante="primaire"
              className="bg-erreur hover:bg-erreur/90"
              onClick={() =>
                tenter(async () => {
                  if (modal?.type !== 'supprimer') return;
                  await services.dossiers.supprimer(utilisateur.id, modal.dossier.id);
                  setModal(null);
                  await recharger();
                })
              }
            >
              Supprimer définitivement
            </Bouton>
          </>
        }
      >
        {modal?.type === 'supprimer' && (
          <p className="text-sm text-encre-2">
            Le dossier « {modal.dossier.nom} » sera supprimé de ce navigateur. Cette action est irréversible ; exportez-le d’abord si vous souhaitez le conserver.
          </p>
        )}
      </Modale>
    </div>
  );
}

function ModaleNouveau({ ouverte, onFermer, onCreer }: { ouverte: boolean; onFermer: () => void; onCreer: (nom: string, modele: string) => Promise<void> }) {
  const [nom, setNom] = useState('');
  const [modele, setModele] = useState('vierge');
  const nomParDefaut = modele === 'vierge' ? 'Nouvelle simulation' : (EXEMPLES.find((x) => x.id === modele)?.titre ?? 'Nouvelle simulation');
  return (
    <Modale
      ouverte={ouverte}
      titre="Nouveau dossier"
      onFermer={onFermer}
      actions={
        <>
          <Bouton onClick={onFermer}>Annuler</Bouton>
          <Bouton variante="primaire" onClick={() => onCreer(nom.trim() || nomParDefaut, modele)}>
            Créer et ouvrir
          </Bouton>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <ChampTexte label="Nom du dossier" valeur={nom} onChange={setNom} placeholder={nomParDefaut} aide="Par exemple : « Succession Dupont — hypothèse usufruit »." />
        <Choix
          label="Point de départ"
          valeur={modele}
          options={[{ valeur: 'vierge', libelle: 'Situation vierge' }, ...EXEMPLES.map((e) => ({ valeur: e.id, libelle: `Exemple : ${e.titre}` }))]}
          onChange={setModele}
        />
      </div>
    </Modale>
  );
}

function ModaleRenommer({ dossier, onFermer, onValider }: { dossier: Dossier; onFermer: () => void; onValider: (nom: string) => Promise<void> }) {
  const [nom, setNom] = useState(dossier.nom);
  return (
    <Modale
      ouverte
      titre="Renommer le dossier"
      onFermer={onFermer}
      actions={
        <>
          <Bouton onClick={onFermer}>Annuler</Bouton>
          <Bouton variante="primaire" disabled={!nom.trim()} onClick={() => onValider(nom.trim())}>
            Enregistrer
          </Bouton>
        </>
      }
    >
      <ChampTexte label="Nom du dossier" valeur={nom} onChange={setNom} />
    </Modale>
  );
}
