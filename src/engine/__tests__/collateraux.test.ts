import { describe, expect, it } from 'vitest';
import { simuler } from '../simuler';
import { collateral, conjoint, e, enfant, legs, ligne, situation } from './fabrique';

/**
 * Collatéraux ordinaires (4e ordre) et déshérence. Attendus calculés à la main, sans forfait funéraire.
 * Tarif : 55 % jusqu'au 4e degré inclusivement, 60 % au-delà (CGI art. 777 tableau III) ; abattement de
 * 1 594 € (CGI art. 788 IV). Base et droits arrondis à l'euro.
 */
describe('Collatéraux ordinaires (C. civ. art. 745, 749 et 750)', () => {
  it('fente : moitié par branche, le degré le plus proche exclut les autres dans sa branche', () => {
    // Branche paternelle : un oncle (3e degré) et un cousin germain (4e degré) → l'oncle seul.
    // Branche maternelle : deux cousins germains (4e degré) → par tête.
    const res = simuler(
      situation((s) => {
        s.famille.collateraux = [
          collateral('Oncle', 'paternelle', 2, 1),
          collateral('CousinP', 'paternelle', 2, 2),
          collateral('CousineM1', 'maternelle', 2, 2),
          collateral('CousinM2', 'maternelle', 2, 2),
        ];
        s.patrimoine.biensPropres = 120_000;
      }),
    );
    expect(res.valide).toBe(true);
    expect(res.partEtat).toBe(0);
    expect(res.heritiers.map((h) => h.personneId)).toEqual(['Oncle', 'CousineM1', 'CousinM2']);

    const oncle = ligne(res, 'Oncle');
    expect(oncle.partCivile).toBe('1/2 en pleine propriété');
    expect(oncle.valeurRecue).toBe(e(60_000));
    expect(oncle.lien).toBe('Oncle / tante (branche paternelle)');
    expect(oncle.categorieFiscale).toBe('parent_jusqu_au_4e_degre');
    expect(oncle.abattementApplique).toBe(e(1_594));
    // (60 000 − 1 594) × 55 % = 58 406 × 55 % = 32 123,30 → 32 123 €
    expect(oncle.baseTaxable).toBe(e(58_406));
    expect(oncle.droits).toBe(e(32_123));

    for (const id of ['CousineM1', 'CousinM2']) {
      const c = ligne(res, id);
      expect(c.partCivile).toBe('1/4 en pleine propriété');
      expect(c.valeurRecue).toBe(e(30_000));
      // (30 000 − 1 594) × 55 % = 28 406 × 55 % = 15 623,30 → 15 623 €
      expect(c.droits).toBe(e(15_623));
    }
    expect(res.totalDroits).toBe(e(32_123 + 2 * 15_623));
    const devolution = res.etapes.find((x) => x.id === 'devolution')!;
    expect(devolution.articles).toEqual(expect.arrayContaining(['C. civ. art. 745', 'C. civ. art. 749', 'C. civ. art. 750']));
  });

  it('une seule branche représentée : elle recueille tout ; au-delà du 4e degré, taux de 60 %', () => {
    // Cousin issu de germain : auteur commun = arrière-grand-parent (3 générations), 3 générations depuis → 6e degré.
    const res = simuler(
      situation((s) => {
        s.famille.collateraux = [collateral('Issu', 'maternelle', 3, 3)];
        s.patrimoine.biensPropres = 50_000;
      }),
    );
    const c = ligne(res, 'Issu');
    expect(c.partCivile).toBe('totalité en pleine propriété');
    expect(c.lien).toBe('Cousin(e) issu(e) de germain (branche maternelle)');
    expect(c.categorieFiscale).toBe('au_dela_et_non_parent');
    // (50 000 − 1 594) × 60 % = 48 406 × 60 % = 29 043,60 → 29 044 €
    expect(c.droits).toBe(e(29_044));
  });

  it('5e degré (cousin germain d’un parent) : 60 % ; grand-oncle (4e degré) : 55 %', () => {
    const res = simuler(
      situation((s) => {
        s.famille.collateraux = [collateral('GrandOncle', 'paternelle', 3, 1), collateral('CousinDuPere', 'maternelle', 3, 2)];
        s.patrimoine.biensPropres = 100_000;
      }),
    );
    // Une moitié par branche, chacun seul au degré le plus proche de la sienne.
    const go = ligne(res, 'GrandOncle');
    const cp = ligne(res, 'CousinDuPere');
    expect(go.valeurRecue).toBe(e(50_000));
    expect(cp.valeurRecue).toBe(e(50_000));
    // (50 000 − 1 594) × 55 % = 26 623,30 → 26 623 € ; × 60 % = 29 043,60 → 29 044 €
    expect(go.droits).toBe(e(26_623));
    expect(cp.droits).toBe(e(29_044));
  });

  it('au-delà du 6e degré : pas de vocation successorale (art. 745)', () => {
    const res = simuler(
      situation((s) => {
        s.famille.collateraux = [collateral('Lointain', 'paternelle', 4, 3), collateral('Cousine', 'maternelle', 2, 2)];
        s.patrimoine.biensPropres = 80_000;
      }),
    );
    expect(res.heritiers.map((h) => h.personneId)).toEqual(['Cousine']);
    expect(ligne(res, 'Cousine').valeurRecue).toBe(e(80_000));
    expect(res.alertes.some((a) => a.code === 'collateral_trop_eloigne')).toBe(true);
  });

  it('renonciation d’un collatéral : sa part passe au degré subséquent de la même branche (art. 805)', () => {
    // Branche paternelle : l'oncle renonce → le cousin germain (4e degré) prend la moitié paternelle.
    const res = simuler(
      situation((s) => {
        s.famille.collateraux = [
          collateral('Oncle', 'paternelle', 2, 1, { renonce: true }),
          collateral('CousinP', 'paternelle', 2, 2),
          collateral('TanteM', 'maternelle', 2, 1),
        ];
        s.patrimoine.biensPropres = 100_000;
      }),
    );
    expect(res.heritiers.map((h) => h.personneId)).toEqual(['CousinP', 'TanteM']);
    expect(ligne(res, 'CousinP').valeurRecue).toBe(e(50_000));
    expect(ligne(res, 'TanteM').valeurRecue).toBe(e(50_000));
  });

  it('exclus par un ascendant, même d’une seule branche (3e ordre), ou par le conjoint marié', () => {
    const avecGrandParent = simuler(
      situation((s) => {
        s.famille.grandsParents = [{ id: 'GM', nom: 'GM', branche: 'maternelle', handicap: false }];
        s.famille.collateraux = [collateral('Oncle', 'paternelle', 2, 1)];
        s.patrimoine.biensPropres = 100_000;
      }),
    );
    expect(avecGrandParent.heritiers.map((h) => h.personneId)).toEqual(['GM']);
    expect(avecGrandParent.alertes.some((a) => a.code === 'collateraux_exclus')).toBe(true);

    const avecConjoint = simuler(
      situation((s) => {
        conjoint(s, 'marie', 70);
        s.famille.collateraux = [collateral('Oncle', 'paternelle', 2, 1)];
        s.patrimoine.biensPropres = 100_000;
      }),
    );
    expect(avecConjoint.heritiers.map((h) => h.personneId)).toEqual(['Conjoint']);
  });

  it('légataire collatéral alors qu’un enfant hérite : taxé selon son degré', () => {
    const res = simuler(
      situation((s) => {
        s.famille.enfants = [enfant('A')];
        s.famille.collateraux = [collateral('Cousin', 'paternelle', 2, 2)];
        s.patrimoine.biensPropres = 200_000;
        s.defunt.testament = true;
        s.legs = [legs('Cousin', { type: 'montant', montant: 20_000 })];
      }),
    );
    const c = ligne(res, 'Cousin');
    expect(c.valeurLegs).toBe(e(20_000));
    // (20 000 − 1 594) × 55 % = 18 406 × 55 % = 10 123,30 → 10 123 €
    expect(c.droits).toBe(e(10_123));
  });
});

