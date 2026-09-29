import type { Bareme } from './config/bareme-2026';
import { Fraction } from './fraction';
import { appliquerFraction, euros, formatEuros, mulDiv, somme, type Cents } from './money';
import type { Alerte, Etape, Id, Legs, Reserve } from './types';

/**
 * Réserve héréditaire et quotité disponible.
 * - Descendants : C. civ. art. 913 (1 enfant → QD 1/2 ; 2 → 1/3 ; 3 et plus → 1/4). Les enfants se
 *   comptent par souche : un prédécédé représenté compte pour un (art. 913 al. 2).
 * - À défaut de descendant, le conjoint marié non divorcé est réservataire pour 1/4 (art. 914-1).
 * - Depuis la loi du 23 juin 2006, les ascendants ne sont plus réservataires.
 */
export function fractionsReserve(
  nombreEnfants: number,
  conjointReservataire: boolean,
  bareme: Bareme,
): { reserve: Fraction; quotiteDisponible: Fraction } {
  const qd = bareme.civil.quotiteDisponible;
  if (nombreEnfants >= 1) {
    const q = Fraction.fromTuple(
      nombreEnfants === 1 ? qd.unEnfant : nombreEnfants === 2 ? qd.deuxEnfants : qd.troisEnfantsEtPlus,
    );
    return { reserve: Fraction.UN.moins(q), quotiteDisponible: q };
  }
  if (conjointReservataire) {
    const r = Fraction.fromTuple(bareme.civil.reserveConjointSansDescendant);
    return { reserve: r, quotiteDisponible: Fraction.UN.moins(r) };
  }
  return { reserve: Fraction.ZERO, quotiteDisponible: Fraction.UN };
}

export interface DonationClassee {
  montant: Cents;
  /** Donation rapportable à un héritier descendant : imputée sur sa part de réserve. */
  rapportable: boolean;
}

export interface ResultatReserve {
  reserve: Reserve;
  /** Montant retenu de chaque legs, après réduction éventuelle. */
  legsRetenus: Map<Id, Cents>;
  etape: Etape;
  alertes: Alerte[];
}

/**
 * Calcule la masse de calcul (C. civ. art. 922 : biens existants + donations), la quotité disponible,
 * impute les libéralités non rapportables sur la quotité, puis valorise les legs et les réduit
 * proportionnellement s'ils l'excèdent (art. 926). La réduction des donations elle-même n'est que signalée.
 */
