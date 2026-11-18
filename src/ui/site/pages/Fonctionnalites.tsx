import { Link } from 'react-router';
import { BAREME_2026, euros, formatEuros, LIBELLES_HORS_PERIMETRE } from '../../../engine';
import { useTitre } from '../../composants/useTitre';
import { DESCRIPTIONS } from '../descriptions';
import { EnTetePage, LienBouton, Section, TitreSection } from '../composants';

const AV = BAREME_2026.assuranceVie;

const GROUPES: { titre: string; points: string[] }[] = [
  {
    titre: 'Situation familiale',
    points: [
      'Défunt marié, pacsé, en concubinage, célibataire, veuf ou divorcé',
      'Enfants communs ou issus d’une autre union',
      'Enfants prédécédés représentés par leurs descendants, sur plusieurs générations',
      'Père et mère, frères et sœurs (demi-frères et demi-sœurs compris, à parts égales), neveux et nièces',
      'Grands-parents par branche paternelle et maternelle',
      'Légataires extérieurs à la famille',
    ],
  },
  {
    titre: 'Règles civiles',
    points: [
      'Liquidation de la communauté réduite aux acquêts ou universelle, clause d’attribution intégrale',
      'Quote-part indivise en séparation de biens, PACS ou concubinage',
      'Ordres d’héritiers, partage par souche, fente entre branches',
      'Options du conjoint survivant, avec ou sans donation au dernier vivant',
      'Réserve héréditaire, quotité disponible et réduction des legs',
      'Rapport civil des donations en avancement de part',
      'Assurance-vie hors succession : ni rapport ni réduction, primes manifestement exagérées signalées',
    ],
  },
  {
    titre: 'Fiscalité',
    points: [
      'Exonération du conjoint et du partenaire de PACS',
      'Abattements par lien de parenté et abattement handicap',
      'Barème en ligne directe, frères et sœurs, 55 % et 60 %',
      `Rappel des donations de moins de ${BAREME_2026.rappelFiscalAnnees} ans`,
      'Valorisation de l’usufruit et de la nue-propriété selon l’âge',
      'Exonération des frères et sœurs (conditions de l’art. 796-0 ter déclarées par l’utilisateur)',
      `Assurance-vie : prélèvement de l’art. 990 I après ${formatEuros(euros(AV.abattementParBeneficiaire))} d’abattement par bénéficiaire, primes versées après ${AV.ageCharniere} ans taxées au-delà de ${formatEuros(euros(AV.abattementPrimesApres70))} (art. 757 B)`,
    ],
  },
  {
    titre: 'Espace client',
    points: [
      'Dossiers de simulation enregistrés, dupliqués, renommés',
      'Comparaison de deux scénarios côte à côte',
      'Comparaison chiffrée des options du conjoint',
      'Détail pas à pas avec articles de loi',
      'Impression et PDF via la boîte d’impression du navigateur',
      'Export et import des dossiers en fichier',
    ],
  },
];

export function Fonctionnalites() {
  useTitre('Fonctionnalités', DESCRIPTIONS.fonctionnalites);
  return (
    <>
      <EnTetePage surtitre="Fonctionnalités" titre="Un calcul complet, et chaque étape expliquée">
        Le simulateur suit le raisonnement d’un règlement de succession : liquidation du régime matrimonial, dévolution, puis fiscalité. Chaque résultat est justifié
        par le détail du calcul et les articles appliqués.
      </EnTetePage>
      <Section>
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {GROUPES.map((g) => (
            <div key={g.titre} className="rounded-lg border border-trait bg-carte p-6">
              <h2 className="font-serif text-xl font-semibold text-marine">{g.titre}</h2>
              <ul className="mt-4 flex flex-col gap-2.5">
                {g.points.map((p) => (
                  <li key={p} className="flex gap-2.5 text-encre-2">
                    <svg viewBox="0 0 20 20" className="mt-0.5 size-4 shrink-0 text-or" fill="currentColor" aria-hidden>
                      <path d="M8 13.2l-3.2-3.2-1.4 1.4L8 16l8.6-8.6-1.4-1.4z" />
                    </svg>
                    {p}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </Section>
      <div className="border-y border-trait bg-carte">
        <Section>
          <TitreSection surtitre="Transparence" titre="Ce que le simulateur ne traite pas">
            Ces situations sont signalées comme « non gérées » dans les résultats : le calcul est effectué sans en tenir compte.
          </TitreSection>
          <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {Object.values(LIBELLES_HORS_PERIMETRE).map((c) => (
              <li key={c.titre} className="rounded-md border border-hors/20 bg-hors-fond px-4 py-3 text-sm">
                <span className="font-semibold text-hors">{c.titre}</span>
                <span className="text-encre-2"> — {c.message.split(':').slice(1).join(':').trim()}</span>
              </li>
            ))}
          </ul>
          <p className="mt-6 text-sm text-encre-2">
            Barèmes et abattements du millésime {BAREME_2026.millesime}. Les autres simplifications sont décrites dans l’<Link className="text-marine underline" to="/avertissement">avertissement</Link>.
          </p>
        </Section>
      </div>
      <Section className="text-center">
        <h2 className="font-serif text-2xl font-semibold text-marine">Prêt à simuler ?</h2>
        <div className="mt-5 flex flex-wrap justify-center gap-3">
          <LienBouton vers="/espace/inscription">Créer mon espace</LienBouton>
          <LienBouton vers="/guide" variante="secondaire">
            Lire le guide
          </LienBouton>
        </div>
      </Section>
    </>
  );
}
