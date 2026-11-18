/** API publique du moteur de calcul (aucune dépendance à React). */
export { simuler } from './simuler';
export {
  comparerOptionsConjoint,
  construireSecondDeces,
  simulerSecondDeces,
  hypothesesSecondDecesParDefaut,
  type ComparaisonOption,
  type HypothesesSecondDeces,
  type PatrimoineSecondDeces,
  type SecondDeces,
} from './secondDeces';
export { valider } from './validation';
export { devoluer, descriptionQuote, LIBELLES_OPTIONS } from './devolution';
export { tauxUsufruit, tauxNuePropriete } from './demembrement';
export { calculerDroits, droitsSurIntervalle } from './fiscalite';
export { construireAnnuaire, type Fiche } from './annuaire';
export { LIBELLES_HORS_PERIMETRE } from './perimetre';
export { situationVierge, nouvelId } from './situation';
export { BAREME_2026, type Bareme, type Tranche } from './config/bareme-2026';
export { Fraction } from './fraction';
export { formatEuros, euros, type Cents } from './money';
export { formatDateFr, aujourdhuiIso } from './dates';
export type * from './types';
