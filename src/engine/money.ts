import type { Fraction } from './fraction';

/**
 * Montant en centimes d'euro (entier).
 * Tous les calculs internes se font en centimes pour éviter les erreurs de virgule flottante.
 */
export type Cents = number;

/** Convertit un montant saisi en euros en centimes. */
export function euros(montant: number): Cents {
  return Math.round(montant * 100);
}

/** a × num / den, arrondi au centime le plus proche (demi vers l'extérieur), sans perte de précision. */
export function mulDiv(a: Cents, num: number, den: number): Cents {
  if (den === 0) throw new Error('mulDiv : dénominateur nul');
  const p = BigInt(a) * BigInt(num);
  const d = BigInt(den);
  const signe = (p < 0n) !== (d < 0n) ? -1n : 1n;
  const pa = p < 0n ? -p : p;
  const da = d < 0n ? -d : d;
  let q = pa / da;
  if (2n * (pa % da) >= da) q += 1n;
  return Number(signe * q);
}

export function appliquerFraction(montant: Cents, f: Fraction): Cents {
  return mulDiv(montant, f.num, f.den);
}

/** Applique un taux exprimé en pourcentage (ex. 20 pour 20 %). */
export function appliquerTaux(montant: Cents, tauxPourcent: number): Cents {
  return mulDiv(montant, Math.round(tauxPourcent * 100), 10_000);
}

/** Arrondi à l'euro le plus proche (les droits sont arrondis à l'euro). */
export function arrondiEuro(montant: Cents): Cents {
  return Math.round(montant / 100) * 100;
}

/** Répartit un total en `n` parts égales au centime près (les centimes restants vont aux premières parts). */
export function repartirEgal(total: Cents, n: number): Cents[] {
  if (n <= 0) return [];
  const base = Math.floor(total / n);
  const reste = total - base * n;
  return Array.from({ length: n }, (_, i) => base + (i < reste ? 1 : 0));
}

export function somme(montants: readonly Cents[]): Cents {
  return montants.reduce((a, b) => a + b, 0);
}

const FORMAT_EUROS = new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'EUR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const FORMAT_EUROS_CENTIMES = new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'EUR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** « 1 234 567 € » (espaces insécables). */
export function formatEuros(montant: Cents, avecCentimes = false): string {
  return (avecCentimes ? FORMAT_EUROS_CENTIMES : FORMAT_EUROS).format((montant || 0) / 100);
}
