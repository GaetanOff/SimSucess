import type { Bareme } from './config/bareme-2026';
import type { Devolution } from './devolution';
import { Fraction } from './fraction';
import { appliquerFraction, formatEuros, mulDiv, repartirEgal, type Cents } from './money';
import type { Alerte, Id, LigneEtape } from './types';

/** Données nécessaires au calcul des droits du conjoint marié, en centimes. */
export interface ContexteConjoint {
  dev: Devolution;
  conjointId: Id;
  /** Biens restant après tous les legs : ceux sur lesquels s'exercent les droits légaux. */
  masseDevolue: Cents;
  actifNet: Cents;
  /** Donations rapportables consenties à des successibles (C. civ. art. 758-5 al. 1). */
  donationsRapportables: Cents;
  /** Libéralités reçues du défunt par le conjoint : legs retenus et donations (C. civ. art. 758-6). */
  liberalitesConjoint: Cents;
  /** Part de ces libéralités constituée de legs (déjà prélevés sur l'actif net). */
  legsConjoint: Cents;
  /** Valeur de l'usufruit (barème de CGI art. 669, retenu aussi pour l'imputation civile). */
  tauxUs: Fraction | null;
  /** Masse de calcul de l'art. 922 et quotité disponible ordinaire qui en résulte. */
  masseDeCalcul: Cents;
  quotiteDisponible: Cents;
  /** Libéralités déjà imputées sur la quotité disponible : donations non rapportables et legs retenus (conjoint compris). */
  liberalitesSurQuotite: Cents;
  /** Legs retenus au profit d'autres personnes que le conjoint. */
  legsAutres: Cents;
  /** Réserve globale (celle du conjoint, art. 914-1, en l'absence de descendant). */
  reserveGlobale: Cents;
  bareme: Bareme;
}

export interface RepartitionConjoint {
  /** Part du conjoint : pleine propriété et base nominale de l'usufruit. */
  conjoint: { pp: Cents; us: Cents };
  /** Part du groupe des descendants (1er ordre), à partager par souche. */
  groupe: { pp: Cents; np: Cents } | null;
  /** Part de chaque parent en concours avec le conjoint (art. 757-1). */
  parents: Map<Id, Cents> | null;
  /** Vrai si les montants diffèrent de la simple application des quotes-parts à la masse dévolue. */
  ajuste: boolean;
  etape: { titre: string; articles: string[]; lignes: LigneEtape[] } | null;
  alertes: Alerte[];
}

/**
 * Droits du conjoint marié exprimés en montants (C. civ. art. 757, 757-1, 758-5 et 758-6).
 *
 * Les droits en pleine propriété du conjoint se calculent sur la masse de l'art. 758-5 al. 1 : biens
 * existant au décès et donations rapportables consenties à des successibles. Ils ne s'exercent que sur les
 * biens dont le défunt n'a pas disposé (masse dévolue, après legs). Les libéralités reçues par le conjoint
 * s'imputent sur ses droits légaux : il ne recueille que le complément (art. 758-6).
 *
 * @returns `null` si le conjoint n'est pas en concours (pas de conjoint marié, ou conjoint seul héritier).
 */
