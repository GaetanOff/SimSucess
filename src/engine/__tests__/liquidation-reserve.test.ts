import { describe, expect, it } from 'vitest';
import { simuler } from '../simuler';
import { conjoint, descendant, donation, e, enfant, legs, ligne, situation } from './fabrique';

describe('Liquidation du régime matrimonial', () => {
  it('communauté : dettes communes partagées par moitié, frais funéraires réels au civil, forfait au fiscal', () => {
    /*
     * Actif : 100 000 + 400 000 / 2 = 300 000 ; passif civil : 10 000 + 40 000 / 2 + 4 000 = 34 000 ; net 266 000.
     * Actif net fiscal : 300 000 − 30 000 − 1 500 (forfait CGI art. 775) = 268 500.
     */
    const res = simuler(
      situation((s) => {
        conjoint(s, 'marie', 60);
        s.famille.enfants = [enfant('A')];
        s.patrimoine = { biensPropres: 100_000, biensCommuns: 400_000, dettesPropres: 10_000, dettesCommunes: 40_000, fraisFuneraires: 4_000, deduireForfaitFuneraire: true };
      }),
    );
    const l = res.liquidation!;
    expect(l.actifBrut).toBe(e(300_000));
    expect(l.fraisFunerairesDeduits).toBe(e(4_000));
    expect(l.fraisFunerairesFiscaux).toBe(e(1_500));
    expect(l.passif).toBe(e(34_000));
    expect(l.actifNet).toBe(e(266_000));
    expect(l.actifNetFiscal).toBe(e(268_500));
    expect(l.partNetteSurvivant).toBe(e(180_000));
  });

  it('frais funéraires non saisis : la déduction forfaitaire de 1 500 € s’applique quand même (CGI art. 775)', () => {
    /* 1 enfant, 300 000 € : base 300 000 − 1 500 − 100 000 = 198 500 € → 1 380,75 + 182 568 × 20 % = 37 894,35 → 37 894 €. */
    const res = simuler(
      situation((s) => {
        s.famille.enfants = [enfant('A')];
        s.patrimoine.biensPropres = 300_000;
        s.patrimoine.deduireForfaitFuneraire = true;
      }),
    );
    expect(res.liquidation?.actifNet).toBe(e(300_000));
    expect(ligne(res, 'A').valeurRecue).toBe(e(298_500));
    expect(ligne(res, 'A').droits).toBe(e(37_894));
  });

  it('communauté universelle avec attribution intégrale : rien n’entre dans la succession', () => {
    const res = simuler(
      situation((s) => {
        conjoint(s, 'marie', 60);
        s.defunt.regime = 'communaute_universelle';
        s.defunt.clauseAttributionIntegrale = true;
        s.famille.enfants = [enfant('A'), enfant('B', { commun: false })];
        s.patrimoine.biensCommuns = 800_000;
      }),
    );
    expect(res.liquidation?.actifNet).toBe(0);
    expect(res.liquidation?.partNetteSurvivant).toBe(e(800_000));
    expect(res.alertes.some((a) => a.code === 'action_en_retranchement')).toBe(true);
  });

  it('attribution intégrale : pas d’alerte de retranchement pour un enfant non commun prédécédé sans postérité, ni de « succession déficitaire »', () => {
    const res = simuler(
      situation((s) => {
        conjoint(s, 'marie', 60);
        s.defunt.regime = 'communaute_universelle';
        s.defunt.clauseAttributionIntegrale = true;
        s.famille.enfants = [enfant('A'), enfant('B', { commun: false, vivant: false })];
        s.patrimoine.biensCommuns = 800_000;
        s.patrimoine.fraisFuneraires = 1_500;
      }),
    );
    expect(res.alertes.some((a) => a.code === 'action_en_retranchement')).toBe(false);
    expect(res.alertes.some((a) => a.code === 'succession_deficitaire')).toBe(false);
  });

  it('dossier vide : pas d’alerte « succession déficitaire »', () => {
    const res = simuler(situation((s) => (s.famille.enfants = [enfant('A')])));
    expect(res.alertes.some((a) => a.code === 'succession_deficitaire')).toBe(false);
  });

  it('communauté universelle sans clause : partage par moitié', () => {
    const res = simuler(
      situation((s) => {
        conjoint(s, 'marie', 60);
        s.defunt.regime = 'communaute_universelle';
        s.famille.enfants = [enfant('A')];
        s.patrimoine.biensCommuns = 800_000;
      }),
    );
    expect(res.liquidation?.actifNet).toBe(e(400_000));
  });

  it('séparation de biens : quote-part indivise du défunt', () => {
    const res = simuler(
      situation((s) => {
        conjoint(s, 'marie', 60);
        s.defunt.regime = 'separation_de_biens';
        s.defunt.quotePartIndivisPourcent = 70;
        s.famille.enfants = [enfant('A')];
        s.patrimoine.biensCommuns = 100_000;
        s.patrimoine.biensPropres = 50_000;
      }),
    );
    expect(res.liquidation?.regimeApplique).toBe('indivision');
    expect(res.liquidation?.actifNet).toBe(e(120_000));
  });

  it('succession déficitaire : alerte et aucune valeur transmise', () => {
    const res = simuler(
      situation((s) => {
        s.famille.enfants = [enfant('A')];
        s.patrimoine.biensPropres = 50_000;
        s.patrimoine.dettesPropres = 80_000;
      }),
    );
    expect(res.liquidation?.actifNet).toBe(e(-30_000));
    expect(res.alertes.some((a) => a.code === 'succession_deficitaire')).toBe(true);
    expect(ligne(res, 'A').valeurRecue).toBe(0);
  });
});

