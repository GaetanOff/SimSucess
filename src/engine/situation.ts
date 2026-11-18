import { aujourdhuiIso } from './dates';
import type { SimulationInput } from './types';

let compteur = 0;
/** Identifiant unique de personne / donation / legs. */
export function nouvelId(prefixe = 'p'): string {
  compteur += 1;
  return `${prefixe}-${Date.now().toString(36)}-${compteur}`;
}

/** Situation vierge : défunt célibataire, sans famille ni patrimoine. */
export function situationVierge(dateDeces = aujourdhuiIso()): SimulationInput {
  return {
    dateDeces,
    defunt: {
      age: 75,
      regime: 'communaute_reduite_aux_acquets',
      clauseAttributionIntegrale: false,
      quotePartIndivisPourcent: 50,
      testament: false,
      donationDernierVivant: false,
    },
    famille: {
      conjoint: null,
      enfants: [],
      pere: { id: 'pere', nom: 'Père', vivant: false, handicap: false },
      mere: { id: 'mere', nom: 'Mère', vivant: false, handicap: false },
      grandsParents: [],
      freresSoeurs: [],
      collateraux: [],
      tiers: [],
    },
    patrimoine: { biensPropres: 0, biensCommuns: 0, dettesPropres: 0, dettesCommunes: 0, fraisFuneraires: 0, deduireForfaitFuneraire: true },
    donations: [],
    legs: [],
    optionConjoint: null,
    horsPerimetre: {
      assuranceVie: false,
      sci: false,
      demembrementPreexistant: false,
      international: false,
      adoptionSimple: false,
      dutreil: false,
    },
  };
}
