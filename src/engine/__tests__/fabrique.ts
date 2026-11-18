/** Aides à la construction de situations pour les tests. Les identifiants sont les noms. */
import { situationVierge } from '../situation';
import type { ContratAssuranceVie, Descendant, Donation, Enfant, FrereSoeur, Legs, LigneHeritier, Lignee, Resultat, SimulationInput } from '../types';

export const DATE_DECES = '2026-09-29';

/**
 * Situation de test. Hypothèse des cas de référence : pas de déduction forfaitaire des frais funéraires
 * (les tests qui la vérifient l'activent explicitement).
 */
export function situation(modifier: (s: SimulationInput) => void = () => {}): SimulationInput {
  const s = situationVierge(DATE_DECES);
  s.patrimoine.deduireForfaitFuneraire = false;
  modifier(s);
  return s;
}

export function enfant(
  nom: string,
  opts: { commun?: boolean; vivant?: boolean; descendants?: Descendant[]; handicap?: boolean } = {},
): Enfant {
  return {
    id: nom,
    nom,
    commun: opts.commun ?? true,
    vivant: opts.vivant ?? true,
    handicap: opts.handicap ?? false,
    descendants: opts.descendants ?? [],
  };
}

export function descendant(nom: string, opts: { vivant?: boolean; descendants?: Descendant[] } = {}): Descendant {
  return { id: nom, nom, vivant: opts.vivant ?? true, handicap: false, descendants: opts.descendants ?? [] };
}

export function frereSoeur(
  nom: string,
  opts: { lignee?: Lignee; vivant?: boolean; descendants?: Descendant[]; exoneration?: boolean } = {},
): FrereSoeur {
  return {
    id: nom,
    nom,
    lignee: opts.lignee ?? 'germain',
    vivant: opts.vivant ?? true,
    handicap: false,
    exonerationCohabitation: opts.exoneration ?? false,
    descendants: opts.descendants ?? [],
  };
}

export function conjoint(s: SimulationInput, statut: 'marie' | 'pacse' | 'concubin', age: number): void {
  s.famille.conjoint = { id: 'Conjoint', nom: 'Conjoint', statut, age, handicap: false };
}

export function donation(beneficiaireId: string, montant: number, date: string, nature: Donation['nature'] = 'avancement_de_part'): Donation {
  return { id: `don-${beneficiaireId}-${date}`, beneficiaireId, montant, montantExonere: 0, date, nature };
}

export function legs(beneficiaireId: string, l: Partial<Legs> & Pick<Legs, 'type'>): Legs {
  return { id: `legs-${beneficiaireId}`, beneficiaireId, numerateur: 1, denominateur: 1, montant: 0, ...l };
}

/** Contrat d'assurance-vie ; `beneficiaires` : [identifiant, quote-part en %]. */
export function contrat(
  id: string,
  montants: { capital: number; avant70?: number; apres70?: number },
  beneficiaires: [string, number][],
): ContratAssuranceVie {
  return {
    id,
    libelle: id,
    capitalDeces: montants.capital,
    primesAvant70: montants.avant70 ?? 0,
    primesApres70: montants.apres70 ?? 0,
    beneficiaires: beneficiaires.map(([personneId, quotePartPourcent]) => ({ personneId, quotePartPourcent })),
  };
}

/** Récupère la ligne d'un héritier ou échoue. */
export function ligne(res: Resultat, id: string): LigneHeritier {
  const l = res.heritiers.find((h) => h.personneId === id);
  if (!l) throw new Error(`Héritier introuvable : ${id} (présents : ${res.heritiers.map((h) => h.personneId).join(', ')})`);
  return l;
}

/** Euros → centimes, pour lisibilité des attendus. */
export const e = (montant: number) => Math.round(montant * 100);
