import { LIBELLES_HORS_PERIMETRE, nouvelId, type CasHorsPerimetre, type Regime, type SimulationInput, type StatutConjoint } from '../../../engine';
import type { Maj } from '../etat';
import { Carte, Case, ChampAge, ChampDate, Choix, Grille } from '../../composants/ui';

type Situation = 'seul' | StatutConjoint;

const SITUATIONS: { valeur: Situation; libelle: string }[] = [
  { valeur: 'seul', libelle: 'Célibataire, veuf(ve) ou divorcé(e)' },
  { valeur: 'marie', libelle: 'Marié(e)' },
  { valeur: 'pacse', libelle: 'Lié(e) par un PACS' },
  { valeur: 'concubin', libelle: 'En concubinage' },
];

const REGIMES: { valeur: Regime; libelle: string }[] = [
  { valeur: 'communaute_reduite_aux_acquets', libelle: 'Communauté réduite aux acquêts (régime légal)' },
  { valeur: 'separation_de_biens', libelle: 'Séparation de biens' },
  { valeur: 'communaute_universelle', libelle: 'Communauté universelle' },
];

export function EtapeDefunt({ input, maj }: { input: SimulationInput; maj: Maj }) {
  const { defunt, famille } = input;
  const situation: Situation = famille.conjoint?.statut ?? 'seul';
  const marie = situation === 'marie';

  const changerSituation = (v: Situation) =>
    maj((s) => {
      if (v === 'seul') {
        s.famille.conjoint = null;
        s.defunt.donationDernierVivant = false;
        s.patrimoine.biensCommuns = 0;
        s.patrimoine.dettesCommunes = 0;
        return;
      }
      const noms = { marie: 'Conjoint', pacse: 'Partenaire', concubin: 'Concubin' } as const;
      const precedent = s.famille.conjoint;
      s.famille.conjoint = precedent
        ? { ...precedent, statut: v, nom: Object.values(noms).includes(precedent.nom as never) ? noms[v] : precedent.nom }
        : { id: nouvelId('conjoint'), nom: noms[v], statut: v, age: Math.max(0, defunt.age), handicap: false };
      if (v !== 'marie') s.defunt.donationDernierVivant = false;
    });

  return (
    <div className="flex flex-col gap-5">
      <Carte titre="Le défunt">
        <Grille colonnes={3}>
          <ChampDate
            label="Date du décès"
            valeur={input.dateDeces}
            onChange={(v) => maj((s) => (s.dateDeces = v))}
            aide="Sert au calcul du délai de rappel fiscal des donations (15 ans)."
          />
          <ChampAge label="Âge du défunt" valeur={defunt.age} onChange={(v) => maj((s) => (s.defunt.age = v))} />
          <Choix label="Situation familiale" valeur={situation} options={SITUATIONS} onChange={changerSituation} />
        </Grille>
      </Carte>

      {marie && (
        <Carte titre="Régime matrimonial" sousTitre="Détermine la part des biens communs qui entre dans la succession.">
          <div className="flex flex-col gap-4">
            <Choix label="Régime" valeur={defunt.regime} options={REGIMES} onChange={(v) => maj((s) => (s.defunt.regime = v))} className="max-w-xl" />
            {defunt.regime === 'communaute_universelle' && (
              <Case
                label="Clause d’attribution intégrale au conjoint survivant"
                aide="Toute la communauté revient au survivant, hors succession (C. civ. art. 1524). Les enfants non communs peuvent exercer l’action en retranchement."
                coche={defunt.clauseAttributionIntegrale}
                onChange={(v) => maj((s) => (s.defunt.clauseAttributionIntegrale = v))}
              />
            )}
          </div>
        </Carte>
      )}

      <Carte titre="Dispositions à cause de mort">
        <div className="flex flex-col gap-3">
          <Case
            label="Le défunt a laissé un testament"
            aide="Les legs se saisissent à l’étape « Options »."
            coche={defunt.testament}
            onChange={(v) => maj((s) => (s.defunt.testament = v))}
          />
          {marie && (
            <Case
              label="Donation au dernier vivant (donation entre époux)"
              aide="Élargit les options du conjoint survivant (C. civ. art. 1094-1)."
              coche={defunt.donationDernierVivant}
              onChange={(v) => maj((s) => (s.defunt.donationDernierVivant = v))}
            />
          )}
        </div>
      </Carte>

      <Carte titre="Situations particulières" sousTitre="Ces éléments ne sont pas gérés par le simulateur : ils seront signalés dans les résultats.">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {(Object.keys(LIBELLES_HORS_PERIMETRE) as CasHorsPerimetre[]).map((cas) => (
            <Case
              key={cas}
              label={LIBELLES_HORS_PERIMETRE[cas].titre}
              coche={input.horsPerimetre[cas]}
              onChange={(v) => maj((s) => (s.horsPerimetre[cas] = v))}
            />
          ))}
        </div>
      </Carte>
    </div>
  );
}
