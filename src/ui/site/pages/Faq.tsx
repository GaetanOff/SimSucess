import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { BAREME_2026, euros, formatEuros } from '../../../engine';
import { useTitre } from '../../composants/useTitre';
import { DESCRIPTIONS } from '../descriptions';
import { EnTetePage, Section } from '../composants';

const AV = BAREME_2026.assuranceVie;
const [TRANCHE_1, TRANCHE_2] = AV.tarifPrelevement;
const taux = (t: number) => `${t.toLocaleString('fr-FR')} %`;

const QUESTIONS: { q: string; r: ReactNode }[] = [
  {
    q: 'Le résultat a-t-il une valeur juridique ?',
    r: 'Non. La simulation est indicative : elle applique les règles générales du Code civil et du Code général des impôts à la situation saisie. Seul un notaire, au vu de l’ensemble du dossier, peut établir le règlement d’une succession.',
  },
  {
    q: 'Où sont stockées mes données ?',
    r: (
      <>
        Uniquement dans votre navigateur, sur votre appareil. Aucune donnée n’est transmise à un serveur. En contrepartie, elles ne sont pas synchronisées entre
        appareils et disparaissent si vous effacez les données du navigateur : utilisez l’export de dossier pour les conserver. Voir la{' '}
        <Link to="/confidentialite">politique de confidentialité</Link>.
      </>
    ),
  },
  {
    q: 'Quel barème est utilisé ?',
    r: `Le barème ${BAREME_2026.millesime} des droits de succession, des abattements, de la valeur de l’usufruit et de la fiscalité de l’assurance-vie. Ces valeurs ont été vérifiées au regard des textes et de la doctrine administrative en vigueur ; elles sont inchangées par les lois de finances pour 2025 et 2026. Pour un décès survenu une autre année, le simulateur affiche un avertissement.`,
  },
  {
    q: 'Le conjoint doit-il choisir l’usufruit ou le quart en pleine propriété ?',
    r: (
      <>
        Cela dépend de son âge, de ses besoins et de la composition de la famille. Le simulateur chiffre chaque option ouverte ; le{' '}
        <Link to="/guide/conjoint-survivant">guide</Link> en explique les conséquences. Si un enfant est issu d’une autre union, seul le quart en pleine propriété est
        possible, sauf donation au dernier vivant.
      </>
    ),
  },
  {
    q: 'Mon partenaire de PACS hérite-t-il ?',
    r: 'Pas sans testament : le partenaire de PACS n’est pas héritier légal. S’il est désigné par testament, il est exonéré de droits de succession. Le concubin, lui, est taxé à 60 % après un abattement minimal.',
  },
  {
    q: 'Comment sont prises en compte les donations passées ?',
    r: (
      <>
        Civilement, les donations en avancement de part sont rapportées à la succession pour rétablir l’égalité entre héritiers. Fiscalement, celles de moins de{' '}
        {BAREME_2026.rappelFiscalAnnees} ans réduisent l’abattement disponible. Voir <Link to="/guide/donations-anterieures">donations antérieures</Link>.
      </>
    ),
  },
  {
    q: 'L’assurance-vie est-elle incluse ?',
    r: `Oui. Saisissez chaque contrat à l’étape « Patrimoine » : capital décès, primes versées avant et après ${AV.ageCharniere} ans, bénéficiaires et quotes-parts. Les capitaux sont hors succession : ils ne modifient ni le partage ni la réserve. Le simulateur calcule le prélèvement de l’art. 990 I (abattement de ${formatEuros(euros(AV.abattementParBeneficiaire))} par bénéficiaire, tous contrats confondus, puis ${taux(TRANCHE_1!.tauxPourcent)} jusqu’à ${formatEuros(euros(TRANCHE_1!.plafond!))} de part taxable et ${taux(TRANCHE_2!.tauxPourcent)} au-delà) et ajoute aux droits de succession les primes versées après ${AV.ageCharniere} ans au-delà de ${formatEuros(euros(AV.abattementPrimesApres70))} (art. 757 B). Le conjoint, le partenaire de PACS et, sous conditions, les frères et sœurs sont exonérés.`,
  },
  {
    q: 'Puis-je comparer plusieurs scénarios ?',
    r: 'Oui. Dupliquez un dossier, modifiez-le (option du conjoint, donation, testament…), puis ouvrez l’écran « Comparer » de votre espace pour voir les deux résultats côte à côte.',
  },
  {
    q: 'Comment imprimer ou enregistrer le résultat en PDF ?',
    r: 'À l’étape « Résultats », le bouton « Imprimer / Enregistrer en PDF » ouvre la boîte d’impression du navigateur, qui propose l’enregistrement au format PDF. Le détail du calcul est entièrement déplié à l’impression.',
  },
  {
    q: 'Qu’est-ce que le compte de démonstration ?',
    r: 'Un espace prérempli de dossiers d’exemple, pour découvrir le simulateur sans créer de compte. Il est conservé dans votre navigateur comme un compte ordinaire.',
  },
];

export function Faq() {
  useTitre('Questions fréquentes', DESCRIPTIONS.faq);
  const [ouverte, setOuverte] = useState<number | null>(0);
  return (
    <>
      <EnTetePage surtitre="FAQ" titre="Questions fréquentes" />
      <Section className="grid gap-10 lg:grid-cols-[1fr_18rem]">
        <ul className="flex flex-col divide-y divide-trait rounded-lg border border-trait bg-carte">
          {QUESTIONS.map((item, i) => {
            const id = `faq-${i}`;
            const estOuverte = ouverte === i;
            return (
              <li key={item.q}>
                <h2>
                  <button
                    type="button"
                    aria-expanded={estOuverte}
                    aria-controls={id}
                    onClick={() => setOuverte(estOuverte ? null : i)}
                    className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left font-medium text-encre hover:text-marine"
                  >
                    {item.q}
                    <span className="text-xl text-or" aria-hidden>
                      {estOuverte ? '−' : '+'}
                    </span>
                  </button>
                </h2>
                <div id={id} hidden={!estOuverte} className="px-5 pb-5 leading-relaxed text-encre-2 [&_a]:text-marine [&_a]:underline">
                  {item.r}
                </div>
              </li>
            );
          })}
        </ul>
        <aside className="rounded-lg border border-trait bg-carte p-5 lg:self-start">
          <p className="font-serif text-lg font-semibold text-marine">Une autre question ?</p>
          <p className="mt-1 text-sm text-encre-2">Écrivez-nous depuis la page de contact.</p>
          <Link to="/contact" className="mt-3 inline-block font-medium text-marine underline underline-offset-4">
            Nous contacter →
          </Link>
        </aside>
      </Section>
    </>
  );
}