export function repartirAvecConjoint(c: ContexteConjoint): RepartitionConjoint | null {
  const { dev, bareme } = c;
  const q = dev.quotes.get(c.conjointId);
  if (!q || (dev.ordre !== 'descendants' && dev.ordre !== 'conjoint_et_parents')) return null;

  const M = c.masseDevolue;
  const baseLegale = c.actifNet + c.donationsRapportables;
  const lib = c.liberalitesConjoint;
  // Quotité disponible encore libre : les droits en pleine propriété du conjoint ne peuvent entamer la réserve
  // des descendants (art. 758-5 al. 2), et la quotité de l'art. 1094-1 se partage avec les autres libéralités.
  const dispo = Math.max(0, c.quotiteDisponible - c.liberalitesSurQuotite);
  const quart = Fraction.fromTuple(bareme.civil.conjointQuartPleinePropriete);
  const lignes: LigneEtape[] = [];
  const alertes: Alerte[] = [];
  const articles = ['C. civ. art. 758-5'];
  let pp: Cents;
  let us: Cents;
  let groupe: RepartitionConjoint['groupe'] = null;
  let parents: RepartitionConjoint['parents'] = null;

  if (dev.ordre === 'descendants') {
    switch (dev.optionRetenue) {
      case 'quart_pp': {
        const droit = appliquerFraction(baseLegale, quart);
        lignes.push(...ligneBase(c), { libelle: 'Droit légal : 1/4 en pleine propriété', montant: droit });
        pp = plafonnerReserve(Math.min(complement(droit, lib, lignes, articles), M), dispo, c, lignes, alertes);
        us = 0;
        break;
      }
      case 'usufruit_total':
        pp = 0;
        us = M;
        if (lib > 0 && c.tauxUs && !c.tauxUs.estNulle()) {
          // Imputation en valeur : l'usufruit légal (sur les biens non légués à des tiers) est valorisé au barème de l'art. 669.
          const valeurDroit = appliquerFraction(M + c.legsConjoint, c.tauxUs);
          lignes.push({ libelle: `Droit légal : usufruit de ${formatEuros(M + c.legsConjoint)}, valorisé à ${Math.round(c.tauxUs.toNumber() * 100)} %`, montant: valeurDroit });
          const reste = complement(valeurDroit, lib, lignes, articles);
          us = Math.min(M, mulDiv(reste, c.tauxUs.den, c.tauxUs.num));
          lignes.push({ libelle: 'Usufruit retenu (base en pleine propriété)', montant: us });
        }
        break;
      case 'quart_pp_trois_quarts_us': {
        // 1/4 en pleine propriété de la masse de l'art. 922, dans la limite de la quotité encore libre ; usufruit du reste.
        const quartMasse = appliquerFraction(c.masseDeCalcul, quart);
        lignes.push(...ligneQuotite(c), { libelle: '1/4 de la masse de calcul (art. 1094-1)', montant: quartMasse });
        pp = Math.min(quartMasse, dispo, M);
        us = M - pp;
        articles.splice(0, articles.length, 'C. civ. art. 1094-1', 'C. civ. art. 922');
        break;
      }
      case 'quotite_disponible_pp':
      default:
        // Quotité disponible ordinaire de l'art. 1094-1, calculée sur la masse de l'art. 922, sous déduction des autres libéralités.
        lignes.push(...ligneQuotite(c));
        pp = Math.min(dispo, M);
        us = 0;
        articles.splice(0, articles.length, 'C. civ. art. 1094-1', 'C. civ. art. 922');
        break;
    }
    if (dev.optionRetenue === 'usufruit_total' && c.legsAutres > 0) {
      alertes.push({
        niveau: 'info',
        code: 'usufruit_sur_reserve',
        message:
          'L’usufruit du conjoint porte sur tous les biens non légués à des tiers, réserve des enfants comprise : ceux-ci ne reçoivent leur réserve qu’en nue-propriété (solution admise par la doctrine majoritaire).',
        articles: ['C. civ. art. 757', 'C. civ. art. 758-5'],
        etape: 'options',
      });
    }
    groupe = { pp: M - pp - us, np: us };
  } else {
    const droit = appliquerFraction(baseLegale, q.pp);
    lignes.push(...ligneBase(c), { libelle: `Droit légal : ${q.pp.toString()} en pleine propriété`, montant: droit });
    pp = Math.min(complement(droit, lib, lignes, articles), M);
    // Sans descendant, le conjoint est réservataire (art. 914-1) ; les père et mère ne le sont plus.
    // Les libéralités qu'il a reçues s'imputent sur sa réserve.
    const reserveDue = Math.min(M, Math.max(0, c.reserveGlobale - lib));
    if (reserveDue > pp) {
      articles.push('C. civ. art. 914-1');
      lignes.push({ libelle: 'Réserve du conjoint restant due (art. 914-1)', montant: reserveDue });
      pp = reserveDue;
    }
    us = 0;
    const vivants = [...dev.quotes.keys()].filter((id) => id !== c.conjointId);
    const parts = repartirEgal(M - pp, vivants.length);
    parents = new Map(vivants.map((id, i) => [id, parts[i]!]));
  }

  if (lib > 0) {
    alertes.push({
      niveau: 'info',
      code: 'imputation_liberalites_conjoint',
      message: `Les libéralités reçues par le conjoint (${formatEuros(lib)}) s’imputent sur ses droits légaux : il ne recueille que le complément éventuel (C. civ. art. 758-6).`,
      articles: ['C. civ. art. 758-6'],
      etape: 'options',
    });
  }

  const ajuste = Math.abs(pp - appliquerFraction(M, q.pp)) > 1 || Math.abs(us - appliquerFraction(M, q.us)) > 1;
  if (lignes.length > 0) lignes.push({ libelle: 'Retenu pour le conjoint (pleine propriété)', montant: pp });
  const etape = ajuste && lignes.length > 0 ? { titre: 'Droits du conjoint survivant', articles, lignes } : null;
  return { conjoint: { pp, us }, groupe, parents, ajuste, etape, alertes };
}

