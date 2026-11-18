import type { Bareme, Tranche } from './config/bareme-2026';
import type { Fiche } from './annuaire';
import { appliquerFraction, appliquerTaux, arrondiEuro, euros, somme, type Cents } from './money';
import type { PartSouche } from './souches';
import type { Fraction } from './fraction';
import type { CategorieFiscale, DetailTranche, FrereSoeur } from './types';

export interface ProfilFiscal {
  categorie: CategorieFiscale;
  tarif: readonly Tranche[];
  libelleTarif: string;
  /** Abattement légal total (y compris l'abattement handicap). */
  abattement: Cents;
  /**
   * Rappel fiscal (CGI art. 784) : chaque donation antérieure n'impute que l'abattement sous lequel elle a été
   * consentie. `abattementCommun` : part de l'abattement de succession que les donations reçues par le
   * bénéficiaire ont pu consommer (abattements de l'art. 779, communs aux donations et aux successions) ;
   * `abattementDonations` : abattement propre aux donations (art. 790 B, 790 D…), sans effet en succession ;
   * `abattementRepresente` : fraction d'abattement du représenté, consommée par les donations faites à celui-ci.
   */
  abattementCommun: Cents;
  abattementDonations: Cents;
  abattementRepresente: Cents;
  libelleAbattement: string;
  exonere: boolean;
  motifExoneration: string | null;
  articles: string[];
}

/**
 * Détermine le tarif et l'abattement applicables à un bénéficiaire (CGI art. 777, 779, 788, 796-0 bis, 796-0 ter).
 *
 * Représentation : les représentants d'un enfant (ou d'un frère/sœur) prédécédé se partagent
 * l'abattement de celui-ci selon les règles de la dévolution (CGI art. 779 I al. 2 et IV al. 2) et
 * bénéficient du tarif de la personne représentée (tarif « frères et sœurs vivants ou représentés »).
 */