describe('Réserve héréditaire et quotité disponible — C. civ. art. 913 et 914-1', () => {
  it.each([
    [1, '1/2'],
    [2, '2/3'],
    [3, '3/4'],
    [5, '3/4'],
  ])('%i enfant(s) : réserve %s', (n, reserve) => {
    const res = simuler(
      situation((s) => {
        s.famille.enfants = Array.from({ length: n }, (_, i) => enfant(`E${i}`));
        s.patrimoine.biensPropres = 120_000;
      }),
    );
    expect(res.reserve?.fractionReserve.toString()).toBe(reserve);
  });

  it('legs excédant la quotité disponible : réduction proportionnelle (art. 926)', () => {
    /*
     * 1 enfant, 400 000 € ; legs de 3/4 à un ami → QD 1/2 = 200 000 € : legs réduit à 200 000 €.
     * Ami : 200 000 − 1 594 = 198 406 € × 60 % = 119 043,60 → 119 044 €. Enfant : 200 000 €.
     */
    const res = simuler(
      situation((s) => {
        s.famille.enfants = [enfant('A')];
        s.famille.tiers = [{ id: 'Ami', nom: 'Ami', lien: 'non_parent', handicap: false }];
        s.patrimoine.biensPropres = 400_000;
        s.defunt.testament = true;
        s.legs = [legs('Ami', { type: 'fraction', numerateur: 3, denominateur: 4 })];
      }),
    );
    expect(res.reserve?.legsDemandes).toBe(e(300_000));
    expect(res.reserve?.legsRetenus).toBe(e(200_000));
    expect(res.reserve?.atteinte).toBe(true);
    expect(res.alertes.some((a) => a.code === 'reduction_legs')).toBe(true);
    expect(ligne(res, 'Ami').droits).toBe(e(119_044));
    expect(ligne(res, 'A').valeurRecue).toBe(e(200_000));
  });

  it('legs de la quotité disponible avec 2 enfants : 1/3', () => {
    const res = simuler(
      situation((s) => {
        s.famille.enfants = [enfant('A'), enfant('B')];
        s.famille.tiers = [{ id: 'Ami', nom: 'Ami', lien: 'non_parent', handicap: false }];
        s.patrimoine.biensPropres = 300_000;
        s.defunt.testament = true;
        s.legs = [legs('Ami', { type: 'quotite_disponible' })];
      }),
    );
    expect(ligne(res, 'Ami').valeurLegs).toBe(e(100_000));
    expect(ligne(res, 'A').valeurRecue).toBe(e(100_000));
  });

  it('conjoint réservataire pour 1/4 en l’absence de descendant (art. 914-1)', () => {
    const res = simuler(
      situation((s) => {
        conjoint(s, 'marie', 60);
        s.famille.tiers = [{ id: 'Ami', nom: 'Ami', lien: 'non_parent', handicap: false }];
        s.patrimoine.biensPropres = 400_000;
        s.defunt.testament = true;
        s.legs = [legs('Ami', { type: 'fraction', numerateur: 1, denominateur: 1 })];
      }),
    );
    expect(res.reserve?.conjointReservataire).toBe(true);
    expect(ligne(res, 'Ami').valeurLegs).toBe(e(300_000));
    expect(ligne(res, 'Conjoint').valeurRecue).toBe(e(100_000));
  });

  it('donations hors part excédant la quotité disponible : atteinte signalée', () => {
    const res = simuler(
      situation((s) => {
        s.famille.enfants = [enfant('A'), enfant('B')];
        s.patrimoine.biensPropres = 100_000;
        s.donations = [donation('A', 200_000, '2020-01-01', 'hors_part')];
      }),
    );
    /* Masse de calcul 300 000 € ; QD 1/3 = 100 000 € < 200 000 € donnés hors part. */
    expect(res.reserve?.quotiteDisponible).toBe(e(100_000));
    expect(res.reserve?.atteinte).toBe(true);
    expect(res.alertes.some((a) => a.code === 'atteinte_reserve_donations')).toBe(true);
  });
});

