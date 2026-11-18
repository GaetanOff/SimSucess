import { construireAnnuaire } from './annuaire';
import { estDansLeDelai, estDateIsoValide, parseDateIso } from './dates';
import type { Bareme } from './config/bareme-2026';
import { euros, formatEuros } from './money';
import type { Alerte, Descendant, EtapeFormulaire, SimulationInput } from './types';

const AGE_MAX = 125;

/**
 * Contrôle de cohérence des saisies. Les alertes de niveau « erreur » bloquent le calcul ;
 * les « avertissements » et « infos » sont affichés sans bloquer.
 */
export function valider(input: SimulationInput, bareme: Bareme): Alerte[] {
  const alertes: Alerte[] = [];
  const erreur = (etape: EtapeFormulaire, code: string, message: string) => alertes.push({ niveau: 'erreur', code, message, etape });
  const avertissement = (etape: EtapeFormulaire, code: string, message: string) =>
    alertes.push({ niveau: 'avertissement', code, message, etape });
  const info = (etape: EtapeFormulaire, code: string, message: string) => alertes.push({ niveau: 'info', code, message, etape });

  const { defunt, famille, patrimoine } = input;
  const conjoint = famille.conjoint;
  const marie = conjoint?.statut === 'marie';

  // ── Défunt ──
  if (!estDateIsoValide(input.dateDeces)) erreur('defunt', 'date_deces', 'La date du décès est invalide.');
  else if (Number(input.dateDeces.slice(0, 4)) !== bareme.millesime) {
    avertissement(
      'defunt',
      'millesime_bareme',
      `Le barème ${bareme.millesime} est appliqué à un décès survenu en ${input.dateDeces.slice(0, 4)} : vérifier les barèmes, abattements et règles en vigueur à la date du décès.`,
    );
  }
  if (!estAgeValide(defunt.age)) erreur('defunt', 'age_defunt', `L’âge du défunt doit être un nombre entier entre 0 et ${AGE_MAX} ans.`);
  if (defunt.donationDernierVivant && !marie) {
    erreur('defunt', 'ddv_sans_conjoint', 'Une donation au dernier vivant suppose un conjoint marié survivant.');
  }
  if (marie && defunt.clauseAttributionIntegrale && defunt.regime !== 'communaute_universelle') {
    avertissement('defunt', 'clause_hors_cu', 'La clause d’attribution intégrale n’est prise en compte qu’en communauté universelle.');
  }
  const indivision = conjoint && !(marie && defunt.regime !== 'separation_de_biens');
  if (indivision && (!Number.isFinite(defunt.quotePartIndivisPourcent) || defunt.quotePartIndivisPourcent < 0 || defunt.quotePartIndivisPourcent > 100)) {
    erreur('patrimoine', 'quote_part', 'La quote-part du défunt dans les biens indivis doit être comprise entre 0 et 100 %.');
  }

  // ── Famille ──
  if (conjoint && !estAgeValide(conjoint.age)) {
    erreur('famille', 'age_conjoint', `L’âge du conjoint / partenaire doit être un nombre entier entre 0 et ${AGE_MAX} ans.`);
  }
  if (marie && conjoint && conjoint.age < 18) {
    avertissement('famille', 'age_conjoint_mariage', 'Âge du conjoint marié inférieur à l’âge légal du mariage (18 ans, C. civ. art. 144) : vérifier la saisie.');
  }
  const verifierPredecedes = (liste: readonly Descendant[], etiquette: string) => {
    for (const d of liste) {
      if (!d.vivant && d.descendants.length === 0) {
        info('famille', 'predecede_sans_posterite', `${d.nom || etiquette} est prédécédé(e) sans descendant : il/elle n’est pas pris(e) en compte.`);
      }
      if (d.vivant && d.descendants.length > 0) {
        info('famille', 'vivant_avec_descendants', `${d.nom || etiquette} est vivant(e) : ses descendants ne viennent pas à la succession (sauf legs).`);
      }
      verifierPredecedes(d.descendants, etiquette);
    }
  };
  verifierPredecedes(famille.enfants, 'Un descendant');
  verifierPredecedes(famille.freresSoeurs, 'Un frère ou une sœur');
  if (!marie && famille.enfants.some((e) => e.commun) && conjoint) {
    info('famille', 'enfant_commun_hors_mariage', 'La distinction enfant commun / non commun n’a d’effet qu’en présence d’un conjoint marié.');
  }
  if ((famille.pere.vivant || famille.mere.vivant) && famille.grandsParents.length > 0) {
    info('famille', 'grands_parents_ignores', 'Les grands-parents ne viennent à la succession qu’à défaut de père, mère, frère ou sœur (sauf art. 738-1).');
  }

  // Identifiants uniques (garde-fou technique).
  const ids = new Set<string>();
  const annuaire = construireAnnuaire(famille);
  const compter = (id: string) => {
    if (ids.has(id)) erreur('famille', 'id_duplique', `Identifiant de personne dupliqué : ${id}.`);
    ids.add(id);
  };
  for (const id of collecterIds(input)) compter(id);

  // ── Patrimoine ──
  const montants: [Exclude<keyof typeof patrimoine, 'deduireForfaitFuneraire'>, string][] = [
    ['biensPropres', 'Biens propres'],
    ['biensCommuns', 'Biens communs / indivis'],
    ['dettesPropres', 'Dettes propres'],
    ['dettesCommunes', 'Dettes communes / indivises'],
    ['fraisFuneraires', 'Frais funéraires'],
  ];
  for (const [cle, libelle] of montants) {
    if (!estMontantValide(patrimoine[cle])) erreur('patrimoine', `montant_${cle}`, `${libelle} : le montant doit être un nombre positif ou nul.`);
  }
  if (!conjoint && (patrimoine.biensCommuns > 0 || patrimoine.dettesCommunes > 0)) {
    erreur('patrimoine', 'communs_sans_conjoint', 'Des biens ou dettes communs / indivis sont saisis alors qu’aucun conjoint, partenaire ou concubin n’est déclaré.');
  }
  if (patrimoine.deduireForfaitFuneraire && estMontantValide(patrimoine.fraisFuneraires) && patrimoine.fraisFuneraires !== bareme.fraisFunerairesForfait) {
    info(
      'patrimoine',
      'frais_funeraires_forfait',
      `Frais funéraires : leur montant réel est déduit pour le partage civil ; pour les droits de succession, une déduction forfaitaire de ${formatEuros(euros(bareme.fraisFunerairesForfait))} s’applique sans justificatif (CGI art. 775).`,
    );
  }

  // ── Donations ──
  for (const d of input.donations) {
    const fiche = annuaire.get(d.beneficiaireId);
    if (!fiche) erreur('patrimoine', 'donation_beneficiaire', 'Une donation vise un bénéficiaire inexistant.');
    if (!estMontantValide(d.montant) || d.montant === 0) erreur('patrimoine', 'donation_montant', 'Le montant d’une donation doit être strictement positif.');
    if (!estMontantValide(d.montantExonere) || d.montantExonere > d.montant) {
      erreur('patrimoine', 'donation_exoneree', 'La part exonérée d’une donation doit être comprise entre 0 et son montant.');
    }
    const date = parseDateIso(d.date);
    const deces = parseDateIso(input.dateDeces);
    if (!date) erreur('patrimoine', 'donation_date', 'La date d’une donation est invalide.');
    else if (deces && date > deces) erreur('patrimoine', 'donation_posterieure', 'Une donation ne peut pas être postérieure au décès.');
    else if (deces && !estDansLeDelai(d.date, input.dateDeces, bareme.rappelFiscalAnnees)) {
      info('patrimoine', 'donation_ancienne', `Donation de plus de ${bareme.rappelFiscalAnnees} ans : pas de rappel fiscal, mais elle reste prise en compte civilement (rapport, réserve).`);
    }
    if (fiche?.role === 'conjoint' && d.nature === 'avancement_de_part') {
      info('patrimoine', 'donation_conjoint', 'Le rapport des donations n’est calculé qu’entre descendants : la donation au conjoint est traitée comme imputée sur la quotité disponible.');
    }
  }

  // ── Assurance-vie ──
  for (const [i, c] of input.contratsAssuranceVie.entries()) {
    const nom = c.libelle.trim() || `Contrat n° ${i + 1}`;
    const montantsContrat: [number, string][] = [
      [c.capitalDeces, 'capital décès'],
      [c.primesAvant70, 'primes versées avant 70 ans'],
      [c.primesApres70, 'primes versées après 70 ans'],
    ];
    for (const [m, libelle] of montantsContrat) {
      if (!estMontantValide(m)) erreur('patrimoine', 'av_montant', `${nom} : le montant des ${libelle} doit être un nombre positif ou nul.`);
    }
    if (estMontantValide(c.capitalDeces) && c.capitalDeces === 0) erreur('patrimoine', 'av_capital', `${nom} : le capital décès doit être strictement positif.`);
    if (estAgeValide(defunt.age) && defunt.age < bareme.assuranceVie.ageCharniere && c.primesApres70 > 0) {
      erreur(
        'patrimoine',
        'av_primes_apres_70',
        `${nom} : le défunt est décédé à ${defunt.age} ans ; aucune prime n’a pu être versée après ses ${bareme.assuranceVie.ageCharniere} ans.`,
      );
    }
    if (c.beneficiaires.length === 0) {
      // Sans bénéficiaire désigné, le capital fait partie de la succession (C. assur. art. L132-11).
      erreur('patrimoine', 'av_sans_beneficiaire', `${nom} : désigner au moins un bénéficiaire. Sans bénéficiaire, le capital fait partie de la succession (C. assur. art. L132-11) : l’ajouter aux biens du défunt.`);
    }
    const vus = new Set<string>();
    let totalQuotes = 0;
    for (const b of c.beneficiaires) {
      const fiche = annuaire.get(b.personneId);
      if (!fiche) erreur('patrimoine', 'av_beneficiaire', `${nom} : un bénéficiaire désigné n’existe pas dans la famille saisie.`);
      else if (!fiche.vivant) {
        erreur(
          'patrimoine',
          'av_beneficiaire_predecede',
          `${nom} : ${fiche.personne.nom || 'un bénéficiaire'} est prédécédé(e). La représentation ne joue pas en assurance-vie : désigner le bénéficiaire suivant de la clause ou, à défaut, ajouter cette part du capital aux biens du défunt (C. assur. art. L132-11).`,
        );
      }
      if (vus.has(b.personneId)) erreur('patrimoine', 'av_beneficiaire_double', `${nom} : un même bénéficiaire est désigné deux fois.`);
      vus.add(b.personneId);
      if (!Number.isFinite(b.quotePartPourcent) || b.quotePartPourcent <= 0 || b.quotePartPourcent > 100) {
        erreur('patrimoine', 'av_quote_part', `${nom} : la quote-part de chaque bénéficiaire doit être comprise entre 0 et 100 %.`);
      } else totalQuotes += b.quotePartPourcent;
    }
    if (c.beneficiaires.length > 0 && Math.abs(totalQuotes - 100) > 0.005 && c.beneficiaires.every((b) => b.quotePartPourcent > 0 && b.quotePartPourcent <= 100)) {
      erreur('patrimoine', 'av_quotes_total', `${nom} : les quotes-parts des bénéficiaires totalisent ${formatPourcent(totalQuotes)} au lieu de 100 %.`);
    }
  }

  // ── Testament ──
  if (!defunt.testament && input.legs.length > 0) {
    avertissement('options', 'legs_sans_testament', 'Des legs sont saisis mais le défunt n’a pas de testament : ils sont ignorés.');
  }
  if (defunt.testament) {
    if (input.legs.length === 0) avertissement('options', 'testament_vide', 'Testament déclaré sans aucun legs saisi.');
    let totalFractions = 0;
    let nbQuotite = 0;
    for (const l of input.legs) {
      if (!annuaire.has(l.beneficiaireId)) erreur('options', 'legs_beneficiaire', 'Un legs vise un bénéficiaire inexistant.');
      if (l.type === 'fraction') {
        if (!Number.isInteger(l.numerateur) || !Number.isInteger(l.denominateur) || l.numerateur <= 0 || l.denominateur <= 0 || l.numerateur > l.denominateur) {
          erreur('options', 'legs_fraction', 'La fraction d’un legs doit être comprise entre 0 et 1 (ex. 1/3).');
        } else totalFractions += l.numerateur / l.denominateur;
      }
      if (l.type === 'montant' && (!estMontantValide(l.montant) || l.montant === 0)) {
        erreur('options', 'legs_montant', 'Le montant d’un legs doit être strictement positif.');
      }
      if (l.type === 'quotite_disponible') nbQuotite++;
    }
    if (totalFractions > 1 + 1e-9) erreur('options', 'legs_fractions_total', 'La somme des legs en fraction dépasse la totalité de la succession.');
    if (nbQuotite > 1) erreur('options', 'legs_quotite_multiple', 'La quotité disponible ne peut être léguée qu’une fois (utiliser des fractions pour la partager).');
  }

  return alertes;
}

function estAgeValide(age: number): boolean {
  return Number.isInteger(age) && age >= 0 && age <= AGE_MAX;
}

function formatPourcent(v: number): string {
  return `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 }).format(v)} %`;
}

function estMontantValide(m: number): boolean {
  return Number.isFinite(m) && m >= 0;
}

function collecterIds(input: SimulationInput): string[] {
  const f = input.famille;
  const ids: string[] = [];
  const parcourir = (l: readonly Descendant[]) => l.forEach((d) => (ids.push(d.id), parcourir(d.descendants)));
  if (f.conjoint) ids.push(f.conjoint.id);
  ids.push(f.pere.id, f.mere.id);
  parcourir(f.enfants);
  parcourir(f.freresSoeurs);
  f.grandsParents.forEach((g) => ids.push(g.id));
  f.tiers.forEach((t) => ids.push(t.id));
  return ids;
}
