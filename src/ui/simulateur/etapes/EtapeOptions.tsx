import { useMemo, type Dispatch, type SetStateAction } from 'react';
import {
  comparerOptionsConjoint,
  construireAnnuaire,
  formatEuros,
  LIBELLES_OPTIONS,
  nouvelId,
  type HypothesesSecondDeces,
  type OptionConjoint,
  type Resultat,
  type SimulationInput,
  type TypeLegs,
} from '../../../engine';
import type { Maj } from '../etat';
import { Bouton, Carte, ChampEntier, ChampMontant, Choix, Vide } from '../../composants/ui';
import { ComparateurSecondDeces } from './ComparateurSecondDeces';

const EXPLICATIONS: Record<OptionConjoint, string> = {
  usufruit_total: 'Le conjoint jouit de tous les biens (revenus, occupation) ; les enfants en ont la nue-propriété.',
  quart_pp: 'Le conjoint devient propriétaire d’un quart ; les enfants se partagent les trois quarts restants.',
  quotite_disponible_pp: 'Le conjoint reçoit en pleine propriété la quotité disponible ordinaire (1/2, 1/3 ou 1/4 selon le nombre d’enfants).',
  quart_pp_trois_quarts_us: 'Le conjoint reçoit 1/4 en pleine propriété et l’usufruit des 3/4 restants.',
};

const TYPES_LEGS: { valeur: TypeLegs; libelle: string }[] = [
  { valeur: 'quotite_disponible', libelle: 'La quotité disponible' },
  { valeur: 'fraction', libelle: 'Une fraction de la succession' },
  { valeur: 'montant', libelle: 'Une somme d’argent' },
];

