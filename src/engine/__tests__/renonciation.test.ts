import { describe, expect, it } from 'vitest';
import { simuler } from '../simuler';
import { conjoint, descendant, donation, e, enfant, frereSoeur, ligne, situation } from './fabrique';

/**
 * Renonciation d'un héritier (C. civ. art. 805 et 806) et représentation du renonçant (art. 754 al. 2).
 * Attendus calculés à la main, sans forfait funéraire. Ligne directe (CGI art. 777 tableau I) après abattement :
 * sur 50 000 € de base, 8 072 × 5 % + 4 037 × 10 % + 3 823 × 15 % + 34 068 × 20 % = 8 194,35 → 8 194 €.
 */
describe('Renonciation d’un enfant', () => {
  it('sans représentant : sa part accroît aux autres enfants ; il n’est pas compté pour la réserve', () => {
    const res = simuler(
      situation((s) => {
        s.famille.enfants = [enfant('A'), enfant('B'), enfant('C', { renonce: true })];
        s.patrimoine.biensPropres = 300_000;
      }),
    );
    expect(res.heritiers.map((h) => h.personneId)).toEqual(['A', 'B']);
    for (const id of ['A', 'B']) {
      const h = ligne(res, id);
      expect(h.partCivile).toBe('1/2 en pleine propriété');
      expect(h.valeurRecue).toBe(e(150_000));
      // 150 000 − 100 000 = 50 000 de base → 8 194 €
      expect(h.droits).toBe(e(8_194));
    }
    // Art. 913 al. 2 : le renonçant non représenté n'est pas compté → 2 enfants, quotité disponible 1/3.
    expect(res.reserve!.nombreEnfants).toBe(2);
    expect(res.reserve!.fractionReserve.toString()).toBe('2/3');
    expect(res.alertes.some((a) => a.code === 'renonciation_descendants')).toBe(true);
    const devolution = res.etapes.find((x) => x.id === 'devolution')!;
    expect(devolution.articles).toContain('C. civ. art. 805');
  });

  it('avec représentants : ils se partagent sa part par souche et son abattement (CGI art. 779 I)', () => {
    const res = simuler(
      situation((s) => {
        s.famille.enfants = [enfant('A'), enfant('B', { renonce: true, descendants: [descendant('E'), descendant('F')] })];
        s.patrimoine.biensPropres = 400_000;
      }),
    );
    expect(res.heritiers.map((h) => h.personneId)).toEqual(['A', 'E', 'F']);
    // Le renonçant représenté compte pour la réserve (art. 913 al. 2).
    expect(res.reserve!.nombreEnfants).toBe(2);

    const a = ligne(res, 'A');
    expect(a.valeurRecue).toBe(e(200_000));
    // 200 000 − 100 000 = 100 000 : 403,60 + 403,70 + 573,45 + 84 068 × 20 % = 18 194,35 → 18 194 €
    expect(a.droits).toBe(e(18_194));

    for (const id of ['E', 'F']) {
      const h = ligne(res, id);
      expect(h.partCivile).toBe('1/4 en pleine propriété');
      expect(h.valeurRecue).toBe(e(100_000));
      expect(h.categorieFiscale).toBe('ligne_directe');
      // Moitié de l'abattement de 100 000 € du renonçant représenté.
      expect(h.abattementLegal).toBe(e(50_000));
      expect(h.droits).toBe(e(8_194));
    }
    const devolution = res.etapes.find((x) => x.id === 'devolution')!;
    expect(devolution.articles).toEqual(expect.arrayContaining(['C. civ. art. 754', 'C. civ. art. 805']));
  });

  it('enfant unique renonçant représenté par ses enfants : représentation civile et fiscale', () => {
    const res = simuler(
      situation((s) => {
        s.famille.enfants = [enfant('A', { renonce: true, descendants: [descendant('P1'), descendant('P2')] })];
        s.patrimoine.biensPropres = 200_000;
      }),
    );
    expect(res.heritiers.map((h) => h.personneId)).toEqual(['P1', 'P2']);
    for (const id of ['P1', 'P2']) {
      const h = ligne(res, id);
      expect(h.valeurRecue).toBe(e(100_000));
      expect(h.abattementLegal).toBe(e(50_000));
      expect(h.droits).toBe(e(8_194));
    }
  });

  it('la donation reçue par le renonçant s’impute sur la quotité disponible et n’est pas rapportée (art. 845, 919-1)', () => {
    const res = simuler(
      situation((s) => {
        s.famille.enfants = [enfant('A'), enfant('B', { renonce: true })];
        s.patrimoine.biensPropres = 240_000;
        s.donations = [donation('B', 60_000, '2020-01-01')];
      }),
    );
    // A seul héritier ; masse de calcul 240 000 + 60 000 = 300 000 ; un enfant compté → quotité disponible 1/2.
    expect(res.reserve!.nombreEnfants).toBe(1);
    expect(res.reserve!.masseDeCalcul).toBe(e(300_000));
    expect(res.reserve!.quotiteDisponible).toBe(e(150_000));
    expect(res.reserve!.liberalitesImputeesSurQuotite).toBe(e(60_000));
    expect(res.reserve!.atteinte).toBe(false);
    expect(res.etapes.some((x) => x.id === 'rapport')).toBe(false);
    const a = ligne(res, 'A');
    expect(a.valeurRecue).toBe(e(240_000));
    // 240 000 − 100 000 = 140 000 : 1 380,75 + 124 068 × 20 % = 26 194,35 → 26 194 €
    expect(a.droits).toBe(e(26_194));
    expect(res.heritiers.some((h) => h.personneId === 'B')).toBe(false);
    expect(res.alertes.some((x) => x.code === 'donation_renoncant')).toBe(true);
    expect(res.alertes.some((x) => x.code === 'rapport_hors_descendants')).toBe(false);
  });

  it('donation au renonçant représenté : imputée sur sa part de réserve et rapportée par ses représentants (art. 754 al. 3, 848)', () => {
    const res = simuler(
      situation((s) => {
        s.famille.enfants = [enfant('A'), enfant('B', { renonce: true, descendants: [descendant('E')] })];
        s.patrimoine.biensPropres = 400_000;
        s.donations = [donation('B', 100_000, '2020-01-01')];
      }),
    );
    // Masse de rapport 400 000 + 100 000 = 500 000 : 250 000 par souche ; la souche de B prend 250 000 − 100 000.
    expect(res.reserve!.nombreEnfants).toBe(2);
    expect(res.reserve!.liberalitesImputeesSurQuotite).toBe(0);
    expect(res.etapes.some((x) => x.id === 'rapport')).toBe(true);
    const a = ligne(res, 'A');
    expect(a.valeurRecue).toBe(e(250_000));
    // 250 000 − 100 000 = 150 000 : 1 380,75 + 134 068 × 20 % = 28 194,35 → 28 194 €
    expect(a.droits).toBe(e(28_194));
    const eRep = ligne(res, 'E');
    expect(eRep.valeurRecue).toBe(e(150_000));
    // L'abattement de B (100 000 €), seul représentant, est entièrement consommé par la donation rappelée.
    expect(eRep.donationsRappelees).toBe(e(100_000));
    expect(eRep.abattementApplique).toBe(0);
    expect(eRep.droits).toBe(e(28_194));
    expect(res.alertes.some((x) => x.code === 'donation_renoncant_represente')).toBe(true);
    expect(res.alertes.some((x) => x.code === 'donation_renoncant')).toBe(false);
  });

  it('tous les enfants renoncent sans représentant : le conjoint recueille toute la succession (art. 757-2)', () => {
    const res = simuler(
      situation((s) => {
        conjoint(s, 'marie', 70);
        s.famille.enfants = [enfant('A', { renonce: true }), enfant('B', { renonce: true })];
        s.patrimoine.biensPropres = 300_000;
      }),
    );
    expect(res.heritiers.map((h) => h.personneId)).toEqual(['Conjoint']);
    expect(ligne(res, 'Conjoint').partCivile).toBe('totalité en pleine propriété');
    expect(res.totalDroits).toBe(0);
  });

  it('un petit-enfant représentant peut lui-même renoncer : sa part accroît aux autres représentants', () => {
    const res = simuler(
      situation((s) => {
        s.famille.enfants = [
          enfant('A'),
          enfant('B', { vivant: false, descendants: [descendant('E'), descendant('F', { renonce: true })] }),
        ];
        s.patrimoine.biensPropres = 200_000;
      }),
    );
    expect(res.heritiers.map((h) => h.personneId)).toEqual(['A', 'E']);
    expect(ligne(res, 'E').valeurRecue).toBe(e(100_000));
    // E est seul représentant de B : il reçoit la totalité de l'abattement de B.
    expect(ligne(res, 'E').abattementLegal).toBe(e(100_000));
  });
});

