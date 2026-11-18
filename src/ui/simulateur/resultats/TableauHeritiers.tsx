import { formatEuros, type LigneHeritier, type Resultat } from '../../../engine';

function Montant({ v, fort = false }: { v: number; fort?: boolean }) {
  return <span className={`chiffre whitespace-nowrap text-encre ${fort ? 'font-semibold' : ''}`}>{formatEuros(v)}</span>;
}

function detailValeur(h: LigneHeritier): string | null {
  const morceaux: string[] = [];
  if (h.valeurUsufruitNominale) morceaux.push(`usufruit sur ${formatEuros(h.valeurUsufruitNominale)}`);
  if (h.valeurNueProprieteNominale) morceaux.push(`nue-propriété sur ${formatEuros(h.valeurNueProprieteNominale)}`);
  return morceaux.length ? morceaux.join(', ') : null;
}

/** La valeur reçue est l'assiette des droits, qui peut différer de la part civile nominale. */
const AIDE_VALEUR_FISCALE =
  'Assiette des droits : usufruit et nue-propriété valorisés selon l’âge de l’usufruitier (CGI art. 669), frais funéraires au forfait de 1 500 € (CGI art. 775).';

/** Détail des sommes dues : droits de succession et prélèvement de l'assurance-vie (CGI art. 990 I). */
function detailDu(h: LigneHeritier): string | null {
  const prelevement = h.assuranceVie?.prelevement990I ?? 0;
  return prelevement ? `dont ${formatEuros(prelevement)} de prélèvement` : null;
}

function detailAssuranceVie(h: LigneHeritier): string | null {
  const d = h.assuranceVie;
  if (!d) return null;
  if (d.exonere) return 'exonérée';
  return d.taxable757B ? `dont ${formatEuros(d.taxable757B)} taxés aux droits (art. 757 B)` : null;
}