export function EtapeOptions({
  input,
  maj,
  resultat,
  hypotheses,
  setHypotheses,
}: {
  input: SimulationInput;
  maj: Maj;
  resultat: Resultat;
  hypotheses: HypothesesSecondDeces;
  setHypotheses: Dispatch<SetStateAction<HypothesesSecondDeces>>;
}) {
  const conjoint = input.famille.conjoint;
  const marie = conjoint?.statut === 'marie';
  const options = resultat.optionsConjointOuvertes;

  // Chaque option ouverte est chiffrée au premier et au second décès (le moteur est rejoué pour chacune).
  const comparaisons = useMemo(() => comparerOptionsConjoint(input, hypotheses), [input, hypotheses]);

  const annuaire = construireAnnuaire(input.famille);
  const beneficiaires = [...annuaire.values()].filter((f) => f.vivant);

  return (
    <div className="flex flex-col gap-5">
      <Carte titre="Option du conjoint survivant">
        {!marie ? (
          <Vide>Pas de conjoint marié survivant : aucune option à exercer.</Vide>
        ) : !resultat.valide ? (
          <Vide>Corrigez les erreurs de saisie pour afficher les options ouvertes au conjoint.</Vide>
        ) : options.length === 0 ? (
          <Vide>
            Sans descendant, les droits du conjoint sont fixés par la loi, sans option (C. civ. art. 757-1 et 757-2).
          </Vide>
        ) : (
          <div className="flex flex-col gap-3">
            {options.length === 1 && options[0] === 'quart_pp' && (
              <p className="text-sm text-encre-2">
                Au moins un enfant n’est pas issu des deux époux : le conjoint recueille obligatoirement 1/4 en pleine propriété (C. civ. art. 757).
              </p>
            )}
            <div role="radiogroup" className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {comparaisons.map(({ option, valeurConjoint, droitsPremier }) => {
                const actif = resultat.optionConjointRetenue === option;
                return (
                  <button
                    key={option}
                    type="button"
                    role="radio"
                    aria-checked={actif}
                    onClick={() => maj((s) => (s.optionConjoint = option))}
                    className={`flex flex-col gap-2 rounded-md border p-4 text-left transition ${actif ? 'border-marine bg-marine-clair ring-1 ring-marine' : 'border-trait-fort bg-white hover:border-marine/50'}`}
                  >
                    <span className="flex items-center gap-2 font-semibold text-marine">
                      <span className={`size-3.5 rounded-full border-2 ${actif ? 'border-marine bg-marine' : 'border-encre-3'}`} aria-hidden />
                      {LIBELLES_OPTIONS[option]}
                    </span>
                    <span className="text-sm text-encre-2">{EXPLICATIONS[option]}</span>
                    <span className="chiffre flex flex-wrap gap-x-4 text-sm text-encre">
                      <span>
                        Conjoint : <strong>{formatEuros(valeurConjoint)}</strong>
                      </span>
                      <span>
                        Droits au premier décès : <strong>{formatEuros(droitsPremier)}</strong>
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-encre-3">
              Valeur du conjoint exprimée fiscalement (usufruit valorisé selon CGI art. 669). Faute d’avoir pris parti dans les trois mois d’une invitation écrite d’un
              héritier, le conjoint est réputé avoir opté pour l’usufruit (C. civ. art. 758-3).
            </p>
          </div>
        )}
      </Carte>

      {marie && resultat.valide && comparaisons.length > 0 && (
        <ComparateurSecondDeces
          input={input}
          comparaisons={comparaisons}
          optionRetenue={resultat.optionConjointRetenue}
          liquidation={resultat.liquidation}
          hypotheses={hypotheses}
          setHypotheses={setHypotheses}
        />
      )}

      <Carte
        titre="Testament — legs"
        sousTitre={input.defunt.testament ? 'Les legs sont prélevés sur l’actif net, dans la limite de la quotité disponible.' : undefined}
        actions={
          input.defunt.testament ? (
            <Bouton
              disabled={beneficiaires.length === 0}
              onClick={() =>
                maj((s) =>
                  s.legs.push({
                    id: nouvelId('legs'),
                    beneficiaireId: beneficiaires[0]!.personne.id,
                    type: 'montant',
                    numerateur: 1,
                    denominateur: 4,
                    montant: 0,
                  }),
                )
              }
            >
              + Ajouter un legs
            </Bouton>
          ) : undefined
        }
      >
        {!input.defunt.testament ? (
          <Vide>Aucun testament déclaré (étape « Défunt »).</Vide>
        ) : beneficiaires.length === 0 ? (
          <Vide>Déclarez d’abord le légataire à l’étape « Famille » (rubrique « Autres bénéficiaires » pour une personne extérieure).</Vide>
        ) : input.legs.length === 0 ? (
          <Vide>Aucun legs saisi.</Vide>
        ) : (
          <div className="flex flex-col gap-3">
            {input.legs.map((l, i) => (
              <div key={l.id} className="flex flex-wrap items-end gap-3 rounded-md border border-trait bg-white p-3">
                <Choix
                  label="Légataire"
                  valeur={l.beneficiaireId}
                  options={beneficiaires.map((f) => ({ valeur: f.personne.id, libelle: `${f.personne.nom} — ${f.libelleLien}` }))}
                  onChange={(v) => maj((s) => (s.legs[i]!.beneficiaireId = v))}
                  className="min-w-56 flex-1"
                />
                <Choix label="Objet du legs" valeur={l.type} options={TYPES_LEGS} onChange={(v) => maj((s) => (s.legs[i]!.type = v))} />
                {l.type === 'fraction' && (
                  <div className="flex items-end gap-1.5">
                    <ChampEntier label="Numérateur" valeur={l.numerateur} onChange={(v) => maj((s) => (s.legs[i]!.numerateur = v))} className="w-24" />
                    <span className="pb-2 text-lg text-encre-3">/</span>
                    <ChampEntier label="Dénominateur" valeur={l.denominateur} onChange={(v) => maj((s) => (s.legs[i]!.denominateur = v))} className="w-24" />
                  </div>
                )}
                {l.type === 'montant' && (
                  <ChampMontant label="Montant" valeur={l.montant} onChange={(v) => maj((s) => (s.legs[i]!.montant = v))} className="w-44" />
                )}
                <Bouton variante="danger" onClick={() => maj((s) => s.legs.splice(i, 1))}>
                  Retirer
                </Bouton>
              </div>
            ))}
          </div>
        )}
      </Carte>
    </div>
  );
}
