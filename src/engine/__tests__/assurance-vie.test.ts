import { describe, expect, it } from 'vitest';
import { ventilerContrat } from '../assuranceVie';
import { simuler } from '../simuler';
import type { Resultat, SimulationInput } from '../types';
import { conjoint, contrat, descendant, e, enfant, frereSoeur, ligne, situation } from './fabrique';

/*
 * Assurance-vie. Barème vérifié le 18/11/2026 sur Légifrance (CGI art. 990 I et 757 B, versions du 11 mars 2023)
 * et le BOFiP (BOI-TCAS-AUT-60, BOI-ENR-DMTG-10-10-20-20). Tous les attendus sont calculés à la main.
 * Le défunt a 75 ans (valeur par défaut) : des primes ont pu être versées après ses 70 ans.
 */

const codes = (res: Resultat, niveau: string) => res.alertes.filter((a) => a.niveau === niveau).map((a) => a.code);
const av = (res: Resultat, id: string) => {
  const d = ligne(res, id).assuranceVie;
  if (!d) throw new Error(`Pas d’assurance-vie pour ${id}`);
  return d;
};
const tiers = (id: string, lien: 'non_parent' | 'parent_jusqu_au_4e_degre' = 'non_parent') => ({ id, nom: id, lien, handicap: false });

describe('Prélèvement de CGI art. 990 I (primes versées avant 70 ans)', () => {
  it('applique un abattement de 152 500 € par bénéficiaire, tous contrats confondus, sans toucher à la succession', () => {
    /*
     * Contrat 1 : capital 100 000 € → A. Contrat 2 : capital 300 000 € → A 50 %, T 50 %.
     * A : 100 000 + 150 000 = 250 000 € ; part taxable 250 000 − 152 500 = 97 500 € ; prélèvement 20 % = 19 500 €.
     * T : 150 000 € ≤ 152 500 € → part taxable nulle, aucun prélèvement.
     * Succession : 50 000 € à A, sous l'abattement de 100 000 € → 0 € de droits.
     */
    const res = simuler(
      situation((s) => {
        s.famille.enfants = [enfant('A')];
        s.famille.tiers = [tiers('T')];
        s.patrimoine.biensPropres = 50_000;
        s.contratsAssuranceVie = [
          contrat('C1', { capital: 100_000, avant70: 80_000 }, [['A', 100]]),
          contrat('C2', { capital: 300_000, avant70: 250_000 }, [
            ['A', 50],
            ['T', 50],
          ]),
        ];
      }),
    );
    expect(res.valide).toBe(true);
    // Hors succession : ni l'actif net, ni la masse de calcul de la réserve, ni le partage ne changent.
    expect(res.liquidation?.actifNet).toBe(e(50_000));
    expect(res.reserve?.masseDeCalcul).toBe(e(50_000));
    expect(res.masseDevolue).toBe(e(50_000));

    expect(av(res, 'A')).toMatchObject({ capital: e(250_000), capital990I: e(250_000), abattement990I: e(152_500), baseTaxable990I: e(97_500), prelevement990I: e(19_500) });
    expect(av(res, 'T')).toMatchObject({ capital: e(150_000), abattement990I: e(150_000), baseTaxable990I: 0, prelevement990I: 0 });
    expect(ligne(res, 'A').droits).toBe(0);
    expect(ligne(res, 'A').totalDu).toBe(e(19_500));
    expect(ligne(res, 'A').netPercu).toBe(e(50_000 + 250_000 - 19_500));
    expect(ligne(res, 'T').partCivile).toBe('aucune part successorale');
    expect(ligne(res, 'T').netPercu).toBe(e(150_000));
    expect(res.totalPrelevements).toBe(e(19_500));
    expect(res.totalDroits).toBe(e(19_500));
    expect(res.totalCapitauxAssuranceVie).toBe(e(400_000));

    // Une étape de détail par bénéficiaire ; pas d'étape « droits de succession » pour qui ne reçoit que du 990 I.
    const ids = res.etapes.map((et) => et.id);
    expect(ids).toEqual(expect.arrayContaining(['assurance-vie', 'assurance-vie-A', 'assurance-vie-T', 'fiscalite-A']));
    expect(ids).not.toContain('fiscalite-T');
    expect(codes(res, 'info')).toContain('assurance_vie_hors_succession');
  });

  it('taxe à 31,25 % la fraction de la part taxable excédant 700 000 € (exemple du BOI-TCAS-AUT-60)', () => {
    /*
     * Valeur de rachat 2 300 000 € au profit d'un neveu, prime versée avant 70 ans.
     * Part taxable : 2 300 000 − 152 500 = 2 147 500 €.
     * Prélèvement : 700 000 × 20 % + 1 447 500 × 31,25 % = 140 000 + 452 343,75 = 592 343,75 → 592 344 €.
     */
    const res = simuler(
      situation((s) => {
        s.famille.freresSoeurs = [frereSoeur('F', { descendants: [descendant('N')] })];
        s.patrimoine.biensPropres = 10_000;
        s.contratsAssuranceVie = [contrat('C', { capital: 2_300_000, avant70: 2_000_000 }, [['N', 100]])];
      }),
    );
    const d = av(res, 'N');
    expect(d.baseTaxable990I).toBe(e(2_147_500));
    expect(d.tranches990I.map((t) => [t.tauxPourcent, t.base, t.droits])).toEqual([
      [20, e(700_000), e(140_000)],
      [31.25, e(1_447_500), e(452_343.75)],
    ]);
    expect(d.prelevement990I).toBe(e(592_344));
    expect(ligne(res, 'N').droits).toBe(0);
  });
});

