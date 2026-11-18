import { BAREME_2026, formatDateFr, formatEuros, LIBELLES_OPTIONS, type Resultat, type SimulationInput } from '../../../engine';
import { ListeAlertes } from '../../composants/Alertes';
import { Bouton, Carte } from '../../composants/ui';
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

export function EtapeResultats({
  input,
  resultat,
  allerA,
}: {
  input: SimulationInput;
  resultat: Resultat;
  allerA: (etape: 'defunt' | 'famille' | 'patrimoine' | 'options') => void;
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
        {resultat.heritiers.length === 0 ? (
          resultat.partEtat === 0 && <p className="text-sm text-encre-3">Aucun bénéficiaire déterminé.</p>
        ) : (
          <TableauHeritiers resultat={resultat} />
        )}
        {resultat.partEtat > 0 && (
          <p className={`text-sm text-encre-2 ${resultat.heritiers.length ? 'mt-3' : ''}`}>
            <strong className="text-encre">Déshérence :</strong> faute d’héritier, {formatEuros(resultat.partEtat)} reviennent à l’État, qui doit demander
            l’envoi en possession au tribunal (C. civ. art. 539, 724 et 811). L’État n’acquitte pas de droits de succession.
          </p>
        )}
      </Carte>

      {resultat.heritiers.length > 0 && (
        <Carte titre="Graphique de répartition">
          <Repartition resultat={resultat} />
        </Carte>
      )}

      <Carte titre="Détail du calcul, pas à pas" sousTitre="Chaque étape cite les articles du Code civil et du CGI appliqués.">
        <DetailCalcul etapes={resultat.etapes} />
      </Carte>
    </div>
  );
}
