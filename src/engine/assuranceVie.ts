import type { Annuaire } from './annuaire';
import type { Bareme } from './config/bareme-2026';
import { droitsSurIntervalle } from './fiscalite';
import { arrondiEuro, euros, formatEuros, mulDiv, somme, type Cents } from './money';
import type { Alerte, ContratAssuranceVie, DetailAssuranceVie, Etape, Id, LigneEtape } from './types';

/**
 * Assurance-vie : capitaux versés au décès de l'assuré (le défunt, également souscripteur) aux bénéficiaires
 * désignés.
 *
 * Civil : ils ne font pas partie de la succession (C. assur. art. L132-12) et ne sont soumis ni au rapport ni à
 * la réduction, sauf primes manifestement exagérées eu égard aux facultés du souscripteur (art. L132-13).
 * Ils n'entrent donc ni dans l'actif net, ni dans la masse de calcul de la réserve, ni dans le partage.
 *
 * Fiscal, pour un contrat souscrit depuis le 20 novembre 1991 et des primes versées depuis le 13 octobre 1998
 * (BOI-TCAS-AUT-60 § 80) :
 *  - capital correspondant aux primes versées avant 70 ans : prélèvement de CGI art. 990 I, après un abattement
 *    de 152 500 € par bénéficiaire tous contrats confondus (BOI-TCAS-AUT-60 § 300), au taux de 20 % jusqu'à
 *    700 000 € de part taxable, puis 31,25 % ;
 *  - primes versées après 70 ans : droits de succession selon le lien de parenté avec l'assuré, au-delà d'un
 *    abattement global de 30 500 € réparti entre les bénéficiaires non exonérés au prorata de leurs primes
 *    (CGI art. 757 B ; BOI-ENR-DMTG-10-10-20-20 § 200 à 220). Les produits de ces primes sont exonérés (§ 170) ;
 *  - conjoint, partenaire de PACS et frère ou sœur remplissant les conditions de l'art. 796-0 ter : exonérés
 *    des deux impositions (CGI art. 990 I, I al. 4 ; BOI-ENR-DMTG-10-10-20-20 § 220).
 *
 * Contrat ayant reçu des primes avant et après 70 ans : l'assureur détermine la fraction du capital relevant de
 * l'art. 990 I (prime par prime, ou méthode globale de BOI-TCAS-AUT-60 § 240 et s.). Le simulateur l'approche au
 * prorata des primes ; les primes versées après 70 ans sont retenues pour leur montant, dans la limite du capital
 * restant (BOI-ENR-DMTG-10-10-20-20 § 190 et 195, contrat « en perte »).
 */

/** Ventilation fiscale du capital d'un contrat. */
export interface VentilationContrat {
  capital: Cents;
  primesAvant70: Cents;
  primesApres70: Cents;
  /** Part du capital relevant du prélèvement de l'art. 990 I. */
  capital990I: Cents;
  /** Primes soumises à l'art. 757 B (avant abattement de 30 500 €). */
  primes757B: Cents;
  /** Produits attachés aux primes versées après 70 ans, exonérés. */
  produitsExoneres: Cents;
  mixte: boolean;
}

export function ventilerContrat(c: ContratAssuranceVie): VentilationContrat {
  const capital = euros(c.capitalDeces);
  const primesAvant70 = euros(c.primesAvant70);
  const primesApres70 = euros(c.primesApres70);
  const capital990I = primesApres70 === 0 ? capital : mulDiv(capital, primesAvant70, primesAvant70 + primesApres70);
  const primes757B = Math.min(primesApres70, capital - capital990I);
  return {
    capital,
    primesAvant70,
    primesApres70,
    capital990I,
    primes757B,
    produitsExoneres: capital - capital990I - primes757B,
    mixte: primesAvant70 > 0 && primesApres70 > 0,
  };
}

/** Répartit un montant selon des poids, au centime près (le cumul évite toute perte d'arrondi). */
function repartir(montant: Cents, poids: readonly number[]): Cents[] {
  const total = somme(poids);
  if (total <= 0) return poids.map(() => 0);
  let cumul = 0;
  let precedent = 0;
  return poids.map((p) => {
    cumul += p;
    const v = mulDiv(montant, cumul, total);
    const part = v - precedent;
    precedent = v;
    return part;
  });
}

/** Quote-part saisie en % → poids entier en dix-millièmes. */
const poidsQuote = (pourcent: number) => Math.round(pourcent * 100);

