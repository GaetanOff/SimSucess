import type { Dispatch, SetStateAction } from 'react';
import {
  formatEuros,
  nouvelId,
  type ComparaisonOption,
  type Descendant,
  type HypothesesSecondDeces,
  type Liquidation,
  type OptionConjoint,
  type SimulationInput,
} from '../../../engine';
import { Bouton, Carte, Case, ChampAge, ChampDate, ChampMontant, Choix, Vide } from '../../composants/ui';
import { ComparaisonOptions, LIBELLES_PART } from '../resultats/ComparaisonOptions';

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

        <ComparaisonOptions comparaisons={comparaisons} optionRetenue={optionRetenue} />
      </div>
    </Carte>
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
