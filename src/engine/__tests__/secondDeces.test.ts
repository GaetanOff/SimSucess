/**
 * Comparateur des options du conjoint, second décès compris — résultats calculés à la main.
 *
 * Barème en ligne directe (CGI art. 777, tableau I) : cumul des trois premières tranches pleines
 * (jusqu'à 15 932 €) = 1 380,75 € ; 20 % jusqu'à 552 324 €. Abattement de 100 000 € par enfant et par parent
 * (CGI art. 779 I) : chaque enfant dispose d'un nouvel abattement au décès du second parent.
 * Les droits sont arrondis à l'euro.
 */
import { describe, expect, it } from 'vitest';
import { comparerOptionsConjoint, construireSecondDeces, hypothesesSecondDecesParDefaut, simulerSecondDeces, type HypothesesSecondDeces } from '../secondDeces';
import { simuler } from '../simuler';
import type { OptionConjoint, SimulationInput } from '../types';
import { conjoint, descendant, donation, e, enfant, ligne, situation } from './fabrique';

const hypotheses = (h: Partial<HypothesesSecondDeces> = {}): HypothesesSecondDeces => ({ ...hypothesesSecondDecesParDefaut(), ...h });

/** Marié en communauté, 2 enfants communs, 600 000 € de biens communs, conjoint de 70 ans. */
const communaute = (modifier: (s: SimulationInput) => void = () => {}) =>
  situation((s) => {
    conjoint(s, 'marie', 70);
    s.famille.enfants = [enfant('A'), enfant('B')];
    s.patrimoine.biensCommuns = 600_000;
    modifier(s);
  });

const parOption = (input: SimulationInput, h: HypothesesSecondDeces = hypotheses()) => {
  const lignes = comparerOptionsConjoint(input, h);
  return (option: OptionConjoint) => {
    const l = lignes.find((x) => x.option === option);
    if (!l) throw new Error(`Option absente : ${option}`);
    return l;
  };
};

