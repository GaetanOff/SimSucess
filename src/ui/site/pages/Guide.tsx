import { Link, useParams } from 'react-router';
import { useTitre } from '../../composants/useTitre';
import { DESCRIPTIONS } from '../descriptions';
import { EnTetePage, LienBouton, Prose, Section } from '../composants';
import { ARTICLES } from '../guide/articles';
import { Introuvable } from './Introuvable';

export function GuideIndex() {
  useTitre('Guide des successions', DESCRIPTIONS.guide);
  const rubriques = [...new Set(ARTICLES.map((a) => a.rubrique))];
  return (
    <>
      <EnTetePage surtitre="Guide des successions" titre="Les règles de la succession, expliquées simplement">
        Des fiches courtes pour comprendre qui hérite, ce que reçoit le conjoint et comment se calculent les droits. Les barèmes affichés sont ceux qu’utilise le
        simulateur.
      </EnTetePage>
      <Section>
        {rubriques.map((r) => (
          <div key={r} className="mb-10 last:mb-0">
            <h2 className="mb-4 text-sm font-semibold uppercase tracking-wider text-or">{r}</h2>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {ARTICLES.filter((a) => a.rubrique === r).map((a) => (
                <Link key={a.slug} to={`/guide/${a.slug}`} className="group rounded-lg border border-trait bg-carte p-5 transition hover:border-marine/40">
                  <h3 className="font-serif text-lg font-semibold text-marine group-hover:underline">{a.titre}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-encre-2">{a.resume}</p>
                  <p className="mt-3 text-xs text-encre-3">{a.references.join(' · ')}</p>
                </Link>
              ))}
            </div>
          </div>
        ))}
      </Section>
    </>
  );
}

export function GuideArticle() {
  const { slug } = useParams();
  const index = ARTICLES.findIndex((a) => a.slug === slug);
  const article = ARTICLES[index];
  useTitre(article?.titre ?? 'Page introuvable', article?.resume);
  if (!article) return <Introuvable />;
  const suivant = ARTICLES[(index + 1) % ARTICLES.length]!;
  const { Contenu } = article;
  return (
    <>
      <EnTetePage surtitre={article.rubrique} titre={article.titre}>
        {article.resume}
      </EnTetePage>
      <Section className="grid gap-10 lg:grid-cols-[1fr_16rem]">
        <article className="min-w-0">
          <Prose>
            <Contenu />
          </Prose>
          <p className="mt-10 max-w-3xl border-t border-trait pt-4 text-sm text-encre-3">
            Références : {article.references.join(' ; ')}. Fiche d’information générale, qui ne remplace pas une consultation.
          </p>
        </article>
        <aside className="flex flex-col gap-4 lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-lg border border-trait bg-carte p-4">
            <p className="font-serif font-semibold text-marine">Appliquer à votre situation</p>
            <p className="mt-1 text-sm text-encre-2">Le simulateur applique ces règles à votre famille et détaille chaque calcul.</p>
            <div className="mt-3">
              <LienBouton vers="/espace">Ouvrir le simulateur</LienBouton>
            </div>
          </div>
          <nav aria-label="Autres fiches" className="rounded-lg border border-trait bg-carte p-4 text-sm">
            <p className="mb-2 font-semibold text-encre">Dans le guide</p>
            <ul className="flex flex-col gap-1.5">
              {ARTICLES.map((a) => (
                <li key={a.slug}>
                  <Link to={`/guide/${a.slug}`} aria-current={a.slug === slug ? 'page' : undefined} className={a.slug === slug ? 'font-medium text-marine' : 'text-encre-2 hover:text-marine'}>
                    {a.titre}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <Link to={`/guide/${suivant.slug}`} className="text-sm font-medium text-marine underline underline-offset-4">
            Fiche suivante : {suivant.titre} →
          </Link>
        </aside>
      </Section>
    </>
  );
}