describe('Primes versées après 70 ans — CGI art. 757 B', () => {
  it('soumet aux droits de succession les primes au-delà de 30 500 €, selon le lien de parenté ; les produits sont exonérés', () => {
    /*
     * Prime de 100 000 € versée après 70 ans, capital de 110 000 € au profit d'un ami (non-parent).
     * Primes taxables : 100 000 − 30 500 = 69 500 € (les 10 000 € de produits sont exonérés, aucun prélèvement 990 I).
     * Droits : (69 500 − 1 594) × 60 % = 67 906 × 60 % = 40 743,60 → 40 744 €.
     */
    const res = simuler(
      situation((s) => {
        s.famille.enfants = [enfant('A')];
        s.famille.tiers = [tiers('T')];
        s.patrimoine.biensPropres = 20_000;
        s.contratsAssuranceVie = [contrat('C', { capital: 110_000, apres70: 100_000 }, [['T', 100]])];
      }),
    );
    expect(av(res, 'T')).toMatchObject({
      capital990I: 0,
      prelevement990I: 0,
      primesApres70: e(100_000),
      abattement757B: e(30_500),
      taxable757B: e(69_500),
      produitsExoneres: e(10_000),
    });
    const t = ligne(res, 'T');
    expect(t.abattementApplique).toBe(e(1_594));
    expect(t.baseTaxable).toBe(e(67_906));
    expect(t.droits).toBe(e(40_744));
    expect(t.netPercu).toBe(e(110_000 - 40_744));
    expect(res.etapes.map((et) => et.id)).toContain('fiscalite-T');
    // L'enfant hérite seul de la succession : la clause bénéficiaire ne change rien au partage.
    expect(ligne(res, 'A').valeurRecue).toBe(e(20_000));
  });

  it('limite l’assiette au capital versé quand le contrat est en perte (BOI-ENR-DMTG-10-10-20-20 § 190)', () => {
    /*
     * Prime de 100 000 € après 70 ans, capital de 80 000 € : assiette limitée à 80 000 €.
     * Primes taxables : 80 000 − 30 500 = 49 500 € ; droits : (49 500 − 1 594) × 60 % = 28 743,60 → 28 744 €.
     */
    const res = simuler(
      situation((s) => {
        s.famille.enfants = [enfant('A')];
        s.famille.tiers = [tiers('T')];
        s.contratsAssuranceVie = [contrat('C', { capital: 80_000, apres70: 100_000 }, [['T', 100]])];
      }),
    );
    expect(av(res, 'T')).toMatchObject({ primesApres70: e(80_000), taxable757B: e(49_500), produitsExoneres: 0 });
    expect(ligne(res, 'T').droits).toBe(e(28_744));
  });

  it('ventile un contrat mixte au prorata des primes, en limitant les primes de l’art. 757 B au capital restant', () => {
    // Primes 100 000 € avant et 100 000 € après 70 ans. Capital 300 000 € : 150 000 € au 990 I, 100 000 € au 757 B, 50 000 € de produits exonérés.
    expect(ventilerContrat(contrat('C', { capital: 300_000, avant70: 100_000, apres70: 100_000 }, []))).toMatchObject({
      capital990I: e(150_000),
      primes757B: e(100_000),
      produitsExoneres: e(50_000),
      mixte: true,
    });
    // Capital 150 000 € (perte) : 75 000 € au 990 I, primes du 757 B limitées aux 75 000 € restants.
    expect(ventilerContrat(contrat('C', { capital: 150_000, avant70: 100_000, apres70: 100_000 }, []))).toMatchObject({
      capital990I: e(75_000),
      primes757B: e(75_000),
      produitsExoneres: 0,
    });
    const res = simuler(
      situation((s) => {
        s.famille.enfants = [enfant('A')];
        s.contratsAssuranceVie = [contrat('C', { capital: 300_000, avant70: 100_000, apres70: 100_000 }, [['A', 100]])];
      }),
    );
    expect(codes(res, 'info')).toContain('assurance_vie_contrat_mixte');
  });
});