describe('Usufruit contre quart en pleine propriété — 2 enfants communs, conjoint de 70 ans', () => {
  /*
   * Premier décès : la communauté est partagée par moitié ; 300 000 € entrent dans la succession, 300 000 € restent
   * au conjoint (partNetteSurvivant).
   *
   * Usufruit de la totalité :
   *   1er décès : nue-propriété de 150 000 € par enfant, valorisée 60 % = 90 000 € < 100 000 € → 0 €.
   *   2nd décès : patrimoine du conjoint = 300 000 € (sa moitié de communauté) ; l'usufruit s'éteint sans droits
   *   (CGI art. 1133). 150 000 € par enfant → base 50 000 € → 1 380,75 + (50 000 − 15 932) × 20 % = 8 194,35
   *   → 8 194 € par enfant, 16 388 € au total.
   *   Net transmis aux enfants : 300 000 (nue-propriété devenue pleine propriété) + 300 000 − 16 388 = 583 612 €.
   *
   * 1/4 en pleine propriété :
   *   1er décès : conjoint 75 000 € ; 112 500 € par enfant → base 12 500 € →
   *   403,60 + 403,70 + (12 500 − 12 109) × 15 % = 865,95 → 866 € par enfant, 1 732 € au total.
   *   2nd décès : 300 000 + 75 000 = 375 000 € ; 187 500 € par enfant → base 87 500 € →
   *   1 380,75 + (87 500 − 15 932) × 20 % = 15 694,35 → 15 694 € par enfant, 31 388 € au total.
   *   Cumul : 33 120 €. Net transmis : 225 000 − 1 732 + 375 000 − 31 388 = 566 880 €.
   */
  const option = parOption(communaute());

  it('ouvre les deux options légales', () => {
    expect(comparerOptionsConjoint(communaute(), hypotheses()).map((l) => l.option)).toEqual(['usufruit_total', 'quart_pp']);
  });

  it('usufruit : aucun droit au premier décès, 16 388 € au second', () => {
    const u = option('usufruit_total');
    expect(u.valeurConjoint).toBe(e(120_000));
    expect(u.droitsPremier).toBe(0);
    expect(u.second.calculable).toBe(true);
    expect(u.second.patrimoine).toEqual({ propre: 0, partCommunaute: e(300_000), biensRecus: 0, total: e(300_000) });
    expect(ligne(u.second.resultat!, 'A').droits).toBe(e(8_194));
    expect(u.droitsSecond).toBe(e(16_388));
    expect(u.droitsCumules).toBe(e(16_388));
    expect(u.netEnfantsPremier).toBe(e(300_000));
    expect(u.netEnfantsSecond).toBe(e(283_612));
    expect(u.netEnfants).toBe(e(583_612));
  });

  it('quart en pleine propriété : 1 732 € au premier décès, 31 388 € au second', () => {
    const q = option('quart_pp');
    expect(q.valeurConjoint).toBe(e(75_000));
    expect(q.droitsPremier).toBe(e(1_732));
    expect(q.second.patrimoine).toEqual({ propre: 0, partCommunaute: e(300_000), biensRecus: e(75_000), total: e(375_000) });
    expect(ligne(q.second.resultat!, 'A').droits).toBe(e(15_694));
    expect(q.droitsSecond).toBe(e(31_388));
    expect(q.droitsCumules).toBe(e(33_120));
    expect(q.netEnfantsPremier).toBe(e(223_268));
    expect(q.netEnfantsSecond).toBe(e(343_612));
    expect(q.netEnfants).toBe(e(566_880));
  });

  it('la différence de net transmis égale la différence de droits cumulés quand tout le patrimoine est transmis', () => {
    expect(option('usufruit_total').netEnfants - option('quart_pp').netEnfants).toBe(option('quart_pp').droitsCumules - option('usufruit_total').droitsCumules);
  });

  it('ajoute le patrimoine propre du conjoint', () => {
    /*
     * Patrimoine propre de 100 000 €.
     * Usufruit : 400 000 € → 200 000 € par enfant → base 100 000 € → 1 380,75 + 84 068 × 20 % = 18 194,35 → 18 194 €, soit 36 388 €.
     * Quart : 475 000 € → 237 500 € par enfant → base 137 500 € → 1 380,75 + 121 568 × 20 % = 25 694,35 → 25 694 €,
     * soit 51 388 € ; cumul 1 732 + 51 388 = 53 120 €.
     */
    const o = parOption(communaute(), hypotheses({ patrimoinePropre: 100_000 }));
    expect(o('usufruit_total').droitsSecond).toBe(e(36_388));
    expect(o('quart_pp').droitsCumules).toBe(e(53_120));
  });

  it('peut exclure les biens reçus au premier décès (supposés consommés)', () => {
    // Quart : seule la moitié de communauté reste, 300 000 € → 16 388 € ; les 75 000 € reçus ne sont pas transmis.
    const q = parOption(communaute(), hypotheses({ inclureBiensRecus: false }))('quart_pp');
    expect(q.second.patrimoine.biensRecus).toBe(0);
    expect(q.droitsSecond).toBe(e(16_388));
    expect(q.netEnfants).toBe(e(223_268 + 283_612));
  });

  it('peut exclure la part de communauté', () => {
    const u = parOption(communaute(), hypotheses({ inclurePartCommunaute: false }))('usufruit_total');
    expect(u.second.calculable).toBe(true);
    expect(u.second.patrimoine.total).toBe(0);
    expect(u.droitsSecond).toBe(0);
  });

  it('ne modifie pas la situation d’entrée', () => {
    const input = communaute();
    const copie = structuredClone(input);
    comparerOptionsConjoint(input, hypotheses({ patrimoinePropre: 50_000 }));
    expect(input).toEqual(copie);
  });
});

