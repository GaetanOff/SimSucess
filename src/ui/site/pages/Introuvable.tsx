import { useTitre } from '../../composants/useTitre';
import { LienBouton, Section } from '../composants';

export function Introuvable() {
  useTitre('Page introuvable');
  return (
    <Section className="text-center">
      <p className="font-serif text-6xl font-semibold text-or">404</p>
      <h1 className="mt-4 font-serif text-2xl font-semibold text-marine">Cette page n’existe pas</h1>
      <p className="mt-2 text-encre-2">Le lien est peut-être erroné ou la page a été déplacée.</p>
      <div className="mt-6">
        <LienBouton vers="/">Retour à l’accueil</LienBouton>
      </div>
    </Section>
  );
}