export interface CalculAssuranceVie {
  parBeneficiaire: Map<Id, DetailAssuranceVie>;
  etape: Etape | null;
  alertes: Alerte[];
  totalCapitaux: Cents;
}

export function calculerAssuranceVie(params: {
  contrats: readonly ContratAssuranceVie[];
  annuaire: Annuaire;
  /** Bénéficiaire exonéré de droits de mutation par décès (CGI art. 796-0 bis, 796-0 ter). */
  estExonere: (id: Id) => boolean;
  /** Présence d'héritiers réservataires (descendants, ou conjoint en l'absence de descendant). */
  reservataires: boolean;
  actifNet: Cents;
  bareme: Bareme;
}): CalculAssuranceVie {
  const { contrats, annuaire, estExonere, bareme } = params;
  const parBeneficiaire = new Map<Id, DetailAssuranceVie>();
  if (contrats.length === 0) return { parBeneficiaire, etape: null, alertes: [], totalCapitaux: 0 };

  const nom = (id: Id) => annuaire.get(id)?.personne.nom || '?';
  const detail = (id: Id): DetailAssuranceVie => {
    let d = parBeneficiaire.get(id);
    if (!d) {
      d = {
        capital: 0,
        capital990I: 0,
        abattement990I: 0,
        baseTaxable990I: 0,
        prelevement990I: 0,
        tranches990I: [],
        primesApres70: 0,
        abattement757B: 0,
        taxable757B: 0,
        produitsExoneres: 0,
        exonere: estExonere(id),
      };
      parBeneficiaire.set(id, d);
    }
    return d;
  };

  // 1. Ventilation de chaque contrat, puis répartition entre ses bénéficiaires selon la clause.
  const lignes: LigneEtape[] = [
    {
      texte:
        'Les capitaux sont versés directement aux bénéficiaires désignés : ils ne font pas partie de la succession (C. assur. art. L132-12), ne sont ni rapportés ni réduits (art. L132-13) et n’entrent ni dans l’actif net, ni dans la masse de calcul de la réserve.',
    },
  ];
  const ventilations = contrats.map(ventilerContrat);
  for (const [i, c] of contrats.entries()) {
    const v = ventilations[i]!;
    const poids = c.beneficiaires.map((b) => poidsQuote(b.quotePartPourcent));
    const capitaux = repartir(v.capital, poids);
    const parts990I = repartir(v.capital990I, poids);
    const primes = repartir(v.primes757B, poids);
    const produits = repartir(v.produitsExoneres, poids);
    for (const [j, b] of c.beneficiaires.entries()) {
      const d = detail(b.personneId);
      d.capital += capitaux[j]!;
      d.capital990I += parts990I[j]!;
      d.primesApres70 += primes[j]!;
      d.produitsExoneres += produits[j]!;
    }

    lignes.push({ libelle: `${c.libelle.trim() || `Contrat n° ${i + 1}`} — capital décès`, montant: v.capital });
    if (v.primesAvant70) lignes.push({ libelle: `  Primes versées avant ${bareme.assuranceVie.ageCharniere} ans`, montant: v.primesAvant70 });
    if (v.primesApres70) lignes.push({ libelle: `  Primes versées après ${bareme.assuranceVie.ageCharniere} ans`, montant: v.primesApres70 });
    if (v.capital990I) {
      lignes.push({
        libelle: '  Part du capital soumise au prélèvement (CGI art. 990 I)',
        texte: v.mixte ? 'au prorata des primes' : undefined,
        montant: v.capital990I,
      });
    }
    if (v.primesApres70) lignes.push({ libelle: '  Primes soumises aux droits de succession (CGI art. 757 B)', montant: v.primes757B });
    if (v.produitsExoneres) lignes.push({ libelle: `  Produits des primes versées après ${bareme.assuranceVie.ageCharniere} ans (exonérés)`, montant: v.produitsExoneres });
    lignes.push({
      libelle: '  Bénéficiaires',
      texte: c.beneficiaires.map((b) => `${nom(b.personneId)} (${formatPourcent(b.quotePartPourcent)})`).join(', '),
    });
  }

  // 2. Abattement global de 30 500 € sur les primes versées après 70 ans, réparti entre les seuls bénéficiaires
  // non exonérés, au prorata de leur part dans les primes taxables (BOI-ENR-DMTG-10-10-20-20 § 210 et 220).
  const totalPrimes757B = somme([...parBeneficiaire.values()].map((d) => d.primesApres70));
  if (totalPrimes757B > 0) {
    const taxables = [...parBeneficiaire.entries()].filter(([, d]) => !d.exonere && d.primesApres70 > 0);
    const totalTaxable = somme(taxables.map(([, d]) => d.primesApres70));
    const abattementGlobal = euros(bareme.assuranceVie.abattementPrimesApres70);
    const parts = repartir(abattementGlobal, taxables.map(([, d]) => d.primesApres70));
    lignes.push({ libelle: `Primes versées après ${bareme.assuranceVie.ageCharniere} ans, tous contrats et bénéficiaires`, montant: totalPrimes757B });
    if (totalTaxable < totalPrimes757B) {
      lignes.push({ libelle: '  dont part des bénéficiaires exonérés, écartée pour répartir l’abattement', montant: totalPrimes757B - totalTaxable });
    }
    lignes.push({ libelle: 'Abattement global (CGI art. 757 B II)', montant: abattementGlobal });
    for (const [j, [id, d]] of taxables.entries()) {
      d.abattement757B = Math.min(parts[j]!, d.primesApres70);
      d.taxable757B = d.primesApres70 - d.abattement757B;
      lignes.push({ libelle: `  ${nom(id)} (${formatEuros(d.primesApres70)} sur ${formatEuros(totalTaxable)} de primes taxables)`, montant: d.abattement757B });
    }
  }

  // 3. Prélèvement de l'art. 990 I, bénéficiaire par bénéficiaire. Part taxable et prélèvement arrondis à l'euro,
  // comme dans les exemples du BOI-TCAS-AUT-60.
  for (const d of parBeneficiaire.values()) {
    if (d.exonere || d.capital990I === 0) continue;
    d.abattement990I = Math.min(d.capital990I, euros(bareme.assuranceVie.abattementParBeneficiaire));
    d.baseTaxable990I = arrondiEuro(d.capital990I - d.abattement990I);
    const { droits, tranches } = droitsSurIntervalle(0, d.baseTaxable990I, bareme.assuranceVie.tarifPrelevement);
    d.prelevement990I = arrondiEuro(droits);
    d.tranches990I = tranches;
  }

  lignes.push({
    texte:
      'Hypothèses : le défunt est souscripteur et assuré ; contrats souscrits depuis le 20 novembre 1991, primes versées depuis le 13 octobre 1998 ; ni contrat « vie-génération », ni clause bénéficiaire démembrée.',
  });

  const alertes: Alerte[] = [];
  const totalCapitaux = somme(ventilations.map((v) => v.capital));
  const totalPrimes = somme(ventilations.map((v) => v.primesAvant70 + v.primesApres70));
  alertes.push({
    niveau: 'info',
    code: 'assurance_vie_hors_succession',
    message: `Assurance-vie : ${formatEuros(totalCapitaux)} de capitaux sont versés hors succession aux bénéficiaires désignés (C. assur. art. L132-12). Ils ne sont ni rapportés ni réduits et ne modifient ni la réserve ni le partage, sauf primes manifestement exagérées eu égard aux facultés du défunt (art. L132-13). Ils sont taxés à part : prélèvement de l’art. 990 I sur les capitaux issus des primes versées avant ${bareme.assuranceVie.ageCharniere} ans, droits de succession sur les primes versées après ${bareme.assuranceVie.ageCharniere} ans au-delà de ${formatEuros(euros(bareme.assuranceVie.abattementPrimesApres70))} (art. 757 B).`,
    articles: ['C. assur. art. L132-12', 'C. assur. art. L132-13', 'CGI art. 990 I', 'CGI art. 757 B'],
    etape: 'patrimoine',
  });
  if (params.reservataires && totalPrimes > 0 && totalPrimes >= params.actifNet) {
    alertes.push({
      niveau: 'avertissement',
      code: 'primes_manifestement_exagerees',
      message: `Les primes versées sur les contrats d’assurance-vie (${formatEuros(totalPrimes)}) atteignent ou dépassent l’actif net successoral (${formatEuros(Math.max(0, params.actifNet))}). Si elles étaient jugées manifestement exagérées eu égard aux facultés du défunt — appréciées au moment de chaque versement, au regard de son âge et de ses situations patrimoniale et familiale —, elles seraient soumises au rapport et à la réduction au profit des héritiers réservataires. Cette appréciation relève du juge : elle n’est pas calculée.`,
      articles: ['C. assur. art. L132-13 al. 2', 'Cass. ch. mixte, 23 nov. 2004, n° 01-13.592'],
      etape: 'patrimoine',
    });
  }
  if (ventilations.some((v) => v.mixte)) {
    alertes.push({
      niveau: 'info',
      code: 'assurance_vie_contrat_mixte',
      message: `Un contrat a reçu des primes avant et après ${bareme.assuranceVie.ageCharniere} ans : la part du capital soumise au prélèvement de l’art. 990 I est estimée au prorata des primes. L’assureur la détermine prime par prime (ou selon la méthode globale) : ses chiffres prévalent.`,
      articles: ['BOI-TCAS-AUT-60 § 240 à 280', 'BOI-ENR-DMTG-10-10-20-20 § 195'],
      etape: 'patrimoine',
    });
  }

  return {
    parBeneficiaire,
    etape: {
      id: 'assurance-vie',
      titre: 'Assurance-vie : capitaux hors succession',
      articles: ['C. assur. art. L132-12', 'C. assur. art. L132-13', 'CGI art. 990 I', 'CGI art. 757 B'],
      lignes,
    },
    alertes,
    totalCapitaux,
  };
}