export function calculerReserveEtLegs(params: {
  actifNet: Cents;
  donations: readonly DonationClassee[];
  legs: readonly Legs[];
  nombreEnfants: number;
  conjointReservataire: boolean;
  bareme: Bareme;
}): ResultatReserve {
  const { actifNet, donations, legs, nombreEnfants, conjointReservataire, bareme } = params;
  const alertes: Alerte[] = [];
  const actifNetPositif = Math.max(0, actifNet);
  const reservataires = nombreEnfants > 0 || conjointReservataire;

  const totalDonations = somme(donations.map((d) => d.montant));
  const masseDeCalcul = actifNetPositif + totalDonations;
  const { reserve: fractionReserve, quotiteDisponible: fractionQd } = fractionsReserve(
    nombreEnfants,
    conjointReservataire,
    bareme,
  );
  const reserveGlobale = appliquerFraction(masseDeCalcul, fractionReserve);
  const quotiteDisponible = masseDeCalcul - reserveGlobale;
  const liberalitesImputeesSurQuotite = somme(donations.filter((d) => !d.rapportable).map((d) => d.montant));
  const quotiteDisponibleRestante = Math.max(0, quotiteDisponible - liberalitesImputeesSurQuotite);

  const lignes: Etape['lignes'] = [
    { libelle: 'Actif net successoral', montant: actifNetPositif },
    { libelle: 'Donations antérieures (réunion fictive)', montant: totalDonations },
    { libelle: 'Masse de calcul', montant: masseDeCalcul },
  ];
  if (nombreEnfants > 0) {
    lignes.push({ texte: `${nombreEnfants} enfant(s) compté(s) par souche : réserve ${fractionReserve.toString()}, quotité disponible ${fractionQd.toString()}.` });
  } else if (conjointReservataire) {
    lignes.push({ texte: 'Pas de descendant : le conjoint survivant est réservataire pour 1/4.' });
  } else {
    lignes.push({ texte: 'Aucun héritier réservataire : la quotité disponible porte sur la totalité.' });
  }
  lignes.push(
    { libelle: 'Réserve globale', montant: reserveGlobale },
    { libelle: 'Quotité disponible', montant: quotiteDisponible },
  );
  if (liberalitesImputeesSurQuotite > 0) {
    lignes.push(
      { libelle: 'Libéralités imputées sur la quotité disponible (donations hors part ou à des non-héritiers)', montant: liberalitesImputeesSurQuotite },
      { libelle: 'Quotité disponible restante', montant: quotiteDisponibleRestante },
    );
  }

  let atteinte = false;
  if (reservataires && liberalitesImputeesSurQuotite > quotiteDisponible) {
    atteinte = true;
    alertes.push({
      niveau: 'avertissement',
      code: 'atteinte_reserve_donations',
      message: `Les donations imputables sur la quotité disponible dépassent celle-ci de ${formatEuros(liberalitesImputeesSurQuotite - quotiteDisponible)} : elles sont susceptibles de réduction (C. civ. art. 920 et 923). La réduction n’est pas calculée.`,
      articles: ['C. civ. art. 920', 'C. civ. art. 923'],
      etape: 'patrimoine',
    });
  }

  // Valorisation des legs.
  const legsDemandesParId = new Map<Id, Cents>();
  for (const l of legs) {
    let valeur: Cents;
    if (l.type === 'quotite_disponible') valeur = Math.min(quotiteDisponibleRestante, actifNetPositif);
    else if (l.type === 'fraction') valeur = appliquerFraction(actifNetPositif, Fraction.of(l.numerateur, l.denominateur));
    else valeur = euros(l.montant);
    legsDemandesParId.set(l.id, valeur);
  }
  const legsDemandes = somme([...legsDemandesParId.values()]);
  const limite = reservataires ? Math.min(actifNetPositif, quotiteDisponibleRestante) : actifNetPositif;
  const legsRetenus = new Map<Id, Cents>();
  if (legsDemandes > limite) {
    // Réduction au marc l'euro (C. civ. art. 926).
    for (const [id, v] of legsDemandesParId) legsRetenus.set(id, mulDiv(v, limite, legsDemandes));
    if (reservataires && legsDemandes > quotiteDisponibleRestante) {
      atteinte = true;
      alertes.push({
        niveau: 'avertissement',
        code: 'reduction_legs',
        message: `Les legs (${formatEuros(legsDemandes)}) excèdent la quotité disponible restante (${formatEuros(quotiteDisponibleRestante)}) : ils sont réduits proportionnellement (C. civ. art. 926).`,
        articles: ['C. civ. art. 926'],
        etape: 'options',
      });
    } else {
      alertes.push({
        niveau: 'avertissement',
        code: 'legs_insuffisance_actif',
        message: `Les legs (${formatEuros(legsDemandes)}) excèdent l’actif net successoral : ils sont réduits proportionnellement.`,
        etape: 'options',
      });
    }
  } else {
    for (const [id, v] of legsDemandesParId) legsRetenus.set(id, v);
  }
  const totalLegsRetenus = somme([...legsRetenus.values()]);
  if (legs.length > 0) {
    lignes.push({ libelle: 'Legs demandés', montant: legsDemandes }, { libelle: 'Legs retenus', montant: totalLegsRetenus });
  }

  return {
    reserve: {
      nombreEnfants,
      conjointReservataire,
      masseDeCalcul,
      fractionReserve,
      reserveGlobale,
      quotiteDisponible,
      liberalitesImputeesSurQuotite,
      quotiteDisponibleRestante,
      legsDemandes,
      legsRetenus: totalLegsRetenus,
      atteinte,
    },
    legsRetenus,
    etape: {
      id: 'reserve',
      titre: 'Réserve héréditaire et quotité disponible',
      articles: ['C. civ. art. 912', 'C. civ. art. 913', 'C. civ. art. 914-1', 'C. civ. art. 922', ...(legs.length ? ['C. civ. art. 926'] : [])],
      lignes,
    },
    alertes,
  };
}