describe('Délai entre les décès et rappel des donations du conjoint (CGI art. 784)', () => {
  /*
   * Usufruit, patrimoine propre de 100 000 € : le conjoint laisse 400 000 €. Il a donné 100 000 € à A le 1er mars 2022.
   * Rapport civil : masse 500 000 €, 250 000 € par enfant ; A prend 150 000 €, B 250 000 €.
   *
   * Délai de 10 ans (second décès le 29/09/2036) : la donation a moins de 15 ans, elle est rappelée et a consommé
   * l'abattement de A. A : base 150 000 € → 1 380,75 + 134 068 × 20 % = 28 194,35 → 28 194 € ;
   * B : 250 000 − 100 000 = 150 000 € → 28 194 €. Total 56 388 €.
   *
   * Délai de 15 ans (second décès le 29/09/2041) : la donation n'est plus rappelée.
   * A : base 50 000 € → 8 194 € ; B : 28 194 €. Total 36 388 €.
   */
  const h = (delaiAnnees: number) =>
    hypotheses({ patrimoinePropre: 100_000, delaiAnnees, donationsConjoint: [donation('A', 100_000, '2022-03-01')] });
  const secondDeces = (delaiAnnees: number) => {
    const input = communaute((s) => (s.optionConjoint = 'usufruit_total'));
    return simulerSecondDeces(input, simuler(input), h(delaiAnnees));
  };

  it('date le second décès du premier augmenté du délai', () => {
    expect(secondDeces(10).dateDeces).toBe('2036-09-29');
    expect(secondDeces(0).dateDeces).toBe('2026-09-29');
  });

  it('rappelle la donation de moins de 15 ans', () => {
    const s = secondDeces(10);
    expect(ligne(s.resultat!, 'A').donationsRappelees).toBe(e(100_000));
    expect(ligne(s.resultat!, 'A').valeurRecue).toBe(e(150_000));
    expect(ligne(s.resultat!, 'A').droits).toBe(e(28_194));
    expect(ligne(s.resultat!, 'B').droits).toBe(e(28_194));
    expect(s.droits).toBe(e(56_388));
    expect(s.netEnfants).toBe(e(400_000 - 56_388));
  });

  it('ne rappelle plus la donation au-delà de 15 ans', () => {
    const s = secondDeces(15);
    expect(ligne(s.resultat!, 'A').donationsRappelees).toBe(0);
    expect(ligne(s.resultat!, 'A').droits).toBe(e(8_194));
    expect(s.droits).toBe(e(36_388));
  });

  it('signale que le barème actuel est appliqué à un décès futur', () => {
    expect(secondDeces(10).alertes.map((a) => a.code)).toContain('second_deces_bareme');
    expect(secondDeces(0).alertes.map((a) => a.code)).not.toContain('second_deces_bareme');
    expect(secondDeces(10).resultat!.alertes.map((a) => a.code)).toContain('millesime_bareme');
  });

  it('refuse un délai négatif ou non entier', () => {
    for (const delai of [-1, 2.5]) {
      const s = secondDeces(delai);
      expect(s.calculable).toBe(false);
      expect(s.alertes.find((a) => a.code === 'second_deces_delai')?.niveau).toBe('erreur');
    }
  });

  it('relaie les erreurs de saisie des donations du conjoint', () => {
    const input = communaute((s) => (s.optionConjoint = 'usufruit_total'));
    const s = simulerSecondDeces(input, simuler(input), hypotheses({ donationsConjoint: [donation('A', 100_000, '2030-01-01')] }));
    expect(s.calculable).toBe(false);
    expect(s.alertes.find((a) => a.niveau === 'erreur')?.message).toMatch(/^Second décès \(donations du conjoint\) : Une donation ne peut pas être postérieure au décès/);
  });

  it('ignore une donation qui ne vise pas un descendant commun', () => {
    const input = communaute((s) => (s.optionConjoint = 'usufruit_total'));
    const s = simulerSecondDeces(input, simuler(input), hypotheses({ donationsConjoint: [donation('Conjoint', 10_000, '2020-01-01')] }));
    expect(s.input!.donations).toEqual([]);
    expect(s.alertes.map((a) => a.code)).toContain('second_deces_donation_ignoree');
  });
});

describe('Famille recomposée : l’enfant non commun n’hérite pas du conjoint', () => {
  /*
   * A (commun) et D (non commun), conjoint de 65 ans ; 300 000 € propres et 400 000 € communs.
   * Actif net : 300 000 + 200 000 = 500 000 €. Option imposée : 1/4 en pleine propriété = 125 000 €.
   * 1er décès : 187 500 € par enfant → base 87 500 € → 15 694 € chacun, 31 388 € au total.
   * 2nd décès : 200 000 (communauté) + 125 000 = 325 000 €, recueillis par A seul → base 225 000 € →
   * 1 380,75 + 209 068 × 20 % = 43 194,35 → 43 194 €. Cumul : 74 582 €.
   */
  const input = situation((s) => {
    conjoint(s, 'marie', 65);
    s.famille.enfants = [enfant('A'), enfant('D', { commun: false })];
    s.patrimoine.biensPropres = 300_000;
    s.patrimoine.biensCommuns = 400_000;
  });
  const [q] = comparerOptionsConjoint(input, hypotheses());

  it('ne retient que l’enfant commun au second décès', () => {
    expect(q!.option).toBe('quart_pp');
    expect(q!.second.input!.famille.enfants.map((x) => x.id)).toEqual(['A']);
    expect(q!.second.resultat!.heritiers.map((h) => h.personneId)).toEqual(['A']);
  });

  it('chiffre les deux décès', () => {
    expect(q!.droitsPremier).toBe(e(31_388));
    expect(q!.second.patrimoine.total).toBe(e(325_000));
    expect(q!.droitsSecond).toBe(e(43_194));
    expect(q!.droitsCumules).toBe(e(74_582));
    expect(q!.netEnfants).toBe(e(375_000 - 31_388 + 325_000 - 43_194));
  });

  it('le signale', () => {
    const alerte = q!.second.alertes.find((a) => a.code === 'second_deces_enfant_non_commun');
    expect(alerte?.niveau).toBe('avertissement');
    expect(alerte?.message).toMatch(/^D n’est pas issu\(e\) du conjoint survivant/);
  });

  it('ne chiffre pas le second décès sans enfant commun', () => {
    const sansCommun = situation((s) => {
      conjoint(s, 'marie', 65);
      s.famille.enfants = [enfant('D', { commun: false })];
      s.defunt.donationDernierVivant = true;
      s.patrimoine.biensPropres = 300_000;
    });
    const lignes = comparerOptionsConjoint(sansCommun, hypotheses());
    expect(lignes).toHaveLength(3);
    for (const l of lignes) {
      expect(l.second.calculable).toBe(false);
      expect(l.droitsSecond).toBe(0);
      expect(l.second.alertes.map((a) => a.code)).toContain('second_deces_sans_enfant_commun');
    }
  });
});

