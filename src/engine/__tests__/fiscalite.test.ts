import { describe, expect, it } from 'vitest';
import { BAREME_2026 } from '../config/bareme-2026';
import { calculerDroits, droitsSurIntervalle } from '../fiscalite';
import { simuler } from '../simuler';
import { donation, e, enfant, frereSoeur, legs, ligne, situation, descendant } from './fabrique';

const LD = BAREME_2026.tarifs.ligneDirecte;

describe('Barème en ligne directe — CGI art. 777', () => {
  it('parcourt toutes les tranches', () => {
    /*
     * Base 2 000 000 € :
     *   1 380,75 (trois premières tranches)
     * + (552 324 − 15 932) × 20 % = 107 278,40
     * + (902 838 − 552 324) × 30 % = 105 154,20
     * + (1 805 677 − 902 838) × 40 % = 361 135,60
     * + (2 000 000 − 1 805 677) × 45 % = 87 445,35
     * = 662 394,30 €
     */
    const { droits, tranches } = droitsSurIntervalle(0, e(2_000_000), LD);
    expect(tranches).toHaveLength(7);
    expect(droits).toBe(e(662_394.3));
  });

  it('frères et sœurs : 35 % puis 45 %', () => {
    expect(droitsSurIntervalle(0, e(24_430), BAREME_2026.tarifs.freresSoeurs).droits).toBe(e(8_550.5));
    expect(droitsSurIntervalle(0, e(34_430), BAREME_2026.tarifs.freresSoeurs).droits).toBe(e(8_550.5 + 4_500));
  });
});

