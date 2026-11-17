import type { Bareme } from './config/bareme-2026';
import { Fraction } from './fraction';
import { appliquerFraction, euros, formatEuros } from './money';
import { construireSouches } from './souches';
import type { Alerte, Enfant, Etape, Liquidation, SimulationInput } from './types';

/**
 * Liquidation du régime matrimonial (ou de l'indivision) puis détermination de l'actif net successoral.
 *
 * - Communauté réduite aux acquêts (C. civ. art. 1401 et s.) : la communauté est partagée par moitié
 *   (art. 1475) ; la moitié du défunt entre dans la succession avec ses biens propres.
 * - Communauté universelle (art. 1526) : même partage par moitié, sauf clause d'attribution intégrale
 *   au survivant (art. 1524) — la communauté revient alors entièrement au conjoint, hors succession.
 * - Séparation de biens (art. 1536 et s.), PACS (art. 515-5-1) et concubinage : les biens indivis
 *   entrent dans la succession à hauteur de la quote-part du défunt (art. 815 et s.).
 * - Frais funéraires : déduits pour leur montant réel au plan civil ; au plan fiscal, déduction forfaitaire
 *   de 1 500 € acquise sans justificatif (CGI art. 775), limitée à l'actif disponible.
 */
export function liquider(
  input: SimulationInput,
  bareme: Bareme,
): { liquidation: Liquidation; etape: Etape; alertes: Alerte[] } {
  const { defunt, patrimoine, famille } = input;
  const alertes: Alerte[] = [];
  const conjoint = famille.conjoint;
  const lignes: Etape['lignes'] = [];
  const articles: string[] = [];

  let regimeApplique: Liquidation['regimeApplique'];
  let fractionDefunt: Fraction;

  if (!conjoint) {
    regimeApplique = 'aucun';
    fractionDefunt = Fraction.UN;
  } else if (conjoint.statut === 'marie' && defunt.regime === 'communaute_reduite_aux_acquets') {
    regimeApplique = 'communaute';
    fractionDefunt = Fraction.fromTuple(bareme.civil.partCommunauteConjoint);
    articles.push('C. civ. art. 1401', 'C. civ. art. 1475');
    lignes.push({ texte: 'Communauté réduite aux acquêts : la communauté est partagée par moitié entre le conjoint et la succession.' });
  } else if (conjoint.statut === 'marie' && defunt.regime === 'communaute_universelle') {
    if (defunt.clauseAttributionIntegrale) {
      regimeApplique = 'attribution_integrale';
      fractionDefunt = Fraction.ZERO;
      articles.push('C. civ. art. 1524', 'C. civ. art. 1526', 'C. civ. art. 1527');
      lignes.push({
        texte: 'Communauté universelle avec clause d’attribution intégrale : la totalité de la communauté revient au conjoint survivant, hors succession.',
      });
      // Seuls comptent les enfants non communs venant à la succession (vivants ou représentés).
      if (construireSouches(famille.enfants).some((s) => !(s.personne as Enfant).commun)) {
        alertes.push({
          niveau: 'avertissement',
          code: 'action_en_retranchement',
          message:
            'Présence d’un enfant non commun : il peut exercer l’action en retranchement contre l’avantage matrimonial (C. civ. art. 1527 al. 2). Cette action n’est pas calculée.',
          articles: ['C. civ. art. 1527'],
          etape: 'defunt',
        });
      }
    } else {
      regimeApplique = 'communaute';
      fractionDefunt = Fraction.fromTuple(bareme.civil.partCommunauteConjoint);
      articles.push('C. civ. art. 1526', 'C. civ. art. 1475');
      lignes.push({ texte: 'Communauté universelle sans clause d’attribution intégrale : partage par moitié.' });
    }
  } else {
    regimeApplique = 'indivision';
    fractionDefunt = Fraction.of(Math.round(defunt.quotePartIndivisPourcent * 100), 10_000);
    articles.push('C. civ. art. 815');
    if (conjoint.statut === 'marie') articles.push('C. civ. art. 1538');
    if (conjoint.statut === 'pacse') articles.push('C. civ. art. 515-5-1');
    lignes.push({
      texte: `Biens indivis : la succession recueille la quote-part du défunt, soit ${defunt.quotePartIndivisPourcent} %.`,
    });
  }

  const biensPropres = euros(patrimoine.biensPropres);
  const biensCommuns = euros(patrimoine.biensCommuns);
  const dettesPropres = euros(patrimoine.dettesPropres);
  const dettesCommunes = euros(patrimoine.dettesCommunes);
  const partBiensCommuns = appliquerFraction(biensCommuns, fractionDefunt);
  const partDettesCommunes = appliquerFraction(dettesCommunes, fractionDefunt);
  const fraisFunerairesDeduits = euros(patrimoine.fraisFuneraires);

  const actifBrut = biensPropres + partBiensCommuns;
  const passif = dettesPropres + partDettesCommunes + fraisFunerairesDeduits;
  const actifNet = actifBrut - passif;
  const fraisFunerairesFiscaux = patrimoine.deduireForfaitFuneraire
    ? Math.min(euros(bareme.fraisFunerairesForfait), Math.max(0, actifBrut - dettesPropres - partDettesCommunes))
    : 0;
  const actifNetFiscal = actifBrut - dettesPropres - partDettesCommunes - fraisFunerairesFiscaux;
  const partNetteSurvivant = biensCommuns - dettesCommunes - (partBiensCommuns - partDettesCommunes);

  if (regimeApplique !== 'aucun') {
    lignes.push(
      { libelle: 'Biens communs / indivis', montant: biensCommuns },
      { libelle: 'Dettes communes / indivises', montant: -dettesCommunes },
      { libelle: `Part nette revenant au survivant (hors succession)`, montant: partNetteSurvivant },
      { libelle: `Part des biens communs / indivis entrant dans la succession (${fractionDefunt.toString()})`, montant: partBiensCommuns },
    );
  }
  lignes.push(
    { libelle: 'Biens propres du défunt', montant: biensPropres },
    { libelle: 'Actif successoral brut', montant: actifBrut },
    { libelle: 'Dettes propres', montant: -dettesPropres },
  );
  if (partDettesCommunes) lignes.push({ libelle: 'Part des dettes communes / indivises', montant: -partDettesCommunes });
  if (fraisFunerairesDeduits > 0) {
    articles.push('C. civ. art. 806');
    lignes.push({ libelle: 'Frais funéraires (montant réel)', montant: -fraisFunerairesDeduits });
  }
  lignes.push({ libelle: 'Actif net successoral', montant: actifNet });
  if (actifNetFiscal !== actifNet) {
    articles.push('CGI art. 775');
    lignes.push({
      libelle: `Actif net fiscal (frais funéraires au forfait de ${formatEuros(euros(bareme.fraisFunerairesForfait))}, CGI art. 775)`,
      montant: actifNetFiscal,
    });
  }

  // Communauté universelle avec attribution intégrale et aucun bien propre : rien n'entre dans la succession,
  // ce n'est pas une succession déficitaire (les frais funéraires sont supportés par le conjoint attributaire).
  const successionVide = regimeApplique === 'attribution_integrale' && biensPropres === 0 && dettesPropres === 0;
  if (successionVide && fraisFunerairesDeduits > 0) {
    alertes.push({
      niveau: 'info',
      code: 'frais_funeraires_attributaire',
      message: 'Aucun bien n’entre dans la succession : les frais funéraires restent à la charge du conjoint attributaire de la communauté.',
      articles: ['C. civ. art. 1524'],
      etape: 'patrimoine',
    });
  } else if (passif > 0 && passif >= actifBrut) {
    alertes.push({
      niveau: 'avertissement',
      code: 'succession_deficitaire',
      message:
        'Le passif est supérieur ou égal à l’actif : la succession est déficitaire. Les héritiers peuvent y renoncer ou l’accepter à concurrence de l’actif net (C. civ. art. 768 et 791).',
      articles: ['C. civ. art. 768', 'C. civ. art. 791'],
      etape: 'patrimoine',
    });
  }

  const liquidation: Liquidation = {
    regimeApplique,
    fractionDefunt,
    biensPropres,
    partBiensCommuns,
    dettesPropres,
    partDettesCommunes,
    fraisFunerairesDeduits,
    fraisFunerairesFiscaux,
    partNetteSurvivant,
    actifBrut,
    passif,
    actifNet,
    actifNetFiscal,
  };

  return {
    liquidation,
    etape: { id: 'liquidation', titre: 'Liquidation du régime et actif net successoral', articles, lignes },
    alertes,
  };
}