export function TableauHeritiers({ resultat }: { resultat: Resultat }) {
  const { heritiers } = resultat;
  const totalRecu = heritiers.reduce((a, h) => a + h.valeurRecue, 0);
  const avecAv = resultat.totalCapitauxAssuranceVie > 0;
  return (
    <>
    <ul className="flex flex-col gap-3 md:hidden print:hidden">
      {heritiers.map((h) => (
        <li key={h.personneId} className="rounded-md border border-trait bg-white p-3">
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-medium text-encre">{h.nom}</span>
            <span className="text-xs text-encre-3">{h.lien}</span>
          </div>
          <p className="mt-0.5 text-sm text-encre-2">{h.partCivile}</p>
          <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
            <dt className="text-encre-3" title={AIDE_VALEUR_FISCALE}>Valeur fiscale reçue</dt>
            <dd className="text-right"><Montant v={h.valeurRecue} /></dd>
            {h.assuranceVie && (
              <>
                <dt className="text-encre-3">Assurance-vie (hors succession)</dt>
                <dd className="text-right"><Montant v={h.assuranceVie.capital} /></dd>
              </>
            )}
            {h.exonere ? (
              <>
                <dt className="text-encre-3">Droits</dt>
                <dd className="text-right text-marine">Exonéré</dd>
              </>
            ) : (
              <>
                <dt className="text-encre-3">Abattement</dt>
                <dd className="text-right"><Montant v={h.abattementApplique} /></dd>
                <dt className="text-encre-3">Base taxable</dt>
                <dd className="text-right"><Montant v={h.baseTaxable} /></dd>
                <dt className="text-encre-3">{h.assuranceVie?.prelevement990I ? 'Droits et prélèvement' : 'Droits dus'}</dt>
                <dd className="text-right">
                  <Montant v={h.totalDu} fort />
                  {detailDu(h) && <div className="text-xs text-encre-3">{detailDu(h)}</div>}
                </dd>
              </>
            )}
            <dt className="font-medium text-encre">Net perçu</dt>
            <dd className="text-right"><Montant v={h.netPercu} fort /></dd>
          </dl>
        </li>
      ))}
      <li className="flex justify-between rounded-md bg-marine-clair px-3 py-2 text-sm font-semibold text-marine">
        <span>{avecAv ? 'Total des droits et prélèvements' : 'Total des droits'}</span>
        <span className="chiffre">{formatEuros(resultat.totalDroits)}</span>
      </li>
    </ul>
    <div className="-mx-5 hidden overflow-x-auto px-5 md:block print:block">
      <table className={`w-full border-collapse text-sm ${avecAv ? 'min-w-[980px]' : 'min-w-[860px]'}`}>
        <thead>
          <tr className="border-b-2 border-marine/80 text-left text-xs uppercase tracking-wide text-encre-3">
            <th className="py-2 pr-3 font-semibold">Bénéficiaire</th>
            <th className="py-2 pr-3 font-semibold">Part civile</th>
            <th className="py-2 pr-3 text-right font-semibold" title={AIDE_VALEUR_FISCALE}>
              Valeur fiscale reçue
            </th>
            {avecAv && (
              <th className="py-2 pr-3 text-right font-semibold" title="Capitaux versés hors succession aux bénéficiaires désignés (C. assur. art. L132-12).">
                Assurance-vie
              </th>
            )}
            <th className="py-2 pr-3 text-right font-semibold">Abattement</th>
            <th className="py-2 pr-3 text-right font-semibold">Base taxable</th>
            <th className="py-2 pr-3 text-right font-semibold">{avecAv ? 'Droits et prélèvements' : 'Droits dus'}</th>
            <th className="py-2 text-right font-semibold">Net perçu</th>
          </tr>
        </thead>
        <tbody>
          {heritiers.map((h) => {
            const detail = detailValeur(h);
            return (
              <tr key={h.personneId} className="border-b border-trait align-top">
                <td className="py-2.5 pr-3">
                  <div className="font-medium text-encre">{h.nom}</div>
                  <div className="text-xs text-encre-3">{h.lien}</div>
                </td>
                <td className="py-2.5 pr-3 text-encre-2">
                  {h.partCivile}
                  {h.donationsRappelees > 0 && <div className="text-xs text-encre-3">Donations rappelées : {formatEuros(h.donationsRappelees)}</div>}
                </td>
                <td className="py-2.5 pr-3 text-right">
                  <Montant v={h.valeurRecue} />
                  {detail && <div className="text-xs text-encre-3">{detail}</div>}
                </td>
                {avecAv && (
                  <td className="py-2.5 pr-3 text-right">
                    {h.assuranceVie ? (
                      <>
                        <Montant v={h.assuranceVie.capital} />
                        {detailAssuranceVie(h) && <div className="text-xs text-encre-3">{detailAssuranceVie(h)}</div>}
                      </>
                    ) : (
                      <span className="text-encre-3">—</span>
                    )}
                  </td>
                )}
                <td className="py-2.5 pr-3 text-right">
                  {h.exonere ? (
                    <span className="text-encre-3">—</span>
                  ) : (
                    <>
                      <Montant v={h.abattementApplique} />
                      {h.abattementConsommeParDonations > 0 && (
                        <div className="text-xs text-encre-3">
                          sur {formatEuros(h.abattementLegal)}, dont {formatEuros(h.abattementConsommeParDonations)} déjà utilisés
                        </div>
                      )}
                    </>
                  )}
                </td>
                <td className="py-2.5 pr-3 text-right">{h.exonere ? <span className="text-encre-3">—</span> : <Montant v={h.baseTaxable} />}</td>
                <td className="py-2.5 pr-3 text-right">
                  {h.exonere ? (
                    <span className="rounded bg-marine-clair px-1.5 py-0.5 text-xs font-medium text-marine">Exonéré</span>
                  ) : (
                    <>
                      <Montant v={h.totalDu} fort />
                      {detailDu(h) && <div className="text-xs text-encre-3">{detailDu(h)}</div>}
                      <div className="text-xs text-encre-3">{h.libelleTarif}</div>
                    </>
                  )}
                </td>
                <td className="py-2.5 text-right">
                  <Montant v={h.netPercu} fort />
                </td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr className="border-t-2 border-marine/80 font-semibold">
            <td className="py-2.5 pr-3" colSpan={2}>
              Total
            </td>
            <td className="py-2.5 pr-3 text-right">
              <Montant v={totalRecu} fort />
            </td>
            {avecAv && (
              <td className="py-2.5 pr-3 text-right">
                <Montant v={resultat.totalCapitauxAssuranceVie} fort />
              </td>
            )}
            <td colSpan={2} />
            <td className="py-2.5 pr-3 text-right">
              <Montant v={resultat.totalDroits} fort />
            </td>
            <td className="py-2.5 text-right">
              <Montant v={resultat.totalNet} fort />
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
    </>
  );
}
