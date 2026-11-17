import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { Logo } from '../composants/Logo';
import { useSession } from '../espace/session';
import { AVERTISSEMENT, MARQUE } from '../marque';

const LIENS = [
  { vers: '/fonctionnalites', libelle: 'Fonctionnalités' },
  { vers: '/guide', libelle: 'Guide des successions' },
  { vers: '/faq', libelle: 'FAQ' },
  { vers: '/contact', libelle: 'Contact' },
];

const ANNEE = new Date().getFullYear();

/** Remonte en haut de page à chaque changement de route (sauf ancre). */
export function RemonterEnHaut() {
  const { pathname, hash } = useLocation();
  // `pathname` est une dépendance voulue : l'effet doit se rejouer à chaque changement de page.
  // oxlint-disable-next-line react/exhaustive-deps
  useEffect(() => {
    if (!hash) window.scrollTo(0, 0);
  }, [pathname, hash]);
  return null;
}

export function LayoutSite() {
  const { utilisateur, sortieVolontaire, acquitterSortie } = useSession();
  useEffect(() => {
    if (sortieVolontaire) acquitterSortie();
  }, [sortieVolontaire, acquitterSortie]);
  const { pathname } = useLocation();
  // Le menu mobile se referme de lui-même au changement de page : il n'est ouvert que pour la page où on l'a ouvert.
  const [menuOuvertSur, setMenuOuvertSur] = useState<string | null>(null);
  const menuOuvert = menuOuvertSur === pathname;
  const setMenuOuvert = (f: (o: boolean) => boolean) => setMenuOuvertSur(f(menuOuvert) ? pathname : null);

  const classeLien = ({ isActive }: { isActive: boolean }) =>
    `rounded-md px-3 py-2 text-[15px] transition ${isActive ? 'text-marine font-medium' : 'text-encre-2 hover:text-marine'}`;

  return (
    <div className="flex min-h-screen flex-col bg-papier">
      <a href="#contenu" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded focus:bg-white focus:px-3 focus:py-2">
        Aller au contenu
      </a>
      <header className="sticky top-0 z-30 border-b border-trait bg-carte/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Link to="/" aria-label={`${MARQUE.nom} — accueil`}>
            <Logo />
          </Link>
          <nav aria-label="Navigation principale" className="hidden items-center gap-1 lg:flex">
            {LIENS.map((l) => (
              <NavLink key={l.vers} to={l.vers} className={classeLien}>
                {l.libelle}
              </NavLink>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <Link
              to="/espace"
              className="hidden rounded-md bg-marine px-4 py-2 text-sm font-medium text-white transition hover:bg-marine/90 sm:inline-flex"
            >
              {utilisateur ? 'Mon espace' : 'Espace client'}
            </Link>
            <button
              type="button"
              className="rounded-md p-2 text-encre-2 hover:bg-papier lg:hidden"
              aria-expanded={menuOuvert}
              aria-controls="menu-mobile"
              aria-label={menuOuvert ? 'Fermer le menu' : 'Ouvrir le menu'}
              onClick={() => setMenuOuvert((o) => !o)}
            >
              <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
                {menuOuvert ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
              </svg>
            </button>
          </div>
        </div>
        {menuOuvert && (
          <nav id="menu-mobile" aria-label="Navigation principale" className="border-t border-trait px-4 pb-4 pt-2 lg:hidden">
            <ul className="flex flex-col">
              {LIENS.map((l) => (
                <li key={l.vers}>
                  <NavLink to={l.vers} className={({ isActive }) => `block rounded-md px-3 py-2.5 ${isActive ? 'bg-marine-clair text-marine' : 'text-encre'}`}>
                    {l.libelle}
                  </NavLink>
                </li>
              ))}
              <li className="mt-2">
                <Link to="/espace" className="block rounded-md bg-marine px-3 py-2.5 text-center font-medium text-white">
                  {utilisateur ? 'Mon espace' : 'Espace client'}
                </Link>
              </li>
            </ul>
          </nav>
        )}
      </header>

      <main id="contenu" className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t border-marine/20 bg-marine text-white/80">
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-8 px-4 py-10 sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
          <div className="flex flex-col gap-3">
            <Logo clair taille="petite" />
            <p className="text-sm leading-relaxed">{MARQUE.accroche}</p>
          </div>
          <PiedColonne
            titre="Produit"
            liens={[
              ['/fonctionnalites', 'Fonctionnalités'],
              ['/espace', 'Espace client'],
              ['/espace/inscription', 'Créer un compte'],
            ]}
          />
          <PiedColonne
            titre="Ressources"
            liens={[
              ['/guide', 'Guide des successions'],
              ['/faq', 'Questions fréquentes'],
              ['/contact', 'Contact'],
            ]}
          />
          <PiedColonne
            titre="Informations légales"
            liens={[
              ['/mentions-legales', 'Mentions légales'],
              ['/confidentialite', 'Confidentialité'],
              ['/avertissement', 'Avertissement'],
              ['/conditions-utilisation', 'Conditions d’utilisation'],
            ]}
          />
        </div>
        <div className="border-t border-white/10">
          <div className="mx-auto flex max-w-6xl flex-wrap justify-between gap-2 px-4 py-4 text-xs text-white/60 sm:px-6">
            <span>
              {AVERTISSEMENT} Version de démonstration : les comptes et dossiers sont enregistrés dans votre navigateur.
            </span>
            {/* L'année est figée au build dans les pages pré-générées : pas d'alerte d'hydratation au changement d'année. */}
            <span suppressHydrationWarning>
              © {ANNEE} {MARQUE.nom}
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}

function PiedColonne({ titre, liens }: { titre: string; liens: [string, string][] }) {
  return (
    <div>
      <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-white">{titre}</h2>
      <ul className="flex flex-col gap-2 text-sm">
        {liens.map(([vers, libelle]) => (
          <li key={vers}>
            <Link to={vers} className="hover:text-white">
              {libelle}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
