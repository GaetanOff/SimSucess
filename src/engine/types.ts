import type { Fraction } from './fraction';
import type { Cents } from './money';

export type Id = string;

// ───────────────────────────── Entrée ─────────────────────────────

export type Regime =
  | 'communaute_reduite_aux_acquets'
  | 'separation_de_biens'
  | 'communaute_universelle';

export type StatutConjoint = 'marie' | 'pacse' | 'concubin';

/** Options ouvertes au conjoint survivant (C. civ. art. 757 ; art. 1094-1 en cas de donation au dernier vivant). */
export type OptionConjoint =
  | 'usufruit_total'
  | 'quart_pp'
  | 'quotite_disponible_pp'
  | 'quart_pp_trois_quarts_us';

export interface PersonneBase {
  id: Id;
  nom: string;
  /** Ouvre droit à l'abattement supplémentaire de CGI art. 779 II. */
  handicap: boolean;
}

/** Descendant (enfant, petit-enfant…) ou descendant d'un frère/sœur (neveu, petit-neveu…). */
export interface Descendant extends PersonneBase {
  vivant: boolean;
  /**
   * Personne vivante ayant renoncé à la succession (C. civ. art. 804 et 805) : elle est censée n'avoir jamais été
   * héritière. Ses descendants la représentent (art. 754 al. 1) ; à défaut, sa part accroît à ses cohéritiers.
   * Sans effet si la personne est prédécédée.
   */
  renonce: boolean;
  /** Descendants propres — pris en compte uniquement si la personne est prédécédée ou renonçante (représentation). */
  descendants: Descendant[];
}

export interface Enfant extends Descendant {
  /** Enfant issu des deux époux (C. civ. art. 757). */
  commun: boolean;
}

/**
 * Germain : mêmes père et mère ; consanguin : même père ; utérin : même mère.
 * Sans effet sur la dévolution depuis la loi du 3 décembre 2001 (tous héritent à parts égales) ;
 * l'information reste utile pour le droit de retour de la fratrie (C. civ. art. 757-3).
 */
export type Lignee = 'germain' | 'consanguin' | 'uterin';

export interface FrereSoeur extends Descendant {
  lignee: Lignee;
  /** Conditions de l'exonération de CGI art. 796-0 ter remplies (célibataire, veuf, divorcé ou séparé de corps ; plus de 50 ans ou infirmité ; domicile commun constant pendant 5 ans). */
  exonerationCohabitation: boolean;
}

export interface Parent extends PersonneBase {
  vivant: boolean;
}

export type Branche = 'paternelle' | 'maternelle';

/** Grand-parent survivant (ascendant ordinaire, 3e ordre). */
export interface GrandParent extends PersonneBase {
  branche: Branche;
}

/**
 * Collatéral ordinaire (4e ordre, C. civ. art. 734 4°) : oncle, tante, cousin, grand-oncle… Seuls les parents
 * survivants sont saisis : la représentation n'est pas admise en leur faveur (art. 752-2). Le degré se compte par
 * générations, du défunt jusqu'à l'auteur commun non compris, puis de celui-ci jusqu'au parent (art. 741 à 743).
 */
export interface CollateralOrdinaire extends PersonneBase {
  branche: Branche;
  /** Générations entre le défunt et l'auteur commun : 2 (grands-parents), 3 (arrière-grands-parents)… */
  generationsAuteurCommun: number;
  /** Générations entre l'auteur commun et ce parent : 1 (oncle, grand-oncle), 2 (cousin germain)… */
  generationsDepuisAuteurCommun: number;
  /** A renoncé à la succession (C. civ. art. 805) : sa part accroît à ses cohéritiers ou passe au degré subséquent. */
  renonce: boolean;
}

export interface Conjoint extends PersonneBase {
  statut: StatutConjoint;
  age: number;
}

export type LienTiers = 'parent_jusqu_au_4e_degre' | 'parent_au_dela_du_4e_degre' | 'non_parent';

/** Bénéficiaire hors cercle familial saisi (légataire ou donataire). */
export interface Tiers extends PersonneBase {
  lien: LienTiers;
}

export interface Famille {
  conjoint: Conjoint | null;
  enfants: Enfant[];
  pere: Parent;
  mere: Parent;
  grandsParents: GrandParent[];
  freresSoeurs: FrereSoeur[];
  /** Oncles, tantes, cousins… : héritiers à défaut des trois premiers ordres et de conjoint marié. */
  collateraux: CollateralOrdinaire[];
  tiers: Tiers[];
}

export interface Defunt {
  age: number;
  /** Pertinent seulement si le défunt était marié. */
  regime: Regime;
  /** Communauté universelle avec clause d'attribution intégrale au survivant (C. civ. art. 1524). */
  clauseAttributionIntegrale: boolean;
  /** Quote-part du défunt dans les biens indivis (séparation de biens, PACS, concubinage), en %. */
  quotePartIndivisPourcent: number;
  testament: boolean;
  donationDernierVivant: boolean;
}

/** Montants saisis en euros. */
export interface Patrimoine {
  biensPropres: number;
  /** Biens communs (communauté) ou biens indivis avec le conjoint / partenaire / concubin. */
  biensCommuns: number;
  dettesPropres: number;
  dettesCommunes: number;
  fraisFuneraires: number;
  /** Déduction fiscale forfaitaire des frais funéraires (1 500 €, CGI art. 775), acquise sans justificatif. */
  deduireForfaitFuneraire: boolean;
}

export type NatureDonation = 'avancement_de_part' | 'hors_part';

