import type { ReactNode } from 'react';
import {
  collaterauxOrdinairesAppeles,
  LIENS_COLLATERAUX,
  nouvelId,
  type Branche,
  type Descendant,
  type Enfant,
  type FrereSoeur,
  type Lignee,
  type LienTiers,
  type SimulationInput,
} from '../../../engine';
import type { Maj } from '../etat';
import { Bouton, Carte, Case, ChampAge, ChampTexte, Choix, Grille, Segmente, Vide } from '../../composants/ui';

type Lignage = 'descendant' | 'fratrie';

function libelleNiveau(lignage: Lignage, niveau: number): string {
  if (lignage === 'descendant') return niveau === 1 ? 'Enfant' : niveau === 2 ? 'Petit-enfant' : niveau === 3 ? 'Arrière-petit-enfant' : 'Descendant';
  return niveau === 1 ? 'Frère / sœur' : niveau === 2 ? 'Neveu / nièce' : niveau === 3 ? 'Petit-neveu / petite-nièce' : 'Descendant';
}

function nouveauDescendant(nom: string): Descendant {
  return { id: nouvelId(), nom, vivant: true, renonce: false, handicap: false, descendants: [] };
}

type Statut = 'vivant' | 'predecede' | 'renoncant';

const statutDe = (p: Descendant): Statut => (!p.vivant ? 'predecede' : p.renonce ? 'renoncant' : 'vivant');

/**
 * Éditeur récursif d'une personne et de ses descendants.
 * Les descendants d'une personne prédécédée ou renonçante viennent par représentation (C. civ. art. 754) ; ceux
 * d'une personne vivante qui accepte ne peuvent être que légataires ou donataires.
 */
function EditeurDescendant<T extends Descendant>({
  personne,
  onChange,
  onSupprimer,
  lignage,
  niveau,
  complement,
}: {
  personne: T;
  onChange: (p: T) => void;
  onSupprimer: () => void;
  lignage: Lignage;
  niveau: number;
  complement?: ReactNode;
}) {
  const libelleEnfant = libelleNiveau(lignage, niveau + 1);
  const statut = statutDe(personne);
  const represente = statut !== 'vivant';
  const ajouterEnfant = () =>
    onChange({ ...personne, descendants: [...personne.descendants, nouveauDescendant(`${libelleEnfant} ${personne.descendants.length + 1}`)] });

  return (
    <div className={`rounded-md border border-trait ${niveau === 1 ? 'bg-white' : 'bg-papier/60'} p-3`}>
      <div className="flex flex-wrap items-end gap-3">
        <ChampTexte label={libelleNiveau(lignage, niveau)} valeur={personne.nom} onChange={(nom) => onChange({ ...personne, nom })} className="min-w-44 flex-1" />
        <Segmente<Statut>
          valeur={statut}
          options={[
            { valeur: 'vivant', libelle: 'Vivant(e)' },
            { valeur: 'predecede', libelle: 'Prédécédé(e)' },
            { valeur: 'renoncant', libelle: 'Renonçant(e)' },
          ]}
          onChange={(v) => onChange({ ...personne, vivant: v !== 'predecede', renonce: v === 'renoncant' })}
        />
        {complement}
        <Bouton variante="danger" onClick={onSupprimer} title="Retirer cette personne">
          Retirer
        </Bouton>
      </div>
      <div className="mt-2.5 flex flex-wrap items-center gap-x-5 gap-y-2">
        {personne.vivant && <Case label="Personne handicapée (CGI art. 779 II)" coche={personne.handicap} onChange={(handicap) => onChange({ ...personne, handicap })} />}
        {statut === 'predecede' && personne.descendants.length === 0 && (
          <span className="text-xs text-avert">Sans descendant, cette personne n’est pas prise en compte (pas de représentation).</span>
        )}
        {statut === 'renoncant' && (
          <span className="text-xs text-encre-3">
            {personne.descendants.length === 0
              ? 'Sans représentant, sa part accroît à ses cohéritiers ou passe au degré subséquent (C. civ. art. 805).'
              : 'Ses descendants le représentent (C. civ. art. 754).'}
          </span>
        )}
      </div>

      {personne.descendants.length > 0 && (
        <div className="mt-3 flex flex-col gap-2 border-l-2 border-trait-fort pl-3">
          <p className="text-xs font-medium uppercase tracking-wide text-encre-3">
            {represente ? `Représentants de ${personne.nom}` : `Descendants de ${personne.nom} (légataires ou donataires uniquement)`}
          </p>
          {personne.descendants.map((d, i) => (
            <EditeurDescendant
              key={d.id}
              personne={d}
              lignage={lignage}
              niveau={niveau + 1}
              onChange={(nd) => onChange({ ...personne, descendants: personne.descendants.map((x, j) => (j === i ? nd : x)) })}
              onSupprimer={() => onChange({ ...personne, descendants: personne.descendants.filter((_, j) => j !== i) })}
            />
          ))}
        </div>
      )}
      <div className="mt-2">
        <Bouton variante="discret" onClick={ajouterEnfant}>
          + {represente ? `Ajouter un représentant (${libelleEnfant.toLowerCase()})` : `Ajouter un enfant de ${personne.nom || 'cette personne'}`}
        </Bouton>
      </div>
    </div>
  );
}

