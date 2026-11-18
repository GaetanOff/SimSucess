/**
 * Abstraction du stockage clé / valeur. L'implémentation navigateur s'appuie sur localStorage.
 * Si celui-ci est indisponible dès le départ (stockage bloqué, certains modes privés), une mémoire
 * volatile le remplace. S'il est disponible mais refuse une écriture (quota dépassé), l'erreur est
 * remontée (`ErreurStockage`) pour que l'interface signale l'échec au lieu de perdre la donnée en silence.
 */

export class ErreurStockage extends Error {
  constructor(message = 'Le stockage du navigateur est plein ou inaccessible : la modification n’a pas été enregistrée. Exportez vos dossiers puis libérez de l’espace.') {
    super(message);
    this.name = 'ErreurStockage';
  }
}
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

/** localStorage s'il est utilisable (essai d'écriture), sinon `null`. */
function localStorageUtilisable(): globalThis.Storage | null {
  try {
    const ls = globalThis.localStorage;
    if (!ls) return null;
    const cle = 'simsuccess:sonde';
    ls.setItem(cle, '1');
    ls.removeItem(cle);
    return ls;
  } catch {
    return null;
  }
}

export function stockageNavigateur(ls: globalThis.Storage | null = localStorageUtilisable()): Stockage {
  if (!ls) return stockageMemoire();
  return {
    lire(cle) {
      try {
        return ls.getItem(cle);
      } catch {
        return null;
      }
    },
    ecrire(cle, valeur) {
      try {
        ls.setItem(cle, valeur);
      } catch {
        throw new ErreurStockage();
      }
    },
    supprimer(cle) {
      try {
        ls.removeItem(cle);
      } catch {
        /* ignoré */
      }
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