describe('Rapport civil — C. civ. art. 843 et s.', () => {
  it('donation rapportable excédant la part : le donataire ne reçoit rien et doit une indemnité de rapport', () => {
    /* Masse 100 000 + 300 000 = 400 000 € → 200 000 € chacun ; A doit 100 000 € à B, qui reçoit 200 000 €. */
    const res = simuler(
      situation((s) => {
        s.famille.enfants = [enfant('A'), enfant('B')];
        s.patrimoine.biensPropres = 100_000;
        s.donations = [donation('A', 300_000, '2020-01-01')];
      }),
    );
    expect(ligne(res, 'A').valeurRecue).toBe(0);
    expect(ligne(res, 'B').valeurRecue).toBe(e(200_000));
    expect(res.alertes.some((a) => a.code === 'rapport_excedentaire')).toBe(true);
    expect(res.etapes.find((x) => x.id === 'rapport')?.lignes.some((l) => l.libelle?.startsWith('Indemnité de rapport'))).toBe(true);
  });

  it('indemnité de rapport reçue par une souche représentée, répartie entre les représentants', () => {
    /* Biens 100 000 € ; donation de 500 000 € à A. Masse 600 000 → 300 000 par souche ; A doit 200 000 € ; PE1 et PE2 : 150 000 €. */
    const res = simuler(
      situation((s) => {
        s.famille.enfants = [enfant('A'), enfant('B', { vivant: false, descendants: [descendant('PE1'), descendant('PE2')] })];
        s.patrimoine.biensPropres = 100_000;
        s.donations = [donation('A', 500_000, '2020-01-01')];
      }),
    );
    expect(ligne(res, 'A').valeurRecue).toBe(0);
    expect(ligne(res, 'PE1').valeurPleinePropriete).toBe(e(150_000));
    expect(ligne(res, 'PE2').valeurPleinePropriete).toBe(e(150_000));
  });

  it('donation « en avancement de part » à un petit-enfant représentant : art. 846 signalé', () => {
    const res = simuler(
      situation((s) => {
        s.famille.enfants = [enfant('A'), enfant('B', { vivant: false, descendants: [descendant('PE1'), descendant('PE2')] })];
        s.patrimoine.biensPropres = 400_000;
        s.donations = [donation('PE1', 100_000, '2020-01-01')];
      }),
    );
    expect(res.alertes.some((a) => a.code === 'rapport_representant')).toBe(true);
  });

  it('avec usufruit du conjoint, le rapport s’applique à la nue-propriété des enfants', () => {
    /* Succession 400 000 € ; donation 100 000 € à A. Masse 500 000 → A 150 000, B 250 000 en nue-propriété nominale. */
    const res = simuler(
      situation((s) => {
        conjoint(s, 'marie', 60);
        s.famille.enfants = [enfant('A'), enfant('B')];
        s.patrimoine.biensPropres = 400_000;
        s.donations = [donation('A', 100_000, '2020-01-01')];
        s.optionConjoint = 'usufruit_total';
      }),
    );
    expect(ligne(res, 'A').valeurNueProprieteNominale).toBe(e(150_000));
    expect(ligne(res, 'B').valeurNueProprieteNominale).toBe(e(250_000));
  });
});

