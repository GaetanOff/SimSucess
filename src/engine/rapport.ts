import { formatEuros, mulDiv, repartirEgal, somme, type Cents } from './money';
import type { Souche } from './souches';
import type { Alerte, Id, LigneEtape } from './types';

/** Droits d'un héritier descendant après rapport. */
export interface DroitApresRapport {
  /** Valeur totale revenant à l'héritier (biens de la succession et indemnités de rapport reçues). */
  valeur: Cents;
  /** Part de cette valeur reçue sous forme d'indemnité de rapport payée par un cohéritier. */
  indemnite: Cents;
}

/**
 * Rapport civil des donations en avancement de part entre descendants (C. civ. art. 843, 857, 858 et s.).
 *
 * Rapport « en moins prenant », en valeur nominale (simplification : pas de réévaluation au jour du
 * partage, art. 860). À chaque niveau de souches :
 *   masse = part du groupe + somme des rapports des souches
 *   droit d'une souche = masse / nombre de souches − rapport de la souche
 * Le rapport d'une souche comprend celui de sa tête (prédécédée : rapport dû par ses représentants,
 * art. 848) et ceux des représentants eux-mêmes. Les donations reçues par les descendants d'un héritier
 * vivant ne sont pas rapportables (art. 847).
 *
 * Si une donation excède les droits de sa souche, celle-ci ne reçoit rien et doit l'excédent à ses
 * cohéritiers sous forme d'indemnité de rapport : les autres souches reçoivent leurs droits entiers.
 *
 * @returns la valeur nominale revenant à chaque héritier descendant, dont les indemnités reçues.
 */
export function repartirAvecRapport(
  souches: readonly Souche[],
  partGroupe: Cents,
  rapports: ReadonlyMap<Id, Cents>,
): { valeurs: Map<Id, DroitApresRapport>; lignes: LigneEtape[]; alertes: Alerte[] } {
  const valeurs = new Map<Id, DroitApresRapport>();
  const lignes: LigneEtape[] = [];
  const alertes: Alerte[] = [];
  repartirNiveau(souches, partGroupe, 0, rapports, valeurs, lignes, alertes);
  return { valeurs, lignes, alertes };
}

/** Les héritiers d'une souche dont la donation excède les droits ne reçoivent rien de la succession. */
function marquerSansDroit(s: Souche, valeurs: Map<Id, DroitApresRapport>): void {
  if (s.deSonChef) {
    if (!valeurs.has(s.personne.id)) valeurs.set(s.personne.id, { valeur: 0, indemnite: 0 });
  } else {
    s.sousSouches.forEach((x) => marquerSansDroit(x, valeurs));
  }
}

function rapportDeLaSouche(s: Souche, rapports: ReadonlyMap<Id, Cents>): Cents {
  const propre = rapports.get(s.personne.id) ?? 0;
  return s.deSonChef ? propre : propre + somme(s.sousSouches.map((x) => rapportDeLaSouche(x, rapports)));
}

/**
 * @param pot valeur à partager à ce niveau (biens et, le cas échéant, indemnités venues du niveau supérieur)
 * @param indemniteHeritee part de `pot` constituée d'indemnités de rapport reçues au niveau supérieur
 */
function repartirNiveau(
  souches: readonly Souche[],
  pot: Cents,
  indemniteHeritee: Cents,
  rapports: ReadonlyMap<Id, Cents>,
  valeurs: Map<Id, DroitApresRapport>,
  lignes: LigneEtape[],
  alertes: Alerte[],
): void {
  const rapportsSouches = souches.map((s) => rapportDeLaSouche(s, rapports));
  const totalRapports = somme(rapportsSouches);
  const masse = pot + totalRapports;
  const parts = repartirEgal(masse, souches.length);
  const ecarts = souches.map((_, i) => parts[i]! - rapportsSouches[i]!);
  const indemnitesDues = somme(ecarts.map((x) => Math.max(0, -x)));

  if (totalRapports > 0) {
    lignes.push({ libelle: `Masse partageable (part des descendants ${formatEuros(pot)} + rapports ${formatEuros(totalRapports)})`, montant: masse });
    souches.forEach((s, i) => {
      if (rapportsSouches[i]! > 0) {
        lignes.push({ libelle: `${s.personne.nom} : part ${formatEuros(parts[i]!)} − rapport ${formatEuros(rapportsSouches[i]!)}`, montant: Math.max(0, ecarts[i]!) });
      }
    });
  }

  souches.forEach((s, i) => {
    const droit = Math.max(0, ecarts[i]!);
    if (ecarts[i]! < 0) {
      const due = -ecarts[i]!;
      lignes.push({ libelle: `Indemnité de rapport due par la souche de ${s.personne.nom} à ses cohéritiers`, montant: due });
      alertes.push({
        niveau: 'avertissement',
        code: 'rapport_excedentaire',
        message: `La donation rapportable reçue par la souche de ${s.personne.nom} excède ses droits : elle ne reçoit rien et doit à ses cohéritiers une indemnité de rapport de ${formatEuros(due)} (C. civ. art. 858 et s.).`,
        articles: ['C. civ. art. 858', 'C. civ. art. 860'],
        etape: 'patrimoine',
      });
      marquerSansDroit(s, valeurs);
      return;
    }
    // Part des droits payée par les indemnités de ce niveau, puis par celles héritées du niveau supérieur.
    const indemniteLocale = indemnitesDues ? mulDiv(droit, indemnitesDues, pot + indemnitesDues) : 0;
    const surPot = droit - indemniteLocale;
    const indemnite = indemniteLocale + (pot ? mulDiv(surPot, indemniteHeritee, pot) : 0);
    if (s.deSonChef) {
      const prec = valeurs.get(s.personne.id) ?? { valeur: 0, indemnite: 0 };
      valeurs.set(s.personne.id, { valeur: prec.valeur + droit, indemnite: prec.indemnite + indemnite });
    } else {
      repartirNiveau(s.sousSouches, droit, indemnite, rapports, valeurs, lignes, alertes);
    }
  });
}
