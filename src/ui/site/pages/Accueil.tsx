import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { BAREME_2026, formatEuros, simuler } from '../../../engine';
import { useTitre } from '../../composants/useTitre';
import { useSession } from '../../espace/session';
import { MARQUE } from '../../marque';
import { EXEMPLES } from '../../simulateur/exemples';
import { LienBouton, Section, TitreSection } from '../composants';
import { ARTICLES } from '../guide/articles';

const CAPACITES = [
  {
    titre: 'Liquidation du régime',
    texte: 'Communauté réduite aux acquêts, communauté universelle, séparation de biens, PACS : ce qui revient au conjoint et ce qui entre dans la succession.',
    icone: 'M4 20h16M6 20V9l6-5 6 5v11M10 20v-6h4v6',
  },
  {
    titre: 'Dévolution légale',
    texte: 'Ordres d’héritiers jusqu’aux cousins, représentation des héritiers prédécédés ou renonçants, demi-frères et demi-sœurs, options du conjoint survivant, réserve et quotité disponible.',
    icone: 'M12 4v5M12 9l-6 5M12 9l6 5M6 14v5M18 14v5M4 19h4M16 19h4',
  },
  {
    titre: 'Droits de succession',
    texte: 'Abattements, barèmes progressifs, rappel des donations de moins de 15 ans, valorisation de l’usufruit : les droits dus par chaque bénéficiaire.',
    icone: 'M5 5h14v14H5zM8 9h8M8 13h5M8 17h3',
  },
  {
    titre: 'Détail pas à pas',
    texte: 'Chaque montant est justifié : étapes du calcul, tranches du barème, articles du Code civil et du CGI appliqués. Impression ou PDF depuis votre navigateur.',
    icone: 'M5 6h14M5 12h14M5 18h9',
  },
];

const ETAPES = [
  { titre: 'Décrivez la famille', texte: 'Conjoint, enfants (y compris d’une précédente union), petits-enfants venant en représentation, parents, frères et sœurs.' },
  { titre: 'Renseignez le patrimoine', texte: 'Biens propres et communs, dettes, donations antérieures, testament et donation au dernier vivant.' },
  { titre: 'Obtenez la répartition', texte: 'Qui reçoit quoi, les droits dus par chacun, et une comparaison chiffrée des options du conjoint.' },
];

