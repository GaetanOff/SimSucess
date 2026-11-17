import { ErreurAuth } from '../../services/auth';
import { ErreurConflit } from '../../services/dossiers';
import { ErreurFormat } from '../../services/format';
import { ErreurStockage } from '../../services/stockage';

/** Message affichable pour une erreur des services ; message générique sinon. */
export function messageErreur(err: unknown, defaut = 'Opération impossible.'): string {
  return err instanceof ErreurAuth || err instanceof ErreurStockage || err instanceof ErreurFormat || err instanceof ErreurConflit ? err.message : defaut;
}
