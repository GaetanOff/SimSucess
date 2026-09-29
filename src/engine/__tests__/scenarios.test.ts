/**
 * Cas de référence imposés — résultats calculés à la main.
 *
 * Rappel du barème en ligne directe (CGI art. 777, tableau I) utilisé dans les calculs manuels :
 *   0 → 8 072 € : 5 %      → 403,60 € sur la tranche pleine
 *   8 072 → 12 109 € : 10 % → 403,70 €
 *   12 109 → 15 932 € : 15 % → 573,45 €
 *   15 932 → 552 324 € : 20 %
 *   Cumul des trois premières tranches pleines : 1 380,75 €
 * Abattement en ligne directe : 100 000 € (CGI art. 779 I).
 */
import { describe, expect, it } from 'vitest';
import { simuler } from '../simuler';
import { conjoint, donation, e, enfant, frereSoeur, ligne, situation, descendant } from './fabrique';

describe('Cas 1 — veuf, 2 enfants, 500 000 €', () => {
  /*
   * Actif net : 500 000 €. Deux enfants → 1/2 chacun = 250 000 € (C. civ. art. 734, 744).
   * Base taxable : 250 000 − 100 000 = 150 000 €.
   * Droits : 1 380,75 + (150 000 − 15 932) × 20 % = 1 380,75 + 26 813,60 = 28 194,35 → 28 194 €.
   * Net perçu : 250 000 − 28 194 = 221 806 €.
   */
  const res = simuler(
    situation((s) => {
      s.famille.enfants = [enfant('A'), enfant('B')];
      s.patrimoine.biensPropres = 500_000;
    }),
  );

  it('attribue 250 000 € à chaque enfant', () => {
    expect(res.valide).toBe(true);
    expect(res.heritiers).toHaveLength(2);
    for (const id of ['A', 'B']) {
      const h = ligne(res, id);
      expect(h.partCivile).toBe('1/2 en pleine propriété');
      expect(h.valeurRecue).toBe(e(250_000));
    }
  });

  it('calcule 28 194 € de droits par enfant après abattement de 100 000 €', () => {
    const h = ligne(res, 'A');
    expect(h.abattementApplique).toBe(e(100_000));
    expect(h.baseTaxable).toBe(e(150_000));
    expect(h.droits).toBe(e(28_194));
    expect(h.netPercu).toBe(e(221_806));
    expect(res.totalDroits).toBe(e(56_388));
  });
});

describe('Cas 2 — marié en communauté, 2 enfants communs, 600 000 € communs, conjoint 70 ans, usufruit total', () => {
  /*
   * Liquidation : la communauté (600 000 €) est partagée par moitié (C. civ. art. 1475) :
   *   300 000 € reviennent au conjoint hors succession, 300 000 € entrent dans la succession.
   * Enfants tous communs → option ouverte (art. 757) ; le conjoint choisit l'usufruit de la totalité.
   * CGI art. 669 : 70 ans = moins de 71 ans révolus → usufruit 40 %, nue-propriété 60 %.
   *   Conjoint : usufruit de 300 000 € valorisé 120 000 €, exonéré (CGI art. 796-0 bis).
   *   Chaque enfant : nue-propriété de 150 000 € valorisée 150 000 × 60 % = 90 000 €.
   *   Base taxable : 90 000 − 100 000 < 0 → 0 € ; droits : 0 €.
   */
  const res = simuler(
    situation((s) => {
      conjoint(s, 'marie', 70);
      s.famille.enfants = [enfant('A'), enfant('B')];
      s.patrimoine.biensCommuns = 600_000;
      s.optionConjoint = 'usufruit_total';
    }),
  );

  it('liquide la communauté par moitié', () => {
    expect(res.liquidation?.partNetteSurvivant).toBe(e(300_000));
    expect(res.liquidation?.actifNet).toBe(e(300_000));
  });

  it('ouvre les deux options et retient l’usufruit', () => {
    expect(res.optionsConjointOuvertes).toEqual(['usufruit_total', 'quart_pp']);
    expect(res.optionConjointRetenue).toBe('usufruit_total');
    expect(res.tauxUsufruit?.toString()).toBe('2/5');
  });

  it('valorise l’usufruit du conjoint à 120 000 €, exonéré', () => {
    const c = ligne(res, 'Conjoint');
    expect(c.partCivile).toBe('totalité en usufruit');
    expect(c.valeurUsufruitNominale).toBe(e(300_000));
    expect(c.valeurRecue).toBe(e(120_000));
    expect(c.exonere).toBe(true);
    expect(c.droits).toBe(0);
  });

  it('taxe chaque enfant sur une nue-propriété de 90 000 € : aucun droit', () => {
    for (const id of ['A', 'B']) {
      const h = ligne(res, id);
      expect(h.partCivile).toBe('1/2 en nue-propriété');
      expect(h.valeurNueProprieteNominale).toBe(e(150_000));
      expect(h.valeurRecue).toBe(e(90_000));
      expect(h.baseTaxable).toBe(0);
      expect(h.droits).toBe(0);
    }
  });
});