describe('Cumul de l’assurance-vie avec la succession', () => {
  it('ajoute les primes de l’art. 757 B à la part successorale, sous un seul abattement, et totalise droits et prélèvement', () => {
    /*
     * Enfant unique, succession de 300 000 €.
     * Contrat 1 : prime 130 500 € après 70 ans, capital 140 000 € → primes taxables 130 500 − 30 500 = 100 000 €.
     * Contrat 2 : prime 200 000 € avant 70 ans, capital 252 500 € → prélèvement (252 500 − 152 500) × 20 % = 20 000 €.
     * Droits de succession : assiette 300 000 + 100 000 = 400 000 € ; abattement 100 000 € ; base 300 000 € :
     *   8 072 × 5 % + 4 037 × 10 % + 3 823 × 15 % = 1 380,75 € ; (300 000 − 15 932) × 20 % = 56 813,60 €
     *   → 58 194,35 → 58 194 € (sans l'assurance-vie : 38 194 €).
     * Total dû : 58 194 + 20 000 = 78 194 €. Net : 300 000 + 140 000 + 252 500 − 78 194 = 614 306 €.
     */
    const res = simuler(
      situation((s) => {
        s.famille.enfants = [enfant('A')];
        s.patrimoine.biensPropres = 300_000;
        s.contratsAssuranceVie = [
          contrat('C1', { capital: 140_000, apres70: 130_500 }, [['A', 100]]),
          contrat('C2', { capital: 252_500, avant70: 200_000 }, [['A', 100]]),
        ];
      }),
    );
    const a = ligne(res, 'A');
    expect(a.valeurRecue).toBe(e(300_000));
    expect(av(res, 'A')).toMatchObject({ taxable757B: e(100_000), prelevement990I: e(20_000), capital: e(392_500) });
    expect(a.baseTaxable).toBe(e(300_000));
    expect(a.droits).toBe(e(58_194));
    expect(a.totalDu).toBe(e(78_194));
    expect(a.valeurTotale).toBe(e(692_500));
    expect(a.netPercu).toBe(e(614_306));
    expect(res.totalDroitsSuccession).toBe(e(58_194));
    expect(res.totalPrelevements).toBe(e(20_000));
    expect(res.totalDroits).toBe(e(78_194));
    expect(res.totalNet).toBe(e(614_306));
    expect(res.masseDevolue).toBe(e(300_000));
  });

  it('liquide à part les primes reçues par un représentant, sous son abattement personnel (BOI-ENR-DMTG-10-10-20-20 § 250)', () => {
    /*
     * Petit-enfant PA venant par représentation de son père A, prédécédé : succession de 200 000 €.
     * Part successorale : abattement de l'enfant représenté (100 000 €) ; base 100 000 € →
     *   1 380,75 + (100 000 − 15 932) × 20 % = 18 194,35 → 18 194 €.
     * Assurance-vie : prime de 50 000 € après 70 ans → 19 500 € taxables, sous l'abattement de 1 594 € (art. 788 IV) :
     *   base 17 906 € → 1 380,75 + (17 906 − 15 932) × 20 % = 1 775,55 → 1 776 €.
     * Total : 18 194 + 1 776 = 19 970 €.
     */
    const res = simuler(
      situation((s) => {
        s.famille.enfants = [enfant('A', { vivant: false, descendants: [descendant('PA')] })];
        s.patrimoine.biensPropres = 200_000;
        s.contratsAssuranceVie = [contrat('C', { capital: 50_000, apres70: 50_000 }, [['PA', 100]])];
      }),
    );
    const pa = ligne(res, 'PA');
    expect(pa.abattementApplique).toBe(e(100_000 + 1_594));
    expect(pa.droits).toBe(e(19_970));
    expect(codes(res, 'info')).toContain('representant_assurance_vie');
  });
});

