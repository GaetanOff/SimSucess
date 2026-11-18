import { useState } from 'react';
import { formatEuros, type Resultat } from '../../../engine';

/**
 * Répartition de la valeur reçue par bénéficiaire : barres horizontales empilées « net perçu » + « droits ».
 * Palette à deux séries validée (contraste ≥ 3:1, séparation daltonisme ΔE > 20) ; valeurs en étiquettes
 * directes et tableau détaillé à côté : l'identité ne repose jamais sur la seule couleur.
 */
/** Part de la piste réservée aux barres ; le reste accueille l'étiquette de valeur. */
const LARGEUR_UTILE = 0.75;

export function Repartition({ resultat }: { resultat: Resultat }) {
  const [survol, setSurvol] = useState<string | null>(null);
  // Valeur totale : part successorale (valeur fiscale) et capitaux d'assurance-vie ; droits : y compris les prélèvements.
  const lignes = resultat.heritiers.filter((h) => h.valeurTotale > 0);
  const max = Math.max(1, ...lignes.map((h) => h.valeurTotale));
  const total = lignes.reduce((a, h) => a + h.valeurTotale, 0);
  const avecAv = resultat.totalCapitauxAssuranceVie > 0;
  const libelleDroits = avecAv ? 'Droits et prélèvements' : 'Droits de succession';

  if (lignes.length === 0) return <p className="text-sm text-encre-3">Aucune valeur transmise.</p>;

  return (
    <figure className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-encre-2" aria-hidden>
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-serie-net" /> Net perçu
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-serie-droits" /> {libelleDroits}
        </span>
      </div>
      <ul className="flex flex-col gap-1">
        {lignes.map((h) => {
          const partNet = (h.netPercu / max) * 100;
          const partDroits = (h.totalDu / max) * 100;
          const actif = survol === h.personneId;
          return (
            <li
              key={h.personneId}
              className={`relative grid grid-cols-[minmax(6rem,11rem)_1fr] items-center gap-3 rounded px-1 py-1.5 ${actif ? 'bg-papier' : ''}`}
              onMouseEnter={() => setSurvol(h.personneId)}
              onMouseLeave={() => setSurvol(null)}
              aria-label={`${h.nom} : ${formatEuros(h.valeurTotale)} reçus, dont ${formatEuros(h.totalDu)} de ${libelleDroits.toLowerCase()}`}
            >
              <span className="truncate text-sm text-encre" title={h.nom}>
                {h.nom}
              </span>
              <div className="flex items-center gap-2">
                <div className="flex h-4 min-w-0 flex-1 items-center">
                  <div className="flex h-full items-stretch gap-[2px]" style={{ width: `${(partNet + partDroits) * LARGEUR_UTILE}%` }}>
                    {h.netPercu > 0 && (
                      <div className={`h-full bg-serie-net ${h.totalDu > 0 ? '' : 'rounded-r'}`} style={{ flexGrow: h.netPercu, flexBasis: 0 }} />
                    )}
                    {h.totalDu > 0 && <div className="h-full rounded-r bg-serie-droits" style={{ flexGrow: h.totalDu, flexBasis: 0, minWidth: 2 }} />}
                  </div>
                  <span className="chiffre ml-2 whitespace-nowrap text-xs text-encre-2">
                    {formatEuros(h.valeurTotale)} · {Math.round((h.valeurTotale / total) * 100)} %
                  </span>
                </div>
              </div>
              {actif && (
                <div className="chiffre pointer-events-none absolute left-[min(12rem,40%)] top-full z-10 mt-1 w-60 rounded-md border border-trait bg-carte p-2.5 text-xs shadow-md print:hidden">
                  <div className="mb-1 font-semibold text-encre">{h.nom}</div>
                  <div className="flex justify-between gap-3 text-encre-2">
                    <span className="flex items-center gap-1.5">
                      <span className="size-2 rounded-sm bg-serie-net" />
                      Net perçu
                    </span>
                    <span className="text-encre">{formatEuros(h.netPercu)}</span>
                  </div>
                  <div className="flex justify-between gap-3 text-encre-2">
                    <span className="flex items-center gap-1.5">
                      <span className="size-2 rounded-sm bg-serie-droits" />
                      {avecAv ? 'Droits et prélèvement' : 'Droits'}
                    </span>
                    <span className="text-encre">{formatEuros(h.totalDu)}</span>
                  </div>
                  <div className="mt-1 flex justify-between gap-3 border-t border-trait pt-1 text-encre-2">
                    <span>Valeur reçue</span>
                    <span className="font-semibold text-encre">{formatEuros(h.valeurTotale)}</span>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <figcaption className="text-xs text-encre-3">
        Valeurs fiscales (usufruit et nue-propriété valorisés selon CGI art. 669){avecAv ? ', capitaux d’assurance-vie compris' : ''}. Total transmis : {formatEuros(total)}.
      </figcaption>
    </figure>
  );
}
