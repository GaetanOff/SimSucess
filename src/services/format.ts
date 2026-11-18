import {
  hypothesesSecondDecesParDefaut,
  nouvelId,
  situationVierge,
  type CasHorsPerimetre,
  type Descendant,
  type Donation,
  type Enfant,
  type FrereSoeur,
  type GrandParent,
  type HypothesesSecondDeces,
  type Legs,
  type SimulationInput,
  type Tiers,
} from '../engine';

/**
 * Lecture défensive d'une situation (et des hypothèses du second décès) venant de l'extérieur (fichier
 * importé, stockage d'une version antérieure) : chaque champ est contrôlé et, s'il est absent ou mal typé,
 * remplacé par sa valeur par défaut. Les champs inconnus sont ignorés. Le résultat est toujours bien formé.
 */

export class ErreurFormat extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ErreurFormat';
  }
}

type Obj = Record<string, unknown>;
const estObjet = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const chaine = (v: unknown, d: string) => (typeof v === 'string' ? v : d);
const nombre = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const booleen = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d);
const parmi = <T extends string>(v: unknown, valeurs: readonly T[], d: T): T => (valeurs.includes(v as T) ? (v as T) : d);
const liste = <T>(v: unknown, f: (o: Obj) => T): T[] => (Array.isArray(v) ? v.filter(estObjet).map(f) : []);
const id = (v: unknown) => (typeof v === 'string' && v.length > 0 ? v : nouvelId());

function descendant(o: Obj): Descendant {
  return {
    id: id(o.id),
    nom: chaine(o.nom, ''),
    vivant: booleen(o.vivant, true),
    handicap: booleen(o.handicap, false),
    descendants: liste(o.descendants, descendant),
  };
}

function donation(o: Obj, dateDefaut: string): Donation {
  return {
    id: id(o.id),
    beneficiaireId: chaine(o.beneficiaireId, ''),
    montant: nombre(o.montant, 0),
    montantExonere: nombre(o.montantExonere, 0),
    date: chaine(o.date, dateDefaut),
    nature: parmi(o.nature, ['avancement_de_part', 'hors_part'] as const, 'avancement_de_part'),
  };
}

export function normaliserSituation(brut: unknown): SimulationInput {
  if (!estObjet(brut) || !estObjet(brut.famille) || !estObjet(brut.patrimoine) || !estObjet(brut.defunt)) {
    throw new ErreurFormat('Le fichier ne contient pas une situation successorale reconnue.');
  }
  const base = situationVierge();
  const f = brut.famille;
  const p = brut.patrimoine;
  const d = brut.defunt;
  const c = estObjet(f.conjoint) ? f.conjoint : null;
  const parent = (v: unknown, defaut: SimulationInput['famille']['pere']) =>
    estObjet(v) ? { id: id(v.id), nom: chaine(v.nom, defaut.nom), vivant: booleen(v.vivant, false), handicap: booleen(v.handicap, false) } : defaut;
  const hp = estObjet(brut.horsPerimetre) ? brut.horsPerimetre : {};

  return {
    dateDeces: chaine(brut.dateDeces, base.dateDeces),
    defunt: {
      age: nombre(d.age, base.defunt.age),
      regime: parmi(d.regime, ['communaute_reduite_aux_acquets', 'separation_de_biens', 'communaute_universelle'] as const, base.defunt.regime),
      clauseAttributionIntegrale: booleen(d.clauseAttributionIntegrale, false),
      quotePartIndivisPourcent: nombre(d.quotePartIndivisPourcent, 50),
      testament: booleen(d.testament, false),
      donationDernierVivant: booleen(d.donationDernierVivant, false),
    },
    famille: {
      conjoint: c
        ? {
            id: id(c.id),
            nom: chaine(c.nom, 'Conjoint'),
            statut: parmi(c.statut, ['marie', 'pacse', 'concubin'] as const, 'marie'),
            age: nombre(c.age, 70),
            handicap: booleen(c.handicap, false),
          }
        : null,
      enfants: liste(f.enfants, (o): Enfant => ({ ...descendant(o), commun: booleen(o.commun, true) })),
      pere: parent(f.pere, base.famille.pere),
      mere: parent(f.mere, base.famille.mere),
      grandsParents: liste(
        f.grandsParents,
        (o): GrandParent => ({ id: id(o.id), nom: chaine(o.nom, ''), branche: parmi(o.branche, ['paternelle', 'maternelle'] as const, 'paternelle'), handicap: booleen(o.handicap, false) }),
      ),
      freresSoeurs: liste(
        f.freresSoeurs,
        (o): FrereSoeur => ({
          ...descendant(o),
          lignee: parmi(o.lignee, ['germain', 'consanguin', 'uterin'] as const, 'germain'),
          exonerationCohabitation: booleen(o.exonerationCohabitation, false),
        }),
      ),
      tiers: liste(
        f.tiers,
        (o): Tiers => ({
          id: id(o.id),
          nom: chaine(o.nom, ''),
          lien: parmi(o.lien, ['parent_jusqu_au_4e_degre', 'parent_au_dela_du_4e_degre', 'non_parent'] as const, 'non_parent'),
          handicap: booleen(o.handicap, false),
        }),
      ),
    },
    patrimoine: {
      biensPropres: nombre(p.biensPropres, 0),
      biensCommuns: nombre(p.biensCommuns, 0),
      dettesPropres: nombre(p.dettesPropres, 0),
      dettesCommunes: nombre(p.dettesCommunes, 0),
      fraisFuneraires: nombre(p.fraisFuneraires, 0),
      deduireForfaitFuneraire: booleen(p.deduireForfaitFuneraire, true),
    },
    donations: liste(brut.donations, (o) => donation(o, base.dateDeces)),
    legs: liste(
      brut.legs,
      (o): Legs => ({
        id: id(o.id),
        beneficiaireId: chaine(o.beneficiaireId, ''),
        type: parmi(o.type, ['quotite_disponible', 'fraction', 'montant'] as const, 'montant'),
        numerateur: nombre(o.numerateur, 1),
        denominateur: nombre(o.denominateur, 1),
        montant: nombre(o.montant, 0),
      }),
    ),
    optionConjoint:
      brut.optionConjoint === null ? null : parmi(brut.optionConjoint, ['usufruit_total', 'quart_pp', 'quotite_disponible_pp', 'quart_pp_trois_quarts_us'] as const, 'usufruit_total'),
    horsPerimetre: Object.fromEntries(
      (Object.keys(base.horsPerimetre) as CasHorsPerimetre[]).map((k) => [k, booleen(hp[k], false)]),
    ) as Record<CasHorsPerimetre, boolean>,
  };
}

