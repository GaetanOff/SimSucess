import { BAREME_2026, type Bareme } from './config/bareme-2026';
import { formatDateFr, parseDateIso } from './dates';
import { euros, somme, type Cents } from './money';
import { simuler } from './simuler';
import { situationVierge } from './situation';
import { construireSouches } from './souches';
import type { Alerte, Descendant, Donation, Enfant, Id, OptionConjoint, Resultat, SimulationInput } from './types';
import { AGE_MAX } from './validation';

/**
 * Comparateur des options du conjoint survivant, second décès compris.
 *
 * Le second décès est chiffré en rejouant le moteur (`simuler`) sur une situation construite à partir du
 * résultat du premier : le conjoint survivant devient le défunt, ses héritiers sont les enfants communs (et
 * leurs descendants venant par représentation). Aucune règle civile ou fiscale n'est dupliquée ici.
 *
 * Hypothèses retenues :
 *  - patrimoine du conjoint au second décès = patrimoine propre saisi + part nette de communauté ou
 *    d'indivision qui lui est revenue à la liquidation + biens reçus en pleine propriété au premier décès
 *    (les deux derniers postes peuvent être exclus, par exemple s'ils sont supposés consommés) ;
 *  - l'usufruit s'éteint au décès de l'usufruitier sans donner lieu à des droits (CGI art. 1133) : les
 *    nus-propriétaires deviennent pleins propriétaires ;
 *  - pas de revalorisation ni de consommation entre les deux décès : valeurs du premier décès ;
 *  - le second décès est daté du premier, augmenté du délai saisi : seules les donations consenties par le
 *    conjoint depuis moins de 15 ans à cette date sont rappelées (CGI art. 784). Le barème en vigueur est
 *    appliqué ;
 *  - mêmes frais funéraires qu'au premier décès ; ni testament, ni assurance-vie, ni autre héritier ;
 *  - un enfant non commun n'hérite pas du conjoint survivant (aucun lien de filiation avec lui).
 */

/** Hypothèses de chiffrage du second décès (montants en euros, comme la saisie). */
export interface HypothesesSecondDeces {
  /** Patrimoine propre net du conjoint : biens qu'il détient hors communauté et hors biens reçus du défunt. */
  patrimoinePropre: number;
  /** Ajoute la part nette de communauté (ou d'indivision) revenue au conjoint (`liquidation.partNetteSurvivant`). */
  inclurePartCommunaute: boolean;
  /** Ajoute les biens reçus en pleine propriété au premier décès (part successorale et legs). */
  inclureBiensRecus: boolean;
  /** Délai entre les deux décès, en années entières. */
  delaiAnnees: number;
  /** Donations consenties par le conjoint survivant à des descendants communs (rapport civil, rappel fiscal). */
  donationsConjoint: Donation[];
}

export function hypothesesSecondDecesParDefaut(): HypothesesSecondDeces {
  return { patrimoinePropre: 0, inclurePartCommunaute: true, inclureBiensRecus: true, delaiAnnees: 0, donationsConjoint: [] };
}

/** Composition du patrimoine du conjoint au second décès, en centimes. */
export interface PatrimoineSecondDeces {
  propre: Cents;
  /** Part nette de communauté ou d'indivision (0 si exclue ; négative si les dettes communes l'emportent). */
  partCommunaute: Cents;
  /** Biens reçus en pleine propriété au premier décès (0 si exclus). */
  biensRecus: Cents;
  total: Cents;
}

export interface SecondDeces {
  /** Faux si le second décès ne peut pas être chiffré (pas d'enfant commun, saisie invalide…). */
  calculable: boolean;
  /** Date retenue pour le second décès (premier décès + délai). */
  dateDeces: string;
  patrimoine: PatrimoineSecondDeces;
  /** Situation construite pour le second décès et résultat du moteur (`null` si non calculable). */
  input: SimulationInput | null;
  resultat: Resultat | null;
  droits: Cents;
  /** Net reçu par les descendants au second décès : valeur reçue moins les droits. */
  netEnfants: Cents;
  /** Alertes propres au second décès (hypothèses, enfants non communs, erreurs de saisie). */
  alertes: Alerte[];
}

/**
 * Construit la situation du second décès à partir de la situation et du résultat du premier.
 * Fonction pure : `premier` n'est pas modifié.
 */
