import { construireAnnuaire, formatEuros, nouvelId, type NatureDonation, type Resultat, type SimulationInput } from '../../../engine';
import type { Maj } from '../etat';
import { Bouton, Carte, Case, ChampDate, ChampMontant, ChampPourcent, Choix, Grille, Vide } from '../../composants/ui';

/**
 * Nature proposée par défaut : un enfant du défunt doit le rapport (C. civ. art. 843) ; un petit-enfant, qui
 * n'était pas héritier présomptif lors de la donation, en est dispensé sauf volonté expresse (art. 846).
 */
function natureParDefaut(role: string | undefined): NatureDonation {
  return role === 'enfant' ? 'avancement_de_part' : 'hors_part';
}

const NATURES: { valeur: NatureDonation; libelle: string }[] = [
  { valeur: 'avancement_de_part', libelle: 'En avancement de part (rapportable)' },
  { valeur: 'hors_part', libelle: 'Hors part (préciputaire)' },
];

export function EtapePatrimoine({ input, maj, resultat }: { input: SimulationInput; maj: Maj; resultat: Resultat }) {
  const { patrimoine, famille, defunt } = input;
  const conjoint = famille.conjoint;
  const communaute = conjoint?.statut === 'marie' && defunt.regime !== 'separation_de_biens';
  const indivision = conjoint !== null && !communaute;
  const annuaire = construireAnnuaire(famille);
  const beneficiaires = [...annuaire.values()].filter((f) => f.role !== 'parent' || f.vivant);
  const liq = resultat.liquidation;

  return (
    <div className="flex flex-col gap-5">
      <Carte titre="Actif et passif" sousTitre="Valeurs vénales au jour du décès.">
        <div className="flex flex-col gap-5">
          <Grille colonnes={3}>
            <ChampMontant
              label="Biens propres du défunt"
              valeur={patrimoine.biensPropres}
              onChange={(v) => maj((s) => (s.patrimoine.biensPropres = v))}
              aide={conjoint ? 'Biens personnels (reçus par succession, donation, acquis avant le mariage…).' : 'Ensemble des biens du défunt.'}
            />
            {conjoint && (
              <ChampMontant
                label={communaute ? 'Biens communs' : 'Biens indivis avec le conjoint / partenaire'}
                valeur={patrimoine.biensCommuns}
                onChange={(v) => maj((s) => (s.patrimoine.biensCommuns = v))}
                aide={
                  communaute
                    ? defunt.regime === 'communaute_universelle' && defunt.clauseAttributionIntegrale
                      ? 'Attribués en totalité au conjoint (clause d’attribution intégrale).'
                      : 'Partagés par moitié : seule la moitié entre dans la succession.'
                    : 'Seule la quote-part du défunt entre dans la succession.'
                }
              />
            )}
            {indivision && (
              <ChampPourcent
                label="Quote-part du défunt dans l’indivision"
                valeur={defunt.quotePartIndivisPourcent}
                onChange={(v) => maj((s) => (s.defunt.quotePartIndivisPourcent = v))}
              />
            )}
          </Grille>
          <Grille colonnes={3}>
            <ChampMontant label="Dettes propres" valeur={patrimoine.dettesPropres} onChange={(v) => maj((s) => (s.patrimoine.dettesPropres = v))} />
            {conjoint && (
              <ChampMontant
                label={communaute ? 'Dettes communes' : 'Dettes indivises'}
                valeur={patrimoine.dettesCommunes}
                onChange={(v) => maj((s) => (s.patrimoine.dettesCommunes = v))}
              />
            )}
            <ChampMontant
              label="Frais funéraires"
              valeur={patrimoine.fraisFuneraires}
              onChange={(v) => maj((s) => (s.patrimoine.fraisFuneraires = v))}
              aide="Montant réel, déduit pour le partage civil."
            />
          </Grille>
          <Case
            label="Déduire le forfait fiscal de 1 500 € pour frais funéraires"
            aide="Pour les droits de succession, les frais funéraires sont déduits pour un forfait de 1 500 €, sans justificatif (CGI art. 775)."
            coche={patrimoine.deduireForfaitFuneraire}
            onChange={(v) => maj((s) => (s.patrimoine.deduireForfaitFuneraire = v))}
          />

          {liq && (
            <dl className={`grid grid-cols-2 gap-px overflow-hidden rounded-md border border-trait bg-trait text-sm ${conjoint ? 'sm:grid-cols-4' : 'sm:grid-cols-3'}`}>
              {[
                ['Actif brut successoral', liq.actifBrut],
                ['Passif déductible', liq.passif],
                ['Actif net successoral', liq.actifNet],
                ...(conjoint ? [['Revenant au survivant (hors succession)', liq.partNetteSurvivant] as const] : []),
              ].map(([libelle, montant]) => (
                <div key={libelle as string} className="bg-papier px-3 py-2.5">
                  <dt className="text-xs text-encre-3">{libelle}</dt>
                  <dd className="chiffre mt-0.5 font-semibold text-encre">{formatEuros(montant as number)}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      </Carte>

      <Carte
        titre="Donations antérieures"
        sousTitre="Les donations de moins de 15 ans sont rappelées fiscalement (CGI art. 784) ; toutes sont prises en compte civilement (rapport, réserve)."
        actions={
          <Bouton
            disabled={beneficiaires.length === 0}
            onClick={() =>
              maj((s) =>
                s.donations.push({
                  id: nouvelId('don'),
                  beneficiaireId: beneficiaires[0]!.personne.id,
                  montant: 0,
                  montantExonere: 0,
                  date: `${Number(s.dateDeces.slice(0, 4)) - 5}${s.dateDeces.slice(4)}`,
                  nature: natureParDefaut(beneficiaires[0]!.role),
                }),
              )
            }
          >
            + Ajouter une donation
          </Bouton>
        }
      >
        {beneficiaires.length === 0 ? (
          <Vide>Déclarez d’abord les membres de la famille ou les bénéficiaires à l’étape « Famille ».</Vide>
        ) : input.donations.length === 0 ? (
          <Vide>Aucune donation antérieure.</Vide>
        ) : (
          <div className="flex flex-col gap-3">
            {input.donations.map((d, i) => (
              <div key={d.id} className="grid grid-cols-1 items-end gap-3 rounded-md border border-trait bg-white p-3 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr_1.4fr_auto]">
                <Choix
                  label="Bénéficiaire"
                  valeur={d.beneficiaireId}
                  options={beneficiaires.map((f) => ({
                    valeur: f.personne.id,
                    libelle: `${f.personne.nom} — ${f.libelleLien}${f.vivant ? '' : ' (prédécédé)'}`,
                  }))}
                  onChange={(v) =>
                    maj((s) => {
                      s.donations[i]!.beneficiaireId = v;
                      s.donations[i]!.nature = natureParDefaut(annuaire.get(v)?.role);
                    })
                  }
                />
                <ChampMontant label="Montant" valeur={d.montant} onChange={(v) => maj((s) => (s.donations[i]!.montant = v))} />
                <ChampMontant
                  label="Dont part exonérée"
                  aide="Dons de sommes d’argent (art. 790 G), dons pour un logement (art. 790 A bis) : non rappelés."
                  valeur={d.montantExonere}
                  onChange={(v) => maj((s) => (s.donations[i]!.montantExonere = v))}
                />
                <ChampDate
                  label="Date"
                  aide="Acte notarié : date de signature. Acte sous seing privé ou don manuel : date d’enregistrement ou de déclaration."
                  valeur={d.date}
                  onChange={(v) => maj((s) => (s.donations[i]!.date = v))}
                />
                <Choix label="Nature" valeur={d.nature} options={NATURES} onChange={(v) => maj((s) => (s.donations[i]!.nature = v))} />
                <Bouton variante="danger" onClick={() => maj((s) => s.donations.splice(i, 1))}>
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