/** Détail « pas à pas » de l'assurance-vie reçue par un bénéficiaire. */
export function etapeAssuranceVieBeneficiaire(params: {
  id: Id;
  nom: string;
  detail: DetailAssuranceVie;
  motifExoneration: string | null;
  articlesExoneration: string[];
  /** Primes de l'art. 757 B taxées à part (représentant : double liquidation). */
  liquidationSeparee: boolean;
  bareme: Bareme;
}): Etape {
  const { detail: d, bareme } = params;
  const age = bareme.assuranceVie.ageCharniere;
  const lignes: LigneEtape[] = [{ libelle: 'Capital reçu, tous contrats confondus', montant: d.capital }];
  if (d.capital990I !== d.capital) {
    lignes.push({ libelle: `  dont capital issu des primes versées avant ${age} ans`, montant: d.capital990I });
    if (d.primesApres70) lignes.push({ libelle: `  dont primes versées après ${age} ans`, montant: d.primesApres70 });
    if (d.produitsExoneres) lignes.push({ libelle: `  dont produits des primes versées après ${age} ans (exonérés)`, montant: d.produitsExoneres });
  }

  if (d.exonere) {
    lignes.push({
      texte: `${params.motifExoneration ?? 'Bénéficiaire exonéré'} : ni prélèvement (CGI art. 990 I, I al. 4), ni droits de succession sur les primes versées après ${age} ans.`,
    });
  } else {
    if (d.capital990I) {
      lignes.push(
        { libelle: 'Capital soumis au prélèvement (CGI art. 990 I)', montant: d.capital990I },
        { libelle: `Abattement de ${formatEuros(euros(bareme.assuranceVie.abattementParBeneficiaire))}, tous contrats confondus`, montant: -d.abattement990I },
        { libelle: 'Part taxable', montant: d.baseTaxable990I },
      );
      for (const t of d.tranches990I) {
        lignes.push({
          libelle: `  ${formatEuros(t.base, t.base % 100 !== 0)} × ${formatPourcent(t.tauxPourcent)} (tranche ${formatEuros(t.de)} → ${t.a === null ? '∞' : formatEuros(t.a)})`,
          montant: t.droits,
        });
      }
      lignes.push({ libelle: 'Prélèvement dû (arrondi à l’euro)', montant: d.prelevement990I });
    }
    if (d.primesApres70) {
      lignes.push(
        { libelle: `Primes versées après ${age} ans (CGI art. 757 B)`, montant: d.primesApres70 },
        { libelle: `Quote-part de l’abattement global de ${formatEuros(euros(bareme.assuranceVie.abattementPrimesApres70))}`, montant: -d.abattement757B },
        {
          libelle: 'Primes soumises aux droits de succession',
          texte: params.liquidationSeparee ? 'taxées à part, au tarif personnel (voir « Droits de succession »)' : 'ajoutées à l’assiette des droits de succession',
          montant: d.taxable757B,
        },
      );
    }
  }
  lignes.push({ libelle: 'Capital net du prélèvement', montant: d.capital - d.prelevement990I });

  return {
    id: `assurance-vie-${params.id}`,
    titre: `Assurance-vie — ${params.nom}`,
    articles: ['CGI art. 990 I', 'CGI art. 757 B', ...(d.exonere ? params.articlesExoneration : [])],
    lignes,
  };
}

function formatPourcent(v: number): string {
  return `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 }).format(v)} %`;
}
