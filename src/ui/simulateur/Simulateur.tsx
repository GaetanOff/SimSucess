import { useMemo, useState, type Dispatch, type SetStateAction } from 'react';
import { simuler, type EtapeFormulaire, type HypothesesSecondDeces, type SimulationInput } from '../../engine';
import { ListeAlertes } from '../composants/Alertes';
import { Bouton } from '../composants/ui';
import { creerMaj } from './etat';
import { EtapeDefunt } from './etapes/EtapeDefunt';
import { EtapeFamille } from './etapes/EtapeFamille';
import { EtapeOptions } from './etapes/EtapeOptions';
import { EtapePatrimoine } from './etapes/EtapePatrimoine';
import { EtapeResultats } from './etapes/EtapeResultats';

export type EtapeId = EtapeFormulaire | 'resultats';

const ETAPES: { id: EtapeId; titre: string; description: string }[] = [
  { id: 'defunt', titre: 'Défunt', description: 'Situation, régime matrimonial et dispositions' },
  { id: 'famille', titre: 'Famille', description: 'Conjoint, descendants, parents, fratrie' },
  { id: 'patrimoine', titre: 'Patrimoine', description: 'Biens, dettes et donations antérieures' },
  { id: 'options', titre: 'Options', description: 'Option du conjoint et legs' },
  { id: 'resultats', titre: 'Résultats', description: 'Répartition, droits et détail du calcul' },
];

/**
 * Simulateur en 5 étapes. Composant contrôlé : la situation et les hypothèses du comparateur (second décès)
 * sont détenues par le parent (dossier), qui les enregistre.
 */
export function Simulateur({
  situation,
  setSituation,
  hypotheses,
  setHypotheses,
  etapeInitiale = 'defunt',
}: {
  situation: SimulationInput;
  setSituation: Dispatch<SetStateAction<SimulationInput>>;
  hypotheses: HypothesesSecondDeces;
  setHypotheses: Dispatch<SetStateAction<HypothesesSecondDeces>>;
  etapeInitiale?: EtapeId;
}) {
  const [etape, setEtape] = useState<EtapeId>(etapeInitiale);
  const maj = useMemo(() => creerMaj(setSituation), [setSituation]);
  const resultat = useMemo(() => simuler(situation), [situation]);

  const index = ETAPES.findIndex((e) => e.id === etape);
  const erreursEtape = resultat.alertes.filter((a) => a.niveau === 'erreur' && a.etape === etape);
  const alertesEtape = resultat.alertes.filter((a) => a.niveau !== 'erreur' && a.niveau !== 'hors_perimetre' && a.etape === etape);
  const erreursParEtape = (id: EtapeId) => resultat.alertes.some((a) => a.niveau === 'erreur' && a.etape === id);

  const aller = (id: EtapeId) => {
    setEtape(id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div>
      <nav aria-label="Étapes de la simulation" className="mb-6 rounded-lg border border-trait bg-carte print:hidden">
        <ol className="flex gap-1 overflow-x-auto p-1.5">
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

      {etape === 'defunt' && <EtapeDefunt input={situation} maj={maj} />}
      {etape === 'famille' && <EtapeFamille input={situation} maj={maj} />}
      {etape === 'patrimoine' && <EtapePatrimoine input={situation} maj={maj} resultat={resultat} />}
      {etape === 'options' && <EtapeOptions input={situation} maj={maj} resultat={resultat} hypotheses={hypotheses} setHypotheses={setHypotheses} />}
      {etape === 'resultats' && <EtapeResultats input={situation} resultat={resultat} hypotheses={hypotheses} allerA={aller} />}

      {etape !== 'resultats' && (erreursEtape.length > 0 || alertesEtape.length > 0) && (
        <div className="mt-5">
          <ListeAlertes alertes={[...erreursEtape, ...alertesEtape]} />
        </div>
      )}

      {etape !== 'resultats' ? (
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
      ) : (
        <div className="mt-6 flex justify-start border-t border-trait pt-4 print:hidden">
          <Bouton onClick={() => aller('options')}>← Modifier la saisie</Bouton>
        </div>
      )}
    </div>
  );
}