export function construireSecondDeces(
  premier: SimulationInput,
  resultat: Resultat,
  hypotheses: HypothesesSecondDeces,
  bareme: Bareme = BAREME_2026,
): Pick<SecondDeces, 'dateDeces' | 'patrimoine' | 'input' | 'alertes'> {
  const alertes: Alerte[] = [];
  const conjoint = premier.famille.conjoint;
  const delai = hypotheses.delaiAnnees;
  const dateDeces = ajouterAnnees(premier.dateDeces, Number.isInteger(delai) && delai >= 0 ? delai : 0);

  const ligneConjoint = conjoint ? resultat.heritiers.find((h) => h.personneId === conjoint.id) : undefined;
  const propre = Number.isFinite(hypotheses.patrimoinePropre) ? euros(hypotheses.patrimoinePropre) : 0;
  const partCommunaute = hypotheses.inclurePartCommunaute ? (resultat.liquidation?.partNetteSurvivant ?? 0) : 0;
  const biensRecus = hypotheses.inclureBiensRecus && ligneConjoint ? ligneConjoint.valeurPleinePropriete + ligneConjoint.valeurLegs : 0;
  const patrimoine: PatrimoineSecondDeces = { propre, partCommunaute, biensRecus, total: propre + partCommunaute + biensRecus };
  const sansCalcul = (alerte: Omit<Alerte, 'etape'>) => ({ dateDeces, patrimoine, input: null, alertes: [...alertes, { ...alerte, etape: 'options' as const }] });

  if (!conjoint || conjoint.statut !== 'marie' || !resultat.valide) {
    return sansCalcul({
      niveau: 'info',
      code: 'second_deces_sans_objet',
      message: 'Le second décès n’est chiffré qu’en présence d’un conjoint marié survivant et d’une saisie valide.',
    });
  }
  if (!Number.isFinite(hypotheses.patrimoinePropre) || hypotheses.patrimoinePropre < 0) {
    return sansCalcul({ niveau: 'erreur', code: 'second_deces_patrimoine', message: 'Second décès : le patrimoine propre du conjoint doit être un montant positif ou nul.' });
  }
  if (!Number.isInteger(delai) || delai < 0 || conjoint.age + delai > AGE_MAX) {
    return sansCalcul({
      niveau: 'erreur',
      code: 'second_deces_delai',
      message: `Second décès : le délai entre les deux décès doit être un nombre entier d’années, entre 0 et ${Math.max(0, AGE_MAX - conjoint.age)} ans compte tenu de l’âge du conjoint.`,
    });
  }

  // Seuls les descendants issus des deux époux héritent du conjoint survivant.
  const souches = construireSouches(premier.famille.enfants);
  const nonCommuns = souches.filter((s) => !(s.personne as Enfant).commun).map((s) => s.personne.nom);
  if (nonCommuns.length > 0) {
    alertes.push({
      niveau: 'avertissement',
      code: 'second_deces_enfant_non_commun',
      message: `${listeNoms(nonCommuns)} ${nonCommuns.length > 1 ? 'ne sont pas issus' : 'n’est pas issu(e)'} du conjoint survivant : ${nonCommuns.length > 1 ? 'ils n’héritent' : 'il ou elle n’hérite'} pas de lui au second décès (sauf testament ou adoption), ce qui pèse sur le choix de l’option.`,
      articles: ['C. civ. art. 734', 'C. civ. art. 757'],
      etape: 'options',
    });
  }
  if (souches.length === nonCommuns.length) {
    return sansCalcul({
      niveau: 'avertissement',
      code: 'second_deces_sans_enfant_commun',
      message: 'Aucun enfant commun : les héritiers du conjoint survivant ne sont pas connus, le second décès n’est pas chiffré.',
    });
  }

  const enfants: Enfant[] = structuredClone(premier.famille.enfants.filter((e) => e.commun));
  const descendants = idsDescendants(enfants);
  const donations = hypotheses.donationsConjoint.filter((d) => descendants.has(d.beneficiaireId));
  const ignorees = hypotheses.donationsConjoint.length - donations.length;
  if (ignorees > 0) {
    alertes.push({
      niveau: 'avertissement',
      code: 'second_deces_donation_ignoree',
      message: `${ignorees > 1 ? `${ignorees} donations du conjoint visent` : 'Une donation du conjoint vise'} une personne qui n’est pas un descendant commun : ${ignorees > 1 ? 'elles sont ignorées' : 'elle est ignorée'}.`,
      etape: 'options',
    });
  }

  const input = situationVierge(dateDeces);
  input.defunt.age = conjoint.age + delai;
  input.famille.enfants = enfants;
  // Un patrimoine négatif (dettes communes supérieures aux biens communs) devient une dette du conjoint.
  const composantes = [propre, partCommunaute, biensRecus];
  input.patrimoine = {
    biensPropres: somme(composantes.filter((c) => c > 0)) / 100,
    biensCommuns: 0,
    dettesPropres: -somme(composantes.filter((c) => c < 0)) / 100,
    dettesCommunes: 0,
    fraisFuneraires: premier.patrimoine.fraisFuneraires,
    deduireForfaitFuneraire: premier.patrimoine.deduireForfaitFuneraire,
  };
  input.donations = structuredClone(donations);

  if (Number(dateDeces.slice(0, 4)) !== bareme.millesime) {
    alertes.push({
      niveau: 'info',
      code: 'second_deces_bareme',
      message: `Le second décès, daté du ${formatDateFr(dateDeces)}, est chiffré au barème ${bareme.millesime} : les évolutions futures des barèmes et abattements ne sont pas anticipées.`,
      etape: 'options',
    });
  }
  return { dateDeces, patrimoine, input, alertes };
}

