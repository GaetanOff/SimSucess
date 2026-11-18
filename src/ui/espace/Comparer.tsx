import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { formatEuros, LIBELLES_OPTIONS, simuler, type LigneHeritier, type Resultat } from '../../engine';
import type { Dossier } from '../../services/dossiers';
import { messageErreur } from '../composants/erreurs';
import { useTitre } from '../composants/useTitre';
import { Bouton, Carte, Choix } from '../composants/ui';
import { useSession, useUtilisateur } from './session';

function ecart(a: number, b: number): string {
  const d = b - a;
  if (d === 0) return '=';
  return `${d > 0 ? '+' : '−'} ${formatEuros(Math.abs(d))}`;
}

export function Comparer() {
  useTitre('Comparer deux scénarios');
  const utilisateur = useUtilisateur();
  const { services } = useSession();
  const naviguer = useNavigate();
  const [params, setParams] = useSearchParams();
  const [dossiers, setDossiers] = useState<Dossier[] | null>(null);

  useEffect(() => {
    services.dossiers.lister(utilisateur.id).then(setDossiers);
  }, [services, utilisateur.id]);

  const idA = params.get('a') ?? '';
  const idB = params.get('b') ?? '';
  const choisir = (cle: 'a' | 'b', id: string) =>
    setParams(
      (p) => {
        const n = new URLSearchParams(p);
        if (id) n.set(cle, id);
        else n.delete(cle);
        return n;
      },
      { replace: true },
    );

  const a = dossiers?.find((d) => d.id === idA) ?? null;
  const b = dossiers?.find((d) => d.id === idB) ?? null;
  const rA = useMemo(() => (a ? simuler(a.situation) : null), [a]);
  const rB = useMemo(() => (b ? simuler(b.situation) : null), [b]);

  if (dossiers === null) return <p className="text-encre-3">Chargement…</p>;

  const options = [{ valeur: '', libelle: '— Choisir un dossier —' }, ...dossiers.map((d) => ({ valeur: d.id, libelle: d.nom }))];

  const creerVariante = async () => {
    if (!a) return;
    try {
      const copie = await services.dossiers.dupliquer(utilisateur.id, a.id);
      naviguer(`/espace/dossiers/${copie.id}`);
    } catch (err) {
      window.alert(messageErreur(err));
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-serif text-2xl font-semibold text-marine">Comparer deux scénarios</h1>
        <p className="text-sm text-encre-3">
          Pour tester une variante (option du conjoint, donation, testament…), dupliquez un dossier, modifiez la copie puis comparez-les ici.
        </p>
      </div>

      <Carte>
        <div className="grid grid-cols-1 items-end gap-4 md:grid-cols-[1fr_1fr_auto]">
          <Choix label="Scénario A" valeur={idA} options={options} onChange={(v) => choisir('a', v)} />
          <Choix label="Scénario B" valeur={idB} options={options.filter((o) => o.valeur !== idA || o.valeur === '')} onChange={(v) => choisir('b', v)} />
          <Bouton disabled={!a} onClick={creerVariante} title="Crée une copie du scénario A et l’ouvre pour modification">
            Créer une variante de A
          </Bouton>
        </div>
        {dossiers.length < 2 && (
          <p className="mt-3 text-sm text-encre-2">
            Il faut au moins deux dossiers. <Link to="/espace" className="text-marine underline">Retour à mes dossiers</Link>
          </p>
        )}
      </Carte>

      {a && b && rA && rB && <ResultatComparaison a={a} b={b} rA={rA} rB={rB} />}
    </div>
  );
}

function ResultatComparaison({ a, b, rA, rB }: { a: Dossier; b: Dossier; rA: Resultat; rB: Resultat }) {
  if (!rA.valide || !rB.valide) {
    return (
      <Carte titre="Comparaison impossible">
        <p className="text-sm text-encre-2">
          {[!rA.valide && `« ${a.nom} »`, !rB.valide && `« ${b.nom} »`].filter(Boolean).join(' et ')} contient des erreurs de saisie. Ouvrez le dossier pour les
          corriger.
        </p>
      </Carte>
    );
  }

  const option = (r: Resultat) => (r.optionConjointRetenue ? LIBELLES_OPTIONS[r.optionConjointRetenue] : '—');
  const indicateurs: [string, number, number][] = [
    ['Actif net successoral', Math.max(0, rA.liquidation!.actifNet), Math.max(0, rB.liquidation!.actifNet)],
    ['Part du survivant hors succession', rA.liquidation!.partNetteSurvivant, rB.liquidation!.partNetteSurvivant],
    ['Droits de succession et prélèvements', rA.totalDroits, rB.totalDroits],
    ['Net transmis aux bénéficiaires', rA.totalNet, rB.totalNet],
  ];

  // Rapprochement des bénéficiaires : même identifiant (dossiers dupliqués), sinon même nom et même lien.
  const cle = (h: LigneHeritier) => h.personneId;
  const cleSecours = (h: LigneHeritier) => `${h.nom}|${h.lien}`;
  const lignes: { nom: string; lien: string; a?: LigneHeritier; b?: LigneHeritier }[] = rA.heritiers.map((h) => ({ nom: h.nom, lien: h.lien, a: h }));
  for (const h of rB.heritiers) {
    const existante = lignes.find((l) => l.a && !l.b && (cle(l.a) === cle(h) || cleSecours(l.a) === cleSecours(h)));
    if (existante) existante.b = h;
    else lignes.push({ nom: h.nom, lien: h.lien, b: h });
  }

  const th = 'px-3 py-2.5 text-xs font-semibold uppercase tracking-wide text-encre-3';
  const td = 'chiffre px-3 py-2.5 text-right';

  return (
    <>
      <Carte titre="Synthèse">
        <div className="-mx-5 overflow-x-auto px-5">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-b-2 border-marine/80 text-left">
                <th className={th} />
                <th className={`${th} text-right`}>A · {a.nom}</th>
                <th className={`${th} text-right`}>B · {b.nom}</th>
                <th className={`${th} text-right`}>Écart (B − A)</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-trait">
                <td className="px-3 py-2.5 text-encre">Option du conjoint</td>
                <td className="px-3 py-2.5 text-right text-encre-2">{option(rA)}</td>
                <td className="px-3 py-2.5 text-right text-encre-2">{option(rB)}</td>
                <td />
              </tr>
              {indicateurs.map(([libelle, va, vb]) => (
                <tr key={libelle} className="border-b border-trait last:border-0">
                  <td className="px-3 py-2.5 text-encre">{libelle}</td>
                  <td className={td}>{formatEuros(va)}</td>
                  <td className={td}>{formatEuros(vb)}</td>
                  <td className={`${td} font-medium`}>{ecart(va, vb)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Carte>

      <Carte titre="Par bénéficiaire" sousTitre="Valeurs fiscales reçues (succession et assurance-vie), droits et prélèvements dus.">
        <div className="-mx-5 overflow-x-auto px-5">
          <table className="w-full min-w-[760px] text-sm">
            <thead>
              <tr className="border-b-2 border-marine/80 text-left">
                <th className={th}>Bénéficiaire</th>
                <th className={`${th} text-right`}>A · reçu</th>
                <th className={`${th} text-right`}>A · droits</th>
                <th className={`${th} text-right`}>B · reçu</th>
                <th className={`${th} text-right`}>B · droits</th>
                <th className={`${th} text-right`}>Écart net</th>
              </tr>
            </thead>
            <tbody>
              {lignes.map((l) => (
                <tr key={`${l.nom}-${l.lien}-${l.a?.personneId ?? l.b?.personneId}`} className="border-b border-trait last:border-0">
                  <td className="px-3 py-2.5">
                    <div className="font-medium text-encre">{l.nom}</div>
                    <div className="text-xs text-encre-3">{l.lien}</div>
                  </td>
                  <td className={td}>{l.a ? formatEuros(l.a.valeurTotale) : '—'}</td>
                  <td className={td}>{l.a ? (l.a.exonere ? 'Exonéré' : formatEuros(l.a.totalDu)) : '—'}</td>
                  <td className={td}>{l.b ? formatEuros(l.b.valeurTotale) : '—'}</td>
                  <td className={td}>{l.b ? (l.b.exonere ? 'Exonéré' : formatEuros(l.b.totalDu)) : '—'}</td>
                  <td className={`${td} font-medium`}>{ecart(l.a?.netPercu ?? 0, l.b?.netPercu ?? 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-4 flex flex-wrap gap-2 print:hidden">
          <Link to={`/espace/dossiers/${a.id}`} className="text-sm font-medium text-marine underline">
            Ouvrir A
          </Link>
          <span className="text-encre-3">·</span>
          <Link to={`/espace/dossiers/${b.id}`} className="text-sm font-medium text-marine underline">
            Ouvrir B
          </Link>
          <Bouton variante="secondaire" className="ml-auto" onClick={() => window.print()}>
            Imprimer la comparaison
          </Bouton>
        </div>
      </Carte>
    </>
  );
}
