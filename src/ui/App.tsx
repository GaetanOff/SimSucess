import { lazy, Suspense, type ComponentType, type ReactNode } from 'react';
import { BrowserRouter, Route, Routes, StaticRouter } from 'react-router';
import { Connexion, Inscription, RouteProtegee } from './espace/Acces';
import { FournisseurSession, type Services } from './espace/session';
import { LayoutSite, RemonterEnHaut } from './site/LayoutSite';
import { Accueil } from './site/pages/Accueil';
import { Contact } from './site/pages/Contact';
import { Faq } from './site/pages/Faq';
import { Fonctionnalites } from './site/pages/Fonctionnalites';
import { Introuvable } from './site/pages/Introuvable';

/** Charge à la demande l'export nommé d'un module (code découpé par route). */
function differe<M, K extends keyof M>(charger: () => Promise<M>, nom: K) {
  return lazy(async () => ({ default: (await charger())[nom] as ComponentType }));
}

// Espace client, guide et pages légales : chargés à la première visite.
const LayoutEspace = differe(() => import('./espace/LayoutEspace'), 'LayoutEspace');
const TableauDeBord = differe(() => import('./espace/TableauDeBord'), 'TableauDeBord');
const PageDossier = differe(() => import('./espace/PageDossier'), 'PageDossier');
const Comparer = differe(() => import('./espace/Comparer'), 'Comparer');
const Profil = differe(() => import('./espace/Profil'), 'Profil');
const GuideIndex = differe(() => import('./site/pages/Guide'), 'GuideIndex');
const GuideArticle = differe(() => import('./site/pages/Guide'), 'GuideArticle');
const MentionsLegales = differe(() => import('./site/pages/Legal'), 'MentionsLegales');
const Confidentialite = differe(() => import('./site/pages/Legal'), 'Confidentialite');
const Avertissement = differe(() => import('./site/pages/Legal'), 'Avertissement');
const ConditionsUtilisation = differe(() => import('./site/pages/Legal'), 'ConditionsUtilisation');

const chargement = <p className="mx-auto max-w-6xl px-4 py-10 text-encre-3">Chargement…</p>;

/**
 * Plan du site :
 *  - vitrine publique (/, /fonctionnalites, /guide, /faq, /contact, pages légales) ;
 *  - accès à l'espace (/espace/connexion, /espace/inscription) ;
 *  - espace client protégé (/espace, /espace/dossiers/:id, /espace/comparer, /espace/profil).
 */
/** Routage navigateur, ou routage statique pour la pré-génération HTML d'une page (`emplacement`). */
function Routeur({ emplacement, children }: { emplacement: string | undefined; children: ReactNode }) {
  return emplacement === undefined ? <BrowserRouter>{children}</BrowserRouter> : <StaticRouter location={emplacement}>{children}</StaticRouter>;
}

export function App({ services, emplacement }: { services: Services; emplacement?: string }) {
  return (
    <FournisseurSession services={services}>
      <Routeur emplacement={emplacement}>
        <RemonterEnHaut />
        <Suspense fallback={chargement}>
        <Routes>
          <Route element={<LayoutSite />}>
            <Route index element={<Accueil />} />
            <Route path="fonctionnalites" element={<Fonctionnalites />} />
            <Route path="guide" element={<GuideIndex />} />
            <Route path="guide/:slug" element={<GuideArticle />} />
            <Route path="faq" element={<Faq />} />
            <Route path="contact" element={<Contact />} />
            <Route path="mentions-legales" element={<MentionsLegales />} />
            <Route path="confidentialite" element={<Confidentialite />} />
            <Route path="avertissement" element={<Avertissement />} />
            <Route path="conditions-utilisation" element={<ConditionsUtilisation />} />
            <Route path="espace/connexion" element={<Connexion />} />
            <Route path="espace/inscription" element={<Inscription />} />
            <Route path="*" element={<Introuvable />} />
          </Route>
          <Route
            path="espace"
            element={
              <RouteProtegee>
                <LayoutEspace />
              </RouteProtegee>
            }
          >
            <Route index element={<TableauDeBord />} />
            <Route path="dossiers/:id" element={<PageDossier />} />
            <Route path="comparer" element={<Comparer />} />
            <Route path="profil" element={<Profil />} />
          </Route>
        </Routes>
        </Suspense>
      </Routeur>
    </FournisseurSession>
  );
}
