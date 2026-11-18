import { BAREME_2026, construireAnnuaire, formatEuros, nouvelId, type NatureDonation, type Resultat, type SimulationInput } from '../../../engine';
import type { Maj } from '../etat';
import { Bouton, Carte, Case, ChampDate, ChampMontant, ChampPourcent, ChampTexte, Choix, Grille, Vide } from '../../composants/ui';

/** Quotes-parts égales au centième de point, le reliquat allant au dernier bénéficiaire (100 / 3 → 33,33 + 33,33 + 33,34). */
function quotesEgales(n: number): number[] {
  const base = Math.floor(10_000 / n) / 100;
  return Array.from({ length: n }, (_, i) => (i === n - 1 ? Math.round((100 - base * (n - 1)) * 100) / 100 : base));
}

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
  // La représentation ne joue pas en assurance-vie : seules les personnes vivantes peuvent être désignées.
  const beneficiairesAv = [...annuaire.values()].filter((f) => f.vivant);
  const optionsAv = beneficiairesAv.map((f) => ({ valeur: f.personne.id, libelle: `${f.personne.nom} — ${f.libelleLien}` }));
  const age70 = BAREME_2026.assuranceVie.ageCharniere;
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

      <Carte
        titre="Assurance-vie"
        sousTitre={`Contrats souscrits par le défunt sur sa tête. Les capitaux sont versés hors succession aux bénéficiaires désignés (C. assur. art. L132-12) et taxés à part : prélèvement de l’art. 990 I pour les primes versées avant ${age70} ans, droits de succession sur les primes versées après ${age70} ans (art. 757 B).`}
        actions={
          <Bouton
            disabled={beneficiairesAv.length === 0}
            onClick={() =>
              maj((s) =>
                s.contratsAssuranceVie.push({
                  id: nouvelId('av'),
                  libelle: `Contrat n° ${s.contratsAssuranceVie.length + 1}`,
                  primesAvant70: 0,
                  primesApres70: 0,
                  capitalDeces: 0,
                  beneficiaires: [{ personneId: beneficiairesAv[0]!.personne.id, quotePartPourcent: 100 }],
                }),
              )
            }
          >
            + Ajouter un contrat
          </Bouton>
        }
      >
        {beneficiairesAv.length === 0 ? (
          <Vide>Déclarez d’abord les membres de la famille ou les bénéficiaires à l’étape « Famille ».</Vide>
        ) : input.contratsAssuranceVie.length === 0 ? (
          <Vide>Aucun contrat d’assurance-vie.</Vide>
        ) : (
          <div className="flex flex-col gap-3">
            {input.contratsAssuranceVie.map((c, i) => {
              const disponibles = beneficiairesAv.filter((f) => !c.beneficiaires.some((b) => b.personneId === f.personne.id));
              return (
                <div key={c.id} className="flex flex-col gap-3 rounded-md border border-trait bg-white p-3">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                    <ChampTexte className="min-w-0 flex-1" label="Contrat" valeur={c.libelle} onChange={(v) => maj((s) => (s.contratsAssuranceVie[i]!.libelle = v))} />
                    <Bouton variante="danger" onClick={() => maj((s) => s.contratsAssuranceVie.splice(i, 1))}>
                      Retirer le contrat
                    </Bouton>
                  </div>
                  <Grille colonnes={3}>
                    <ChampMontant
                      label="Capital décès"
                      aide="Valeur de rachat au jour du décès, communiquée par l’assureur."
                      valeur={c.capitalDeces}
                      onChange={(v) => maj((s) => (s.contratsAssuranceVie[i]!.capitalDeces = v))}
                    />
                    <ChampMontant
                      label={`Primes versées avant ${age70} ans`}
                      aide="Le capital qui en est issu supporte le prélèvement de l’art. 990 I."
                      valeur={c.primesAvant70}
                      onChange={(v) => maj((s) => (s.contratsAssuranceVie[i]!.primesAvant70 = v))}
                    />
                    <ChampMontant
                      label={`Primes versées après ${age70} ans`}
                      aide="Versements seuls, sans les intérêts (art. 757 B)."
                      valeur={c.primesApres70}
                      onChange={(v) => maj((s) => (s.contratsAssuranceVie[i]!.primesApres70 = v))}
                    />
                  </Grille>
                  <fieldset className="flex flex-col gap-2 border-t border-trait pt-3">
                    <legend className="sr-only">Bénéficiaires du contrat {c.libelle}</legend>
                    {c.beneficiaires.map((b, j) => (
                      <div key={b.personneId} className="grid grid-cols-1 items-end gap-3 sm:grid-cols-[1.6fr_0.6fr_auto]">
                        <Choix
                          label={j === 0 ? 'Bénéficiaire désigné' : `Bénéficiaire n° ${j + 1}`}
                          valeur={b.personneId}
                          options={optionsAv.filter((o) => o.valeur === b.personneId || disponibles.some((f) => f.personne.id === o.valeur))}
                          onChange={(v) => maj((s) => (s.contratsAssuranceVie[i]!.beneficiaires[j]!.personneId = v))}
                        />
                        <ChampPourcent
                          label="Quote-part"
                          valeur={b.quotePartPourcent}
                          onChange={(v) => maj((s) => (s.contratsAssuranceVie[i]!.beneficiaires[j]!.quotePartPourcent = v))}
                        />
                        <Bouton variante="discret" disabled={c.beneficiaires.length === 1} onClick={() => maj((s) => s.contratsAssuranceVie[i]!.beneficiaires.splice(j, 1))}>
                          Retirer
                        </Bouton>
                      </div>
                    ))}
                    <div>
                      <Bouton
                        variante="discret"
                        disabled={disponibles.length === 0}
                        onClick={() =>
                          maj((s) => {
                            const liste = s.contratsAssuranceVie[i]!.beneficiaires;
                            liste.push({ personneId: disponibles[0]!.personne.id, quotePartPourcent: 0 });
                            quotesEgales(liste.length).forEach((q, k) => (liste[k]!.quotePartPourcent = q));
                          })
                        }
                      >
                        + Ajouter un bénéficiaire (parts égales)
                      </Bouton>
                    </div>
                  </fieldset>
                </div>
              );
            })}
          </div>
        )}
      </Carte>
    </div>
  );
}