export function Accueil() {
  useTitre(null);
  const { ouvrirDemo } = useSession();
  const naviguer = useNavigate();
  const [ouvertureDemo, setOuvertureDemo] = useState(false);

  const apercu = useMemo(() => simuler(EXEMPLES.find((e) => e.id === 'communaute-quart')!.creer()), []);
  // Part civile nominale (et non l'assiette fiscale), pour correspondre à la quote-part affichée.
  const partNominale = (h: (typeof apercu.heritiers)[number]) => h.valeurPleinePropriete + h.valeurUsufruitNominale + h.valeurNueProprieteNominale + h.valeurLegs;
  const maxRecu = Math.max(1, ...apercu.heritiers.map(partNominale));

  const essayer = async () => {
    setOuvertureDemo(true);
    try {
      await ouvrirDemo();
      naviguer('/espace');
    } finally {
      setOuvertureDemo(false);
    }
  };

  return (
    <>
      {/* ── Héros ── */}
      <div className="relative overflow-hidden border-b border-trait bg-carte">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.35]"
          style={{ backgroundImage: 'radial-gradient(circle at 1px 1px, #cfc8b8 1px, transparent 0)', backgroundSize: '22px 22px' }}
        />
        <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 py-14 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:py-20">
          <div>
            <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-or/30 bg-or-clair px-3 py-1 text-xs font-medium text-or">
              Droit français · barème {BAREME_2026.millesime}
            </p>
            <h1 className="font-serif text-4xl font-semibold leading-[1.1] text-marine sm:text-5xl">Qui hérite de quoi, et combien de droits&nbsp;?</h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-encre-2">
              {MARQUE.nom} simule une succession de bout en bout : liquidation du régime matrimonial, dévolution entre les héritiers, puis droits de succession de
              chacun, avec le détail de chaque étape et les articles de loi appliqués.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <LienBouton vers="/espace/inscription">Créer mon espace</LienBouton>
              <button
                type="button"
                onClick={essayer}
                disabled={ouvertureDemo}
                className="inline-flex items-center justify-center rounded-md border border-trait-fort bg-white px-5 py-3 text-[15px] font-medium text-encre transition hover:bg-papier disabled:opacity-60"
              >
                {ouvertureDemo ? 'Ouverture…' : 'Essayer la démonstration'}
              </button>
            </div>
            <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-encre-3">
              {['Sans installation', 'Données conservées dans votre navigateur', 'Articles de loi cités'].map((t) => (
                <li key={t} className="flex items-center gap-1.5">
                  <svg viewBox="0 0 20 20" className="size-4 text-or" fill="currentColor" aria-hidden>
                    <path d="M8 13.2l-3.2-3.2-1.4 1.4L8 16l8.6-8.6-1.4-1.4z" />
                  </svg>
                  {t}
                </li>
              ))}
            </ul>
          </div>

          {/* Aperçu : résultat réellement calculé par le moteur */}
          <figure className="rounded-xl border border-trait bg-white shadow-[0_20px_50px_-20px_rgba(31,51,88,0.35)]">
            <div className="flex items-center gap-1.5 border-b border-trait px-4 py-2.5" aria-hidden>
              <span className="size-2.5 rounded-full bg-trait-fort" />
              <span className="size-2.5 rounded-full bg-trait-fort" />
              <span className="size-2.5 rounded-full bg-trait-fort" />
              <span className="ml-2 text-xs text-encre-3">Résultat de simulation</span>
            </div>
            <div className="px-5 py-4">
              <p className="text-sm text-encre-2">
                Marié(e) en communauté, deux enfants communs, 600 000 € de biens communs. Le conjoint choisit <strong>1/4 en pleine propriété</strong>.
              </p>
              <ul className="mt-4 flex flex-col gap-3">
                {apercu.heritiers.map((h) => (
                  <li key={h.personneId}>
                    <div className="flex items-baseline justify-between gap-3 text-sm">
                      <span className="font-medium text-encre">
                        {h.nom} <span className="font-normal text-encre-3">· {h.lien}</span>
                      </span>
                      <span className="chiffre text-encre">{formatEuros(partNominale(h))}</span>
                    </div>
                    <div className="mt-1.5 flex h-2 gap-[2px]" style={{ width: `${(partNominale(h) / maxRecu) * 100}%` }} aria-hidden>
                      <div className="h-full bg-serie-net" style={{ flexGrow: h.netPercu }} />
                      {h.droits > 0 && <div className="h-full rounded-r bg-serie-droits" style={{ flexGrow: h.droits, minWidth: 2 }} />}
                    </div>
                    <div className="mt-1 flex justify-between text-xs text-encre-3">
                      <span>{h.partCivile}</span>
                      <span className="chiffre">{h.exonere ? 'Exonéré' : `Droits : ${formatEuros(h.droits)}`}</span>
                    </div>
                  </li>
                ))}
              </ul>
              <div className="mt-4 flex justify-between border-t border-trait pt-3 text-sm">
                <span className="text-encre-2">Droits de succession totaux</span>
                <span className="chiffre font-semibold text-marine">{formatEuros(apercu.totalDroits)}</span>
              </div>
            </div>
            <figcaption className="border-t border-trait bg-papier/60 px-5 py-2.5 text-xs text-encre-3">
              Calcul réel effectué par le moteur du simulateur, avec le barème {BAREME_2026.millesime}.
            </figcaption>
          </figure>
        </div>
      </div>

      {/* ── Capacités ── */}
      <Section>
        <TitreSection surtitre="Ce que calcule le simulateur" titre="Toute la chaîne de la succession, dans l’ordre du notaire">
          Chaque étape reprend le raisonnement d’un règlement de succession, de la liquidation du régime matrimonial jusqu’aux droits dus par chaque bénéficiaire.
        </TitreSection>
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {CAPACITES.map((c) => (
            <div key={c.titre} className="rounded-lg border border-trait bg-carte p-5">
              <span className="mb-4 flex size-10 items-center justify-center rounded-md bg-marine-clair text-marine">
                <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d={c.icone} />
                </svg>
              </span>
              <h3 className="font-serif text-lg font-semibold text-marine">{c.titre}</h3>
              <p className="mt-2 text-sm leading-relaxed text-encre-2">{c.texte}</p>
            </div>
          ))}
        </div>
        <div className="mt-8">
          <Link to="/fonctionnalites" className="font-medium text-marine underline underline-offset-4 hover:text-or">
            Voir toutes les fonctionnalités →
          </Link>
        </div>
      </Section>

      {/* ── Comment ça marche ── */}
      <div className="border-y border-trait bg-carte">
        <Section>
          <TitreSection surtitre="Comment ça marche" titre="De la saisie au résultat détaillé" />
          <ol className="grid grid-cols-1 gap-8 md:grid-cols-3">
            {ETAPES.map((e, i) => (
              <li key={e.titre} className="relative pl-14">
                <span className="absolute left-0 top-0 flex size-10 items-center justify-center rounded-full border-2 border-or font-serif text-lg font-semibold text-or">
                  {i + 1}
                </span>
                <h3 className="font-serif text-lg font-semibold text-marine">{e.titre}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-encre-2">{e.texte}</p>
              </li>
            ))}
          </ol>
        </Section>
      </div>

      {/* ── Pour qui ── */}
      <Section>
        <TitreSection surtitre="Pour qui" titre="Comprendre avant de décider" />
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <div className="rounded-lg border border-trait bg-carte p-6">
            <h3 className="font-serif text-xl font-semibold text-marine">Particuliers</h3>
            <ul className="mt-3 flex flex-col gap-2 text-encre-2">
              <li>Anticiper la transmission de son patrimoine et mesurer l’effet d’une donation.</li>
              <li>Comprendre les droits du conjoint et le choix entre usufruit et pleine propriété.</li>
              <li>Préparer un rendez-vous chez le notaire avec une situation claire.</li>
            </ul>
          </div>
          <div className="rounded-lg border border-trait bg-carte p-6">
            <h3 className="font-serif text-xl font-semibold text-marine">Professionnels du patrimoine</h3>
            <ul className="mt-3 flex flex-col gap-2 text-encre-2">
              <li>Chiffrer rapidement plusieurs scénarios et les comparer côte à côte.</li>
              <li>Remettre au client un détail pédagogique, imprimable, articles à l’appui.</li>
              <li>Conserver ses dossiers de simulation dans son navigateur et les échanger par fichier.</li>
            </ul>
          </div>
        </div>
      </Section>

      {/* ── Guide ── */}
      <div className="border-y border-trait bg-carte">
        <Section>
          <TitreSection surtitre="Guide des successions" titre="Les règles expliquées simplement">
            Des fiches pédagogiques dont les barèmes proviennent directement du moteur de calcul.
          </TitreSection>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            {ARTICLES.slice(0, 3).map((a) => (
              <Link key={a.slug} to={`/guide/${a.slug}`} className="group rounded-lg border border-trait bg-white p-5 transition hover:border-marine/40">
                <p className="text-xs font-medium uppercase tracking-wider text-or">{a.rubrique}</p>
                <h3 className="mt-1.5 font-serif text-lg font-semibold text-marine group-hover:underline">{a.titre}</h3>
                <p className="mt-2 text-sm leading-relaxed text-encre-2">{a.resume}</p>
              </Link>
            ))}
          </div>
          <div className="mt-8">
            <Link to="/guide" className="font-medium text-marine underline underline-offset-4 hover:text-or">
              Tout le guide →
            </Link>
          </div>
        </Section>
      </div>

      {/* ── Appel à l'action ── */}
      <Section>
        <div className="flex flex-col items-start justify-between gap-6 rounded-xl bg-marine px-6 py-10 text-white sm:px-10 md:flex-row md:items-center">
          <div>
            <h2 className="font-serif text-2xl font-semibold sm:text-3xl">Simulez votre première succession</h2>
            <p className="mt-2 max-w-xl text-white/80">
              Créez votre espace en quelques secondes : vos dossiers restent dans votre navigateur. Les résultats sont indicatifs et ne remplacent pas l’avis d’un notaire.
            </p>
          </div>
          <LienBouton vers="/espace/inscription" variante="clair">
            Créer mon espace
          </LienBouton>
        </div>
      </Section>
    </>
  );
}