describe('Rappel fiscal — CGI art. 784', () => {
  it('une donation excédant l’abattement consomme aussi les tranches basses', () => {
    /*
     * Donation 150 000 € (< 15 ans) : abattement épuisé, 50 000 € ont utilisé les tranches basses.
     * Succession 100 000 € : taxée sur la tranche [50 000 ; 150 000], intégralement à 20 %.
     * Droits = 100 000 × 20 % = 20 000 €.
     */
    const c = calculerDroits({ valeurRecue: e(100_000), abattement: e(100_000), donationsRappelees: e(150_000), tarif: LD });
    expect(c.abattementConsommeParDonations).toBe(e(100_000));
    expect(c.abattementApplique).toBe(0);
    expect(c.baseDonationsRappelees).toBe(e(50_000));
    expect(c.baseTaxable).toBe(e(100_000));
    expect(c.droits).toBe(e(20_000));
  });

  it('une donation à un tiers n’entame pas l’abattement de 1 594 €, propre aux successions (BOI-ENR-DMTG-10-50-50 § 240)', () => {
    /* Donation de 5 000 € en 2020 puis legs de 11 594 € : (11 594 − 1 594) × 60 % = 6 000 €. */
    const res = simuler(
      situation((s) => {
        s.famille.tiers = [{ id: 'Ami', nom: 'Ami', lien: 'non_parent', handicap: false }];
        s.patrimoine.biensPropres = 100_000;
        s.donations = [donation('Ami', 5_000, '2020-01-01', 'hors_part')];
        s.defunt.testament = true;
        s.legs = [legs('Ami', { type: 'montant', montant: 11_594 })];
      }),
    );
    expect(ligne(res, 'Ami').abattementConsommeParDonations).toBe(0);
    expect(ligne(res, 'Ami').droits).toBe(e(6_000));
  });

  it('petit-enfant : la donation a utilisé l’abattement de 31 865 € (art. 790 B), puis les tranches basses', () => {
    /*
     * Donation de 40 000 € en 2020 : 8 135 € au-delà de l'abattement 790 B occupent les tranches basses.
     * Legs de 20 000 € − 1 594 € = 18 406 € taxés sur [8 135 ; 26 541] :
     *   3 974 × 10 % + 3 823 × 15 % + 10 609 × 20 % = 397,40 + 573,45 + 2 121,80 = 3 092,65 → 3 093 €.
     */
    const res = simuler(
      situation((s) => {
        s.famille.enfants = [enfant('A', { descendants: [descendant('PE')] })];
        s.patrimoine.biensPropres = 200_000;
        s.donations = [donation('PE', 40_000, '2020-01-01', 'hors_part')];
        s.defunt.testament = true;
        s.legs = [legs('PE', { type: 'montant', montant: 20_000 })];
      }),
    );
    const pe = ligne(res, 'PE');
    expect(pe.abattementApplique).toBe(e(1_594));
    expect(pe.droits).toBe(e(3_093));
  });

  it('la part exonérée d’un don de sommes d’argent (art. 790 G) n’est pas rappelée', () => {
    const res = simuler(
      situation((s) => {
        s.famille.enfants = [enfant('A')];
        s.patrimoine.biensPropres = 200_000;
        s.donations = [{ ...donation('A', 50_000, '2020-01-01', 'hors_part'), montantExonere: 31_865 }];
      }),
    );
    expect(ligne(res, 'A').donationsRappelees).toBe(e(18_135));
    expect(ligne(res, 'A').abattementApplique).toBe(e(81_865));
  });

  it('une donation de plus de 15 ans n’est pas rappelée', () => {
    const res = simuler(
      situation((s) => {
        s.famille.enfants = [enfant('A')];
        s.patrimoine.biensPropres = 100_000;
        s.donations = [donation('A', 80_000, '2010-01-01', 'hors_part')];
      }),
    );
    expect(ligne(res, 'A').donationsRappelees).toBe(0);
    expect(ligne(res, 'A').droits).toBe(0);
  });

  it('les représentants supportent le rappel des donations faites au représenté', () => {
    /*
     * 500 000 € ; A vivant, B prédécédé (donation de 100 000 € en 2020, en avancement de part) → PE1, PE2.
     * Rapport : masse 600 000 → A 300 000 ; souche B 300 000 − 100 000 = 200 000 → 100 000 chacun.
     * Fiscal : chaque petit-enfant a 50 000 € d'abattement et supporte 50 000 € de donations rappelées
     *   → abattement épuisé ; base 100 000 € ; droits 18 194 € (1 380,75 + 84 068 × 20 %).
     * A : base 200 000 € → 38 194 €.
     */
    const res = simuler(
      situation((s) => {
        s.famille.enfants = [enfant('A'), enfant('B', { vivant: false, descendants: [descendant('PE1'), descendant('PE2')] })];
        s.patrimoine.biensPropres = 500_000;
        s.donations = [donation('B', 100_000, '2020-01-01')];
      }),
    );
    expect(ligne(res, 'A').valeurRecue).toBe(e(300_000));
    const pe = ligne(res, 'PE1');
    expect(pe.valeurRecue).toBe(e(100_000));
    expect(pe.donationsRappelees).toBe(e(50_000));
    expect(pe.abattementApplique).toBe(0);
    expect(pe.droits).toBe(e(18_194));
    expect(ligne(res, 'A').droits).toBe(e(38_194));
  });
});