describe('Déshérence (C. civ. art. 539, 724 et 811)', () => {
  it('sans aucun héritier, la succession revient à l’État', () => {
    const res = simuler(situation((s) => (s.patrimoine.biensPropres = 100_000)));
    expect(res.valide).toBe(true);
    expect(res.heritiers).toHaveLength(0);
    expect(res.partEtat).toBe(e(100_000));
    expect(res.totalDroits).toBe(0);
    expect(res.alertes.some((a) => a.code === 'desherence' && a.niveau === 'info')).toBe(true);
    expect(res.alertes.some((a) => a.niveau === 'hors_perimetre')).toBe(false);
    const devolution = res.etapes.find((x) => x.id === 'devolution')!;
    expect(devolution.lignes.at(-1)).toMatchObject({ montant: e(100_000) });
  });

  it('les legs s’exécutent d’abord ; l’État recueille le solde', () => {
    const res = simuler(
      situation((s) => {
        s.famille.tiers = [{ id: 'Ami', nom: 'Ami', lien: 'non_parent', handicap: false }];
        s.patrimoine.biensPropres = 100_000;
        s.defunt.testament = true;
        s.legs = [legs('Ami', { type: 'montant', montant: 30_000 })];
      }),
    );
    expect(res.partEtat).toBe(e(70_000));
    // (30 000 − 1 594) × 60 % = 28 406 × 60 % = 17 043,60 → 17 044 €
    expect(ligne(res, 'Ami').droits).toBe(e(17_044));
  });

  it('collatéraux tous renonçants : déshérence', () => {
    const res = simuler(
      situation((s) => {
        s.famille.collateraux = [collateral('Tante', 'maternelle', 2, 1, { renonce: true })];
        s.patrimoine.biensPropres = 40_000;
      }),
    );
    expect(res.heritiers).toHaveLength(0);
    expect(res.partEtat).toBe(e(40_000));
  });

  it('un légataire de la quotité disponible (ici la totalité) écarte l’État', () => {
    const res = simuler(
      situation((s) => {
        s.famille.tiers = [{ id: 'Ami', nom: 'Ami', lien: 'non_parent', handicap: false }];
        s.patrimoine.biensPropres = 100_000;
        s.defunt.testament = true;
        s.legs = [legs('Ami', { type: 'quotite_disponible' })];
      }),
    );
    expect(res.partEtat).toBe(0);
    expect(ligne(res, 'Ami').valeurRecue).toBe(e(100_000));
  });
});
