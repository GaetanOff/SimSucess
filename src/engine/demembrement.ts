import type { Bareme } from './config/bareme-2026';
import { Fraction } from './fraction';

/**
 * Valeur fiscale de l'usufruit viager en fraction de la pleine propriété — CGI art. 669 I.
 * L'âge s'entend en années révolues : « moins de 21 ans révolus » ⇔ âge ≤ 20.
 * La nue-propriété vaut le complément à un.
 */
export function tauxUsufruit(ageUsufruitier: number, bareme: Bareme): Fraction {
  const tranche = bareme.usufruit.find((t) => t.ageMaximum === null || ageUsufruitier <= t.ageMaximum);
  if (!tranche) throw new Error('Barème de l’usufruit incomplet');
  return Fraction.of(tranche.usufruitPourcent, 100);
}

export function tauxNuePropriete(ageUsufruitier: number, bareme: Bareme): Fraction {
  return Fraction.UN.moins(tauxUsufruit(ageUsufruitier, bareme));
}