const LIGNEES: { valeur: Lignee; libelle: string }[] = [
  { valeur: 'germain', libelle: 'Germain (mêmes parents)' },
  { valeur: 'consanguin', libelle: 'Consanguin (même père)' },
  { valeur: 'uterin', libelle: 'Utérin (même mère)' },
];

const LIENS_COLLAT = LIENS_COLLATERAUX.map((l) => ({
  valeur: `${l.auteurCommun}-${l.depuis}`,
  libelle: `${l.libelle} (${l.auteurCommun + l.depuis}e degré)`,
}));

const LIENS_TIERS: { valeur: LienTiers; libelle: string }[] = [
  { valeur: 'non_parent', libelle: 'Non-parent (ami, enfant du conjoint…)' },
  { valeur: 'parent_jusqu_au_4e_degre', libelle: 'Parent jusqu’au 4e degré (oncle, cousin germain…)' },
  { valeur: 'parent_au_dela_du_4e_degre', libelle: 'Parent au-delà du 4e degré' },
];

export function EtapeFamille({ input, maj }: { input: SimulationInput; maj: Maj }) {
  const { famille } = input;
  const conjoint = famille.conjoint;
  const marie = conjoint?.statut === 'marie';
  const libelleConjoint = { marie: 'Conjoint marié', pacse: 'Partenaire de PACS', concubin: 'Concubin(e)' };
  const afficherGrandsParents = !(famille.pere.vivant && famille.mere.vivant);
  const collaterauxAppeles = collaterauxOrdinairesAppeles(famille);
  const afficherCollateraux = collaterauxAppeles || famille.collateraux.length > 0;

  return (
    <div className="flex flex-col gap-5">
      <Carte titre={conjoint ? libelleConjoint[conjoint.statut] : 'Conjoint'}>
        {conjoint ? (
          <div className="flex flex-col gap-3">
            <Grille colonnes={3}>
              <ChampTexte label="Nom ou prénom" valeur={conjoint.nom} onChange={(v) => maj((s) => (s.famille.conjoint!.nom = v))} />
              <ChampAge
                label="Âge"
                valeur={conjoint.age}
                onChange={(v) => maj((s) => (s.famille.conjoint!.age = v))}
                aide={marie ? 'Sert à valoriser l’usufruit (CGI art. 669).' : undefined}
              />
            </Grille>
            <Case label="Personne handicapée (CGI art. 779 II)" coche={conjoint.handicap} onChange={(v) => maj((s) => (s.famille.conjoint!.handicap = v))} />
            {!marie && (
              <p className="text-sm text-encre-3">
                {conjoint.statut === 'pacse' ? 'Le partenaire de PACS' : 'Le concubin'} n’hérite pas en l’absence de testament.
                {conjoint.statut === 'pacse' ? ' S’il est légataire, il est exonéré de droits.' : ' S’il est légataire, il est taxé à 60 %.'}
              </p>
            )}
          </div>
        ) : (
          <Vide>Aucun conjoint, partenaire ou concubin (situation définie à l’étape « Défunt »).</Vide>
        )}
      </Carte>

      <Carte
        titre="Enfants"
        sousTitre="Indiquez les enfants prédécédés ou renonçants s’ils ont des descendants : ceux-ci viennent par représentation (C. civ. art. 754)."
        actions={
          <Bouton
            onClick={() =>
              maj((s) => {
                const n = s.famille.enfants.length + 1;
                s.famille.enfants.push({ ...nouveauDescendant(`Enfant ${n}`), commun: true });
              })
            }
          >
            + Ajouter un enfant
          </Bouton>
        }
      >
        {famille.enfants.length === 0 ? (
          <Vide>Aucun enfant.</Vide>
        ) : (
          <div className="flex flex-col gap-3">
            {famille.enfants.map((e, i) => (
              <EditeurDescendant<Enfant>
                key={e.id}
                personne={e}
                lignage="descendant"
                niveau={1}
                onChange={(ne) => maj((s) => (s.famille.enfants[i] = ne))}
                onSupprimer={() => maj((s) => s.famille.enfants.splice(i, 1))}
                complement={
                  marie ? (
                    <Segmente
                      valeur={e.commun ? 'commun' : 'non_commun'}
                      options={[
                        { valeur: 'commun', libelle: 'Commun' },
                        { valeur: 'non_commun', libelle: 'D’une autre union' },
                      ]}
                      onChange={(v) => maj((s) => (s.famille.enfants[i]!.commun = v === 'commun'))}
                    />
                  ) : undefined
                }
              />
            ))}
          </div>
        )}
      </Carte>

      <Carte titre="Parents du défunt">
        <div className="flex flex-wrap gap-x-10 gap-y-3">
          {(['pere', 'mere'] as const).map((cle) => (
            <div key={cle} className="flex flex-col gap-2">
              <Case
                label={cle === 'pere' ? 'Le père est vivant' : 'La mère est vivante'}
                coche={famille[cle].vivant}
                onChange={(v) => maj((s) => (s.famille[cle].vivant = v))}
              />
              {famille[cle].vivant && (
                <div className="pl-6">
                  <Case label="Personne handicapée" coche={famille[cle].handicap} onChange={(v) => maj((s) => (s.famille[cle].handicap = v))} />
                </div>
              )}
            </div>
          ))}
        </div>
      </Carte>

      <Carte
        titre="Frères et sœurs"
        sousTitre="Les neveux et nièces d’un frère ou d’une sœur prédécédé(e) ou renonçant(e) viennent par représentation."
        actions={
          <Bouton
            onClick={() =>
              maj((s) => {
                const n = s.famille.freresSoeurs.length + 1;
                s.famille.freresSoeurs.push({ ...nouveauDescendant(`Frère / sœur ${n}`), lignee: 'germain', exonerationCohabitation: false });
              })
            }
          >
            + Ajouter un frère ou une sœur
          </Bouton>
        }
      >
        {famille.freresSoeurs.length === 0 ? (
          <Vide>Aucun frère ni sœur.</Vide>
        ) : (
          <div className="flex flex-col gap-3">
            {famille.freresSoeurs.map((f, i) => (
              <div key={f.id} className="flex flex-col gap-2">
                <EditeurDescendant<FrereSoeur>
                  personne={f}
                  lignage="fratrie"
                  niveau={1}
                  onChange={(nf) => maj((s) => (s.famille.freresSoeurs[i] = nf))}
                  onSupprimer={() => maj((s) => s.famille.freresSoeurs.splice(i, 1))}
                  complement={
                    <Choix label="Lien" valeur={f.lignee} options={LIGNEES} onChange={(v) => maj((s) => (s.famille.freresSoeurs[i]!.lignee = v))} />
                  }
                />
                {f.vivant && !f.renonce && (
                  <div className="pl-3">
                    <Case
                      label="Remplit les conditions d’exonération de CGI art. 796-0 ter"
                      aide="Célibataire, veuf(ve), divorcé(e) ou séparé(e) de corps ; âgé(e) de plus de 50 ans ou atteint(e) d’une infirmité l’empêchant de travailler ; constamment domicilié(e) avec le défunt pendant les 5 années précédant le décès. Conditions non contrôlées par le simulateur."
                      coche={f.exonerationCohabitation}
                      onChange={(v) => maj((s) => (s.famille.freresSoeurs[i]!.exonerationCohabitation = v))}
                    />
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </Carte>

      {afficherGrandsParents && (
        <Carte
          titre="Grands-parents survivants"
          sousTitre="Pris en compte à défaut de descendant, de conjoint, de frère ou de sœur, ou en concours avec un parent seul (C. civ. art. 738-1)."
          actions={
            <Bouton
              onClick={() =>
                maj((s) =>
                  s.famille.grandsParents.push({
                    id: nouvelId('gp'),
                    nom: `Grand-parent ${s.famille.grandsParents.length + 1}`,
                    branche: 'paternelle',
                    handicap: false,
                  }),
                )
              }
            >
              + Ajouter un grand-parent
            </Bouton>
          }
        >
          {famille.grandsParents.length === 0 ? (
            <Vide>Aucun grand-parent survivant déclaré.</Vide>
          ) : (
            <div className="flex flex-col gap-3">
              {famille.grandsParents.map((g, i) => (
                <div key={g.id} className="flex flex-wrap items-end gap-3 rounded-md border border-trait bg-white p-3">
                  <ChampTexte label="Nom" valeur={g.nom} onChange={(v) => maj((s) => (s.famille.grandsParents[i]!.nom = v))} className="min-w-44 flex-1" />
                  <Segmente<Branche>
                    valeur={g.branche}
                    options={[
                      { valeur: 'paternelle', libelle: 'Branche paternelle' },
                      { valeur: 'maternelle', libelle: 'Branche maternelle' },
                    ]}
                    onChange={(v) => maj((s) => (s.famille.grandsParents[i]!.branche = v))}
                  />
                  <Bouton variante="danger" onClick={() => maj((s) => s.famille.grandsParents.splice(i, 1))}>
                    Retirer
                  </Bouton>
                </div>
              ))}
            </div>
          )}
        </Carte>
      )}

      {afficherCollateraux && (
        <Carte
          titre="Oncles, tantes, cousins"
          sousTitre={
            collaterauxAppeles
              ? 'Collatéraux ordinaires, jusqu’au 6e degré (C. civ. art. 745) : la succession se divise par moitié entre les branches paternelle et maternelle, et dans chaque branche le degré le plus proche l’emporte (art. 749 et 750). Sans eux, elle revient à l’État.'
              : 'Ils ne viennent à la succession qu’à défaut de descendant, de conjoint marié, de père, mère, frère, sœur (ou descendant de ceux-ci) et d’ascendant : ils ne recevront ici que leurs legs.'
          }
          actions={
            <Bouton
              onClick={() =>
                maj((s) =>
                  s.famille.collateraux.push({
                    id: nouvelId('col'),
                    nom: `Collatéral ${s.famille.collateraux.length + 1}`,
                    branche: 'paternelle',
                    generationsAuteurCommun: 2,
                    generationsDepuisAuteurCommun: 2,
                    renonce: false,
                    handicap: false,
                  }),
                )
              }
            >
              + Ajouter un oncle, une tante, un cousin…
            </Bouton>
          }
        >
          {famille.collateraux.length === 0 ? (
            <Vide>Aucun collatéral ordinaire déclaré : faute d’héritier, la succession revient à l’État (C. civ. art. 539 et 724).</Vide>
          ) : (
            <div className="flex flex-col gap-3">
              {famille.collateraux.map((c, i) => (
                <div key={c.id} className="flex flex-col gap-2 rounded-md border border-trait bg-white p-3">
                  <div className="flex flex-wrap items-end gap-3">
                    <ChampTexte label="Nom" valeur={c.nom} onChange={(v) => maj((s) => (s.famille.collateraux[i]!.nom = v))} className="min-w-44 flex-1" />
                    <Choix
                      label="Lien avec le défunt"
                      valeur={`${c.generationsAuteurCommun}-${c.generationsDepuisAuteurCommun}`}
                      options={LIENS_COLLAT}
                      onChange={(v) =>
                        maj((s) => {
                          const [auteurCommun, depuis] = v.split('-').map(Number);
                          s.famille.collateraux[i]!.generationsAuteurCommun = auteurCommun!;
                          s.famille.collateraux[i]!.generationsDepuisAuteurCommun = depuis!;
                        })
                      }
                    />
                    <Segmente<Branche>
                      valeur={c.branche}
                      options={[
                        { valeur: 'paternelle', libelle: 'Branche paternelle' },
                        { valeur: 'maternelle', libelle: 'Branche maternelle' },
                      ]}
                      onChange={(v) => maj((s) => (s.famille.collateraux[i]!.branche = v))}
                    />
                    <Bouton variante="danger" onClick={() => maj((s) => s.famille.collateraux.splice(i, 1))}>
                      Retirer
                    </Bouton>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                    <Case
                      label="Renonce à la succession"
                      aide="Sa part accroît à ses cohéritiers ou passe au degré suivant (C. civ. art. 805) ; pas de représentation entre cousins."
                      coche={c.renonce}
                      onChange={(v) => maj((s) => (s.famille.collateraux[i]!.renonce = v))}
                    />
                    <Case label="Personne handicapée (CGI art. 779 II)" coche={c.handicap} onChange={(v) => maj((s) => (s.famille.collateraux[i]!.handicap = v))} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Carte>
      )}

      <Carte
        titre="Autres bénéficiaires"
        sousTitre="Légataires ou donataires hors de la famille saisie ci-dessus (ami, enfant du conjoint, parent éloigné…)."
        actions={
          <Bouton
            onClick={() =>
              maj((s) => s.famille.tiers.push({ id: nouvelId('tiers'), nom: `Bénéficiaire ${s.famille.tiers.length + 1}`, lien: 'non_parent', handicap: false }))
            }
          >
            + Ajouter un bénéficiaire
          </Bouton>
        }
      >
        {famille.tiers.length === 0 ? (
          <Vide>Aucun autre bénéficiaire.</Vide>
        ) : (
          <div className="flex flex-col gap-3">
            {famille.tiers.map((t, i) => (
              <div key={t.id} className="flex flex-col gap-2 rounded-md border border-trait bg-white p-3">
                <div className="flex flex-wrap items-end gap-3">
                  <ChampTexte label="Nom" valeur={t.nom} onChange={(v) => maj((s) => (s.famille.tiers[i]!.nom = v))} className="min-w-44 flex-1" />
                  <Choix label="Lien avec le défunt" valeur={t.lien} options={LIENS_TIERS} onChange={(v) => maj((s) => (s.famille.tiers[i]!.lien = v))} />
                  <Bouton variante="danger" onClick={() => maj((s) => s.famille.tiers.splice(i, 1))}>
                    Retirer
                  </Bouton>
                </div>
                <Case label="Personne handicapée" coche={t.handicap} onChange={(v) => maj((s) => (s.famille.tiers[i]!.handicap = v))} />
              </div>
            ))}
          </div>
        )}
      </Carte>
    </div>
  );
}
