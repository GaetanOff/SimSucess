import type { Bareme } from './config/bareme-2026';
import type { Devolution } from './devolution';
import { Fraction } from './fraction';
import { appliquerFraction, formatEuros, repartirEgal, type Cents } from './money';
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
 * Droits du conjoint marié exprimés en montants (C. civ. art. 757, 757-1 et 758-5).
 *
 * Les droits en pleine propriété du conjoint se calculent sur la masse de l'art. 758-5 al. 1 : biens
 * existant au décès et donations rapportables consenties à des successibles. Ils ne s'exercent que sur les
 * biens dont le défunt n'a pas disposé (masse dévolue, après legs).
 *
 * @returns `null` si le conjoint n'est pas en concours (pas de conjoint marié, ou conjoint seul héritier).
 */
export function repartirAvecConjoint(c: ContexteConjoint): RepartitionConjoint | null {
  const { dev, bareme } = c;
  const q = dev.quotes.get(c.conjointId);
  if (!q || (dev.ordre !== 'descendants' && dev.ordre !== 'conjoint_et_parents')) return null;

  const M = c.masseDevolue;
  const baseLegale = c.actifNet + c.donationsRapportables;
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
        pp = Math.min(droit, M);
        us = 0;
        break;
      }
      case 'usufruit_total':
        pp = 0;
        us = M;
        break;
      case 'quart_pp_trois_quarts_us':
        pp = appliquerFraction(M, quart);
        us = M - pp;
        break;
      case 'quotite_disponible_pp':
      default:
        pp = appliquerFraction(M, q.pp);
        us = 0;
        break;
    }
    groupe = { pp: M - pp - us, np: us };
  } else {
    const droit = appliquerFraction(baseLegale, q.pp);
    lignes.push(...ligneBase(c), { libelle: `Droit légal : ${q.pp.toString()} en pleine propriété`, montant: droit });
    pp = Math.min(droit, M);
    us = 0;
    const vivants = [...dev.quotes.keys()].filter((id) => id !== c.conjointId);
    const parts = repartirEgal(M - pp, vivants.length);
    parents = new Map(vivants.map((id, i) => [id, parts[i]!]));
  }

  const ajuste = Math.abs(pp - appliquerFraction(M, q.pp)) > 1 || Math.abs(us - appliquerFraction(M, q.us)) > 1;
  if (lignes.length > 0) lignes.push({ libelle: 'Retenu pour le conjoint (pleine propriété)', montant: pp });
  const etape = ajuste && lignes.length > 0 ? { titre: 'Droits du conjoint survivant', articles, lignes } : null;
  return { conjoint: { pp, us }, groupe, parents, ajuste, etape, alertes };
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