describe('Droits du conjoint — C. civ. art. 758-5 et 758-6', () => {
  it('le 1/4 en pleine propriété se calcule sur les biens existants et les donations rapportables (art. 758-5)', () => {
    /*
     * Actif net 400 000 € ; donation rapportable de 100 000 € à A. Masse de l'art. 758-5 : 500 000 € → conjoint 125 000 €.
     * Reste 275 000 € aux enfants ; rapport : (275 000 + 100 000) / 2 = 187 500 € → A 87 500 €, B 187 500 €.
     */
    const res = simuler(
      situation((s) => {
        conjoint(s, 'marie', 60);
        s.famille.enfants = [enfant('A'), enfant('B')];
        s.patrimoine.biensPropres = 400_000;
        s.donations = [donation('A', 100_000, '2020-01-01')];
        s.optionConjoint = 'quart_pp';
      }),
    );
    expect(ligne(res, 'Conjoint').valeurPleinePropriete).toBe(e(125_000));
    expect(ligne(res, 'A').valeurPleinePropriete).toBe(e(87_500));
    expect(ligne(res, 'B').valeurPleinePropriete).toBe(e(187_500));
    expect(res.etapes.some((x) => x.id === 'conjoint')).toBe(true);
  });

  it('legs de la quotité disponible au conjoint : il absorbe le 1/4 légal (art. 758-6)', () => {
    /* 2 enfants, 600 000 € ; legs de la QD (200 000 €) au conjoint ; droit légal 150 000 € < legs → aucun complément. */
    const res = simuler(
      situation((s) => {
        conjoint(s, 'marie', 60);
        s.famille.enfants = [enfant('A'), enfant('B')];
        s.patrimoine.biensPropres = 600_000;
        s.defunt.testament = true;
        s.legs = [legs('Conjoint', { type: 'quotite_disponible' })];
        s.optionConjoint = 'quart_pp';
      }),
    );
    const c = ligne(res, 'Conjoint');
    expect(c.valeurLegs).toBe(e(200_000));
    expect(c.valeurPleinePropriete).toBe(0);
    expect(ligne(res, 'A').valeurRecue).toBe(e(200_000));
    expect(res.alertes.some((a) => a.code === 'imputation_liberalites_conjoint')).toBe(true);
  });

  it('legs inférieur au 1/4 légal : complément dû au conjoint (art. 758-6)', () => {
    /* 600 000 € ; legs de 50 000 € au conjoint ; droit 150 000 € → complément 100 000 € ; enfants (550 000 − 100 000) / 2. */
    const res = simuler(
      situation((s) => {
        conjoint(s, 'marie', 60);
        s.famille.enfants = [enfant('A'), enfant('B')];
        s.patrimoine.biensPropres = 600_000;
        s.defunt.testament = true;
        s.legs = [legs('Conjoint', { type: 'montant', montant: 50_000 })];
        s.optionConjoint = 'quart_pp';
      }),
    );
    expect(ligne(res, 'Conjoint').valeurPleinePropriete).toBe(e(100_000));
    expect(ligne(res, 'A').valeurRecue).toBe(e(225_000));
  });

  it('option usufruit et legs au conjoint : imputation en valeur (art. 758-6 et 669)', () => {
    /*
     * 1 enfant, 400 000 €, conjoint de 70 ans (usufruit 40 %), legs de 40 000 € au conjoint.
     * Droit : 40 % × 400 000 = 160 000 € ; complément 120 000 € → usufruit sur 300 000 € des 360 000 € restants.
     */
    const res = simuler(
      situation((s) => {
        conjoint(s, 'marie', 70);
        s.famille.enfants = [enfant('A')];
        s.patrimoine.biensPropres = 400_000;
        s.defunt.testament = true;
        s.legs = [legs('Conjoint', { type: 'montant', montant: 40_000 })];
        s.optionConjoint = 'usufruit_total';
      }),
    );
    expect(ligne(res, 'Conjoint').valeurUsufruitNominale).toBe(e(300_000));
    expect(ligne(res, 'A').valeurPleinePropriete).toBe(e(60_000));
    expect(ligne(res, 'A').valeurNueProprieteNominale).toBe(e(300_000));
  });

  it('legs de la quotité à un tiers : le 1/4 du conjoint ne peut entamer la réserve (art. 758-5 al. 2)', () => {
    /* 1 enfant, 400 000 € ; QD 200 000 € léguée à un ami → plus rien de disponible : conjoint 0, enfant 200 000 €. */
    const res = simuler(
      situation((s) => {
        conjoint(s, 'marie', 60);
        s.famille.enfants = [enfant('A')];
        s.famille.tiers = [{ id: 'Ami', nom: 'Ami', lien: 'non_parent', handicap: false }];
        s.patrimoine.biensPropres = 400_000;
        s.defunt.testament = true;
        s.legs = [legs('Ami', { type: 'quotite_disponible' })];
        s.optionConjoint = 'quart_pp';
      }),
    );
    expect(ligne(res, 'Ami').valeurLegs).toBe(e(200_000));
    expect(ligne(res, 'Conjoint').valeurRecue).toBe(0);
    expect(ligne(res, 'A').valeurRecue).toBe(e(200_000));
    expect(res.alertes.some((a) => a.code === 'droits_conjoint_reduits_reserve')).toBe(true);
  });

  it('donation au dernier vivant (quotité en pleine propriété) après une donation hors part qui l’épuise', () => {
    /* Actif 100 000 € + donation hors part de 100 000 € à un tiers : masse 200 000 €, QD 100 000 € déjà consommée. */
    const res = simuler(
      situation((s) => {
        conjoint(s, 'marie', 60);
        s.defunt.donationDernierVivant = true;
        s.famille.enfants = [enfant('A')];
        s.famille.tiers = [{ id: 'Ami', nom: 'Ami', lien: 'non_parent', handicap: false }];
        s.patrimoine.biensPropres = 100_000;
        s.donations = [donation('Ami', 100_000, '2020-01-01', 'hors_part')];
        s.optionConjoint = 'quotite_disponible_pp';
      }),
    );
    expect(ligne(res, 'Conjoint').valeurRecue).toBe(0);
    expect(ligne(res, 'A').valeurRecue).toBe(e(100_000));
  });

  it('donation au dernier vivant et legs de la quotité à un tiers : réserve de l’enfant préservée', () => {
    const res = simuler(
      situation((s) => {
        conjoint(s, 'marie', 60);
        s.defunt.donationDernierVivant = true;
        s.defunt.testament = true;
        s.famille.enfants = [enfant('A')];
        s.famille.tiers = [{ id: 'Ami', nom: 'Ami', lien: 'non_parent', handicap: false }];
        s.patrimoine.biensPropres = 400_000;
        s.legs = [legs('Ami', { type: 'quotite_disponible' })];
        s.optionConjoint = 'quotite_disponible_pp';
      }),
    );
    expect(ligne(res, 'Ami').valeurLegs).toBe(e(200_000));
    expect(ligne(res, 'Conjoint').valeurRecue).toBe(0);
    expect(ligne(res, 'A').valeurRecue).toBe(e(200_000));
  });

  it('legs universel en présence des père et mère : la réserve du conjoint lui revient en entier (art. 914-1)', () => {
    const res = simuler(
      situation((s) => {
        conjoint(s, 'marie', 60);
        s.famille.pere.vivant = true;
        s.famille.mere.vivant = true;
        s.famille.tiers = [{ id: 'Ami', nom: 'Ami', lien: 'non_parent', handicap: false }];
        s.patrimoine.biensPropres = 400_000;
        s.defunt.testament = true;
        s.legs = [legs('Ami', { type: 'fraction', numerateur: 1, denominateur: 1 })];
      }),
    );
    expect(ligne(res, 'Ami').valeurLegs).toBe(e(300_000));
    expect(ligne(res, 'Conjoint').valeurRecue).toBe(e(100_000));
    expect(ligne(res, 'pere').valeurRecue).toBe(0);
    expect(ligne(res, 'mere').valeurRecue).toBe(0);
  });

  it('donation hors part à un tiers : le conjoint reçoit au moins sa réserve, avant les parents (art. 914-1)', () => {
    /* Actif 100 000 € + donation de 300 000 € à un ami : réserve du conjoint 1/4 × 400 000 = 100 000 € = tout l'actif. */
    const res = simuler(
      situation((s) => {
        conjoint(s, 'marie', 60);
        s.famille.pere.vivant = true;
        s.famille.mere.vivant = true;
        s.famille.tiers = [{ id: 'Ami', nom: 'Ami', lien: 'non_parent', handicap: false }];
        s.patrimoine.biensPropres = 100_000;
        s.donations = [donation('Ami', 300_000, '2020-01-01', 'hors_part')];
      }),
    );
    expect(ligne(res, 'Conjoint').valeurRecue).toBe(e(100_000));
    expect(ligne(res, 'pere').valeurRecue).toBe(0);
  });
});
