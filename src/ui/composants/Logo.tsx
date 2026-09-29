import { MARQUE } from '../marque';

export function Logo({ taille = 'normale', clair = false }: { taille?: 'normale' | 'petite'; clair?: boolean }) {
  const dim = taille === 'petite' ? 'size-7' : 'size-9';
  return (
    <span className="inline-flex items-center gap-2.5">
      <svg viewBox="0 0 32 32" className={`${dim} shrink-0`} aria-hidden>
        <rect width="32" height="32" rx="7" fill={clair ? '#fffefb' : '#1f3358'} />
        <path d="M16 6l9 5v2H7v-2zM9 14h2v8H9zm6 0h2v8h-2zm6 0h2v8h-2zM7 23h18v3H7z" fill={clair ? '#1f3358' : '#c8a45c'} />
      </svg>
      <span className={`font-serif font-semibold tracking-tight ${taille === 'petite' ? 'text-lg' : 'text-xl'} ${clair ? 'text-white' : 'text-marine'}`}>{MARQUE.nom}</span>
    </span>
  );
}