describe('Bénéficiaires exonérés', () => {
  it('exonère le conjoint et l’écarte de la répartition de l’abattement de 30 500 € (exemple du BOI-ENR-DMTG-10-10-20-20 § 220)', () => {
    /*
     * Primes versées après 70 ans : 60 000 € au fils, 40 000 € à l'épouse, 70 000 € à la fille.
     * Épouse exonérée : abattement réparti sur 130 000 € de primes taxables.
     *   Fils : 30 500 × 60 000 / 130 000 = 14 076,92 € → 45 923,08 € taxables.
     *   Fille : 30 500 − 14 076,92 = 16 423,08 € → 53 576,92 € taxables (BOFiP, arrondis : 14 077 et 16 423 €).
     * Chacun reste sous l'abattement de 100 000 € : 0 € de droits.
     * L'épouse reçoit aussi 500 000 € d'un contrat alimenté avant 70 ans : exonérée du prélèvement (sinon 69 500 €).
     */
    const res = simuler(
      situation((s) => {
        conjoint(s, 'marie', 72);
        s.famille.enfants = [enfant('A'), enfant('B')];
        s.contratsAssuranceVie = [
          contrat('C1', { capital: 66_000, apres70: 60_000 }, [['A', 100]]),
          contrat('C2', { capital: 42_000, apres70: 40_000 }, [['Conjoint', 100]]),
          contrat('C3', { capital: 72_000, apres70: 70_000 }, [['B', 100]]),
          contrat('C4', { capital: 500_000, avant70: 450_000 }, [['Conjoint', 100]]),
        ];
      }),
    );
    expect(res.valide).toBe(true);
    expect(av(res, 'A')).toMatchObject({ abattement757B: e(14_076.92), taxable757B: e(45_923.08) });
    expect(av(res, 'B')).toMatchObject({ abattement757B: e(16_423.08), taxable757B: e(53_576.92) });
    expect(av(res, 'Conjoint')).toMatchObject({ exonere: true, capital: e(542_000), abattement757B: 0, taxable757B: 0, prelevement990I: 0 });
    expect(ligne(res, 'Conjoint').exonere).toBe(true);
    expect(ligne(res, 'A').droits).toBe(0);
    expect(ligne(res, 'B').droits).toBe(0);
    expect(res.totalDroits).toBe(0);
  });

  it('exonère le partenaire de PACS et le frère remplissant les conditions de l’art. 796-0 ter', () => {
    /*
     * Capitaux issus de primes versées avant 70 ans : 400 000 € au partenaire, 200 000 € à chacun des deux frères.
     * Partenaire de PACS (art. 796-0 bis) et frère F (art. 796-0 ter) : exonérés.
     * Frère G : (200 000 − 152 500) × 20 % = 9 500 €.
     */
    const res = simuler(
      situation((s) => {
        conjoint(s, 'pacse', 60);
        s.famille.freresSoeurs = [frereSoeur('F', { exoneration: true }), frereSoeur('G')];
        s.patrimoine.biensPropres = 10_000;
        s.contratsAssuranceVie = [
          contrat('C', { capital: 800_000, avant70: 700_000 }, [
            ['Conjoint', 50],
            ['F', 25],
            ['G', 25],
          ]),
        ];
      }),
    );
    expect(av(res, 'Conjoint')).toMatchObject({ exonere: true, prelevement990I: 0 });
    expect(av(res, 'F')).toMatchObject({ exonere: true, prelevement990I: 0 });
    expect(av(res, 'G')).toMatchObject({ exonere: false, prelevement990I: e(9_500) });
    expect(res.totalPrelevements).toBe(e(9_500));
  });
});

