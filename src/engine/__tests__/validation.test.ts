import { describe, expect, it } from 'vitest';
import { simuler } from '../simuler';
import { conjoint, donation, enfant, legs, situation } from './fabrique';

const codes = (res: ReturnType<typeof simuler>, niveau = 'erreur') => res.alertes.filter((a) => a.niveau === niveau).map((a) => a.code);

describe('Validation des saisies', () => {
  it('refuse les montants négatifs', () => {
    const res = simuler(situation((s) => (s.patrimoine.biensPropres = -1)));
    expect(res.valide).toBe(false);
    expect(codes(res)).toContain('montant_biensPropres');
  });

  it('refuse les âges invalides', () => {
    const res = simuler(
      situation((s) => {
        s.defunt.age = 130;
        conjoint(s, 'marie', 45.5);
      }),
    );
    expect(codes(res)).toEqual(expect.arrayContaining(['age_defunt', 'age_conjoint']));
  });

  it('refuse une donation au dernier vivant sans conjoint marié', () => {
    const res = simuler(
      situation((s) => {
        conjoint(s, 'pacse', 50);
        s.defunt.donationDernierVivant = true;
      }),
    );
    expect(codes(res)).toContain('ddv_sans_conjoint');
  });

  it('refuse des biens communs sans conjoint', () => {
    const res = simuler(situation((s) => (s.patrimoine.biensCommuns = 10_000)));
    expect(codes(res)).toContain('communs_sans_conjoint');
  });

  it('contrôle les donations', () => {
    const res = simuler(
      situation((s) => {
        s.famille.enfants = [enfant('A')];
        s.donations = [donation('Inconnu', 1_000, '2020-01-01'), donation('A', 1_000, '2027-01-01')];
      }),
    );
    expect(codes(res)).toEqual(expect.arrayContaining(['donation_beneficiaire', 'donation_posterieure']));
  });

  it('contrôle les legs', () => {
    const res = simuler(
      situation((s) => {
        s.famille.enfants = [enfant('A')];
        s.defunt.testament = true;
        s.legs = [
          { ...legs('A', { type: 'fraction', numerateur: 2, denominateur: 3 }), id: 'l1' },
          { ...legs('A', { type: 'fraction', numerateur: 2, denominateur: 3 }), id: 'l2' },
        ];
      }),
    );
    expect(codes(res)).toContain('legs_fractions_total');
  });

  it('avertit si l’année du décès diffère du millésime du barème', () => {
    expect(simuler(situation((s) => (s.dateDeces = '2025-06-30'))).alertes.some((a) => a.code === 'millesime_bareme')).toBe(true);
    expect(simuler(situation()).alertes.some((a) => a.code === 'millesime_bareme')).toBe(false);
  });

  it('avertit si le conjoint marié a moins de 18 ans (C. civ. art. 144)', () => {
    const res = simuler(situation((s) => conjoint(s, 'marie', 17)));
    expect(res.alertes.some((a) => a.code === 'age_conjoint_mariage')).toBe(true);
    expect(simuler(situation((s) => conjoint(s, 'marie', 18))).alertes.some((a) => a.code === 'age_conjoint_mariage')).toBe(false);
  });

  it('signale un enfant prédécédé sans postérité sans bloquer', () => {
    const res = simuler(
      situation((s) => {
        s.famille.enfants = [enfant('A'), enfant('B', { vivant: false })];
        s.patrimoine.biensPropres = 1_000;
      }),
    );
    expect(res.valide).toBe(true);
    expect(codes(res, 'info')).toContain('predecede_sans_posterite');
  });

  it('signale les cas hors périmètre sans bloquer le calcul', () => {
    const res = simuler(
      situation((s) => {
        s.famille.enfants = [enfant('A')];
        s.patrimoine.biensPropres = 1_000;
        s.horsPerimetre.assuranceVie = true;
        s.horsPerimetre.dutreil = true;
      }),
    );
    expect(res.valide).toBe(true);
    expect(codes(res, 'hors_perimetre')).toEqual(['hors_perimetre_assuranceVie', 'hors_perimetre_dutreil']);
  });
});