describe('Renonciation d’un frère ou d’une sœur', () => {
  it('sans représentant : la part de la fratrie accroît au frère acceptant', () => {
    const res = simuler(
      situation((s) => {
        s.famille.pere.vivant = true;
        s.famille.freresSoeurs = [frereSoeur('F1'), frereSoeur('F2', { renonce: true })];
        s.patrimoine.biensPropres = 200_000;
      }),
    );
    expect(res.heritiers.map((h) => h.personneId)).toEqual(['pere', 'F1']);
    expect(ligne(res, 'pere').valeurRecue).toBe(e(50_000));
    const f1 = ligne(res, 'F1');
    expect(f1.valeurRecue).toBe(e(150_000));
    // 150 000 − 15 932 = 134 068 : 24 430 × 35 % + 109 638 × 45 % = 8 550,50 + 49 337,10 = 57 887,60 → 57 888 €
    expect(f1.droits).toBe(e(57_888));
    expect(res.alertes.some((a) => a.code === 'renonciation_fratrie')).toBe(true);
  });

  it('toute la fratrie renonce : les père et mère recueillent chacun la moitié (art. 736 et 805)', () => {
    const res = simuler(
      situation((s) => {
        s.famille.pere.vivant = true;
        s.famille.mere.vivant = true;
        s.famille.freresSoeurs = [frereSoeur('F1', { renonce: true })];
        s.patrimoine.biensPropres = 100_000;
      }),
    );
    expect(res.heritiers.map((h) => h.personneId)).toEqual(['pere', 'mere']);
    expect(ligne(res, 'pere').valeurRecue).toBe(e(50_000));
    expect(res.alertes.some((x) => x.code === 'renonciation_fratrie')).toBe(true);
  });

  it('renonçante représentée en présence d’une autre souche : tarif et abattement des frères et sœurs, divisés', () => {
    const res = simuler(
      situation((s) => {
        s.famille.freresSoeurs = [frereSoeur('S1'), frereSoeur('S2', { renonce: true, descendants: [descendant('N1'), descendant('N2')] })];
        s.patrimoine.biensPropres = 200_000;
      }),
    );
    expect(ligne(res, 'S1').valeurRecue).toBe(e(100_000));
    for (const id of ['N1', 'N2']) {
      const n = ligne(res, id);
      expect(n.valeurRecue).toBe(e(50_000));
      expect(n.categorieFiscale).toBe('freres_soeurs');
      // 15 932 / 2 = 7 966 € ; 50 000 − 7 966 = 42 034 : 24 430 × 35 % + 17 604 × 45 % = 8 550,50 + 7 921,80 = 16 472,30 → 16 472 €
      expect(n.abattementLegal).toBe(e(7_966));
      expect(n.droits).toBe(e(16_472));
    }
  });

  it('autres souches renonçantes : souche unique, pas de représentation fiscale (BOI-ENR-DMTG-10-50-80 § 330)', () => {
    const res = simuler(
      situation((s) => {
        s.famille.freresSoeurs = [frereSoeur('F1', { renonce: true }), frereSoeur('F2', { vivant: false, descendants: [descendant('N1'), descendant('N2')] })];
        s.patrimoine.biensPropres = 200_000;
      }),
    );
    expect(res.heritiers.map((h) => h.personneId)).toEqual(['N1', 'N2']);
    for (const id of ['N1', 'N2']) {
      const n = ligne(res, id);
      expect(n.valeurRecue).toBe(e(100_000));
      expect(n.categorieFiscale).toBe('neveux_nieces');
      // (100 000 − 7 967) × 55 % = 92 033 × 55 % = 50 618,15 → 50 618 €
      expect(n.abattementLegal).toBe(e(7_967));
      expect(n.droits).toBe(e(50_618));
    }
    expect(res.alertes.some((a) => a.code === 'souche_unique_collaterale')).toBe(true);
  });

  it('représentants trop nombreux : l’abattement de 1 594 € sert de plancher (BOI-ENR-DMTG-10-50-80 § 270)', () => {
    const enfants = Array.from({ length: 10 }, (_, i) => descendant(`N${i + 1}`));
    const res = simuler(
      situation((s) => {
        s.famille.freresSoeurs = [frereSoeur('S1'), frereSoeur('S2', { renonce: true, descendants: enfants })];
        s.patrimoine.biensPropres = 200_000;
      }),
    );
    // 15 932 / 10 = 1 593,20 € < 1 594 € : chaque neveu bénéficie de 1 594 €.
    const n = ligne(res, 'N1');
    expect(n.valeurRecue).toBe(e(10_000));
    expect(n.categorieFiscale).toBe('freres_soeurs');
    expect(n.abattementLegal).toBe(e(1_594));
    // (10 000 − 1 594) × 35 % = 8 406 × 35 % = 2 942,10 → 2 942 €
    expect(n.droits).toBe(e(2_942));
  });
});
