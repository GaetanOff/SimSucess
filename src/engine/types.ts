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
  /** Descendants propres — pris en compte uniquement si la personne est prédécédée (représentation). */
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

/** Bénéficiaire désigné d'un contrat d'assurance-vie : une personne de l'annuaire et sa quote-part du capital. */
export interface BeneficiaireContrat {
  personneId: Id;
  /** Quote-part du capital, en % (les quotes-parts d'un contrat totalisent 100 %). */
  quotePartPourcent: number;
}

/**
 * Contrat d'assurance-vie souscrit par le défunt sur sa propre tête, dénoué par son décès. Le capital est versé
 * hors succession aux bénéficiaires désignés (C. assur. art. L132-12) et relève d'une fiscalité propre :
 * prélèvement de CGI art. 990 I pour ce qui correspond aux primes versées avant 70 ans, droits de succession
 * de CGI art. 757 B sur les primes versées après 70 ans.
 *
 * Hypothèses : contrat souscrit depuis le 20 novembre 1991, primes versées depuis le 13 octobre 1998, ni contrat
 * « vie-génération » (abattement de 20 % de l'art. 990 I, I bis) ni clause bénéficiaire démembrée.
 */
export interface ContratAssuranceVie {
  id: Id;
  /** Nom du contrat ou de l'assureur, pour l'affichage. */
  libelle: string;
  /** Primes versées avant le 70e anniversaire de l'assuré, en euros. */
  primesAvant70: number;
  /** Primes versées après le 70e anniversaire de l'assuré, en euros. */
  primesApres70: number;
  /** Capital dû au décès (valeur de rachat au jour du décès), en euros. */
  capitalDeces: number;
  beneficiaires: BeneficiaireContrat[];
}

export type CasHorsPerimetre =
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
  contratsAssuranceVie: ContratAssuranceVie[];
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

/** Capitaux d'assurance-vie reçus par un bénéficiaire, tous contrats confondus, et leur fiscalité. */
export interface DetailAssuranceVie {
  /** Capital reçu (valeur de rachat au décès), tous contrats confondus. */
  capital: Cents;
  /** Part du capital correspondant aux primes versées avant 70 ans, soumise au prélèvement de CGI art. 990 I. */
  capital990I: Cents;
  abattement990I: Cents;
  baseTaxable990I: Cents;
  prelevement990I: Cents;
  tranches990I: DetailTranche[];
  /** Quote-part des primes versées après 70 ans (CGI art. 757 B), avant abattement. */
  primesApres70: Cents;
  /** Quote-part de l'abattement global de 30 500 € (CGI art. 757 B II), réparti entre bénéficiaires non exonérés. */
  abattement757B: Cents;
  /** Primes soumises aux droits de succession, selon le lien de parenté avec l'assuré. */
  taxable757B: Cents;
  /** Produits attachés aux primes versées après 70 ans : exonérés. */
  produitsExoneres: Cents;
  /** Bénéficiaire exonéré (CGI art. 796-0 bis, 796-0 ter), auquel renvoie CGI art. 990 I, I al. 4. */
  exonere: boolean;
}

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
  /** Droits de succession, y compris sur les primes d'assurance-vie de CGI art. 757 B. */
  droits: Cents;
  /** Capitaux d'assurance-vie reçus hors succession, `null` si le bénéficiaire n'en reçoit pas. */
  assuranceVie: DetailAssuranceVie | null;
  /** Total dû : droits de succession et prélèvement de CGI art. 990 I. */
  totalDu: Cents;
  /** Valeur fiscale reçue de la succession et capitaux d'assurance-vie. */
  valeurTotale: Cents;
  /** Valeur totale après droits et prélèvement. */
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
  /** Total des droits de succession et des prélèvements d'assurance-vie. */
  totalDroits: Cents;
  totalDroitsSuccession: Cents;
  totalPrelevements: Cents;
  totalCapitauxAssuranceVie: Cents;
  totalNet: Cents;
}