export interface Donation {
  id: Id;
  beneficiaireId: Id;
  /** Montant en euros (valeur retenue, sans réévaluation). */
  montant: number;
  /**
   * Part exonérée et non rappelable fiscalement, en euros : don familial de sommes d'argent (CGI art. 790 G)
   * ou don pour un logement neuf ou une rénovation énergétique (CGI art. 790 A bis). Prise en compte civilement.
   */
  montantExonere: number;
  /** Date ISO AAAA-MM-JJ. */
  date: string;
  nature: NatureDonation;
}

export type TypeLegs = 'quotite_disponible' | 'fraction' | 'montant';

export interface Legs {
  id: Id;
  beneficiaireId: Id;
  type: TypeLegs;
  /** Pour type = fraction : fraction de l'actif net successoral. */
  numerateur: number;
  denominateur: number;
  /** Pour type = montant : montant en euros. */
  montant: number;
}

export type CasHorsPerimetre =
  | 'assuranceVie'
  | 'sci'
  | 'demembrementPreexistant'
  | 'international'
  | 'adoptionSimple'
  | 'dutreil';

export interface SimulationInput {
  /** Date ISO AAAA-MM-JJ, sert au délai de rappel fiscal. */
  dateDeces: string;
  defunt: Defunt;
  famille: Famille;
  patrimoine: Patrimoine;
  donations: Donation[];
  legs: Legs[];
  optionConjoint: OptionConjoint | null;
  horsPerimetre: Record<CasHorsPerimetre, boolean>;
}

// ───────────────────────────── Sortie ─────────────────────────────

export type EtapeFormulaire = 'defunt' | 'famille' | 'patrimoine' | 'options';

export type NiveauAlerte = 'erreur' | 'avertissement' | 'info' | 'hors_perimetre';

export interface Alerte {
  niveau: NiveauAlerte;
  code: string;
  message: string;
  articles?: string[];
  etape?: EtapeFormulaire;
}

export interface LigneEtape {
  libelle?: string;
  montant?: Cents;
  texte?: string;
}

/** Étape du détail « pas à pas » du calcul. */
export interface Etape {
  id: string;
  titre: string;
  articles: string[];
  lignes: LigneEtape[];
}

/** Quote-part exprimée en pleine propriété, usufruit et nue-propriété de la masse dévolue. */
export interface Quote {
  pp: Fraction;
  us: Fraction;
  np: Fraction;
}

export interface DetailTranche {
  de: Cents;
  a: Cents | null;
  tauxPourcent: number;
  base: Cents;
  droits: Cents;
}

export type CategorieFiscale =
  | 'exonere_conjoint'
  | 'ligne_directe'
  | 'freres_soeurs'
  | 'neveux_nieces'
  | 'parent_jusqu_au_4e_degre'
  | 'au_dela_et_non_parent';

export interface LigneHeritier {
  personneId: Id;
  nom: string;
  lien: string;
  /** Description lisible de la part civile (« 3/8 en pleine propriété »…). */
  partCivile: string;
  quote: Quote;
  /** Valeurs nominales (non valorisées fiscalement). */
  valeurPleinePropriete: Cents;
  valeurUsufruitNominale: Cents;
  valeurNueProprieteNominale: Cents;
  valeurLegs: Cents;
  /** Valeur reçue au sens fiscal (démembrement valorisé selon CGI art. 669). */
  valeurRecue: Cents;
  categorieFiscale: CategorieFiscale;
  libelleTarif: string;
  exonere: boolean;
  motifExoneration: string | null;
  abattementLegal: Cents;
  donationsRappelees: Cents;
  abattementConsommeParDonations: Cents;
  abattementApplique: Cents;
  baseTaxable: Cents;
  droits: Cents;
  netPercu: Cents;
  tranches: DetailTranche[];
}

export interface Liquidation {
  regimeApplique: 'communaute' | 'attribution_integrale' | 'indivision' | 'aucun';
  fractionDefunt: Fraction;
  biensPropres: Cents;
  partBiensCommuns: Cents;
  dettesPropres: Cents;
  partDettesCommunes: Cents;
  /** Frais funéraires réels, charge de la succession au plan civil. */
  fraisFunerairesDeduits: Cents;
  /** Déduction fiscale forfaitaire des frais funéraires (CGI art. 775), limitée à l'actif. */
  fraisFunerairesFiscaux: Cents;
  /** Part nette des biens communs / indivis revenant au survivant hors succession. */
  partNetteSurvivant: Cents;
  actifBrut: Cents;
  passif: Cents;
  actifNet: Cents;
  /** Actif net retenu pour les droits de succession (frais funéraires au forfait fiscal). */
  actifNetFiscal: Cents;
}

export interface Reserve {
  nombreEnfants: number;
  conjointReservataire: boolean;
  masseDeCalcul: Cents;
  fractionReserve: Fraction;
  reserveGlobale: Cents;
  quotiteDisponible: Cents;
  liberalitesImputeesSurQuotite: Cents;
  quotiteDisponibleRestante: Cents;
  legsDemandes: Cents;
  legsRetenus: Cents;
  atteinte: boolean;
}

export interface Resultat {
  valide: boolean;
  alertes: Alerte[];
  etapes: Etape[];
  liquidation: Liquidation | null;
  reserve: Reserve | null;
  masseDevolue: Cents;
  optionsConjointOuvertes: OptionConjoint[];
  optionConjointRetenue: OptionConjoint | null;
  tauxUsufruit: Fraction | null;
  heritiers: LigneHeritier[];
  /** Part de la masse dévolue acquise à l'État faute d'héritier (déshérence, C. civ. art. 539, 724 et 811). */
  partEtat: Cents;
  totalDroits: Cents;
  totalNet: Cents;
}