describe('Assurance-vie : contrôles et alertes', () => {
  it('signale des primes susceptibles d’être jugées manifestement exagérées (C. assur. art. L132-13 al. 2)', () => {
    const avecPrimes = (primes: number) =>
      simuler(
        situation((s) => {
          s.famille.enfants = [enfant('A')];
          s.famille.tiers = [tiers('T')];
          s.patrimoine.biensPropres = 100_000;
          s.contratsAssuranceVie = [contrat('C', { capital: primes + 10_000, avant70: primes }, [['T', 100]])];
        }),
      );
    expect(codes(avecPrimes(150_000), 'avertissement')).toContain('primes_manifestement_exagerees');
    expect(codes(avecPrimes(50_000), 'avertissement')).not.toContain('primes_manifestement_exagerees');
  });

  it('bloque les saisies incohérentes', () => {
    const erreurs = (modifier: (s: SimulationInput) => void) =>
      codes(
        simuler(
          situation((s) => {
            s.famille.enfants = [enfant('A'), enfant('B'), enfant('Z', { vivant: false, descendants: [descendant('PZ')] })];
            modifier(s);
          }),
        ),
        'erreur',
      );
    expect(
      erreurs((s) => {
        s.contratsAssuranceVie = [
          contrat('C', { capital: 100_000, avant70: 100_000 }, [
            ['A', 50],
            ['B', 40],
          ]),
        ];
      }),
    ).toEqual(['av_quotes_total']);
    expect(
      erreurs((s) => {
        s.defunt.age = 65;
        s.contratsAssuranceVie = [contrat('C', { capital: 100_000, apres70: 50_000 }, [['A', 100]])];
      }),
    ).toEqual(['av_primes_apres_70']);
    expect(erreurs((s) => (s.contratsAssuranceVie = [contrat('C', { capital: 100_000 }, [['Z', 100]])]))).toEqual(['av_beneficiaire_predecede']);
    expect(erreurs((s) => (s.contratsAssuranceVie = [contrat('C', { capital: 100_000 }, [])]))).toEqual(['av_sans_beneficiaire']);
    expect(erreurs((s) => (s.contratsAssuranceVie = [contrat('C', { capital: 0 }, [['A', 100]])]))).toEqual(['av_capital']);
    expect(
      erreurs((s) => {
        s.contratsAssuranceVie = [
          contrat('C', { capital: 100_000 }, [
            ['A', 50],
            ['A', 50],
          ]),
        ];
      }),
    ).toEqual(['av_beneficiaire_double']);
  });

  it('n’affecte pas une situation sans contrat', () => {
    const res = simuler(
      situation((s) => {
        s.famille.enfants = [enfant('A')];
        s.patrimoine.biensPropres = 300_000;
      }),
    );
    expect(ligne(res, 'A').assuranceVie).toBeNull();
    expect(ligne(res, 'A').droits).toBe(e(38_194));
    expect(res.totalDroits).toBe(e(38_194));
    expect(res.etapes.map((et) => et.id)).not.toContain('assurance-vie');
  });
});
