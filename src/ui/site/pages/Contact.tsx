import { useState, type FormEvent } from 'react';
import { useTitre } from '../../composants/useTitre';
import { DESCRIPTIONS } from '../descriptions';
import { Bouton, Champ, ChampTexte, Choix } from '../../composants/ui';
import { aCompleter, MARQUE } from '../../marque';
import { EnTetePage, Section } from '../composants';

type Profil = 'particulier' | 'professionnel';
const SUJETS = ['Question sur le simulateur', 'Signaler une erreur de calcul', 'Usage professionnel', 'Autre'] as const;

/** Tant que l'adresse de contact n'est pas renseignée, le formulaire ne peut rien préparer. */
const CONTACT_CONFIGURE = !aCompleter(MARQUE.email);

/**
 * Formulaire de contact sans serveur : il prépare un e-mail dans la messagerie de l'utilisateur,
 * qui reste libre de l'envoyer ou non. Aucune donnée n'est transmise par le site.
 */
export function Contact() {
  useTitre('Contact', DESCRIPTIONS.contact);
  const [nom, setNom] = useState('');
  const [email, setEmail] = useState('');
  const [profil, setProfil] = useState<Profil>('particulier');
  const [sujet, setSujet] = useState<(typeof SUJETS)[number]>(SUJETS[0]);
  const [message, setMessage] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  const [prepare, setPrepare] = useState(false);

  const envoyer = (e: FormEvent) => {
    e.preventDefault();
    if (!nom.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || message.trim().length < 10) {
      setErreur('Merci d’indiquer votre nom, une adresse e-mail valide et un message d’au moins 10 caractères.');
      return;
    }
    setErreur(null);
    const corps = `${message.trim()}\n\n— ${nom.trim()} (${profil === 'particulier' ? 'particulier' : 'professionnel'}) · ${email.trim()}`;
    window.location.href = `mailto:${MARQUE.email}?subject=${encodeURIComponent(`[${MARQUE.nom}] ${sujet}`)}&body=${encodeURIComponent(corps)}`;
    setPrepare(true);
  };

  const classeZone =
    'w-full rounded-md border border-trait-fort bg-white px-3 py-2 text-[15px] text-encre outline-none transition focus:border-marine focus:ring-2 focus:ring-marine/15';

  return (
    <>
      <EnTetePage surtitre="Contact" titre="Une question, une remarque ?">
        Questions sur le simulateur, signalement d’une erreur de calcul ou demande pour un usage professionnel : écrivez-nous.
      </EnTetePage>
      <Section className="grid gap-10 lg:grid-cols-[1fr_20rem]">
        <form onSubmit={envoyer} noValidate className="flex flex-col gap-4 rounded-lg border border-trait bg-carte p-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <ChampTexte label="Nom" valeur={nom} onChange={setNom} />
            <ChampTexte label="Adresse e-mail" valeur={email} onChange={setEmail} />
            <Choix<Profil>
              label="Vous êtes"
              valeur={profil}
              options={[
                { valeur: 'particulier', libelle: 'Un particulier' },
                { valeur: 'professionnel', libelle: 'Un professionnel' },
              ]}
              onChange={setProfil}
            />
            <Choix label="Sujet" valeur={sujet} options={SUJETS.map((s) => ({ valeur: s, libelle: s }))} onChange={setSujet} />
          </div>
          <Champ label="Message" htmlFor="contact-message">
            <textarea id="contact-message" rows={6} className={classeZone} value={message} onChange={(e) => setMessage(e.target.value)} />
          </Champ>
          <p className="text-xs text-encre-3">
            Ne communiquez pas d’informations sensibles sur une succession en cours. Le bouton ouvre votre messagerie avec un e-mail prérempli : rien n’est envoyé tant
            que vous ne l’envoyez pas vous-même.
          </p>
          {!CONTACT_CONFIGURE && (
            <p className="rounded-md border border-avert/30 bg-avert-fond px-3 py-2 text-sm">
              L’adresse de contact de ce site n’est pas encore configurée : le formulaire est désactivé.
            </p>
          )}
          {erreur && <p className="rounded-md bg-erreur-fond px-3 py-2 text-sm text-erreur">{erreur}</p>}
          {prepare && (
            <p className="rounded-md bg-marine-clair px-3 py-2 text-sm text-marine">
              Votre messagerie devrait s’ouvrir. Si rien ne se passe, écrivez directement à {MARQUE.email}.
            </p>
          )}
          <div>
            <Bouton type="submit" variante="primaire" disabled={!CONTACT_CONFIGURE}>
              Préparer l’e-mail
            </Bouton>
          </div>
        </form>
        <aside className="flex flex-col gap-4 lg:self-start">
          <div className="rounded-lg border border-trait bg-carte p-5">
            <p className="font-serif text-lg font-semibold text-marine">Par e-mail</p>
            <p className="mt-1 text-sm text-encre-2">{CONTACT_CONFIGURE ? MARQUE.email : 'Adresse non encore configurée'}</p>
          </div>
          <div className="rounded-lg border border-or/30 bg-or-clair p-5 text-sm text-encre">
            <p className="font-semibold text-or">Vous réglez une succession ?</p>
            <p className="mt-1">Nous ne délivrons pas de conseil juridique. Pour une situation précise, rapprochez-vous d’un notaire.</p>
          </div>
        </aside>
      </Section>
    </>
  );
}
