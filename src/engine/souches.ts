import { Fraction } from './fraction';
import type { Descendant, FrereSoeur, Id } from './types';

/**
 * Souche successorale : une personne vivante qui hérite de son chef, ou une personne prédécédée
 * représentée par ses propres descendants (C. civ. art. 751 à 755).
 */
export interface Souche {
  personne: Descendant;
  vivant: boolean;
  sousSouches: Souche[];
}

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
 * Ne retient que les souches effectives : les personnes vivantes, et les prédécédées laissant
 * au moins un descendant vivant (récursivement). Un prédécédé sans postérité ne compte pas.
 */
export function construireSouches(personnes: readonly Descendant[]): Souche[] {
  const souches: Souche[] = [];
  for (const p of personnes) {
    if (p.vivant) {
      souches.push({ personne: p, vivant: true, sousSouches: [] });
    } else {
      const sous = construireSouches(p.descendants);
      if (sous.length > 0) souches.push({ personne: p, vivant: false, sousSouches: sous });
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
 * Si `sortie` contient déjà un héritier (frère germain des deux lignes), les parts s'additionnent.
 */
export function partagerParSouche(
  souches: readonly Souche[],
  pot: Fraction,
  sortie: Map<Id, PartSouche> = new Map(),
): Map<Id, PartSouche> {
  if (souches.length === 0) return sortie;
  const part = pot.divisePar(souches.length);
  for (const s of souches) {
    if (s.vivant) ajouter(sortie, s.personne.id, part, s.personne.id, Fraction.UN, false);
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
    if (s.vivant) ajouter(sortie, s.personne.id, partUnitaire, teteSoucheId, partDansSoucheUnitaire, true);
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

/**
 * Partage entre frères et sœurs (et leurs représentants) — C. civ. art. 752-2 :
 * s'ils ne sont pas tous issus des mêmes père et mère, la part est divisée par moitié entre
 * ligne paternelle et ligne maternelle ; les germains prennent part dans les deux lignes,
 * consanguins et utérins dans leur ligne seulement. S'il n'y a de frères et sœurs que d'un côté,
 * ils recueillent la totalité.
 */
export function partagerFratrie(
  souches: readonly Souche[],
  pot: Fraction,
): { parts: Map<Id, PartSouche>; mixte: boolean } {
  const lignee = (s: Souche) => (s.personne as FrereSoeur).lignee;
  const mixte = souches.some((s) => lignee(s) !== 'germain');
  if (!mixte) return { parts: partagerParSouche(souches, pot), mixte };

  const paternelle = souches.filter((s) => lignee(s) !== 'uterin');
  const maternelle = souches.filter((s) => lignee(s) !== 'consanguin');
  const parts = new Map<Id, PartSouche>();
  if (paternelle.length > 0 && maternelle.length > 0) {
    const moitie = pot.divisePar(2);
    partagerParSouche(paternelle, moitie, parts);
    partagerParSouche(maternelle, moitie, parts);
  } else {
    partagerParSouche(paternelle.length > 0 ? paternelle : maternelle, pot, parts);
  }
  return { parts, mixte };
}
