import type { ReactNode } from 'react';
import { BAREME_2026, formatEuros, LIBELLES_OPTIONS, type Cents, type ComparaisonOption, type Liquidation, type OptionConjoint } from '../../../engine';
import { ListeAlertes } from '../../composants/Alertes';

/** Libellé de la part revenue au conjoint à la liquidation du régime, selon le régime appliqué. */
export const LIBELLES_PART: Record<Liquidation['regimeApplique'], string> = {
  communaute: 'Sa moitié de communauté',
  attribution_integrale: 'La communauté qui lui est attribuée',
  indivision: 'Sa quote-part des biens indivis',
  aucun: 'Sa part des biens communs',
};

/**
 * Tableau comparatif des options du conjoint sur les deux décès (droits, cumul, net transmis aux enfants),
 * avec les alertes du second décès et la note de méthode. Partagé par l'étape « Options » (comparateur) et
 * par l'étape « Résultats » (reprise dans l'impression).
 */
export function ComparaisonOptions({ comparaisons, optionRetenue }: { comparaisons: readonly ComparaisonOption[]; optionRetenue: OptionConjoint | null }) {
  const tousCalculables = comparaisons.every((c) => c.second.calculable);
  const minimum = Math.min(...comparaisons.map((c) => c.droitsCumules));
  const alertes = comparaisons.flatMap((c) => c.second.alertes);

  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[28rem] text-sm" aria-label="Comparaison des options sur les deux décès">
          <thead>
            <tr className="border-b border-trait-fort align-bottom">
              <th scope="col" className="sticky left-0 bg-carte py-2 pr-3 text-left font-medium text-encre-3">
                <span className="sr-only">Poste</span>
              </th>
              {comparaisons.map((c) => (
                <th key={c.option} scope="col" className={`px-3 py-2 text-right font-semibold ${c.option === optionRetenue ? 'text-marine' : 'text-encre'}`}>
                  {LIBELLES_OPTIONS[c.option]}
                  {c.option === optionRetenue && <span className="block text-xs font-normal text-encre-3">option retenue</span>}
                  {tousCalculables && comparaisons.length > 1 && c.droitsCumules === minimum && (
                    <span className="mt-1 inline-block rounded bg-marine-clair px-1.5 py-0.5 text-xs font-medium text-marine">Droits cumulés les plus faibles</span>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <Section titre="Premier décès" colonnes={comparaisons.length}>
            <Ligne libelle="Valeur reçue par le conjoint" valeurs={comparaisons.map((c) => c.valeurConjoint)} />
            <Ligne libelle="Droits de succession" valeurs={comparaisons.map((c) => c.droitsPremier)} />
          </Section>
          <Section titre="Second décès" colonnes={comparaisons.length}>
            <Ligne libelle="Patrimoine du conjoint" valeurs={comparaisons.map((c) => (c.second.calculable ? c.second.patrimoine.total : null))} />
            <Ligne
              libelle="dont biens reçus au premier décès"
              secondaire
              valeurs={comparaisons.map((c) => (c.second.calculable ? c.second.patrimoine.biensRecus : null))}
            />
            <Ligne libelle="Droits de succession" valeurs={comparaisons.map((c) => (c.second.calculable ? c.droitsSecond : null))} />
          </Section>
          <Section titre="Deux décès cumulés" colonnes={comparaisons.length}>
            <Ligne libelle="Total des droits" fort valeurs={comparaisons.map((c) => (c.second.calculable ? c.droitsCumules : null))} />
            <Ligne libelle="Net transmis aux enfants" fort valeurs={comparaisons.map((c) => (c.second.calculable ? c.netEnfants : null))} />
          </Section>
        </table>
      </div>

      <ListeAlertes alertes={alertes} />

      <p className="text-xs leading-relaxed text-encre-3">
        L’usufruit s’éteint au décès du conjoint sans droits de succession (CGI art. 1133) : les enfants deviennent pleins propriétaires des biens dont ils
        avaient la nue-propriété. Valeurs du premier décès, sans revalorisation ni consommation, mêmes frais funéraires ; barème {BAREME_2026.millesime}. Net
        transmis : biens reçus par les enfants aux deux décès (nue-propriété comptée en pleine propriété), moins les droits. Le coût fiscal n’est pas le seul
        critère : le choix dépend aussi des besoins du conjoint (revenus, logement, liberté de disposer).
      </p>
    </>
  );
}

/** Groupe de lignes du tableau, introduit par un intertitre (fixe lors du défilement horizontal). */
function Section({ titre, colonnes, children }: { titre: string; colonnes: number; children: ReactNode }) {
  return (
    <tbody className="chiffre">
      <tr>
        <th scope="rowgroup" className="sticky left-0 bg-carte pt-4 pb-1 text-left text-xs font-semibold tracking-wide text-encre-3 uppercase">
          {titre}
        </th>
        <td colSpan={colonnes} />
      </tr>
      {children}
    </tbody>
  );
}

function Ligne({ libelle, valeurs, fort, secondaire }: { libelle: string; valeurs: (Cents | null)[]; fort?: boolean; secondaire?: boolean }) {
  return (
    <tr className={`border-b border-trait ${fort ? 'font-semibold text-encre' : secondaire ? 'text-xs text-encre-3' : 'text-encre'}`}>
      <th scope="row" className={`sticky left-0 bg-carte py-1.5 pr-3 text-left font-normal ${secondaire ? 'pl-3' : ''} ${fort ? 'font-semibold' : ''}`}>
        {libelle}
      </th>
      {valeurs.map((v, i) => (
        <td key={i} className="px-3 py-1.5 text-right whitespace-nowrap">
          {v === null ? <span title="Second décès non chiffré">—</span> : formatEuros(v)}
        </td>
      ))}
    </tr>
  );
}
