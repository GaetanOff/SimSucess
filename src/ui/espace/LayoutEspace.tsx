import { Link, NavLink, Outlet, useNavigate } from 'react-router';
import { Logo } from '../composants/Logo';
import { AVERTISSEMENT } from '../marque';
import { useSession, useUtilisateur } from './session';

const LIENS = [
  { vers: '/espace', libelle: 'Mes dossiers', fin: true },
  { vers: '/espace/comparer', libelle: 'Comparer', fin: false },
  { vers: '/espace/profil', libelle: 'Profil', fin: false },
];

export function LayoutEspace() {
  const utilisateur = useUtilisateur();
  const { deconnecter } = useSession();
  const naviguer = useNavigate();

  return (
    <div className="flex min-h-screen flex-col bg-papier">
      <div role="note" className="sticky top-0 z-30 border-b border-or/30 bg-or-clair px-4 py-2 text-center text-sm font-medium text-or print:static">
        {AVERTISSEMENT}
      </div>
      <header className="border-b border-trait bg-carte print:hidden">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-4">
            <Link to="/" aria-label="Retour au site">
              <Logo taille="petite" />
            </Link>
            <span className="hidden rounded bg-marine-clair px-2 py-0.5 text-xs font-medium text-marine sm:inline">Espace client</span>
          </div>
          <div className="flex items-center gap-3 text-sm">
            <span className="hidden text-encre-2 md:inline">
              {utilisateur.nom}
              {utilisateur.demo && <span className="ml-1.5 rounded bg-or-clair px-1.5 py-0.5 text-xs text-or">démo</span>}
            </span>
            <button
              type="button"
              className="rounded-md px-3 py-1.5 text-encre-2 hover:bg-papier hover:text-marine"
              onClick={async () => {
                await deconnecter();
                naviguer('/');
              }}
            >
              Se déconnecter
            </button>
          </div>
        </div>
        <nav aria-label="Espace client" className="mx-auto max-w-6xl px-2 sm:px-4">
          <ul className="-mb-px flex gap-1 overflow-x-auto">
            {LIENS.map((l) => (
              <li key={l.vers}>
                <NavLink
                  to={l.vers}
                  end={l.fin}
                  className={({ isActive }) =>
                    `block border-b-2 px-3 py-2.5 text-sm transition ${isActive ? 'border-marine font-medium text-marine' : 'border-transparent text-encre-2 hover:text-marine'}`
                  }
                >
                  {l.libelle}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 print:max-w-none print:p-0">
        <Outlet />
      </main>
      <footer className="mx-auto w-full max-w-6xl px-4 pb-8 text-xs text-encre-3 sm:px-6 print:hidden">
        Données enregistrées dans ce navigateur uniquement ·{' '}
        <Link to="/confidentialite" className="underline">
          Confidentialité
        </Link>{' '}
        ·{' '}
        <Link to="/guide" className="underline">
          Guide des successions
        </Link>
      </footer>
    </div>
  );
}