export function profilFiscal(fiche: Fiche, representation: PartSouche | undefined, bareme: Bareme): ProfilFiscal {
  const ab = bareme.abattements;
  const t = bareme.tarifs;
  const representant = representation?.parRepresentation === true;
  const partRepresentant = representation?.partDansSouche;
  let profil: ProfilFiscal;

  const defaut = (categorie: CategorieFiscale, tarif: readonly Tranche[], libelleTarif: string, articles: string[]): ProfilFiscal => ({
    categorie,
    tarif,
    libelleTarif,
    abattement: euros(ab.defaut),
    // L'abattement de l'art. 788 IV n'existe qu'en succession : une donation n'a pas pu le consommer.
    abattementCommun: 0,
    abattementDonations: 0,
    abattementRepresente: 0,
    libelleAbattement: 'Abattement à défaut d’autre abattement',
    exonere: false,
    motifExoneration: null,
    articles: [...articles, 'CGI art. 788 IV'],
  });

  switch (fiche.role) {
    case 'conjoint': {
      const statut = (fiche.personne as { statut?: string }).statut;
      if (statut === 'marie' || statut === 'pacse') {
        return {
          categorie: 'exonere_conjoint',
          tarif: [],
          libelleTarif: 'Exonéré',
          abattement: 0,
          abattementCommun: 0,
          abattementDonations: 0,
          abattementRepresente: 0,
          libelleAbattement: '—',
          exonere: true,
          motifExoneration: statut === 'marie' ? 'Conjoint survivant exonéré' : 'Partenaire de PACS exonéré',
          articles: ['CGI art. 796-0 bis'],
        };
      }
      profil = defaut('au_dela_et_non_parent', t.auDelaEtNonParents, 'Non-parents (60 %)', ['CGI art. 777 tableau III']);
      break;
    }
    case 'enfant':
    case 'parent':
    case 'grand_parent':
      profil = {
        categorie: 'ligne_directe',
        tarif: t.ligneDirecte,
        libelleTarif: 'Ligne directe',
        abattement: euros(ab.ligneDirecte),
        abattementCommun: euros(ab.ligneDirecte),
        abattementDonations: 0,
        abattementRepresente: 0,
        libelleAbattement: 'Abattement en ligne directe',
        exonere: false,
        motifExoneration: null,
        articles: ['CGI art. 777 tableau I', 'CGI art. 779 I'],
      };
      break;
    case 'petit_enfant':
      if (representant && partRepresentant) {
        profil = {
          categorie: 'ligne_directe',
          tarif: t.ligneDirecte,
          libelleTarif: 'Ligne directe',
          abattement: fractionAbattement(ab.ligneDirecte, partRepresentant, bareme),
          abattementCommun: 0,
          abattementDonations: abattementDonationDescendant(fiche, bareme),
          abattementRepresente: fractionAbattement(ab.ligneDirecte, partRepresentant, bareme),
          libelleAbattement: `Abattement de l’enfant représenté, divisé (${partRepresentant.toString()})`,
          exonere: false,
          motifExoneration: null,
          articles: ['CGI art. 777 tableau I', 'CGI art. 779 I'],
        };
      } else {
        profil = defaut('ligne_directe', t.ligneDirecte, 'Ligne directe', ['CGI art. 777 tableau I']);
        profil.abattementDonations = abattementDonationDescendant(fiche, bareme);
      }
      break;
    case 'frere_soeur':
      if ((fiche.personne as FrereSoeur).exonerationCohabitation) {
        return {
          categorie: 'freres_soeurs',
          tarif: t.freresSoeurs,
          libelleTarif: 'Frères et sœurs',
          abattement: 0,
          abattementCommun: 0,
          abattementDonations: 0,
          abattementRepresente: 0,
          libelleAbattement: '—',
          exonere: true,
          motifExoneration: 'Frère / sœur exonéré (conditions de cohabitation remplies)',
          articles: ['CGI art. 796-0 ter'],
        };
      }
      profil = {
        categorie: 'freres_soeurs',
        tarif: t.freresSoeurs,
        libelleTarif: 'Frères et sœurs',
        abattement: euros(ab.freresSoeurs),
        abattementCommun: euros(ab.freresSoeurs),
        abattementDonations: 0,
        abattementRepresente: 0,
        libelleAbattement: 'Abattement frère / sœur',
        exonere: false,
        motifExoneration: null,
        articles: ['CGI art. 777 tableau III', 'CGI art. 779 IV'],
      };
      break;
    case 'neveu_niece':
    case 'descendant_fratrie':
      if (representant && partRepresentant) {
        profil = {
          categorie: 'freres_soeurs',
          tarif: t.freresSoeurs,
          libelleTarif: 'Frères et sœurs (par représentation)',
          abattement: fractionAbattement(ab.freresSoeurs, partRepresentant, bareme),
          abattementCommun: 0,
          // Les donations reçues par un neveu ont utilisé son abattement personnel de l'art. 779 V.
          abattementDonations: fiche.role === 'neveu_niece' ? euros(ab.neveuxNieces) : 0,
          abattementRepresente: fractionAbattement(ab.freresSoeurs, partRepresentant, bareme),
          libelleAbattement: `Abattement du frère / de la sœur représenté(e), divisé (${partRepresentant.toString()})`,
          exonere: false,
          motifExoneration: null,
          articles: ['CGI art. 777 tableau III', 'CGI art. 779 IV'],
        };
      } else if (fiche.role === 'neveu_niece') {
        profil = {
          categorie: 'neveux_nieces',
          tarif: t.parentsJusquAu4eDegre,
          libelleTarif: 'Parents jusqu’au 4e degré (55 %)',
          abattement: euros(ab.neveuxNieces),
          abattementCommun: euros(ab.neveuxNieces),
          abattementDonations: 0,
          abattementRepresente: 0,
          libelleAbattement: 'Abattement neveu / nièce',
          exonere: false,
          motifExoneration: null,
          articles: ['CGI art. 777 tableau III', 'CGI art. 779 V'],
        };
      } else if ((fiche.degre ?? Infinity) <= bareme.degreMaxParentFiscal) {
        profil = defaut('parent_jusqu_au_4e_degre', t.parentsJusquAu4eDegre, 'Parents jusqu’au 4e degré (55 %)', ['CGI art. 777 tableau III']);
      } else {
        profil = defaut('au_dela_et_non_parent', t.auDelaEtNonParents, 'Au-delà du 4e degré (60 %)', ['CGI art. 777 tableau III']);
      }
      break;
    case 'collateral_ordinaire':
      // Oncles, tantes, cousins… : 55 % jusqu'au 4e degré inclusivement, 60 % au-delà ; abattement de l'art. 788 IV.
      profil =
        (fiche.degre ?? Infinity) <= bareme.degreMaxParentFiscal
          ? defaut('parent_jusqu_au_4e_degre', t.parentsJusquAu4eDegre, 'Parents jusqu’au 4e degré (55 %)', ['CGI art. 777 tableau III'])
          : defaut('au_dela_et_non_parent', t.auDelaEtNonParents, 'Au-delà du 4e degré (60 %)', ['CGI art. 777 tableau III']);
      break;
    case 'tiers': {
      const lien = (fiche.personne as { lien?: string }).lien;
      profil =
        lien === 'parent_jusqu_au_4e_degre'
          ? defaut('parent_jusqu_au_4e_degre', t.parentsJusquAu4eDegre, 'Parents jusqu’au 4e degré (55 %)', ['CGI art. 777 tableau III'])
          : defaut('au_dela_et_non_parent', t.auDelaEtNonParents, lien === 'non_parent' ? 'Non-parents (60 %)' : 'Au-delà du 4e degré (60 %)', ['CGI art. 777 tableau III']);
      break;
    }
  }

  if (fiche.personne.handicap) {
    // L'abattement handicap s'applique aussi aux donations : celles-ci ont pu le consommer.
    profil.abattementCommun += euros(ab.handicap);
    if (profil.articles.includes('CGI art. 788 IV')) {
      // L'abattement handicap ne se cumule pas avec celui de l'art. 788 IV (BOI-ENR-DMTG-10-50-20 § 190).
      profil.abattement = euros(ab.handicap);
      profil.libelleAbattement = 'Abattement handicap (exclusif de l’abattement de l’art. 788 IV)';
      profil.articles = profil.articles.filter((a) => a !== 'CGI art. 788 IV');
    } else {
      profil.abattement += euros(ab.handicap);
      profil.libelleAbattement += ' + abattement handicap';
    }
    profil.articles.push('CGI art. 779 II');
  }
  return profil;
}

