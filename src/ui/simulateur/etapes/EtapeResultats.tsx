import { useMemo } from 'react';
import {
  BAREME_2026,
  comparerOptionsConjoint,
  euros,
  formatDateFr,
  formatEuros,
  LIBELLES_OPTIONS,
  type HypothesesSecondDeces,
  type Resultat,
  type SimulationInput,
} from '../../../engine';
import { ListeAlertes } from '../../composants/Alertes';
import { Bouton, Carte } from '../../composants/ui';
import { ComparaisonOptions, LIBELLES_PART } from '../resultats/ComparaisonOptions';
import { DetailCalcul } from '../resultats/DetailCalcul';
import { Repartition } from '../resultats/Repartition';
import { TableauHeritiers } from '../resultats/TableauHeritiers';

function Indicateur({ libelle, valeur, note }: { libelle: string; valeur: number; note?: string }) {
  return (
    <div className="carte-impression rounded-lg border border-trait bg-carte px-4 py-3">
      <div className="text-xs uppercase tracking-wide text-encre-3">{libelle}</div>
      <div className="chiffre mt-1 font-serif text-2xl font-semibold text-marine">{formatEuros(valeur)}</div>
      {note && <div className="mt-0.5 text-xs text-encre-3">{note}</div>}
    </div>
  );
}

/** Date d'édition figée au chargement du module (pas d'appel impur pendant le rendu). */
const dateEdition = new Date().toLocaleDateString('fr-FR');

type AllerA = (etape: 'defunt' | 'famille' | 'patrimoine' | 'options') => void;

export function EtapeResultats({
  input,
  resultat,
  hypotheses,
  allerA,
}: {
  input: SimulationInput;
  resultat: Resultat;
  /** Hypothèses du comparateur, pour reprendre le tableau des options sur les deux décès (et son impression). */
  hypotheses: HypothesesSecondDeces;
  allerA: AllerA;
}) {
  if (!resultat.valide) {
    const erreurs = resultat.alertes.filter((a) => a.niveau === 'erreur');
    return (
      <Carte titre="Calcul impossible" sousTitre="Corrigez les saisies suivantes :">
        <div className="flex flex-col gap-3">
          <ListeAlertes alertes={erreurs} />
          <div className="flex flex-wrap gap-2">
            {[...new Set(erreurs.map((e) => e.etape).filter(Boolean))].map((etape) => (
              <Bouton key={etape} onClick={() => allerA(etape!)}>
                Aller à l’étape « {{ defunt: 'Défunt', famille: 'Famille', patrimoine: 'Patrimoine', options: 'Options' }[etape!]} »
              </Bouton>
            ))}
          </div>
        </div>
      </Carte>
    );
  }

  const liq = resultat.liquidation!;
  const conjoint = input.famille.conjoint;

  return (
    <div className="flex flex-col gap-5">
      <div className="hidden print:block">
        <h1 className="font-serif text-2xl font-semibold text-marine">Simulation de succession</h1>
        <p className="text-sm text-encre-2">
          Décès du {formatDateFr(input.dateDeces)} — édité le {dateEdition} — barème {BAREME_2026.millesime}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Indicateur libelle="Actif net successoral" valeur={Math.max(0, liq.actifNet)} />
        {conjoint && liq.regimeApplique !== 'aucun' ? (
          <Indicateur libelle="Part du survivant hors succession" valeur={liq.partNetteSurvivant} note="Liquidation du régime / indivision" />
        ) : (
          <Indicateur libelle="Masse partagée entre héritiers" valeur={resultat.masseDevolue} />
        )}
        <Indicateur libelle="Droits de succession" valeur={resultat.totalDroits} />
        <Indicateur libelle="Net transmis" valeur={resultat.totalNet} note="Valeur fiscale après droits" />
      </div>

      {resultat.alertes.some((a) => a.niveau !== 'erreur') && (
        <Carte titre="Points d’attention">
          <ListeAlertes alertes={resultat.alertes} />
        </Carte>
      )}

      <Carte
        titre="Répartition par bénéficiaire"
        sousTitre={
          resultat.optionConjointRetenue
            ? `Option du conjoint retenue : ${LIBELLES_OPTIONS[resultat.optionConjointRetenue].toLowerCase()}${resultat.tauxUsufruit ? ` — usufruit valorisé à ${Math.round(resultat.tauxUsufruit.toNumber() * 100)} %` : ''}.`
            : undefined
        }
      >
        {resultat.heritiers.length === 0 ? <p className="text-sm text-encre-3">Aucun bénéficiaire déterminé.</p> : <TableauHeritiers resultat={resultat} />}
      </Carte>

      {resultat.heritiers.length > 0 && (
        <Carte titre="Graphique de répartition">
          <Repartition resultat={resultat} />
        </Carte>
      )}

      <ComparaisonDeuxDeces input={input} resultat={resultat} hypotheses={hypotheses} allerA={allerA} />

      <Carte titre="Détail du calcul, pas à pas" sousTitre="Chaque étape cite les articles du Code civil et du CGI appliqués.">
        <DetailCalcul etapes={resultat.etapes} />
      </Carte>
    </div>
  );
}