/** Imputation des libéralités reçues par le conjoint sur ses droits légaux (art. 758-6) : seul le complément est dû. */
function complement(droit: Cents, liberalites: Cents, lignes: LigneEtape[], articles: string[]): Cents {
  if (liberalites <= 0) return droit;
  if (!articles.includes('C. civ. art. 758-6')) articles.push('C. civ. art. 758-6');
  const reste = Math.max(0, droit - liberalites);
  lignes.push({ libelle: 'Libéralités reçues du défunt, imputées (art. 758-6)', montant: -liberalites }, { libelle: 'Complément dû au conjoint', montant: reste });
  return reste;
}

/** Les droits en pleine propriété du conjoint ne peuvent préjudicier à la réserve (art. 758-5 al. 2). */
function plafonnerReserve(pp: Cents, dispo: Cents, c: ContexteConjoint, lignes: LigneEtape[], alertes: Alerte[]): Cents {
  if (pp <= dispo) return pp;
  lignes.push(
    { libelle: 'Quotité disponible (art. 922)', montant: c.quotiteDisponible },
    { libelle: 'Libéralités déjà imputées sur la quotité', montant: -c.liberalitesSurQuotite },
    { libelle: 'Plafond : quotité disponible restante (art. 758-5 al. 2)', montant: dispo },
  );
  alertes.push({
    niveau: 'avertissement',
    code: 'droits_conjoint_reduits_reserve',
    message: `Les droits du conjoint en pleine propriété sont limités à ${formatEuros(dispo)} pour ne pas entamer la réserve des descendants (C. civ. art. 758-5 al. 2).`,
    articles: ['C. civ. art. 758-5'],
    etape: 'options',
  });
  return dispo;
}

function ligneQuotite(c: ContexteConjoint): LigneEtape[] {
  return [
    { libelle: 'Masse de calcul (art. 922)', montant: c.masseDeCalcul },
    { libelle: 'Quotité disponible ordinaire', montant: c.quotiteDisponible },
    ...(c.liberalitesSurQuotite ? [{ libelle: 'Autres libéralités imputées sur la quotité (donations hors part, legs)', montant: -c.liberalitesSurQuotite }] : []),
  ];
}

function ligneBase(c: ContexteConjoint): LigneEtape[] {
  return [
    { libelle: 'Biens existant au décès (actif net)', montant: c.actifNet },
    ...(c.donationsRapportables ? [{ libelle: 'Donations rapportables à des successibles (réunion fictive)', montant: c.donationsRapportables }] : []),
    { libelle: 'Masse de calcul des droits du conjoint (art. 758-5)', montant: c.actifNet + c.donationsRapportables },
  ];
}

/** « 75 000 € en pleine propriété et 225 000 € en usufruit ». */
export function descriptionMontants(v: { pp: Cents; us: Cents; np: Cents }): string {
  const morceaux: string[] = [];
  if (v.pp) morceaux.push(`${formatEuros(v.pp)} en pleine propriété`);
  if (v.us) morceaux.push(`${formatEuros(v.us)} en usufruit`);
  if (v.np) morceaux.push(`${formatEuros(v.np)} en nue-propriété`);
  return morceaux.length ? morceaux.join(' et ') : 'aucune part légale';
}
