import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router';
import { LONGUEUR_MIN_MOT_DE_PASSE } from '../../services/auth';
import { messageErreur } from '../composants/erreurs';
import { Logo } from '../composants/Logo';
import { useTitre } from '../composants/useTitre';
import { Bouton, Case, Champ } from '../composants/ui';
import { useSession } from './session';

const classeInput =
  'w-full rounded-md border border-trait-fort bg-white px-3 py-2.5 text-[15px] text-encre outline-none transition focus:border-marine focus:ring-2 focus:ring-marine/15';

function ChampAcces({ label, type = 'text', valeur, onChange, autoComplete, aide }: { label: string; type?: string; valeur: string; onChange: (v: string) => void; autoComplete: string; aide?: string }) {
  const id = `acces-${autoComplete}-${label.length}`;
  return (
    <Champ label={label} htmlFor={id} aide={aide}>
      <input id={id} type={type} autoComplete={autoComplete} className={classeInput} value={valeur} onChange={(e) => onChange(e.target.value)} required />
    </Champ>
  );
}

/** N'accepte qu'un chemin interne à l'espace client comme destination de retour (pas de redirection ouverte). */
function destinationRetour(retour: string | null): string {
  return retour && retour.startsWith('/espace') && !retour.startsWith('//') ? retour : '/espace';
}

function CadreAcces({ titre, sousTitre, children, pied }: { titre: string; sousTitre: string; children: ReactNode; pied: ReactNode }) {
  return (
    <div className="mx-auto flex max-w-md flex-col px-4 py-12 sm:py-16">
      <div className="rounded-xl border border-trait bg-carte p-6 shadow-[0_12px_40px_-20px_rgba(31,51,88,0.35)] sm:p-8">
        <Logo taille="petite" />
        <h1 className="mt-5 font-serif text-2xl font-semibold text-marine">{titre}</h1>
        <p className="mt-1 text-sm text-encre-2">{sousTitre}</p>
        <div className="mt-6">{children}</div>
      </div>
      <div className="mt-5 text-center text-sm text-encre-2">{pied}</div>
      <p className="mt-6 rounded-md border border-or/30 bg-or-clair px-4 py-3 text-xs leading-relaxed text-encre">
        <strong className="text-or">Version de démonstration.</strong> Votre compte et vos dossiers sont enregistrés uniquement dans ce navigateur. N’utilisez pas un
        mot de passe que vous employez ailleurs.
      </p>
    </div>
  );
}

function BoutonDemo({ retour }: { retour: string }) {
  const { ouvrirDemo } = useSession();
  const naviguer = useNavigate();
  const [enCours, setEnCours] = useState(false);
  return (
    <Bouton
      className="w-full"
      disabled={enCours}
      onClick={async () => {
        setEnCours(true);
        try {
          await ouvrirDemo();
          naviguer(retour, { replace: true });
        } finally {
          setEnCours(false);
        }
      }}
    >
      {enCours ? 'Ouverture…' : 'Utiliser le compte de démonstration'}
    </Bouton>
  );
}

export function Connexion() {
  useTitre('Connexion');
  const { connecter, utilisateur } = useSession();
  const naviguer = useNavigate();
  const [params] = useSearchParams();
  const retour = destinationRetour(params.get('retour'));
  const [email, setEmail] = useState('');
  const [motDePasse, setMotDePasse] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);

  if (utilisateur) return <Navigate to={retour} replace />;

  const soumettre = async (e: FormEvent) => {
    e.preventDefault();
    setEnCours(true);
    setErreur(null);
    try {
      await connecter(email, motDePasse);
      naviguer(retour, { replace: true });
    } catch (err) {
      setErreur(messageErreur(err, 'Connexion impossible.'));
    } finally {
      setEnCours(false);
    }
  };

  return (
    <CadreAcces
      titre="Connexion à l’espace client"
      sousTitre="Retrouvez vos dossiers de simulation."
      pied={
        <>
          Pas encore de compte ?{' '}
          <Link to={`/espace/inscription${retour !== '/espace' ? `?retour=${encodeURIComponent(retour)}` : ''}`} className="font-medium text-marine underline">
            Créer un espace
          </Link>
        </>
      }
    >
      <form onSubmit={soumettre} className="flex flex-col gap-4">
        <ChampAcces label="Adresse e-mail" type="email" valeur={email} onChange={setEmail} autoComplete="email" />
        <ChampAcces label="Mot de passe" type="password" valeur={motDePasse} onChange={setMotDePasse} autoComplete="current-password" />
        {erreur && (
          <p role="alert" className="rounded-md bg-erreur-fond px-3 py-2 text-sm text-erreur">
            {erreur}
          </p>
        )}
        <Bouton type="submit" variante="primaire" disabled={enCours} className="w-full py-2.5">
          {enCours ? 'Connexion…' : 'Se connecter'}
        </Bouton>
      </form>
      <div className="my-5 flex items-center gap-3 text-xs text-encre-3">
        <span className="h-px flex-1 bg-trait" /> ou <span className="h-px flex-1 bg-trait" />
      </div>
      <BoutonDemo retour={retour} />
    </CadreAcces>
  );
}