/** Construit puis simule le second décès. */
export function simulerSecondDeces(
  premier: SimulationInput,
  resultat: Resultat,
  hypotheses: HypothesesSecondDeces,
  bareme: Bareme = BAREME_2026,
): SecondDeces {
  const construit = construireSecondDeces(premier, resultat, hypotheses, bareme);
  const vide = { ...construit, calculable: false, resultat: null, droits: 0, netEnfants: 0 };
  if (!construit.input) return vide;

  const r = simuler(construit.input, bareme);
  if (!r.valide) {
    // Seules les donations du conjoint peuvent rendre la saisie invalide : on relaie le message du moteur.
    const erreurs = r.alertes
      .filter((a) => a.niveau === 'erreur')
      .map((a): Alerte => ({ ...a, code: `second_deces_${a.code}`, message: `Second décès (donations du conjoint) : ${a.message}`, etape: 'options' }));
    return { ...vide, input: construit.input, resultat: r, alertes: [...construit.alertes, ...erreurs] };
  }
  return {
    ...construit,
    calculable: true,
    resultat: r,
    droits: r.totalDroits,
    netEnfants: netDescendants(r, idsDescendants(construit.input.famille.enfants)),
  };
}

/** Une option du conjoint, chiffrée au premier et au second décès. */
export interface ComparaisonOption {
  option: OptionConjoint;
  premier: Resultat;
  second: SecondDeces;
  /** Valeur fiscale reçue par le conjoint au premier décès (usufruit valorisé selon CGI art. 669). */
  valeurConjoint: Cents;
  droitsPremier: Cents;
  droitsSecond: Cents;
  droitsCumules: Cents;
  /**
   * Net transmis aux descendants au premier décès, en valeur de pleine propriété : la nue-propriété compte pour
   * la valeur du bien, puisqu'elle se reconstitue sans droits à l'extinction de l'usufruit (CGI art. 1133).
   */
  netEnfantsPremier: Cents;
  netEnfantsSecond: Cents;
  netEnfants: Cents;
}

/**
 * Chiffre chaque option ouverte au conjoint au premier et au second décès.
 * @returns une ligne par option ouverte ; aucune si la saisie est invalide ou si le conjoint n'a pas d'option.
 */
export function comparerOptionsConjoint(
  input: SimulationInput,
  hypotheses: HypothesesSecondDeces,
  bareme: Bareme = BAREME_2026,
): ComparaisonOption[] {
  const base = simuler(input, bareme);
  if (!base.valide || !input.famille.conjoint) return [];
  const conjointId = input.famille.conjoint.id;
  const descendants = idsDescendants(input.famille.enfants);
  return base.optionsConjointOuvertes.map((option) => {
    const situation = { ...input, optionConjoint: option };
    const premier = simuler(situation, bareme);
    const second = simulerSecondDeces(situation, premier, hypotheses, bareme);
    const netEnfantsPremier = netDescendants(premier, descendants);
    return {
      option,
      premier,
      second,
      valeurConjoint: premier.heritiers.find((h) => h.personneId === conjointId)?.valeurRecue ?? 0,
      droitsPremier: premier.totalDroits,
      droitsSecond: second.droits,
      droitsCumules: premier.totalDroits + second.droits,
      netEnfantsPremier,
      netEnfantsSecond: second.netEnfants,
      netEnfants: netEnfantsPremier + second.netEnfants,
    };
  });
}

/** Valeur nominale (pleine propriété, nue-propriété, legs) reçue par les descendants, moins leurs droits. */
function netDescendants(resultat: Resultat, descendants: ReadonlySet<Id>): Cents {
  return somme(
    resultat.heritiers
      .filter((h) => descendants.has(h.personneId))
      .map((h) => h.valeurPleinePropriete + h.valeurNueProprieteNominale + h.valeurLegs - h.droits),
  );
}

function idsDescendants(personnes: readonly Descendant[], ids = new Set<Id>()): Set<Id> {
  for (const p of personnes) {
    ids.add(p.id);
    idsDescendants(p.descendants, ids);
  }
  return ids;
}

/** Ajoute des années à une date ISO ; un 29 février devient 28 février les années non bissextiles. */
function ajouterAnnees(iso: string, annees: number): string {
  const d = parseDateIso(iso);
  if (!d) return iso;
  const annee = d.getUTCFullYear() + annees;
  const mois = d.getUTCMonth();
  const jour = Math.min(d.getUTCDate(), new Date(Date.UTC(annee, mois + 1, 0)).getUTCDate());
  const deux = (n: number) => String(n).padStart(2, '0');
  return `${String(annee).padStart(4, '0')}-${deux(mois + 1)}-${deux(jour)}`;
}

function listeNoms(noms: readonly string[]): string {
  return noms.length > 1 ? `${noms.slice(0, -1).join(', ')} et ${noms.at(-1)}` : (noms[0] ?? '');
}
