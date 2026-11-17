import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { ErreurAuth, LONGUEUR_MIN_MOT_DE_PASSE } from '../../services/auth';
import { messageErreur } from '../composants/erreurs';
import { Modale } from '../composants/Modale';
import { useTitre } from '../composants/useTitre';
import { Bouton, Carte, Champ, ChampTexte, Grille } from '../composants/ui';
import { formatDateHeure } from './resume';
import { useSession, useUtilisateur } from './session';

type Retour = { ton: 'ok' | 'erreur'; texte: string } | null;

function MessageRetour({ retour }: { retour: Retour }) {
  if (!retour) return null;
  return (
    <p role="status" className={`rounded-md px-3 py-2 text-sm ${retour.ton === 'ok' ? 'bg-marine-clair text-marine' : 'bg-erreur-fond text-erreur'}`}>
      {retour.texte}
    </p>
  );
}


function ChampMotDePasse({ label, valeur, onChange, autoComplete }: { label: string; valeur: string; onChange: (v: string) => void; autoComplete: string }) {
  const id = `mdp-${label.replace(/\W+/g, '-')}`;
  return (
    <Champ label={label} htmlFor={id}>
      <input
        id={id}
        type="password"
        autoComplete={autoComplete}
        value={valeur}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-md border border-trait-fort bg-white px-3 py-2 text-[15px] outline-none focus:border-marine focus:ring-2 focus:ring-marine/15"
      />
    </Champ>
  );
}

export function Profil() {
  useTitre('Profil');
  const utilisateur = useUtilisateur();
  const { services, definirUtilisateur, oublierUtilisateur } = useSession();
  const naviguer = useNavigate();

  const [nom, setNom] = useState(utilisateur.nom);
  const [email, setEmail] = useState(utilisateur.email);
  const [retourProfil, setRetourProfil] = useState<Retour>(null);

  const [ancien, setAncien] = useState('');
  const [nouveau, setNouveau] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [retourMdp, setRetourMdp] = useState<Retour>(null);

  const [suppression, setSuppression] = useState(false);
  const [mdpSuppression, setMdpSuppression] = useState('');
  const [retourSuppression, setRetourSuppression] = useState<Retour>(null);

  const enregistrerProfil = async (e: FormEvent) => {
    e.preventDefault();
    try {
      definirUtilisateur(await services.auth.mettreAJourProfil(utilisateur.id, { nom, email }));
      setRetourProfil({ ton: 'ok', texte: 'Profil mis à jour.' });
    } catch (err) {
      setRetourProfil({ ton: 'erreur', texte: messageErreur(err) });
    }
  };

  const changerMdp = async (e: FormEvent) => {
    e.preventDefault();
    if (nouveau !== confirmation) return setRetourMdp({ ton: 'erreur', texte: 'Les deux nouveaux mots de passe ne correspondent pas.' });
    try {
      await services.auth.changerMotDePasse(utilisateur.id, ancien, nouveau);
      setAncien('');
      setNouveau('');
      setConfirmation('');
      setRetourMdp({ ton: 'ok', texte: 'Mot de passe modifié.' });
    } catch (err) {
      setRetourMdp({ ton: 'erreur', texte: err instanceof ErreurAuth && err.code === 'identifiants_invalides' ? 'Mot de passe actuel incorrect.' : messageErreur(err) });
    }
  };

  const supprimer = async () => {
    try {
      await services.auth.supprimerCompte(utilisateur.id, utilisateur.demo ? null : mdpSuppression);
      // Le compte est supprimé (mot de passe vérifié) : ses dossiers le sont ensuite, même en cas d'échec partiel.
      await services.dossiers.supprimerTout(utilisateur.id);
      oublierUtilisateur();
      naviguer('/', { replace: true });
    } catch (err) {
      setRetourSuppression({ ton: 'erreur', texte: err instanceof ErreurAuth && err.code === 'identifiants_invalides' ? 'Mot de passe incorrect.' : messageErreur(err) });
    }
  };

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <div>
        <h1 className="font-serif text-2xl font-semibold text-marine">Profil</h1>
        <p className="text-sm text-encre-3">Compte créé le {formatDateHeure(utilisateur.creeLe)}.</p>
      </div>

      <Carte titre="Identité">
        <form onSubmit={enregistrerProfil} className="flex flex-col gap-4">
          <Grille>
            <ChampTexte label="Nom" valeur={nom} onChange={setNom} />
            <ChampTexte label="Adresse e-mail" valeur={email} onChange={setEmail} />
          </Grille>
          <MessageRetour retour={retourProfil} />
          <div>
            <Bouton type="submit" variante="primaire">
              Enregistrer
            </Bouton>
          </div>
        </form>
      </Carte>

      {!utilisateur.demo && (
        <Carte titre="Mot de passe">
          <form onSubmit={changerMdp} className="flex flex-col gap-4">
            <Grille colonnes={3}>
              <ChampMotDePasse label="Mot de passe actuel" valeur={ancien} onChange={setAncien} autoComplete="current-password" />
              <ChampMotDePasse label="Nouveau mot de passe" valeur={nouveau} onChange={setNouveau} autoComplete="new-password" />
              <ChampMotDePasse label="Confirmation" valeur={confirmation} onChange={setConfirmation} autoComplete="new-password" />
            </Grille>
            <p className="text-xs text-encre-3">{LONGUEUR_MIN_MOT_DE_PASSE} caractères minimum.</p>
            <MessageRetour retour={retourMdp} />
            <div>
              <Bouton type="submit">Modifier le mot de passe</Bouton>
            </div>
          </form>
        </Carte>
      )}

      <Carte titre="Mes données">
        <div className="flex flex-col gap-3 text-sm text-encre-2">
          <p>
            Votre compte et vos dossiers sont enregistrés uniquement dans ce navigateur. Pour les conserver ou les transférer, exportez chaque dossier depuis « Mes
            dossiers ».
          </p>
          <div>
            <Bouton variante="danger" className="border border-erreur/30" onClick={() => (setRetourSuppression(null), setMdpSuppression(''), setSuppression(true))}>
              Supprimer mon compte et tous mes dossiers
            </Bouton>
          </div>
        </div>
      </Carte>

      <Modale
        ouverte={suppression}
        titre="Supprimer le compte"
        onFermer={() => setSuppression(false)}
        actions={
          <>
            <Bouton onClick={() => setSuppression(false)}>Annuler</Bouton>
            <Bouton variante="primaire" className="bg-erreur hover:bg-erreur/90" disabled={!utilisateur.demo && !mdpSuppression} onClick={supprimer}>
              Supprimer définitivement
            </Bouton>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <p className="text-sm text-encre-2">Le compte et tous ses dossiers seront effacés de ce navigateur. Cette action est irréversible.</p>
          {!utilisateur.demo && <ChampMotDePasse label="Confirmez avec votre mot de passe" valeur={mdpSuppression} onChange={setMdpSuppression} autoComplete="current-password" />}
          <MessageRetour retour={retourSuppression} />
        </div>
      </Modale>
    </div>
  );
}