/**
 * Reprise du comparateur de l'étape « Options » : rappel des hypothèses retenues, puis tableau des options
 * sur les deux décès. Absent sans option ouverte au conjoint (pas de conjoint marié, pas de descendant).
 */
function ComparaisonDeuxDeces({
  input,
  resultat,
  hypotheses,
  allerA,
}: {
  input: SimulationInput;
  resultat: Resultat;
  hypotheses: HypothesesSecondDeces;
  allerA: AllerA;
}) {
  const comparaisons = useMemo(() => comparerOptionsConjoint(input, hypotheses), [input, hypotheses]);
  if (comparaisons.length === 0) return null;

  const liq = resultat.liquidation;
  const { dateDeces: dateSecond, patrimoine } = comparaisons[0]!.second;
  const totalDonations = euros(hypotheses.donationsConjoint.reduce((t, d) => t + (Number.isFinite(d.montant) ? d.montant : 0), 0));
  const nbDonations = hypotheses.donationsConjoint.length;
  const lignes: [string, string][] = [
    ['Patrimoine propre du conjoint', formatEuros(patrimoine.propre)],
    [
      `${LIBELLES_PART[liq?.regimeApplique ?? 'aucun']} (${formatEuros(liq?.partNetteSurvivant ?? 0)})`,
      hypotheses.inclurePartCommunaute ? 'incluse' : 'exclue',
    ],
    ['Biens reçus en pleine propriété au premier décès', hypotheses.inclureBiensRecus ? 'inclus' : 'exclus'],
    [
      'Délai entre les deux décès',
      `${hypotheses.delaiAnnees} an${hypotheses.delaiAnnees >= 2 ? 's' : ''}${dateSecond !== input.dateDeces ? ` (second décès au ${formatDateFr(dateSecond)})` : ''}`,
    ],
    [
      'Donations consenties par le conjoint',
      nbDonations === 0 ? 'aucune' : `${nbDonations} donation${nbDonations > 1 ? 's' : ''}, ${formatEuros(totalDonations)}`,
    ],
  ];

  return (
    <Carte
      titre="Options du conjoint : premier et second décès"
      sousTitre="Estimation des droits dus lorsque le conjoint décède à son tour et transmet ses biens aux enfants communs."
      actions={<Bouton onClick={() => allerA('options')}>Modifier les hypothèses</Bouton>}
    >
      <div className="flex flex-col gap-4">
        <div>
          <h3 className="mb-2 text-sm font-semibold text-encre">Hypothèses du second décès</h3>
          <dl className="grid grid-cols-1 gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
            {lignes.map(([libelle, valeur]) => (
              <div key={libelle} className="flex justify-between gap-3 border-b border-trait py-1">
                <dt className="text-encre-2">{libelle}</dt>
                <dd className="chiffre text-right font-medium whitespace-nowrap text-encre">{valeur}</dd>
              </div>
            ))}
          </dl>
        </div>
        <ComparaisonOptions comparaisons={comparaisons} optionRetenue={resultat.optionConjointRetenue} />
      </div>
    </Carte>
  );
}
