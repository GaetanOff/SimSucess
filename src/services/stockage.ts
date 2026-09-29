/**
 * Abstraction du stockage clé / valeur. L'implémentation navigateur s'appuie sur localStorage ;
 * tout accès est protégé (navigation privée, stockage bloqué) et bascule sur une mémoire volatile.
 */
export interface Stockage {
  lire(cle: string): string | null;
  ecrire(cle: string, valeur: string): void;
  supprimer(cle: string): void;
}

export function stockageMemoire(initial: Record<string, string> = {}): Stockage {
  const donnees = new Map(Object.entries(initial));
  return {
    lire: (cle) => donnees.get(cle) ?? null,
    ecrire: (cle, valeur) => void donnees.set(cle, valeur),
    supprimer: (cle) => void donnees.delete(cle),
  };
}

export function stockageNavigateur(): Stockage {
  const secours = stockageMemoire();
  const ls = (): globalThis.Storage | null => {
    try {
      return globalThis.localStorage ?? null;
    } catch {
      return null;
    }
  };
  return {
    lire(cle) {
      try {
        return ls()?.getItem(cle) ?? secours.lire(cle);
      } catch {
        return secours.lire(cle);
      }
    },
    ecrire(cle, valeur) {
      try {
        const s = ls();
        if (s) s.setItem(cle, valeur);
        else secours.ecrire(cle, valeur);
      } catch {
        secours.ecrire(cle, valeur);
      }
    },
    supprimer(cle) {
      try {
        ls()?.removeItem(cle);
      } catch {
        /* ignoré */
      }
      secours.supprimer(cle);
    },
  };
}

export function lireJson<T>(stockage: Stockage, cle: string, defaut: T): T {
  const brut = stockage.lire(cle);
  if (brut === null) return defaut;
  try {
    return JSON.parse(brut) as T;
  } catch {
    return defaut;
  }
}

export function ecrireJson(stockage: Stockage, cle: string, valeur: unknown): void {
  stockage.ecrire(cle, JSON.stringify(valeur));
}