export function Inscription() {
  useTitre('Créer un espace');
  const { inscrire, utilisateur } = useSession();
  const naviguer = useNavigate();
  const [params] = useSearchParams();
  const retour = destinationRetour(params.get('retour'));
  const [nom, setNom] = useState('');
  const [email, setEmail] = useState('');
  const [motDePasse, setMotDePasse] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [accepte, setAccepte] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);

  if (utilisateur) return <Navigate to={retour} replace />;

  const soumettre = async (e: FormEvent) => {
    e.preventDefault();
    if (motDePasse !== confirmation) return setErreur('Les deux mots de passe ne correspondent pas.');
    if (!accepte) return setErreur('Merci de confirmer avoir pris connaissance du caractère indicatif des simulations.');
    setEnCours(true);
    setErreur(null);
    try {
      await inscrire(nom, email, motDePasse);
      naviguer(retour, { replace: true });
    } catch (err) {
      setErreur(messageErreur(err, 'Création du compte impossible.'));
    } finally {
      setEnCours(false);
    }
  };

  return (
    <CadreAcces
      titre="Créer votre espace"
      sousTitre="Enregistrez, comparez et exportez vos simulations."
      pied={
        <>
          Déjà un compte ?{' '}
          <Link to="/espace/connexion" className="font-medium text-marine underline">
            Se connecter
          </Link>
        </>
      }
    >
      <form onSubmit={soumettre} className="flex flex-col gap-4">
        <ChampAcces label="Nom" valeur={nom} onChange={setNom} autoComplete="name" />
        <ChampAcces label="Adresse e-mail" type="email" valeur={email} onChange={setEmail} autoComplete="email" />
        <ChampAcces
          label="Mot de passe"
          type="password"
          valeur={motDePasse}
          onChange={setMotDePasse}
          autoComplete="new-password"
          aide={`${LONGUEUR_MIN_MOT_DE_PASSE} caractères minimum.`}
        />
        <ChampAcces label="Confirmation du mot de passe" type="password" valeur={confirmation} onChange={setConfirmation} autoComplete="new-password" />
        <Case
          coche={accepte}
          onChange={setAccepte}
          label={
            <>
              J’accepte les{' '}
              <Link to="/conditions-utilisation" className="text-marine underline" target="_blank">
                conditions d’utilisation
              </Link>{' '}
              et j’ai compris que les résultats sont indicatifs et ne remplacent pas l’avis d’un notaire (
              <Link to="/avertissement" className="text-marine underline" target="_blank">
                avertissement
              </Link>
              ).
            </>
          }
        />
        {erreur && (
          <p role="alert" className="rounded-md bg-erreur-fond px-3 py-2 text-sm text-erreur">
            {erreur}
          </p>
        )}
        <Bouton type="submit" variante="primaire" disabled={enCours} className="w-full py-2.5">
          {enCours ? 'Création…' : 'Créer mon espace'}
        </Bouton>
      </form>
    </CadreAcces>
  );
}

/** Réserve l'accès aux utilisateurs connectés ; sinon redirige vers la connexion avec retour. */
export function RouteProtegee({ children }: { children: ReactNode }) {
  const { utilisateur, pret, sortieVolontaire } = useSession();
  const { pathname, search } = useLocation();
  if (!pret) return <p className="p-10 text-center text-encre-3">Chargement…</p>;
  // Sortie voulue (déconnexion, suppression du compte) : retour à l'accueil plutôt qu'à la connexion.
  if (!utilisateur && sortieVolontaire) return <Navigate to="/" replace />;
  if (!utilisateur) return <Navigate to={`/espace/connexion?retour=${encodeURIComponent(pathname + search)}`} replace />;
  return <>{children}</>;
}
