import type { Dispatch, ReactNode, SetStateAction } from 'react';
import {
  BAREME_2026,
  formatEuros,
  LIBELLES_OPTIONS,
  nouvelId,
  type Cents,
  type ComparaisonOption,
  type Descendant,
  type HypothesesSecondDeces,
  type Liquidation,
  type OptionConjoint,
  type SimulationInput,
} from '../../../engine';
import { ListeAlertes } from '../../composants/Alertes';
import { Bouton, Carte, Case, ChampAge, ChampDate, ChampMontant, Choix, Vide } from '../../composants/ui';

const LIBELLES_PART: Record<Liquidation['regimeApplique'], string> = {
  communaute: 'Sa moitié de communauté',
  attribution_integrale: 'La communauté qui lui est attribuée',
  indivision: 'Sa quote-part des biens indivis',
  aucun: 'Sa part des biens communs',
};

/**
 * Comparateur des options du conjoint : droits au premier décès, estimation au second décès (le conjoint
 * transmet à son tour aux enfants communs), cumul et net transmis aux enfants.
 */
export function ComparateurSecondDeces({
  input,
  comparaisons,
  optionRetenue,
  liquidation,
  hypotheses,
  setHypotheses,
}: {
  input: SimulationInput;
  comparaisons: readonly ComparaisonOption[];
  optionRetenue: OptionConjoint | null;
  liquidation: Liquidation | null;
  hypotheses: HypothesesSecondDeces;
  setHypotheses: Dispatch<SetStateAction<HypothesesSecondDeces>>;
}) {
  const modifier = (m: Partial<HypothesesSecondDeces>) => setHypotheses((h) => ({ ...h, ...m }));
  const modifierDonation = (i: number, m: Partial<HypothesesSecondDeces['donationsConjoint'][number]>) =>
    setHypotheses((h) => ({ ...h, donationsConjoint: h.donationsConjoint.map((d, j) => (j === i ? { ...d, ...m } : d)) }));
  const donataires = descendantsCommuns(input.famille.enfants);
  const tousCalculables = comparaisons.every((c) => c.second.calculable);
  const minimum = Math.min(...comparaisons.map((c) => c.droitsCumules));
  const alertes = comparaisons.flatMap((c) => c.second.alertes);

  return (
    <Carte
      titre="Comparer les options : premier et second décès"
      sousTitre="Estimation des droits dus lorsque le conjoint décède à son tour et transmet ses biens aux enfants communs."
    >
      <div className="flex flex-col gap-5">
        <fieldset className="flex flex-col gap-4">
          <legend className="mb-3 text-sm font-semibold text-encre">Hypothèses du second décès</legend>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <ChampMontant
              label="Patrimoine propre du conjoint"
              aide="Biens personnels du conjoint, nets de dettes, hors communauté et hors biens reçus au premier décès."
              valeur={hypotheses.patrimoinePropre}
              onChange={(v) => modifier({ patrimoinePropre: v })}
            />
            <ChampAge
              label="Délai entre les deux décès"
              aide="Les donations consenties par le conjoint moins de 15 ans avant son décès sont rappelées (CGI art. 784)."
              valeur={hypotheses.delaiAnnees}
              onChange={(v) => modifier({ delaiAnnees: v })}
            />
          </div>
          <div className="flex flex-col gap-2.5">
            <Case
              label={`${LIBELLES_PART[liquidation?.regimeApplique ?? 'aucun']} (${formatEuros(liquidation?.partNetteSurvivant ?? 0)})`}
              aide="Part nette revenue au conjoint à la liquidation du régime, hors succession."
              coche={hypotheses.inclurePartCommunaute}
              onChange={(v) => modifier({ inclurePartCommunaute: v })}
            />
            <Case
              label="Les biens reçus en pleine propriété au premier décès"
              aide="Décocher si le conjoint est supposé les avoir consommés. L’usufruit, lui, s’éteint à son décès."
              coche={hypotheses.inclureBiensRecus}
              onChange={(v) => modifier({ inclureBiensRecus: v })}
            />
          </div>
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-medium text-encre-2">Donations consenties par le conjoint</span>
              <Bouton
                disabled={donataires.length === 0}
                onClick={() =>
                  setHypotheses((h) => ({
                    ...h,
                    donationsConjoint: [
                      ...h.donationsConjoint,
                      {
                        id: nouvelId('don'),
                        beneficiaireId: donataires[0]!.id,
                        montant: 0,
                        montantExonere: 0,
                        date: `${Number(input.dateDeces.slice(0, 4)) - 5}${input.dateDeces.slice(4)}`,
                        nature: 'avancement_de_part',
                      },
                    ],
                  }))
                }
              >
                + Donation du conjoint
              </Bouton>
            </div>
            {hypotheses.donationsConjoint.length === 0 ? (
              <Vide>Aucune donation du conjoint.</Vide>
            ) : (
              hypotheses.donationsConjoint.map((d, i) => (
                <div key={d.id} className="grid grid-cols-1 items-end gap-3 rounded-md border border-trait bg-white p-3 sm:grid-cols-[1.4fr_1fr_1fr_auto]">
                  <Choix
                    label="Bénéficiaire"
                    valeur={d.beneficiaireId}
                    options={donataires.map((p) => ({ valeur: p.id, libelle: `${p.nom}${p.vivant ? '' : ' (prédécédé)'}` }))}
                    onChange={(v) => modifierDonation(i, { beneficiaireId: v })}
                  />
                  <ChampMontant label="Montant" valeur={d.montant} onChange={(v) => modifierDonation(i, { montant: v })} />
                  <ChampDate label="Date" valeur={d.date} onChange={(v) => modifierDonation(i, { date: v })} />
                  <Bouton
                    variante="danger"
                    onClick={() => setHypotheses((h) => ({ ...h, donationsConjoint: h.donationsConjoint.filter((_, j) => j !== i) }))}
                  >
                    Retirer
                  </Bouton>
                </div>
              ))
            )}
          </div>
        </fieldset>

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
      </div>
    </Carte>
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

/** Descendants issus des deux époux, seuls donataires possibles du conjoint dans le comparateur. */
function descendantsCommuns(enfants: SimulationInput['famille']['enfants']): Descendant[] {
  const liste: Descendant[] = [];
  const parcourir = (personnes: readonly Descendant[]) =>
    personnes.forEach((p) => {
      liste.push(p);
      parcourir(p.descendants);
    });
  parcourir(enfants.filter((e) => e.commun));
  return liste;
}