/**
 * Fraction de l'abattement du représenté revenant à un représentant (CGI art. 779 I et IV). Si elle est
 * inférieure à l'abattement de l'art. 788 IV, c'est ce dernier qui s'applique (BOI-ENR-DMTG-10-50-20 § 220).
 */
function fractionAbattement(montant: number, part: Fraction, bareme: Bareme): Cents {
  return Math.max(appliquerFraction(euros(montant), part), euros(bareme.abattements.defaut));
}

/** Abattement propre aux donations reçues par un petit-enfant (790 B) ou un arrière-petit-enfant (790 D). */
function abattementDonationDescendant(fiche: Fiche, bareme: Bareme): Cents {
  const d = bareme.abattementsDonations;
  return euros((fiche.degre ?? 2) <= 2 ? d.petitsEnfants : d.arrierePetitsEnfants);
}

/** Droits dus sur la tranche de base [de, a] selon un barème progressif (montants en centimes). */
export function droitsSurIntervalle(
  de: Cents,
  a: Cents,
  tarif: readonly Tranche[],
): { droits: Cents; tranches: DetailTranche[] } {
  const tranches: DetailTranche[] = [];
  let bas = 0;
  for (const tr of tarif) {
    const haut = tr.plafond === null ? Infinity : euros(tr.plafond);
    const base = Math.max(0, Math.min(a, haut) - Math.max(de, bas));
    if (base > 0) {
      tranches.push({ de: bas, a: tr.plafond === null ? null : haut, tauxPourcent: tr.tauxPourcent, base, droits: appliquerTaux(base, tr.tauxPourcent) });
    }
    bas = haut;
    if (bas >= a) break;
  }
  return { droits: somme(tranches.map((t) => t.droits)), tranches };
}

export interface CalculDroits {
  abattementConsommeParDonations: Cents;
  abattementApplique: Cents;
  baseDonationsRappelees: Cents;
  baseTaxable: Cents;
  droits: Cents;
  tranches: DetailTranche[];
}

/** Groupe de donations rappelées et abattements qu'elles ont pu utiliser. */
export interface DonationsRappelees {
  montant: Cents;
  /** Abattement propre aux donations (sans effet en succession), imputé en premier. */
  abattementPropre: Cents;
  /** Plafond de la part de l'abattement de succession que ces donations ont pu consommer. */
  abattementConsommable: Cents;
}

/**
 * Calcul des droits avec rappel fiscal des donations de moins de 15 ans (CGI art. 784) :
 * chaque donation impute d'abord l'abattement sous lequel elle a été consentie (s'il est commun à la
 * succession, celui-ci est d'autant réduit), puis occupe les tranches les plus basses du barème.
 * Les droits sont donc calculés sur la tranche [base des donations ; base des donations + base de la succession].
 * La base taxable et les droits sont arrondis à l'euro le plus proche.
 *
 * `donationsRappelees` seul : donations ayant utilisé le même abattement que la succession.
 */
export function calculerDroits(params: {
  valeurRecue: Cents;
  abattement: Cents;
  donationsRappelees: Cents;
  donations?: readonly DonationsRappelees[];
  tarif: readonly Tranche[];
}): CalculDroits {
  const { valeurRecue, abattement, tarif } = params;
  const groupes = params.donations ?? [{ montant: params.donationsRappelees, abattementPropre: 0, abattementConsommable: abattement }];
  let abattementRestant = abattement;
  let baseDonationsRappelees = 0;
  for (const g of groupes) {
    const surPropre = Math.min(g.montant, g.abattementPropre);
    const surCommun = Math.min(g.montant - surPropre, g.abattementConsommable, abattementRestant);
    abattementRestant -= surCommun;
    baseDonationsRappelees += g.montant - surPropre - surCommun;
  }
  const abattementConsommeParDonations = abattement - abattementRestant;
  const abattementApplique = Math.min(abattementRestant, valeurRecue);
  // La base d'imposition est arrondie à l'euro le plus proche (CGI art. 1649 undecies ; BOI-ENR-DMTG-10-50-30 § 20).
  const baseTaxable = arrondiEuro(Math.max(0, valeurRecue - abattementRestant));
  const { droits, tranches } = droitsSurIntervalle(baseDonationsRappelees, baseDonationsRappelees + baseTaxable, tarif);
  return {
    abattementConsommeParDonations,
    abattementApplique,
    baseDonationsRappelees,
    baseTaxable,
    droits: arrondiEuro(droits),
    tranches,
  };
}
