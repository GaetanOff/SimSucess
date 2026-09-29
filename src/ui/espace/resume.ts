import { simuler, type SimulationInput } from '../../engine';

export interface ResumeDossier {
  valide: boolean;
  nbErreurs: number;
  actifNet: number;
  nbBeneficiaires: number;
  totalDroits: number;
  totalNet: number;
  horsPerimetre: boolean;
}

/** Synthèse chiffrée d'un dossier, pour les listes et la comparaison. */
export function resumer(situation: SimulationInput): ResumeDossier {
  const r = simuler(situation);
  return {
    valide: r.valide,
    nbErreurs: r.alertes.filter((a) => a.niveau === 'erreur').length,
    actifNet: Math.max(0, r.liquidation?.actifNet ?? 0),
    nbBeneficiaires: r.heritiers.length,
    totalDroits: r.totalDroits,
    totalNet: r.totalNet,
    horsPerimetre: r.alertes.some((a) => a.niveau === 'hors_perimetre'),
  };
}

export function formatDateHeure(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? '—'
    : d.toLocaleString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}