describe('Abattements particuliers et exonérations', () => {
  it('enfant handicapé : abattement supplémentaire de 159 325 € (CGI art. 779 II)', () => {
    const res = simuler(
      situation((s) => {
        s.famille.enfants = [enfant('A', { handicap: true })];
        s.patrimoine.biensPropres = 300_000;
      }),
    );
    /* 300 000 − 259 325 = 40 675 € ; droits 1 380,75 + (40 675 − 15 932) × 20 % = 6 329,35 → 6 329 €. */
    const a = ligne(res, 'A');
    expect(a.abattementLegal).toBe(e(259_325));
    expect(a.baseTaxable).toBe(e(40_675));
    expect(a.droits).toBe(e(6_329));
  });

  it('frère ou sœur remplissant les conditions de CGI art. 796-0 ter : exonéré', () => {
    const res = simuler(
      situation((s) => {
        s.famille.freresSoeurs = [frereSoeur('F', { exoneration: true })];
        s.patrimoine.biensPropres = 300_000;
      }),
    );
    expect(ligne(res, 'F').exonere).toBe(true);
    expect(ligne(res, 'F').droits).toBe(0);
  });

  it('petit-enfant légataire alors que son parent est vivant : abattement de 1 594 €, tarif en ligne directe', () => {
    /* Legs 20 000 € − 1 594 = 18 406 € ; 1 380,75 + (18 406 − 15 932) × 20 % = 1 875,55 → 1 876 €. */
    const res = simuler(
      situation((s) => {
        s.famille.enfants = [enfant('A', { descendants: [descendant('PE')] })];
        s.patrimoine.biensPropres = 200_000;
        s.defunt.testament = true;
        s.legs = [legs('PE', { type: 'montant', montant: 20_000 })];
      }),
    );
    const pe = ligne(res, 'PE');
    expect(pe.categorieFiscale).toBe('ligne_directe');
    expect(pe.abattementApplique).toBe(e(1_594));
    expect(pe.droits).toBe(e(1_876));
  });

  it('tiers non-parent : 60 % ; parent jusqu’au 4e degré : 55 %', () => {
    const res = simuler(
      situation((s) => {
        s.famille.enfants = [enfant('A')];
        s.famille.tiers = [
          { id: 'Ami', nom: 'Ami', lien: 'non_parent', handicap: false },
          { id: 'Cousin', nom: 'Cousin', lien: 'parent_jusqu_au_4e_degre', handicap: false },
        ];
        s.patrimoine.biensPropres = 400_000;
        s.defunt.testament = true;
        s.legs = [legs('Ami', { type: 'montant', montant: 11_594 }), legs('Cousin', { type: 'montant', montant: 11_594 })];
      }),
    );
    /* 11 594 − 1 594 = 10 000 € ; 60 % → 6 000 € ; 55 % → 5 500 €. */
    expect(ligne(res, 'Ami').droits).toBe(e(6_000));
    expect(ligne(res, 'Cousin').droits).toBe(e(5_500));
  });

  it('représentant d’une sœur prédécédée dont la fraction d’abattement est inférieure à 1 594 € : 1 594 € (BOI-ENR-DMTG-20-30-20-10 § 40)', () => {
    /*
     * 400 000 € ; frère vivant + sœur prédécédée laissant 10 enfants : 200 000 € pour le frère, 20 000 € par neveu.
     * Fraction de l'abattement de la sœur : 15 932 / 10 = 1 593,20 € < 1 594 € → abattement de 1 594 €.
     * Base 20 000 − 1 594 = 18 406 € × 35 % = 6 442,10 → 6 442 €.
     */
    const res = simuler(
      situation((s) => {
        s.famille.freresSoeurs = [
          frereSoeur('Frere'),
          frereSoeur('Soeur', { vivant: false, descendants: Array.from({ length: 10 }, (_, i) => descendant(`N${i}`)) }),
        ];
        s.patrimoine.biensPropres = 400_000;
      }),
    );
    const n0 = ligne(res, 'N0');
    expect(n0.valeurRecue).toBe(e(20_000));
    expect(n0.abattementLegal).toBe(e(1_594));
    expect(n0.baseTaxable).toBe(e(18_406));
    expect(n0.droits).toBe(e(6_442));
    const etape = res.etapes.find((x) => x.id === 'fiscalite-N0')!;
    expect(etape.articles).toEqual(expect.arrayContaining(['CGI art. 788 IV', 'BOI-ENR-DMTG-20-30-20-10 § 40']));
    expect(etape.lignes.some((l) => l.libelle?.startsWith('Abattement minimum de l’art. 788 IV') && l.libelle.includes('1/10'))).toBe(true);
  });

  it('arrière-petits-enfants représentant un enfant prédécédé : minimum de 1 594 € en ligne directe (BOI-ENR-DMTG-10-50-80 § 270)', () => {
    /*
     * 512 000 € ; A vivant, B prédécédé laissant 8 enfants prédécédés, chacun avec 8 enfants (64 représentants).
     * A : 256 000 € ; souche B : 256 000 / 8 / 8 = 4 000 € par arrière-petit-enfant.
     * Fraction de l'abattement de B : 100 000 / 64 = 1 562,50 € < 1 594 € → abattement de 1 594 €.
     * Base 4 000 − 1 594 = 2 406 € × 5 % = 120,30 → 120 €.
     */
    const res = simuler(
      situation((s) => {
        const arrierePetitsEnfants = (i: number) => Array.from({ length: 8 }, (_, j) => descendant(`APE${i}${j}`));
        const petitsEnfants = Array.from({ length: 8 }, (_, i) => descendant(`PE${i}`, { vivant: false, descendants: arrierePetitsEnfants(i) }));
        s.famille.enfants = [enfant('A'), enfant('B', { vivant: false, descendants: petitsEnfants })];
        s.patrimoine.biensPropres = 512_000;
      }),
    );
    expect(ligne(res, 'A').valeurRecue).toBe(e(256_000));
    const ape = ligne(res, 'APE00');
    expect(ape.valeurRecue).toBe(e(4_000));
    expect(ape.categorieFiscale).toBe('ligne_directe');
    expect(ape.abattementLegal).toBe(e(1_594));
    expect(ape.baseTaxable).toBe(e(2_406));
    expect(ape.droits).toBe(e(120));
    expect(res.etapes.find((x) => x.id === 'fiscalite-APE00')?.articles).toEqual(
      expect.arrayContaining(['CGI art. 779 I', 'CGI art. 788 IV', 'BOI-ENR-DMTG-10-50-80 § 270']),
    );
  });

  it('représentant handicapé : fraction de l’abattement du représenté + 159 325 €, sans le minimum de 1 594 € (BOI-ENR-DMTG-10-50-20 § 190)', () => {
    /*
     * Même famille que ci-dessus, N0 handicapé : 1 593,20 + 159 325 = 160 918,20 € ; ses 20 000 € ne sont pas taxés.
     * N1, non handicapé, garde l'abattement de 1 594 €.
     */
    const res = simuler(
      situation((s) => {
        const neveux = Array.from({ length: 10 }, (_, i) => ({ ...descendant(`N${i}`), handicap: i === 0 }));
        s.famille.freresSoeurs = [frereSoeur('Frere'), frereSoeur('Soeur', { vivant: false, descendants: neveux })];
        s.patrimoine.biensPropres = 400_000;
      }),
    );
    const n0 = ligne(res, 'N0');
    expect(n0.abattementLegal).toBe(e(160_918.2));
    expect(n0.droits).toBe(0);
    const etape = res.etapes.find((x) => x.id === 'fiscalite-N0')!;
    expect(etape.articles).toContain('CGI art. 779 II');
    expect(etape.articles).not.toContain('CGI art. 788 IV');
    expect(etape.lignes.some((l) => l.libelle === 'Abattement du frère / de la sœur représenté(e), divisé (1/10) + abattement handicap')).toBe(true);
    expect(ligne(res, 'N1').abattementLegal).toBe(e(1_594));
  });

  it('représentant dont la fraction d’abattement dépasse 1 594 € : la fraction seule', () => {
    /* 9 neveux : 15 932 / 9 = 1 770,22 € (arrondi au centime) ; aucune mention de l’art. 788 IV. */
    const res = simuler(
      situation((s) => {
        s.famille.freresSoeurs = [
          frereSoeur('Frere'),
          frereSoeur('Soeur', { vivant: false, descendants: Array.from({ length: 9 }, (_, i) => descendant(`N${i}`)) }),
        ];
        s.patrimoine.biensPropres = 400_000;
      }),
    );
    expect(ligne(res, 'N0').abattementLegal).toBe(e(1_770.22));
    expect(res.etapes.find((x) => x.id === 'fiscalite-N0')?.articles).not.toContain('CGI art. 788 IV');
  });

  it('la base taxable est arrondie à l’euro le plus proche (CGI art. 1649 undecies)', () => {
    const c = calculerDroits({ valeurRecue: e(116_000.6), abattement: e(100_000), donationsRappelees: 0, tarif: LD });
    expect(c.baseTaxable).toBe(e(16_001));
  });

  it('tiers handicapé : 159 325 € sans cumul avec l’abattement de 1 594 € (BOI-ENR-DMTG-10-50-20 § 190)', () => {
    /* Legs de 200 000 € ; (200 000 − 159 325) × 60 % = 24 405 €. */
    const res = simuler(
      situation((s) => {
        s.famille.tiers = [{ id: 'Ami', nom: 'Ami', lien: 'non_parent', handicap: true }];
        s.patrimoine.biensPropres = 300_000;
        s.defunt.testament = true;
        s.legs = [legs('Ami', { type: 'montant', montant: 200_000 })];
      }),
    );
    expect(ligne(res, 'Ami').abattementLegal).toBe(e(159_325));
    expect(ligne(res, 'Ami').droits).toBe(e(24_405));
  });
});