describe('Cas 3 — même situation, le conjoint choisit 1/4 en pleine propriété', () => {
  /*
   * Succession : 300 000 €.
   *   Conjoint : 1/4 × 300 000 = 75 000 € en pleine propriété, exonéré.
   *   Chaque enfant : 3/4 × 1/2 = 3/8 × 300 000 = 112 500 €.
   *   Base taxable : 112 500 − 100 000 = 12 500 €.
   *   Droits : 8 072 × 5 % = 403,60 ; (12 109 − 8 072) × 10 % = 403,70 ; (12 500 − 12 109) × 15 % = 58,65
   *          = 865,95 → 866 €.
   */
  const res = simuler(
    situation((s) => {
      conjoint(s, 'marie', 70);
      s.famille.enfants = [enfant('A'), enfant('B')];
      s.patrimoine.biensCommuns = 600_000;
      s.optionConjoint = 'quart_pp';
    }),
  );

  it('attribue 75 000 € au conjoint', () => {
    const c = ligne(res, 'Conjoint');
    expect(c.partCivile).toBe('1/4 en pleine propriété');
    expect(c.valeurRecue).toBe(e(75_000));
    expect(c.droits).toBe(0);
  });

  it('attribue 112 500 € à chaque enfant et 866 € de droits', () => {
    const h = ligne(res, 'B');
    expect(h.partCivile).toBe('3/8 en pleine propriété');
    expect(h.valeurRecue).toBe(e(112_500));
    expect(h.baseTaxable).toBe(e(12_500));
    expect(h.tranches.map((t) => t.droits)).toEqual([e(403.6), e(403.7), e(58.65)]);
    expect(h.droits).toBe(e(866));
  });
});

describe('Cas 4 — 1 enfant commun + 1 enfant d’une première union', () => {
  /*
   * Marié en communauté ; biens propres 300 000 €, biens communs 400 000 € ; conjoint 65 ans.
   * Succession : 300 000 + 400 000 / 2 = 500 000 €.
   * Un enfant non commun → le conjoint n'a droit qu'à 1/4 en pleine propriété (C. civ. art. 757).
   *   L'option « usufruit » demandée est refusée (avertissement), 1/4 PP retenu.
   *   Conjoint : 125 000 € exonéré.
   *   Chaque enfant : 3/8 × 500 000 = 187 500 € ; base 87 500 €.
   *   Droits : 1 380,75 + (87 500 − 15 932) × 20 % = 1 380,75 + 14 313,60 = 15 694,35 → 15 694 €.
   */
  const res = simuler(
    situation((s) => {
      conjoint(s, 'marie', 65);
      s.famille.enfants = [enfant('Commun'), enfant('PremiereUnion', { commun: false })];
      s.patrimoine.biensPropres = 300_000;
      s.patrimoine.biensCommuns = 400_000;
      s.optionConjoint = 'usufruit_total';
    }),
  );

  it('n’ouvre que le 1/4 en pleine propriété', () => {
    expect(res.optionsConjointOuvertes).toEqual(['quart_pp']);
    expect(res.optionConjointRetenue).toBe('quart_pp');
    expect(res.alertes.some((a) => a.code === 'option_non_ouverte')).toBe(true);
  });

  it('répartit 125 000 € au conjoint et 187 500 € par enfant', () => {
    expect(ligne(res, 'Conjoint').valeurRecue).toBe(e(125_000));
    for (const id of ['Commun', 'PremiereUnion']) {
      const h = ligne(res, id);
      expect(h.valeurRecue).toBe(e(187_500));
      expect(h.baseTaxable).toBe(e(87_500));
      expect(h.droits).toBe(e(15_694));
    }
  });
});

describe('Cas 5 — enfant prédécédé représenté par 2 petits-enfants', () => {
  /*
   * Veuf, 600 000 €. Enfant A vivant ; enfant B prédécédé laissant PE1 et PE2.
   * Partage par souche (C. civ. art. 751 et 753) : A = 1/2 = 300 000 € ; souche B = 1/2, soit 1/4
   * chacun pour PE1 et PE2 = 150 000 €.
   * Fiscalité : A → base 200 000 € ; droits 1 380,75 + 184 068 × 20 % = 38 194,35 → 38 194 €.
   * Les représentants se partagent l'abattement de B (CGI art. 779 I al. 2) : 50 000 € chacun.
   *   PE1 / PE2 → base 150 000 − 50 000 = 100 000 € ;
   *   droits 1 380,75 + (100 000 − 15 932) × 20 % = 1 380,75 + 16 813,60 = 18 194,35 → 18 194 €.
   */
  const res = simuler(
    situation((s) => {
      s.famille.enfants = [enfant('A'), enfant('B', { vivant: false, descendants: [descendant('PE1'), descendant('PE2')] })];
      s.patrimoine.biensPropres = 600_000;
    }),
  );

  it('partage par souche', () => {
    expect(res.heritiers.map((h) => h.personneId)).toEqual(['A', 'PE1', 'PE2']);
    expect(ligne(res, 'A').partCivile).toBe('1/2 en pleine propriété');
    expect(ligne(res, 'PE1').partCivile).toBe('1/4 en pleine propriété');
    expect(ligne(res, 'PE2').valeurRecue).toBe(e(150_000));
  });

  it('divise l’abattement de l’enfant représenté', () => {
    expect(ligne(res, 'A').droits).toBe(e(38_194));
    const pe = ligne(res, 'PE1');
    expect(pe.abattementLegal).toBe(e(50_000));
    expect(pe.baseTaxable).toBe(e(100_000));
    expect(pe.droits).toBe(e(18_194));
  });
});

