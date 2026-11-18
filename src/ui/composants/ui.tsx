import { useId, useState, type ReactNode } from 'react';

export function Carte({
  titre,
  sousTitre,
  actions,
  children,
  className = '',
}: {
  titre?: ReactNode;
  sousTitre?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`carte-impression rounded-lg border border-trait bg-carte shadow-[0_1px_2px_rgba(28,36,51,0.04)] ${className}`}>
      {(titre || actions) && (
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-trait px-5 py-3.5">
          <div>
            {titre && <h2 className="font-serif text-lg font-semibold text-marine">{titre}</h2>}
            {sousTitre && <p className="mt-0.5 text-sm text-encre-3">{sousTitre}</p>}
          </div>
          {actions && <div className="flex flex-wrap gap-2 print:hidden">{actions}</div>}
        </header>
      )}
      <div className="px-5 py-4">{children}</div>
    </section>
  );
}

export function Champ({
  label,
  aide,
  children,
  htmlFor,
  className = '',
}: {
  label: ReactNode;
  aide?: ReactNode;
  children: ReactNode;
  htmlFor?: string;
  className?: string;
}) {
  return (
    <div className={`flex flex-col gap-1 ${className}`}>
      <label htmlFor={htmlFor} className="text-sm font-medium text-encre-2">
        {label}
      </label>
      {children}
      {aide && <p className="text-xs leading-snug text-encre-3">{aide}</p>}
    </div>
  );
}

const classeInput =
  'w-full rounded-md border bg-white px-3 py-2 text-[15px] text-encre outline-none transition focus:ring-2 disabled:bg-papier disabled:text-encre-3';
const bordureNormale = 'border-trait-fort focus:border-marine focus:ring-marine/15';
const bordureErreur = 'border-erreur focus:border-erreur focus:ring-erreur/15';

export function ChampTexte({
  label,
  valeur,
  onChange,
  aide,
  placeholder,
  className,
}: {
  label: ReactNode;
  valeur: string;
  onChange: (v: string) => void;
  aide?: ReactNode;
  placeholder?: string;
  className?: string;
}) {
  const id = useId();
  return (
    <Champ label={label} aide={aide} htmlFor={id} className={className}>
      <input id={id} className={`${classeInput} ${bordureNormale}`} value={valeur} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </Champ>
  );
}

/** Nombre saisi en texte (format français accepté : « 1 234,50 »). Une saisie illisible devient NaN (rejetée par la validation). */
function parseNombre(s: string): number {
  const nettoye = s.replace(/[\s  €%]/g, '').replace(',', '.');
  if (nettoye === '') return 0;
  return /^-?\d*\.?\d*$/.test(nettoye) ? Number(nettoye) : NaN;
}

const formatSaisie = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });

