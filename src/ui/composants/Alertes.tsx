import type { Alerte, NiveauAlerte } from '../../engine';

const STYLES: Record<NiveauAlerte, { classe: string; icone: string; titre: string }> = {
  erreur: { classe: 'border-erreur/30 bg-erreur-fond text-erreur', icone: '✕', titre: 'Erreur' },
  avertissement: { classe: 'border-avert/30 bg-avert-fond text-avert', icone: '!', titre: 'Attention' },
  hors_perimetre: { classe: 'border-hors/30 bg-hors-fond text-hors', icone: '⊘', titre: 'Non géré' },
  info: { classe: 'border-info/25 bg-info-fond text-info', icone: 'i', titre: 'Information' },
};

const ORDRE: NiveauAlerte[] = ['erreur', 'hors_perimetre', 'avertissement', 'info'];

/** Liste d'alertes triées par gravité ; les doublons (même code, même message) sont fusionnés. */
export function ListeAlertes({ alertes, niveaux = ORDRE }: { alertes: readonly Alerte[]; niveaux?: NiveauAlerte[] }) {
  const vues = new Set<string>();
  const filtrees = alertes
    .filter((a) => niveaux.includes(a.niveau))
    .filter((a) => {
      const cle = `${a.code}|${a.message}`;
      if (vues.has(cle)) return false;
      vues.add(cle);
      return true;
    })
    .toSorted((a, b) => ORDRE.indexOf(a.niveau) - ORDRE.indexOf(b.niveau));
  if (filtrees.length === 0) return null;
  return (
    <ul className="flex flex-col gap-2">
      {filtrees.map((a, i) => {
        const s = STYLES[a.niveau];
        return (
          <li key={`${a.code}-${i}`} className={`carte-impression flex gap-3 rounded-md border px-3.5 py-2.5 text-sm ${s.classe}`}>
            <span aria-hidden className="mt-px flex size-5 shrink-0 items-center justify-center rounded-full border border-current text-[11px] font-bold">
              {s.icone}
            </span>
            <div className="text-encre">
              <span className="font-semibold">{s.titre} — </span>
              {a.message}
              {a.articles && a.articles.length > 0 && <span className="ml-1 text-xs text-encre-3">({a.articles.join(' ; ')})</span>}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
