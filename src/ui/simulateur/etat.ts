import type { Dispatch, SetStateAction } from 'react';
import { construireAnnuaire, type SimulationInput } from '../../engine';

export type Maj = (modifier: (s: SimulationInput) => void) => void;

/** Fabrique la fonction de mise à jour « par mutation d'une copie » utilisée par les étapes du formulaire. */
export function creerMaj(setSituation: Dispatch<SetStateAction<SimulationInput>>): Maj {
  return (modifier) =>
    setSituation((prec) => {
      const suivant = structuredClone(prec);
      modifier(suivant);
      purgerReferences(suivant);
      return suivant;
    });
}

/**
 * Supprime les donations et legs dont le bénéficiaire a été retiré de la famille, ainsi que ces personnes des
 * clauses bénéficiaires d'assurance-vie (le contrat est conservé : la validation signale les quotes-parts à revoir).
 */
export function purgerReferences(s: SimulationInput): void {
  const annuaire = construireAnnuaire(s.famille);
  s.donations = s.donations.filter((d) => annuaire.has(d.beneficiaireId));
  s.legs = s.legs.filter((l) => annuaire.has(l.beneficiaireId));
  for (const c of s.contratsAssuranceVie) c.beneficiaires = c.beneficiaires.filter((b) => annuaire.has(b.personneId));
}
