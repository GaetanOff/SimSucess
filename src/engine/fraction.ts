/**
 * Fraction rationnelle exacte.
 *
 * Les quotes-parts successorales (1/4, 3/8, 1/12…) sont manipulées sous forme de
 * fractions pour éviter toute erreur d'arrondi : la conversion en montant n'a lieu
 * qu'au dernier moment (voir `appliquerFraction` dans money.ts).
 */
export class Fraction {
  private constructor(
    readonly num: number,
    readonly den: number,
  ) {}

  static of(num: number, den = 1): Fraction {
    if (!Number.isInteger(num) || !Number.isInteger(den)) {
      throw new Error(`Fraction non entière : ${num}/${den}`);
    }
    if (den === 0) throw new Error('Fraction : dénominateur nul');
    if (den < 0) {
      num = -num;
      den = -den;
    }
    const g = pgcd(Math.abs(num), den);
    const n = num / g;
    const d = den / g;
    if (!Number.isSafeInteger(n) || !Number.isSafeInteger(d)) {
      throw new Error('Fraction : dépassement de précision');
    }
    return new Fraction(n === 0 ? 0 : n, d);
  }

  static fromTuple([num, den]: readonly [number, number]): Fraction {
    return Fraction.of(num, den);
  }

  static readonly ZERO = Fraction.of(0);
  static readonly UN = Fraction.of(1);

  plus(o: Fraction): Fraction {
    return Fraction.of(this.num * o.den + o.num * this.den, this.den * o.den);
  }

  moins(o: Fraction): Fraction {
    return Fraction.of(this.num * o.den - o.num * this.den, this.den * o.den);
  }

  fois(o: Fraction | number): Fraction {
    const f = typeof o === 'number' ? Fraction.of(o) : o;
    return Fraction.of(this.num * f.num, this.den * f.den);
  }

  divisePar(o: Fraction | number): Fraction {
    const f = typeof o === 'number' ? Fraction.of(o) : o;
    if (f.num === 0) throw new Error('Fraction : division par zéro');
    return Fraction.of(this.num * f.den, this.den * f.num);
  }

  estNulle(): boolean {
    return this.num === 0;
  }

  comparer(o: Fraction): number {
    return Math.sign(this.num * o.den - o.num * this.den);
  }

  egale(o: Fraction): boolean {
    return this.comparer(o) === 0;
  }

  toNumber(): number {
    return this.num / this.den;
  }

  /** « 1/4 », « 1 », « 0 ». */
  toString(): string {
    return this.den === 1 ? String(this.num) : `${this.num}/${this.den}`;
  }
}

export function sommeFractions(fractions: readonly Fraction[]): Fraction {
  return fractions.reduce((acc, f) => acc.plus(f), Fraction.ZERO);
}

function pgcd(a: number, b: number): number {
  while (b !== 0) [a, b] = [b, a % b];
  return a === 0 ? 1 : a;
}
