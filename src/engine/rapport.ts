import { formatEuros, repartirEgal, somme, type Cents } from './money';
import type { Souche } from './souches';
import type { Alerte, Id, LigneEtape } from './types';

/**
 * Rapport civil des donations en avancement de part entre descendants (C. civ. art. 843, 857, 858).
 *
 * Rapport « en moins prenant », en valeur nominale (simplification : pas de réévaluation au jour du
 * partage, art. 860). À chaque niveau de souches :
 *   masse = part du groupe + somme des rapports des souches
 *   droit d'une souche = masse / nombre de souches − rapport de la souche
 * Le rapport d'une souche comprend celui de sa tête (prédécédée : rapport dû par ses représentants,
 * art. 848) et ceux des représentants eux-mêmes. Les donations reçues par les descendants d'un héritier
 * vivant ne sont pas rapportables (art. 847).
 *
 * Si une donation excède la part de sa souche, la souche est remplie à zéro et exclue du partage ;
 * l'indemnité de rapport éventuelle n'est pas calculée (signalée par une alerte).
 *
 * @returns la valeur nominale revenant à chaque héritier descendant sur la part du groupe.
 */
export function repartirAvecRapport(
  souches: readonly Souche[],
  partGroupe: Cents,
  rapports: ReadonlyMap<Id, Cents>,
): { valeurs: Map<Id, Cents>; lignes: LigneEtape[]; alertes: Alerte[] } {
  const valeurs = new Map<Id, Cents>();
  const lignes: LigneEtape[] = [];
  const alertes: Alerte[] = [];
  repartirNiveau(souches, partGroupe, rapports, valeurs, lignes, alertes);
  return { valeurs, lignes, alertes };
}

function rapportDeLaSouche(s: Souche, rapports: ReadonlyMap<Id, Cents>): Cents {
  const propre = rapports.get(s.personne.id) ?? 0;
  return s.vivant ? propre : propre + somme(s.sousSouches.map((x) => rapportDeLaSouche(x, rapports)));
}

function repartirNiveau(
  souches: readonly Souche[],
  pot: Cents,
  rapports: ReadonlyMap<Id, Cents>,
  valeurs: Map<Id, Cents>,
  lignes: LigneEtape[],
  alertes: Alerte[],
): void {
  const droits = new Map<Souche, Cents>();
  let actives = [...souches];
  while (actives.length > 0) {
    const rapportsSouches = actives.map((s) => rapportDeLaSouche(s, rapports));
    const totalRapports = somme(rapportsSouches);
    const masse = pot + totalRapports;
    const parts = repartirEgal(masse, actives.length);
    const ecarts = actives.map((_, i) => parts[i]! - rapportsSouches[i]!);
    if (totalRapports > 0) {
      lignes.push({ libelle: `Masse partageable (part des descendants ${formatEuros(pot)} + rapports ${formatEuros(totalRapports)})`, montant: masse });
      actives.forEach((s, i) => {
        if (rapportsSouches[i]! > 0) {
          lignes.push({
            libelle: `${s.personne.nom} : part ${formatEuros(parts[i]!)} − rapport ${formatEuros(rapportsSouches[i]!)}`,
            montant: Math.max(0, ecarts[i]!),
          });
        }
      });
    }
    const excedentaires = actives.filter((_, i) => ecarts[i]! < 0);
    if (excedentaires.length === 0) {
      actives.forEach((s, i) => droits.set(s, ecarts[i]!));
      break;
    }
    for (const s of excedentaires) {
      droits.set(s, 0);
      alertes.push({
        niveau: 'avertissement',
        code: 'rapport_excedentaire',
        message: `La donation rapportable reçue par la souche de ${s.personne.nom} excède sa part : elle ne reçoit rien de plus. L’indemnité de rapport ou la réduction éventuelle n’est pas calculée (C. civ. art. 858 et s., 920).`,
        articles: ['C. civ. art. 858', 'C. civ. art. 920'],
        etape: 'patrimoine',
      });
    }
    actives = actives.filter((s) => !excedentaires.includes(s));
  }

  for (const s of souches) {
    const droit = droits.get(s) ?? 0;
    if (s.vivant) valeurs.set(s.personne.id, (valeurs.get(s.personne.id) ?? 0) + droit);
    else repartirNiveau(s.sousSouches, droit, rapports, valeurs, lignes, alertes);
  }
}
