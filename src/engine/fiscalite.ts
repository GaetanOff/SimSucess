import type { Bareme, Tranche } from './config/bareme-2026';
import type { Fiche } from './annuaire';
import { appliquerFraction, appliquerTaux, arrondiEuro, euros, somme, type Cents } from './money';
import type { PartSouche } from './souches';
import type { CategorieFiscale, DetailTranche, FrereSoeur } from './types';

export interface ProfilFiscal {
  categorie: CategorieFiscale;
  tarif: readonly Tranche[];
  libelleTarif: string;
  /** Abattement légal total (y compris l'abattement handicap). */
  abattement: Cents;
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
          abattement: appliquerFraction(euros(ab.ligneDirecte), partRepresentant),
          libelleAbattement: `Abattement de l’enfant représenté, divisé (${partRepresentant.toString()})`,
          exonere: false,
          motifExoneration: null,
          articles: ['CGI art. 777 tableau I', 'CGI art. 779 I'],
        };
      } else {
        profil = defaut('ligne_directe', t.ligneDirecte, 'Ligne directe', ['CGI art. 777 tableau I']);
      }
      break;
    case 'frere_soeur':
      if ((fiche.personne as FrereSoeur).exonerationCohabitation) {
        return {
          categorie: 'freres_soeurs',
          tarif: t.freresSoeurs,
          libelleTarif: 'Frères et sœurs',
          abattement: 0,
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
          abattement: appliquerFraction(euros(ab.freresSoeurs), partRepresentant),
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

/**
 * Calcul des droits avec rappel fiscal des donations de moins de 15 ans (CGI art. 784) :
 * les donations rappelées consomment d'abord l'abattement, puis les tranches les plus basses du barème.
 * Les droits sont donc calculés sur la tranche [base des donations ; base des donations + base de la succession].
 * Les droits sont arrondis à l'euro.
 */
export function calculerDroits(params: {
  valeurRecue: Cents;
  abattement: Cents;
  donationsRappelees: Cents;
  tarif: readonly Tranche[];
}): CalculDroits {
  const { valeurRecue, abattement, donationsRappelees, tarif } = params;
  const abattementConsommeParDonations = Math.min(abattement, donationsRappelees);
  const abattementRestant = abattement - abattementConsommeParDonations;
  const baseDonationsRappelees = Math.max(0, donationsRappelees - abattement);
  const abattementApplique = Math.min(abattementRestant, valeurRecue);
  const baseTaxable = Math.max(0, valeurRecue - abattementRestant);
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