describe('Donation au dernier vivant : les trois options de l’art. 1094-1', () => {
  /*
   * Même famille (communauté de 600 000 €, 2 enfants communs, conjoint de 70 ans), donation au dernier vivant.
   * Usufruit total : comme ci-dessus, 0 + 16 388 = 16 388 €.
   * 1/4 PP + 3/4 US : conjoint 75 000 € en PP ; chaque enfant reçoit la nue-propriété de 112 500 €, valorisée
   *   67 500 € → 0 €. 2nd décès : 375 000 € → 31 388 €. Cumul 31 388 €.
   * Quotité disponible (1/3) : conjoint 100 000 € ; 100 000 € par enfant → base 0 → 0 €.
   *   2nd décès : 400 000 € → 200 000 € par enfant → 18 194 € chacun, 36 388 €. Cumul 36 388 €.
   */
  const option = parOption(communaute((s) => (s.defunt.donationDernierVivant = true)));

  it('chiffre chaque option', () => {
    expect([option('usufruit_total').droitsCumules, option('quart_pp_trois_quarts_us').droitsCumules, option('quotite_disponible_pp').droitsCumules]).toEqual([
      e(16_388),
      e(31_388),
      e(36_388),
    ]);
    expect(option('quart_pp_trois_quarts_us').droitsPremier).toBe(0);
    expect(option('quart_pp_trois_quarts_us').second.patrimoine.biensRecus).toBe(e(75_000));
    expect(option('quotite_disponible_pp').second.patrimoine.biensRecus).toBe(e(100_000));
    // Toute la valeur finit chez les enfants : 600 000 € moins les droits cumulés.
    for (const o of ['usufruit_total', 'quart_pp_trois_quarts_us', 'quotite_disponible_pp'] as const) {
      expect(option(o).netEnfants).toBe(e(600_000) - option(o).droitsCumules);
    }
  });
});

describe('Construction de la situation du second décès', () => {
  it('reprend la représentation d’un enfant commun prédécédé', () => {
    const input = communaute((s) => {
      s.famille.enfants = [enfant('A'), enfant('B', { vivant: false, descendants: [descendant('B1'), descendant('B2')] })];
      s.optionConjoint = 'usufruit_total';
    });
    const s = simulerSecondDeces(input, simuler(input), hypotheses());
    expect(s.resultat!.heritiers.map((h) => [h.personneId, h.valeurRecue])).toEqual([
      ['A', e(150_000)],
      ['B1', e(75_000)],
      ['B2', e(75_000)],
    ]);
  });

  it('reporte en dette une part de communauté négative', () => {
    // Communauté : 100 000 € de biens, 200 000 € de dettes → part nette du survivant : −50 000 €.
    const input = situation((s) => {
      conjoint(s, 'marie', 70);
      s.famille.enfants = [enfant('A')];
      s.patrimoine.biensPropres = 500_000;
      s.patrimoine.biensCommuns = 100_000;
      s.patrimoine.dettesCommunes = 200_000;
      s.optionConjoint = 'usufruit_total';
    });
    const c = construireSecondDeces(input, simuler(input), hypotheses({ patrimoinePropre: 80_000 }));
    expect(c.patrimoine.partCommunaute).toBe(e(-50_000));
    expect(c.input!.patrimoine).toMatchObject({ biensPropres: 80_000, dettesPropres: 50_000 });
  });

  it('reprend les frais funéraires du premier décès', () => {
    const input = communaute((s) => {
      s.patrimoine.fraisFuneraires = 4_000;
      s.patrimoine.deduireForfaitFuneraire = true;
    });
    const c = construireSecondDeces(input, simuler(input), hypotheses());
    expect(c.input!.patrimoine).toMatchObject({ fraisFuneraires: 4_000, deduireForfaitFuneraire: true });
  });

  it('n’a pas d’objet sans conjoint marié', () => {
    const input = situation((s) => {
      conjoint(s, 'pacse', 70);
      s.famille.enfants = [enfant('A')];
      s.patrimoine.biensPropres = 100_000;
    });
    expect(comparerOptionsConjoint(input, hypotheses())).toEqual([]);
    expect(simulerSecondDeces(input, simuler(input), hypotheses()).calculable).toBe(false);
  });
});
