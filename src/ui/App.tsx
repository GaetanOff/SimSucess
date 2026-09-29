import { useMemo, useState } from 'react';
import { BAREME_2026, simuler, situationVierge, type EtapeFormulaire } from '../engine';
import { ListeAlertes } from './composants/Alertes';
import { Bouton } from './composants/ui';
import { useSituation } from './etat';
import { EtapeDefunt } from './etapes/EtapeDefunt';
import { EtapeFamille } from './etapes/EtapeFamille';
import { EtapeOptions } from './etapes/EtapeOptions';
import { EtapePatrimoine } from './etapes/EtapePatrimoine';
import { EtapeResultats } from './etapes/EtapeResultats';
import { EXEMPLES } from './exemples';

type EtapeId = EtapeFormulaire | 'resultats';

const ETAPES: { id: EtapeId; titre: string; description: string }[] = [
  { id: 'defunt', titre: 'Défunt', description: 'Situation, régime matrimonial et dispositions' },
  { id: 'famille', titre: 'Famille', description: 'Conjoint, descendants, parents, fratrie' },
  { id: 'patrimoine', titre: 'Patrimoine', description: 'Biens, dettes et donations antérieures' },
  { id: 'options', titre: 'Options', description: 'Option du conjoint et legs' },
  { id: 'resultats', titre: 'Résultats', description: 'Répartition, droits et détail du calcul' },
];

export function App() {
  const [input, maj, remplacer] = useSituation();
  const [etape, setEtape] = useState<EtapeId>('defunt');
  const resultat = useMemo(() => simuler(input), [input]);

  const index = ETAPES.findIndex((e) => e.id === etape);
  const erreursEtape = resultat.alertes.filter((a) => a.niveau === 'erreur' && a.etape === etape);
  const alertesEtape = resultat.alertes.filter((a) => a.niveau !== 'erreur' && a.niveau !== 'hors_perimetre' && a.etape === etape);
  const erreursParEtape = (id: EtapeId) => resultat.alertes.some((a) => a.niveau === 'erreur' && a.etape === id);

  const aller = (id: EtapeId) => {
    setEtape(id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen">
      <div role="note" className="sticky top-0 z-20 border-b border-or/30 bg-or-clair px-4 py-2 text-center text-sm font-medium text-or print:static">
        Simulation indicative, ne remplace pas l’avis d’un notaire.
      </div>

      <header className="border-b border-trait bg-carte print:hidden">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div>
            <h1 className="font-serif text-2xl font-semibold text-marine">Simulateur de succession</h1>
            <p className="text-sm text-encre-3">Dévolution civile et droits de succession — droit français, barème {BAREME_2026.millesime}</p>
          </div>
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <select
              aria-label="Charger un exemple"
              className="min-w-0 flex-1 rounded-md border border-trait-fort bg-white px-3 py-2 text-sm text-encre sm:max-w-sm sm:flex-none"
              value=""
              onChange={(e) => {
                const ex = EXEMPLES.find((x) => x.id === e.target.value);
                if (ex) {
                  remplacer(ex.creer());
                  aller('resultats');
                }
              }}
            >
              <option value="">Charger un exemple…</option>
              {EXEMPLES.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.titre}
                </option>
              ))}
            </select>
            <Bouton
              onClick={() => {
                if (window.confirm('Effacer la saisie en cours et commencer une nouvelle simulation ?')) {
                  remplacer(situationVierge());
                  aller('defunt');
                }
              }}
            >
              Nouvelle simulation
            </Bouton>
          </div>
        </div>
      </header>

      <nav aria-label="Étapes" className="border-b border-trait bg-carte/60 print:hidden">
        <ol className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4 py-2 sm:px-6">
          {ETAPES.map((e, i) => {
            const actif = e.id === etape;
            const erreur = e.id !== 'resultats' && erreursParEtape(e.id);
            return (
              <li key={e.id} className="shrink-0">
                <button
                  type="button"
                  onClick={() => aller(e.id)}
                  aria-current={actif ? 'step' : undefined}
                  className={`flex items-center gap-2 rounded-md px-3 py-2 text-sm transition ${actif ? 'bg-marine text-white' : 'text-encre-2 hover:bg-papier'}`}
                >
                  <span
                    className={`flex size-6 items-center justify-center rounded-full text-xs font-semibold ${
                      actif ? 'bg-white text-marine' : erreur ? 'bg-erreur text-white' : i < index ? 'bg-marine-clair text-marine' : 'bg-trait text-encre-2'
                    }`}
                  >
                    {erreur ? '!' : i + 1}
                  </span>
                  {e.titre}
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 print:max-w-none print:p-0">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3 print:hidden">
          <div>
            <h2 className="font-serif text-xl font-semibold text-encre">
              {index + 1}. {ETAPES[index]!.titre}
            </h2>
            <p className="text-sm text-encre-3">{ETAPES[index]!.description}</p>
          </div>
          {etape === 'resultats' && resultat.valide && (
            <Bouton variante="primaire" onClick={() => window.print()}>
              Imprimer / Enregistrer en PDF
            </Bouton>
          )}
        </div>

        {etape === 'defunt' && <EtapeDefunt input={input} maj={maj} />}
        {etape === 'famille' && <EtapeFamille input={input} maj={maj} />}
        {etape === 'patrimoine' && <EtapePatrimoine input={input} maj={maj} resultat={resultat} />}
        {etape === 'options' && <EtapeOptions input={input} maj={maj} resultat={resultat} />}
        {etape === 'resultats' && <EtapeResultats input={input} resultat={resultat} allerA={aller} />}

        {etape !== 'resultats' && (erreursEtape.length > 0 || alertesEtape.length > 0) && (
          <div className="mt-5">
            <ListeAlertes alertes={[...erreursEtape, ...alertesEtape]} />
          </div>
        )}

        {etape !== 'resultats' && (
          <div className="mt-6 flex items-center justify-between gap-3 border-t border-trait pt-4 print:hidden">
            <Bouton onClick={() => index > 0 && aller(ETAPES[index - 1]!.id)} disabled={index === 0}>
              ← Précédent
            </Bouton>
            <div className="flex items-center gap-3">
              {erreursEtape.length > 0 && <span className="text-sm text-erreur">Corrigez les erreurs pour continuer.</span>}
              <Bouton variante="primaire" disabled={erreursEtape.length > 0} onClick={() => aller(ETAPES[index + 1]!.id)}>
                {index === ETAPES.length - 2 ? 'Voir les résultats →' : 'Suivant →'}
              </Bouton>
            </div>
          </div>
        )}
        {etape === 'resultats' && (
          <div className="mt-6 flex justify-start border-t border-trait pt-4 print:hidden">
            <Bouton onClick={() => aller('options')}>← Modifier la saisie</Bouton>
          </div>
        )}
      </main>

      <footer className="mx-auto max-w-6xl px-4 pb-8 text-xs text-encre-3 sm:px-6 print:px-0">
        Barèmes et abattements {BAREME_2026.millesime} à valider par rapport aux textes en vigueur à la date du décès. Hors périmètre : assurance-vie, SCI, démembrements
        préexistants, successions internationales, adoption simple, pacte Dutreil.
      </footer>
    </div>
  );
}