function ChampNumerique({
  label,
  valeur,
  onChange,
  aide,
  suffixe,
  format = true,
  className,
  invalide,
}: {
  label: ReactNode;
  valeur: number;
  onChange: (v: number) => void;
  aide?: ReactNode;
  suffixe?: string;
  format?: boolean;
  className?: string;
  invalide?: boolean;
}) {
  const id = useId();
  const affiche = (v: number) => (Number.isFinite(v) ? (format ? formatSaisie.format(v) : String(v)) : '');
  const [texte, setTexte] = useState(() => affiche(valeur));
  const [focus, setFocus] = useState(false);
  // Hors saisie, on affiche la valeur reformatée ; une saisie illisible est conservée telle quelle pour correction.
  const affichage = focus || !Number.isFinite(valeur) ? texte : affiche(valeur);
  const erreur = invalide || !Number.isFinite(valeur) || valeur < 0;
  return (
    <Champ label={label} aide={aide} htmlFor={id} className={className}>
      <div className="relative">
        <input
          id={id}
          inputMode="decimal"
          className={`${classeInput} chiffre text-right ${suffixe ? 'pr-9' : ''} ${erreur ? bordureErreur : bordureNormale}`}
          value={affichage}
          aria-invalid={erreur}
          onFocus={() => {
            setTexte(affichage);
            setFocus(true);
          }}
          onBlur={() => setFocus(false)}
          onChange={(e) => {
            setTexte(e.target.value);
            onChange(parseNombre(e.target.value));
          }}
        />
        {suffixe && <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-encre-3">{suffixe}</span>}
      </div>
    </Champ>
  );
}

export function ChampMontant(props: { label: ReactNode; valeur: number; onChange: (v: number) => void; aide?: ReactNode; className?: string }) {
  return <ChampNumerique {...props} suffixe="€" />;
}

export function ChampAge(props: { label: ReactNode; valeur: number; onChange: (v: number) => void; aide?: ReactNode; className?: string }) {
  const invalide = !Number.isInteger(props.valeur) || props.valeur > 125;
  return <ChampNumerique {...props} suffixe="ans" format={false} invalide={invalide} />;
}

export function ChampPourcent(props: { label: ReactNode; valeur: number; onChange: (v: number) => void; aide?: ReactNode; className?: string }) {
  return <ChampNumerique {...props} suffixe="%" invalide={props.valeur > 100} />;
}

export function ChampEntier(props: { label: ReactNode; valeur: number; onChange: (v: number) => void; className?: string }) {
  return <ChampNumerique {...props} format={false} invalide={!Number.isInteger(props.valeur) || props.valeur <= 0} />;
}

export function Choix<T extends string>({
  label,
  valeur,
  options,
  onChange,
  aide,
  className,
}: {
  label: ReactNode;
  valeur: T;
  options: readonly { valeur: T; libelle: string }[];
  onChange: (v: T) => void;
  aide?: ReactNode;
  className?: string;
}) {
  const id = useId();
  return (
    <Champ label={label} aide={aide} htmlFor={id} className={className}>
      <select id={id} className={`${classeInput} ${bordureNormale}`} value={valeur} onChange={(e) => onChange(e.target.value as T)}>
        {options.map((o) => (
          <option key={o.valeur} value={o.valeur}>
            {o.libelle}
          </option>
        ))}
      </select>
    </Champ>
  );
}

export function ChampDate({ label, valeur, onChange, aide, className }: { label: ReactNode; valeur: string; onChange: (v: string) => void; aide?: ReactNode; className?: string }) {
  const id = useId();
  return (
    <Champ label={label} aide={aide} htmlFor={id} className={className}>
      <input id={id} type="date" className={`${classeInput} ${bordureNormale}`} value={valeur} onChange={(e) => onChange(e.target.value)} />
    </Champ>
  );
}

export function Case({
  label,
  coche,
  onChange,
  aide,
}: {
  label: ReactNode;
  coche: boolean;
  onChange: (v: boolean) => void;
  aide?: ReactNode;
}) {
  const id = useId();
  return (
    <div className="flex items-start gap-2.5">
      <input id={id} type="checkbox" checked={coche} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-marine" />
      <div>
        <label htmlFor={id} className="text-sm text-encre">
          {label}
        </label>
        {aide && <p className="text-xs leading-snug text-encre-3">{aide}</p>}
      </div>
    </div>
  );
}

/** Groupe de boutons exclusifs (choix binaire ou court). */
export function Segmente<T extends string>({
  label,
  valeur,
  options,
  onChange,
}: {
  label?: ReactNode;
  valeur: T;
  options: readonly { valeur: T; libelle: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex flex-col gap-1">
      {label && <span className="text-sm font-medium text-encre-2">{label}</span>}
      <div role="radiogroup" className="inline-flex w-fit rounded-md border border-trait-fort bg-white p-0.5">
        {options.map((o) => (
          <button
            key={o.valeur}
            type="button"
            role="radio"
            aria-checked={valeur === o.valeur}
            onClick={() => onChange(o.valeur)}
            className={`rounded px-3 py-1.5 text-sm transition ${valeur === o.valeur ? 'bg-marine text-white' : 'text-encre-2 hover:bg-papier'}`}
          >
            {o.libelle}
          </button>
        ))}
      </div>
    </div>
  );
}

type VarianteBouton = 'primaire' | 'secondaire' | 'discret' | 'danger';

export function Bouton({
  children,
  onClick,
  variante = 'secondaire',
  disabled,
  type = 'button',
  className = '',
  title,
}: {
  children: ReactNode;
  onClick?: () => void;
  variante?: VarianteBouton;
  disabled?: boolean;
  type?: 'button' | 'submit';
  className?: string;
  title?: string;
}) {
  const styles: Record<VarianteBouton, string> = {
    primaire: 'bg-marine text-white hover:bg-marine/90 disabled:bg-encre-3',
    secondaire: 'border border-trait-fort bg-white text-encre hover:bg-papier disabled:text-encre-3',
    discret: 'text-marine hover:bg-marine-clair disabled:text-encre-3',
    danger: 'text-erreur hover:bg-erreur-fond',
  };
  return (
    <button
      type={type}
      title={title}
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex items-center justify-center gap-1.5 rounded-md px-3.5 py-2 text-sm font-medium transition disabled:cursor-not-allowed ${styles[variante]} ${className}`}
    >
      {children}
    </button>
  );
}

export function Grille({ children, colonnes = 2 }: { children: ReactNode; colonnes?: 2 | 3 | 4 }) {
  const cls = { 2: 'sm:grid-cols-2', 3: 'sm:grid-cols-2 lg:grid-cols-3', 4: 'sm:grid-cols-2 lg:grid-cols-4' }[colonnes];
  return <div className={`grid grid-cols-1 gap-4 ${cls}`}>{children}</div>;
}

export function Vide({ children }: { children: ReactNode }) {
  return <p className="rounded-md border border-dashed border-trait-fort px-4 py-3 text-sm text-encre-3">{children}</p>;
}
