/**
 * Barèmes, abattements, taux et quotités applicables — millésime 2026.
 *
 * AUCUNE de ces valeurs ne doit être codée en dur ailleurs dans le moteur :
 * tout calcul reçoit un objet `Bareme` (par défaut `BAREME_2026`).
 *
 * Montants exprimés en euros (convertis en centimes par le moteur).
 * Taux exprimés en pourcentage entier (5 = 5 %).
 * Quotités exprimées en fractions [numérateur, dénominateur].
 *
 * Valeurs vérifiées le 17 novembre 2026 sur Légifrance, le BOFiP et service-public.fr : inchangées par
 * les lois de finances pour 2025 et pour 2026. À revoir à chaque loi de finances.
 */

/** Tranche d'un barème progressif : s'applique jusqu'à `plafond` (inclus), `null` = sans limite. */
export interface Tranche {
  readonly plafond: number | null;
  readonly tauxPourcent: number;
}

/** Tranche du barème de l'usufruit (CGI art. 669) : s'applique si l'âge est ≤ `ageMaximum`. */
export interface TrancheUsufruit {
  readonly ageMaximum: number | null;
  readonly usufruitPourcent: number;
}

export type QuotiteFraction = readonly [numerateur: number, denominateur: number];

export interface Bareme {
  readonly millesime: number;
  readonly abattements: {
    readonly ligneDirecte: number;
    readonly handicap: number;
    readonly freresSoeurs: number;
    readonly neveuxNieces: number;
    readonly defaut: number;
  };
  /** Abattements propres aux donations (ne s'appliquent pas en succession), utiles au rappel fiscal. */
  readonly abattementsDonations: {
    readonly petitsEnfants: number;
    readonly arrierePetitsEnfants: number;
  };
  readonly tarifs: {
    readonly ligneDirecte: readonly Tranche[];
    readonly freresSoeurs: readonly Tranche[];
    readonly parentsJusquAu4eDegre: readonly Tranche[];
    readonly auDelaEtNonParents: readonly Tranche[];
  };
  readonly rappelFiscalAnnees: number;
  readonly fraisFunerairesForfait: number;
  readonly usufruit: readonly TrancheUsufruit[];
  readonly degreMaxParentFiscal: number;
  readonly civil: {
    readonly quotiteDisponible: {
      readonly unEnfant: QuotiteFraction;
      readonly deuxEnfants: QuotiteFraction;
      readonly troisEnfantsEtPlus: QuotiteFraction;
    };
    readonly reserveConjointSansDescendant: QuotiteFraction;
    readonly conjointQuartPleinePropriete: QuotiteFraction;
    readonly conjointAvecDeuxParents: QuotiteFraction;
    readonly conjointAvecUnParent: QuotiteFraction;
    readonly parentEnConcoursAvecFratrie: QuotiteFraction;
    readonly partCommunauteConjoint: QuotiteFraction;
    readonly degreMaxSuccessible: number;
  };
}

