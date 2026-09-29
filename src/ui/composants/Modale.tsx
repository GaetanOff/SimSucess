import { useEffect, useRef, type ReactNode } from 'react';

/** Fenêtre modale accessible reposant sur l'élément natif <dialog> (focus piégé, Échap pour fermer). */
export function Modale({ ouverte, titre, onFermer, children, actions }: { ouverte: boolean; titre: string; onFermer: () => void; children: ReactNode; actions?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (ouverte && !d.open) d.showModal();
    if (!ouverte && d.open) d.close();
  }, [ouverte]);
  return (
    <dialog
      ref={ref}
      onClose={onFermer}
      onClick={(e) => e.target === ref.current && onFermer()}
      className="m-auto w-[min(34rem,calc(100vw-2rem))] rounded-lg border border-trait bg-carte p-0 text-encre shadow-xl backdrop:bg-encre/40"
    >
      {ouverte && (
        <div>
          <header className="border-b border-trait px-5 py-3.5">
            <h2 className="font-serif text-lg font-semibold text-marine">{titre}</h2>
          </header>
          <div className="px-5 py-4">{children}</div>
          {actions && <footer className="flex flex-wrap justify-end gap-2 border-t border-trait bg-papier/60 px-5 py-3">{actions}</footer>}
        </div>
      )}
    </dialog>
  );
}
