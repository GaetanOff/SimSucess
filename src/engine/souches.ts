import { Fraction } from './fraction';
import type { Descendant, Id } from './types';

/**
 * Souche successorale : une personne vivante qui accepte et hérite de son chef, ou une personne prédécédée ou
 * renonçante représentée par ses propres descendants (C. civ. art. 751 à 755).
 */
export interface Souche {
  personne: Descendant;
  /** Vrai si la personne vient de son chef (vivante et non renonçante). */
  deSonChef: boolean;
  /** Vrai si la personne, vivante, a renoncé et est représentée (art. 754 al. 1). */
  renonciation: boolean;
  sousSouches: Souche[];
}

/** Personne vivante qui n'a pas renoncé : elle vient à la succession de son chef. */
export const vientDeSonChef = (p: Descendant): boolean => p.vivant && !p.renonce;

/** Personne vivante ayant renoncé (C. civ. art. 805). */
export const estRenoncant = (p: Descendant): boolean => p.vivant && p.renonce;

/** Part revenant à un héritier au sein d'un partage par souche. */
export interface PartSouche {
  /** Fraction du « pot » partagé. */
  fraction: Fraction;
  /** Tête de souche (enfant ou frère/sœur du défunt). */
  teteSoucheId: Id;
  /** Part de l'héritier dans la part de la tête de souche (1 s'il hérite de son chef). */
  partDansSouche: Fraction;
  /** Vrai si l'héritier vient par représentation. */
  parRepresentation: boolean;
}

/**
 * Ne retient que les souches effectives : les personnes vivantes qui acceptent, et les prédécédées ou renonçantes
 * laissant au moins un descendant venant à la succession (récursivement). On représente les prédécédés et, depuis
 * la loi du 23 juin 2006, les renonçants (C. civ. art. 754 al. 1). Un prédécédé ou un renonçant sans
 * représentant ne compte pas : sa part accroît à ses cohéritiers ou, s'il est seul, passe au degré subséquent
 * (art. 805 al. 2).
 */
export function construireSouches(personnes: readonly Descendant[]): Souche[] {
  const souches: Souche[] = [];
  for (const p of personnes) {
    if (vientDeSonChef(p)) {
      souches.push({ personne: p, deSonChef: true, renonciation: false, sousSouches: [] });
    } else {
      const sous = construireSouches(p.descendants);
      if (sous.length > 0) souches.push({ personne: p, deSonChef: false, renonciation: estRenoncant(p), sousSouches: sous });
    }
  }
  return souches;
}

/** Identifiants de toutes les personnes figurant dans l'arbre des souches (héritiers et représentés). */
export function membresDesSouches(souches: readonly Souche[], acc = new Set<Id>()): Set<Id> {
  for (const s of souches) {
    acc.add(s.personne.id);
    membresDesSouches(s.sousSouches, acc);
  }
  return acc;
}

/**
 * Partage par souche (C. civ. art. 753) : le pot est divisé également entre les souches, puis,
 * dans chaque souche représentée, également entre les sous-souches, récursivement.
 * Si `sortie` contient déjà un héritier, les parts s'additionnent.
 */
export function partagerParSouche(
  souches: readonly Souche[],
  pot: Fraction,
  sortie: Map<Id, PartSouche> = new Map(),
): Map<Id, PartSouche> {
  if (souches.length === 0) return sortie;
  const part = pot.divisePar(souches.length);
  for (const s of souches) {
    if (s.deSonChef) ajouter(sortie, s.personne.id, part, s.personne.id, Fraction.UN, false);
    else distribuerDansSouche(s.sousSouches, part, s.personne.id, Fraction.UN, sortie);
  }
  return sortie;
}

function distribuerDansSouche(
  sous: readonly Souche[],
  part: Fraction,
  teteSoucheId: Id,
  partDansSouche: Fraction,
  sortie: Map<Id, PartSouche>,
): void {
  const partUnitaire = part.divisePar(sous.length);
  const partDansSoucheUnitaire = partDansSouche.divisePar(sous.length);
  for (const s of sous) {
    if (s.deSonChef) ajouter(sortie, s.personne.id, partUnitaire, teteSoucheId, partDansSoucheUnitaire, true);
    else distribuerDansSouche(s.sousSouches, partUnitaire, teteSoucheId, partDansSoucheUnitaire, sortie);
  }
}

function ajouter(
  sortie: Map<Id, PartSouche>,
  id: Id,
  fraction: Fraction,
  teteSoucheId: Id,
  partDansSouche: Fraction,
  parRepresentation: boolean,
): void {
  const existant = sortie.get(id);
  if (existant) existant.fraction = existant.fraction.plus(fraction);
  else sortie.set(id, { fraction, teteSoucheId, partDansSouche, parRepresentation });
}
