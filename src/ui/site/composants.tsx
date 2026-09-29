import type { ReactNode } from 'react';
import { Link } from 'react-router';

/** Bandeau d'en-tête des pages intérieures du site. */
export function EnTetePage({ surtitre, titre, children }: { surtitre?: string; titre: string; children?: ReactNode }) {
  return (
    <div className="border-b border-trait bg-carte">
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
        {surtitre && <p className="mb-2 text-sm font-medium uppercase tracking-wider text-or">{surtitre}</p>}
        <h1 className="max-w-3xl font-serif text-3xl font-semibold leading-tight text-marine sm:text-4xl">{titre}</h1>
        {children && <div className="mt-4 max-w-2xl text-lg leading-relaxed text-encre-2">{children}</div>}
      </div>
    </div>
  );
}

export function Section({ children, className = '', id }: { children: ReactNode; className?: string; id?: string }) {
  return (
    <section id={id} className={`mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16 ${className}`}>
      {children}
    </section>
  );
}

export function TitreSection({ surtitre, titre, children }: { surtitre?: string; titre: string; children?: ReactNode }) {
  return (
    <div className="mb-8 max-w-2xl">
      {surtitre && <p className="mb-2 text-sm font-medium uppercase tracking-wider text-or">{surtitre}</p>}
      <h2 className="font-serif text-2xl font-semibold text-marine sm:text-3xl">{titre}</h2>
      {children && <p className="mt-3 leading-relaxed text-encre-2">{children}</p>}
    </div>
  );
}

/** Mise en forme du texte éditorial (guide, pages légales). */
export function Prose({ children }: { children: ReactNode }) {
  return (
    <div className="max-w-3xl text-[16.5px] leading-relaxed text-encre [&_a]:text-marine [&_a]:underline [&_a]:underline-offset-2 [&_h2]:mb-3 [&_h2]:mt-10 [&_h2]:font-serif [&_h2]:text-2xl [&_h2]:font-semibold [&_h2]:text-marine [&_h3]:mb-2 [&_h3]:mt-6 [&_h3]:font-semibold [&_h3]:text-encre [&_li]:mt-1.5 [&_ol]:my-4 [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:my-4 [&_strong]:font-semibold [&_ul]:my-4 [&_ul]:list-disc [&_ul]:pl-6">
      {children}
    </div>
  );
}

export function Encadre({ titre, children, ton = 'or' }: { titre: string; children: ReactNode; ton?: 'or' | 'marine' }) {
  return (
    <aside className={`my-6 rounded-lg border px-5 py-4 ${ton === 'or' ? 'border-or/30 bg-or-clair' : 'border-marine/20 bg-marine-clair'}`}>
      <p className={`mb-1 text-sm font-semibold uppercase tracking-wide ${ton === 'or' ? 'text-or' : 'text-marine'}`}>{titre}</p>
      <div className="text-encre [&_p]:my-2">{children}</div>
    </aside>
  );
}

export function LienBouton({ vers, children, variante = 'primaire' }: { vers: string; children: ReactNode; variante?: 'primaire' | 'secondaire' | 'clair' }) {
  const styles = {
    primaire: 'bg-marine text-white hover:bg-marine/90',
    secondaire: 'border border-trait-fort bg-white text-encre hover:bg-papier',
    clair: 'bg-white text-marine hover:bg-or-clair',
  }[variante];
  return (
    <Link to={vers} className={`inline-flex items-center justify-center gap-2 rounded-md px-5 py-3 text-[15px] font-medium transition ${styles}`}>
      {children}
    </Link>
  );
}

/** Tableau éditorial compact. */
export function TableauSimple({ entetes, lignes, alignDroite = [] }: { entetes: string[]; lignes: ReactNode[][]; alignDroite?: number[] }) {
  return (
    <div className="my-5 overflow-x-auto rounded-lg border border-trait bg-white">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-trait bg-papier text-left text-xs uppercase tracking-wide text-encre-3">
            {entetes.map((e, i) => (
              <th key={e} className={`px-4 py-2.5 font-semibold ${alignDroite.includes(i) ? 'text-right' : ''}`}>
                {e}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {lignes.map((l, i) => (
            <tr key={i} className="border-b border-trait/70 last:border-0">
              {l.map((c, j) => (
                <td key={j} className={`chiffre px-4 py-2.5 ${alignDroite.includes(j) ? 'text-right' : ''}`}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
