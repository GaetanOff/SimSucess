import { describe, expect, it } from 'vitest';
import { BAREME_2026 } from '../config/bareme-2026';
import { estDansLeDelai } from '../dates';
import { tauxNuePropriete, tauxUsufruit } from '../demembrement';
import { Fraction } from '../fraction';
import { appliquerFraction, arrondiEuro, formatEuros, mulDiv, repartirEgal } from '../money';

describe('Fraction', () => {
  it('normalise et calcule exactement', () => {
    expect(Fraction.of(2, 8).toString()).toBe('1/4');
    expect(Fraction.of(3, 4).fois(Fraction.of(1, 2)).toString()).toBe('3/8');
    expect(Fraction.UN.moins(Fraction.of(1, 3)).toString()).toBe('2/3');
    expect(Fraction.of(1, 3).plus(Fraction.of(1, 6)).toString()).toBe('1/2');
    expect(Fraction.of(1, 2).divisePar(3).toString()).toBe('1/6');
    expect(Fraction.of(-1, -2).toString()).toBe('1/2');
    expect(Fraction.of(0, 5).estNulle()).toBe(true);
  });

  it('refuse les dénominateurs nuls', () => {
    expect(() => Fraction.of(1, 0)).toThrow();
  });
});

describe('Montants', () => {
  it('arrondit au centime sans perte de précision', () => {
    expect(mulDiv(100, 1, 3)).toBe(33);
    expect(mulDiv(200, 1, 3)).toBe(67);
    expect(mulDiv(99_999_999_999_99, 7, 9)).toBe(77_777_777_777_77);
    expect(appliquerFraction(30_000_000, Fraction.of(3, 8))).toBe(11_250_000);
  });

  it('arrondit les droits à l’euro le plus proche', () => {
    expect(arrondiEuro(2_819_435)).toBe(2_819_400);
    expect(arrondiEuro(86_595)).toBe(86_600);
  });

  it('répartit également au centime près', () => {
    expect(repartirEgal(100, 3)).toEqual([34, 33, 33]);
  });

  it('formate « 1 234 567 € »', () => {
    expect(formatEuros(123_456_700).replace(/\s/g, ' ')).toBe('1 234 567 €');
  });
});

describe('Barème de l’usufruit — CGI art. 669', () => {
  it.each([
    [0, 90],
    [20, 90],
    [21, 80],
    [30, 80],
    [31, 70],
    [50, 60],
    [51, 50],
    [60, 50],
    [61, 40],
    [70, 40],
    [71, 30],
    [80, 30],
    [81, 20],
    [90, 20],
    [91, 10],
    [105, 10],
  ])('à %i ans, usufruit = %i %%', (age, pourcent) => {
    expect(tauxUsufruit(age, BAREME_2026).toNumber() * 100).toBeCloseTo(pourcent);
    expect(tauxNuePropriete(age, BAREME_2026).toNumber() * 100).toBeCloseTo(100 - pourcent);
  });
});

describe('Délai de rappel fiscal — CGI art. 784', () => {
  it('rappelle une donation de moins de 15 ans, pas celle d’exactement 15 ans', () => {
    expect(estDansLeDelai('2011-09-30', '2026-09-29', 15)).toBe(true);
    expect(estDansLeDelai('2011-09-29', '2026-09-29', 15)).toBe(false);
    expect(estDansLeDelai('2026-09-30', '2026-09-29', 15)).toBe(false);
  });
});
