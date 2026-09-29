import { BrowserRouter, Route, Routes } from 'react-router';
import { Connexion, Inscription, RouteProtegee } from './espace/Acces';
import { Comparer } from './espace/Comparer';
import { LayoutEspace } from './espace/LayoutEspace';
import { PageDossier } from './espace/PageDossier';
import { Profil } from './espace/Profil';
import { FournisseurSession, type Services } from './espace/session';
import { TableauDeBord } from './espace/TableauDeBord';
import { LayoutSite, RemonterEnHaut } from './site/LayoutSite';
import { Accueil } from './site/pages/Accueil';
import { Contact } from './site/pages/Contact';
import { Faq } from './site/pages/Faq';
import { Fonctionnalites } from './site/pages/Fonctionnalites';
import { GuideArticle, GuideIndex } from './site/pages/Guide';
import { Introuvable } from './site/pages/Introuvable';
import { Avertissement, Confidentialite, MentionsLegales } from './site/pages/Legal';

/**
 * Plan du site :
 *  - vitrine publique (/, /fonctionnalites, /guide, /faq, /contact, pages légales) ;
 *  - accès à l'espace (/espace/connexion, /espace/inscription) ;
 *  - espace client protégé (/espace, /espace/dossiers/:id, /espace/comparer, /espace/profil).
 */
export function App({ services }: { services: Services }) {
  return (
    <FournisseurSession services={services}>
      <BrowserRouter>
        <RemonterEnHaut />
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
      </BrowserRouter>
    </FournisseurSession>
  );
}