describe('Cas 6 — célibataire sans enfant, 1 frère, parents vivants', () => {
  /*
   * 400 000 €. C. civ. art. 738 : chaque parent reçoit 1/4 = 100 000 €, le frère 1/2 = 200 000 €.
   * Parents : abattement 100 000 € (ligne directe) → base 0, droits 0 €.
   * Frère : abattement 15 932 € (CGI art. 779 IV) → base 184 068 €.
   *   Droits (CGI art. 777 tableau III) : 24 430 × 35 % = 8 550,50 ; (184 068 − 24 430) × 45 % = 71 837,10
   *   = 80 387,60 → 80 388 €.
   */
  const res = simuler(
    situation((s) => {
      s.famille.pere.vivant = true;
      s.famille.mere.vivant = true;
      s.famille.freresSoeurs = [frereSoeur('Frere')];
      s.patrimoine.biensPropres = 400_000;
    }),
  );

  it('attribue 1/4 à chaque parent et 1/2 au frère', () => {
    expect(ligne(res, 'pere').valeurRecue).toBe(e(100_000));
    expect(ligne(res, 'mere').valeurRecue).toBe(e(100_000));
    expect(ligne(res, 'Frere').partCivile).toBe('1/2 en pleine propriété');
    expect(ligne(res, 'Frere').valeurRecue).toBe(e(200_000));
  });

  it('taxe les parents à 0 € et le frère à 80 388 €', () => {
    expect(ligne(res, 'pere').droits).toBe(0);
    const f = ligne(res, 'Frere');
    expect(f.abattementApplique).toBe(e(15_932));
    expect(f.baseTaxable).toBe(e(184_068));
    expect(f.droits).toBe(e(80_388));
  });
});

describe('Cas 7 — donation de 80 000 € à un enfant il y a 10 ans', () => {
  /*
   * Veuf, 2 enfants A et B, actif net 500 000 €. Donation à A de 80 000 € le 29/09/2016 (< 15 ans).
   *
   * a) Donation en avancement de part (par défaut, C. civ. art. 843) — rapport en moins prenant :
   *    masse partageable 500 000 + 80 000 = 580 000 € → 290 000 € par enfant.
   *    A reçoit 290 000 − 80 000 = 210 000 € ; B reçoit 290 000 €.
   *    Fiscalité (rappel CGI art. 784) : l'abattement de A est réduit à 100 000 − 80 000 = 20 000 €.
   *      A : base 210 000 − 20 000 = 190 000 € ; B : base 290 000 − 100 000 = 190 000 €.
   *      Droits : 1 380,75 + (190 000 − 15 932) × 20 % = 1 380,75 + 34 813,60 = 36 194,35 → 36 194 € chacun.
   *
   * b) Donation hors part (préciputaire) — pas de rapport : 250 000 € chacun.
   *    A : base 250 000 − 20 000 = 230 000 € ; droits 1 380,75 + 214 068 × 20 % = 44 194,35 → 44 194 €.
   *    B : base 150 000 € ; droits 28 194 € (cf. cas 1).
   */
  const base = (nature: 'avancement_de_part' | 'hors_part') =>
    simuler(
      situation((s) => {
        s.famille.enfants = [enfant('A'), enfant('B')];
        s.patrimoine.biensPropres = 500_000;
        s.donations = [donation('A', 80_000, '2016-09-29', nature)];
      }),
    );

  it('a) avancement de part : rapport civil puis abattement réduit', () => {
    const res = base('avancement_de_part');
    const a = ligne(res, 'A');
    const b = ligne(res, 'B');
    expect(a.valeurRecue).toBe(e(210_000));
    expect(b.valeurRecue).toBe(e(290_000));
    expect(a.donationsRappelees).toBe(e(80_000));
    expect(a.abattementConsommeParDonations).toBe(e(80_000));
    expect(a.abattementApplique).toBe(e(20_000));
    expect(a.baseTaxable).toBe(e(190_000));
    expect(a.droits).toBe(e(36_194));
    expect(b.droits).toBe(e(36_194));
    expect(res.etapes.some((et) => et.id === 'rapport')).toBe(true);
  });

  it('b) hors part : pas de rapport, seul l’abattement est réduit', () => {
    const res = base('hors_part');
    const a = ligne(res, 'A');
    expect(a.valeurRecue).toBe(e(250_000));
    expect(a.abattementApplique).toBe(e(20_000));
    expect(a.baseTaxable).toBe(e(230_000));
    expect(a.droits).toBe(e(44_194));
    expect(ligne(res, 'B').droits).toBe(e(28_194));
  });
});
