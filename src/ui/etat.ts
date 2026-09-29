import { useCallback, useEffect, useState } from 'react';
import { construireAnnuaire, situationVierge, type SimulationInput } from '../engine';

export type Maj = (modifier: (s: SimulationInput) => void) => void;

const CLE_STOCKAGE = 'simsuccess:situation:v1';

function charger(): SimulationInput {
  try {
    const brut = localStorage.getItem(CLE_STOCKAGE);
    if (brut) {
      const s = JSON.parse(brut) as SimulationInput;
      // Garde-fou minimal contre un format obsolète.
      if (s && s.famille && s.patrimoine && s.defunt && s.horsPerimetre) return s;
    }
  } catch {
    /* stockage indisponible : on repart d'une situation vierge */
  }
  return situationVierge();
}

/** État de la saisie, conservé dans le navigateur (confort uniquement). */
export function useSituation(): [SimulationInput, Maj, (s: SimulationInput) => void] {
  const [situation, setSituation] = useState<SimulationInput>(charger);

  useEffect(() => {
    try {
      localStorage.setItem(CLE_STOCKAGE, JSON.stringify(situation));
    } catch {
      /* ignoré */
    }
  }, [situation]);

  const maj: Maj = useCallback((modifier) => {
    setSituation((prec) => {
      const suivant = structuredClone(prec);
      modifier(suivant);
      purgerReferences(suivant);
      return suivant;
    });
  }, []);

  return [situation, maj, setSituation];
}

/** Supprime les donations et legs dont le bénéficiaire a été retiré de la famille. */
function purgerReferences(s: SimulationInput): void {
  const annuaire = construireAnnuaire(s.famille);
  s.donations = s.donations.filter((d) => annuaire.has(d.beneficiaireId));
  s.legs = s.legs.filter((l) => annuaire.has(l.beneficiaireId));
}