/**
 * Lecture défensive des hypothèses du second décès. Absentes (dossier ou fichier d'une version antérieure)
 * ou illisibles : hypothèses par défaut. Les valeurs hors bornes (montant négatif, délai non entier) sont
 * conservées telles quelles : le moteur les signale comme erreurs de saisie, comme pour la situation.
 * @param situation situation du dossier, dont la date de décès sert de date par défaut aux donations.
 */
export function normaliserHypothesesSecondDeces(brut: unknown, situation?: SimulationInput): HypothesesSecondDeces {
  const base = hypothesesSecondDecesParDefaut();
  if (!estObjet(brut)) return base;
  const dateDefaut = situation?.dateDeces ?? situationVierge().dateDeces;
  return {
    patrimoinePropre: nombre(brut.patrimoinePropre, base.patrimoinePropre),
    inclurePartCommunaute: booleen(brut.inclurePartCommunaute, base.inclurePartCommunaute),
    inclureBiensRecus: booleen(brut.inclureBiensRecus, base.inclureBiensRecus),
    delaiAnnees: nombre(brut.delaiAnnees, base.delaiAnnees),
    donationsConjoint: liste(brut.donationsConjoint, (o) => donation(o, dateDefaut)),
  };
}

// ───────────── Fichier d'échange ─────────────

export const FORMAT_FICHIER = 'simsuccess-dossier';
/**
 * Version du fichier. Les hypothèses du second décès (`hypothesesSecondDeces`) y ont été ajoutées sans
 * changer de version : le champ est facultatif à la lecture, et une version antérieure de l'application
 * qui ouvre un fichier récent l'ignore au lieu de refuser le fichier.
 */
export const VERSION_FICHIER = 1;

export function exporterDossier(
  nom: string,
  situation: SimulationInput,
  hypothesesSecondDeces: HypothesesSecondDeces = hypothesesSecondDecesParDefaut(),
  maintenant = new Date(),
): string {
  return JSON.stringify(
    { format: FORMAT_FICHIER, version: VERSION_FICHIER, exporteLe: maintenant.toISOString(), nom, situation, hypothesesSecondDeces },
    null,
    2,
  );
}

/** Lit un fichier exporté ; un fichier sans hypothèses du second décès (version antérieure) reçoit celles par défaut. */
export function importerDossier(texte: string): { nom: string; situation: SimulationInput; hypothesesSecondDeces: HypothesesSecondDeces } {
  let brut: unknown;
  try {
    brut = JSON.parse(texte);
  } catch {
    throw new ErreurFormat('Le fichier n’est pas un fichier JSON valide.');
  }
  if (!estObjet(brut) || brut.format !== FORMAT_FICHIER) throw new ErreurFormat('Ce fichier n’est pas un dossier exporté depuis l’espace client.');
  if (typeof brut.version !== 'number' || brut.version > VERSION_FICHIER) {
    throw new ErreurFormat('Ce dossier provient d’une version plus récente de l’application.');
  }
  const nom = chaine(brut.nom, '').trim() || 'Dossier importé';
  const situation = normaliserSituation(brut.situation);
  return { nom, situation, hypothesesSecondDeces: normaliserHypothesesSecondDeces(brut.hypothesesSecondDeces, situation) };
}

/** Nom de fichier sûr pour l'export (« Succession Dupont » → « succession-dupont.simsuccess.json »). */
export function nomFichierExport(nom: string): string {
  const base = nom
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${base || 'dossier'}.simsuccess.json`;
}

// ───────────── Reprise de la version mono-simulation ─────────────

/** Clé utilisée par la première version de l'application (une seule simulation, hors compte). */
export const CLE_SIMULATION_V1 = 'simsuccess:situation:v1';

export function lireSimulationV1(stockage: { lire(cle: string): string | null }): SimulationInput | null {
  const brut = stockage.lire(CLE_SIMULATION_V1);
  if (!brut) return null;
  try {
    return normaliserSituation(JSON.parse(brut));
  } catch {
    return null;
  }
}
