/** Utilitaires de dates ISO (AAAA-MM-JJ), calculés en UTC pour éviter les effets de fuseau. */

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;

export function parseDateIso(iso: string): Date | null {
  const m = ISO.exec(iso);
  if (!m) return null;
  const [a, mo, j] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const d = new Date(Date.UTC(a, mo - 1, j));
  return d.getUTCFullYear() === a && d.getUTCMonth() === mo - 1 && d.getUTCDate() === j ? d : null;
}

export function estDateIsoValide(iso: string): boolean {
  return parseDateIso(iso) !== null;
}

/**
 * Vrai si la donation date de moins de `annees` ans au jour du décès (CGI art. 784).
 * Le délai se décompte de quantième à quantième ; le non-rappel suppose que la donation ait été passée
 * « au moins quinze ans » avant : une donation consentie exactement `annees` ans avant le décès n'est plus
 * rappelée (BOI-ENR-DMTG-10-50-50 § 200 et 210).
 */
export function estDansLeDelai(dateDonation: string, dateDeces: string, annees: number): boolean {
  const don = parseDateIso(dateDonation);
  const deces = parseDateIso(dateDeces);
  if (!don || !deces) return false;
  const limite = new Date(deces);
  limite.setUTCFullYear(limite.getUTCFullYear() - annees);
  return don.getTime() > limite.getTime() && don.getTime() <= deces.getTime();
}

export function aujourdhuiIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function formatDateFr(iso: string): string {
  const d = parseDateIso(iso);
  return d ? d.toLocaleDateString('fr-FR', { timeZone: 'UTC' }) : iso;
}