export const BAREME_2026: Bareme = {
  millesime: 2026,

  /** Abattements personnels (CGI art. 779 et 788). */
  abattements: {
    ligneDirecte: 100_000, // CGI art. 779 I (enfants vivants ou représentés, ascendants)
    handicap: 159_325, // CGI art. 779 II (cumulable avec les autres abattements)
    freresSoeurs: 15_932, // CGI art. 779 IV
    neveuxNieces: 7_967, // CGI art. 779 V
    defaut: 1_594, // CGI art. 788 IV (à défaut d'autre abattement, hors handicap)
  },

  /** Abattements applicables aux seules donations (CGI art. 790 B et 790 D). */
  abattementsDonations: {
    petitsEnfants: 31_865, // CGI art. 790 B
    arrierePetitsEnfants: 5_310, // CGI art. 790 D
  },

  /** Tarifs des droits de mutation par décès (CGI art. 777). */
  tarifs: {
    /** Tableau I — ligne directe. */
    ligneDirecte: [
      { plafond: 8_072, tauxPourcent: 5 }, // CGI art. 777 tableau I
      { plafond: 12_109, tauxPourcent: 10 }, // CGI art. 777 tableau I
      { plafond: 15_932, tauxPourcent: 15 }, // CGI art. 777 tableau I
      { plafond: 552_324, tauxPourcent: 20 }, // CGI art. 777 tableau I
      { plafond: 902_838, tauxPourcent: 30 }, // CGI art. 777 tableau I
      { plafond: 1_805_677, tauxPourcent: 40 }, // CGI art. 777 tableau I
      { plafond: null, tauxPourcent: 45 }, // CGI art. 777 tableau I
    ],
    /** Tableau III — entre frères et sœurs vivants ou représentés. */
    freresSoeurs: [
      { plafond: 24_430, tauxPourcent: 35 }, // CGI art. 777 tableau III
      { plafond: null, tauxPourcent: 45 }, // CGI art. 777 tableau III
    ],
    /** Tableau III — entre parents jusqu'au 4e degré inclusivement. */
    parentsJusquAu4eDegre: [
      { plafond: null, tauxPourcent: 55 }, // CGI art. 777 tableau III
    ],
    /** Tableau III — entre parents au-delà du 4e degré et entre non-parents. */
    auDelaEtNonParents: [
      { plafond: null, tauxPourcent: 60 }, // CGI art. 777 tableau III
    ],
  },

  rappelFiscalAnnees: 15, // CGI art. 784 (rappel des donations de moins de 15 ans)
  fraisFunerairesForfait: 1_500, // CGI art. 775 (déduction forfaitaire, sans justificatif)
  degreMaxParentFiscal: 4, // CGI art. 777 tableau III (limite du taux de 55 %)

  /**
   * Barème fiscal de l'usufruit — CGI art. 669 I.
   * « Moins de 21 ans révolus » ⇔ âge (en années révolues) ≤ 20, etc.
   */
  usufruit: [
    { ageMaximum: 20, usufruitPourcent: 90 }, // CGI art. 669 (moins de 21 ans révolus)
    { ageMaximum: 30, usufruitPourcent: 80 }, // CGI art. 669 (moins de 31 ans révolus)
    { ageMaximum: 40, usufruitPourcent: 70 }, // CGI art. 669 (moins de 41 ans révolus)
    { ageMaximum: 50, usufruitPourcent: 60 }, // CGI art. 669 (moins de 51 ans révolus)
    { ageMaximum: 60, usufruitPourcent: 50 }, // CGI art. 669 (moins de 61 ans révolus)
    { ageMaximum: 70, usufruitPourcent: 40 }, // CGI art. 669 (moins de 71 ans révolus)
    { ageMaximum: 80, usufruitPourcent: 30 }, // CGI art. 669 (moins de 81 ans révolus)
    { ageMaximum: 90, usufruitPourcent: 20 }, // CGI art. 669 (moins de 91 ans révolus)
    { ageMaximum: null, usufruitPourcent: 10 }, // CGI art. 669 (plus de 91 ans révolus)
  ],

  /** Quotités civiles (Code civil). */
  civil: {
    quotiteDisponible: {
      unEnfant: [1, 2], // C. civ. art. 913 (réserve 1/2)
      deuxEnfants: [1, 3], // C. civ. art. 913 (réserve 2/3)
      troisEnfantsEtPlus: [1, 4], // C. civ. art. 913 (réserve 3/4)
    },
    reserveConjointSansDescendant: [1, 4], // C. civ. art. 914-1
    conjointQuartPleinePropriete: [1, 4], // C. civ. art. 757
    conjointAvecDeuxParents: [1, 2], // C. civ. art. 757-1 al. 1
    conjointAvecUnParent: [3, 4], // C. civ. art. 757-1 al. 2
    parentEnConcoursAvecFratrie: [1, 4], // C. civ. art. 738 (1/4 par parent survivant)
    partCommunauteConjoint: [1, 2], // C. civ. art. 1475 (partage de la communauté par moitié)
    degreMaxSuccessible: 6, // C. civ. art. 745 (les collatéraux ne succèdent pas au-delà du 6e degré)
  },
};
