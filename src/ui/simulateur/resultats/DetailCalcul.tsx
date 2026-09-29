import { useState } from 'react';
import { formatEuros, type Etape } from '../../../engine';
import { Bouton } from '../../composants/ui';

/** Détail « pas à pas » : une section repliable par étape du calcul, toutes dépliées à l'impression. */
export function DetailCalcul({ etapes }: { etapes: readonly Etape[] }) {
  const [ouvertes, setOuvertes] = useState<Set<string>>(() => new Set(etapes.slice(0, 1).map((e) => e.id)));
  const basculer = (id: string) =>
    setOuvertes((prec) => {
      const s = new Set(prec);
      if (s.has(id)) s.delete(id);
      else s.add(id);
      return s;
    });

  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2 print:hidden">
        <Bouton variante="discret" onClick={() => setOuvertes(new Set(etapes.map((e) => e.id)))}>
          Tout déplier
        </Bouton>
        <Bouton variante="discret" onClick={() => setOuvertes(new Set())}>
          Tout replier
        </Bouton>
      </div>
      <ol className="flex flex-col gap-2">
        {etapes.map((etape, i) => {
          const ouvert = ouvertes.has(etape.id);
          return (
            <li key={etape.id} className="carte-impression rounded-md border border-trait bg-white">
              <button
                type="button"
                onClick={() => basculer(etape.id)}
                aria-expanded={ouvert}
                className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-papier/70"
              >
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-marine text-xs font-semibold text-white">{i + 1}</span>
                <span className="flex-1 font-serif font-semibold text-marine">{etape.titre}</span>
                <span className="text-encre-3 print:hidden" aria-hidden>
                  {ouvert ? '−' : '+'}
                </span>
              </button>
              <div className={`${ouvert ? '' : 'hidden'} border-t border-trait px-4 py-3 print:block`}>
                {etape.articles.length > 0 && (
                  <div className="mb-2.5 flex flex-wrap gap-1.5">
                    {etape.articles.map((a) => (
                      <span key={a} className="rounded border border-or/30 bg-or-clair px-1.5 py-0.5 text-[11px] text-or">
                        {a}
                      </span>
                    ))}
                  </div>
                )}
                <table className="w-full text-sm">
                  <tbody>
                    {etape.lignes.map((l, j) => {
                      const estTexteSeul = !l.libelle && l.montant === undefined;
                      if (estTexteSeul) {
                        return (
                          <tr key={j}>
                            <td colSpan={2} className="py-1 text-encre-2 italic">
                              {l.texte}
                            </td>
                          </tr>
                        );
                      }
                      return (
                        <tr key={j} className="border-b border-trait/70 last:border-0">
                          <td className="py-1.5 pr-4 text-encre">
                            <span className={l.libelle?.startsWith('  ') ? 'pl-4 text-encre-2' : ''}>{l.libelle?.trim()}</span>
                            {l.texte && <span className="ml-1 text-encre-2">{l.libelle ? ` : ${l.texte}` : l.texte}</span>}
                          </td>
                          <td className="chiffre whitespace-nowrap py-1.5 text-right text-encre">
                            {l.montant !== undefined ? formatEuros(l.montant, l.montant % 100 !== 0) : ''}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
