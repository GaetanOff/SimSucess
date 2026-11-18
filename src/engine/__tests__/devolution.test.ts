import { describe, expect, it } from 'vitest';
import { simuler } from '../simuler';
import { conjoint, descendant, e, enfant, frereSoeur, legs, ligne, situation } from './fabrique';

const quotes = (res: ReturnType<typeof simuler>) => Object.fromEntries(res.heritiers.map((h) => [h.personneId, h.partCivile]));

describe('Conjoint survivant', () => {
  it('sans option exprimée, l’usufruit est retenu par défaut (C. civ. art. 758-4)', () => {
    const res = simuler(
      situation((s) => {
        conjoint(s, 'marie', 60);
        s.famille.enfants = [enfant('A')];
        s.patrimoine.biensPropres = 100_000;
      }),
    );
    expect(res.optionConjointRetenue).toBe('usufruit_total');
    expect(res.alertes.some((a) => a.code === 'option_par_defaut')).toBe(true);
  });

  it('en concours avec les deux parents : 1/2 conjoint, 1/4 par parent (art. 757-1)', () => {
    const res = simuler(
      situation((s) => {
        conjoint(s, 'marie', 60);
        s.famille.pere.vivant = true;
        s.famille.mere.vivant = true;
        s.famille.freresSoeurs = [frereSoeur('Frere')];
        s.patrimoine.biensPropres = 400_000;
      }),
    );
    expect(quotes(res)).toEqual({ Conjoint: '1/2 en pleine propriété', pere: '1/4 en pleine propriété', mere: '1/4 en pleine propriété' });
    // Le frère est exclu par le conjoint.
    expect(res.heritiers.find((h) => h.personneId === 'Frere')).toBeUndefined();
  });

  it('en concours avec un seul parent : 3/4 conjoint, 1/4 parent', () => {
    const res = simuler(
      situation((s) => {
        conjoint(s, 'marie', 60);
        s.famille.mere.vivant = true;
        s.patrimoine.biensPropres = 400_000;
      }),
    );
    expect(ligne(res, 'Conjoint').valeurRecue).toBe(e(300_000));
    expect(ligne(res, 'mere').valeurRecue).toBe(e(100_000));
  });

  it('sans descendant ni parent : le conjoint recueille tout et exclut la fratrie (art. 757-2)', () => {
    const res = simuler(
      situation((s) => {
        conjoint(s, 'marie', 60);
        s.famille.freresSoeurs = [frereSoeur('Soeur')];
        s.patrimoine.biensPropres = 200_000;
      }),
    );
    expect(quotes(res)).toEqual({ Conjoint: 'totalité en pleine propriété' });
    expect(res.alertes.some((a) => a.code === 'droit_retour_fratrie')).toBe(true);
  });

  it('partenaire de PACS : aucun droit légal, exonéré s’il est légataire', () => {
    const sansTestament = simuler(
      situation((s) => {
        conjoint(s, 'pacse', 50);
        s.famille.enfants = [enfant('A')];
        s.patrimoine.biensPropres = 100_000;
      }),
    );
    expect(quotes(sansTestament)).toEqual({ A: 'totalité en pleine propriété' });
    expect(sansTestament.alertes.some((a) => a.code === 'partenaire_sans_droit_legal')).toBe(true);

    const avecTestament = simuler(
      situation((s) => {
        conjoint(s, 'pacse', 50);
        s.patrimoine.biensPropres = 100_000;
        s.defunt.testament = true;
        s.legs = [legs('Conjoint', { type: 'quotite_disponible' })];
      }),
    );
    const p = ligne(avecTestament, 'Conjoint');
    expect(p.valeurRecue).toBe(e(100_000));
    expect(p.exonere).toBe(true);
  });

  it('concubin légataire : taxé à 60 % après 1 594 € d’abattement', () => {
    /* 50 000 − 1 594 = 48 406 € × 60 % = 29 043,60 → 29 044 €. */
    const res = simuler(
      situation((s) => {
        conjoint(s, 'concubin', 50);
        s.famille.freresSoeurs = [frereSoeur('Frere')];
        s.patrimoine.biensPropres = 100_000;
        s.defunt.testament = true;
        s.legs = [legs('Conjoint', { type: 'montant', montant: 50_000 })];
      }),
    );
    const c = ligne(res, 'Conjoint');
    expect(c.abattementApplique).toBe(e(1_594));
    expect(c.droits).toBe(e(29_044));
    expect(ligne(res, 'Frere').valeurRecue).toBe(e(50_000));
  });

  it('donation au dernier vivant avec 3 enfants : options de l’art. 1094-1', () => {
    const base = (option: 'quotite_disponible_pp' | 'quart_pp_trois_quarts_us') =>
      simuler(
        situation((s) => {
          conjoint(s, 'marie', 80);
          s.defunt.donationDernierVivant = true;
          s.famille.enfants = [enfant('A'), enfant('B'), enfant('C', { commun: false })];
          s.patrimoine.biensPropres = 1_200_000;
          s.optionConjoint = option;
        }),
      );
    const qd = base('quotite_disponible_pp');
    expect(qd.optionsConjointOuvertes).toEqual(['usufruit_total', 'quart_pp_trois_quarts_us', 'quotite_disponible_pp']);
    expect(ligne(qd, 'Conjoint').partCivile).toBe('1/4 en pleine propriété');
    expect(ligne(qd, 'A').partCivile).toBe('1/4 en pleine propriété');

    /* Mixte : conjoint 1/4 PP (300 000) + 3/4 US (900 000 × 30 % à 80 ans = 270 000) = 570 000 €. */
    const mixte = base('quart_pp_trois_quarts_us');
    const c = ligne(mixte, 'Conjoint');
    expect(c.partCivile).toBe('1/4 en pleine propriété et 3/4 en usufruit');
    expect(c.valeurRecue).toBe(e(570_000));
    /* Chaque enfant : NP de 300 000 × 70 % = 210 000 €. */
    expect(ligne(mixte, 'B').partCivile).toBe('1/4 en nue-propriété');
    expect(ligne(mixte, 'B').valeurRecue).toBe(e(210_000));
  });

  it('donation au dernier vivant sans descendant : totalité au conjoint', () => {
    const res = simuler(
      situation((s) => {
        conjoint(s, 'marie', 70);
        s.defunt.donationDernierVivant = true;
        s.famille.pere.vivant = true;
        s.patrimoine.biensPropres = 100_000;
      }),
    );
    expect(quotes(res)).toEqual({ Conjoint: 'totalité en pleine propriété' });
  });
});

describe('Représentation des descendants', () => {
  it('sur plusieurs degrés, par souche', () => {
    /* A vivant : 1/2 ; B prédécédé → PE vivant 1/4, PE2 prédécédé → APE1 et APE2 : 1/8 chacun. */
    const res = simuler(
      situation((s) => {
        s.famille.enfants = [
          enfant('A'),
          enfant('B', { vivant: false, descendants: [descendant('PE'), descendant('PE2', { vivant: false, descendants: [descendant('APE1'), descendant('APE2')] })] }),
        ];
        s.patrimoine.biensPropres = 800_000;
      }),
    );
    expect(quotes(res)).toEqual({
      A: '1/2 en pleine propriété',
      PE: '1/4 en pleine propriété',
      APE1: '1/8 en pleine propriété',
      APE2: '1/8 en pleine propriété',
    });
    /* Abattement de B divisé : 1/2 pour PE (50 000 €), 1/4 pour chaque arrière-petit-enfant (25 000 €). */
    expect(ligne(res, 'APE1').abattementLegal).toBe(e(25_000));
  });

  it('ignore un enfant prédécédé sans postérité', () => {
    const res = simuler(
      situation((s) => {
        s.famille.enfants = [enfant('A'), enfant('B', { vivant: false })];
        s.patrimoine.biensPropres = 100_000;
      }),
    );
    expect(quotes(res)).toEqual({ A: 'totalité en pleine propriété' });
    expect(res.reserve?.nombreEnfants).toBe(1);
  });
});

describe('Parents, fratrie et ascendants', () => {
  it('fratrie seule, sans parent : tout aux frères et sœurs (art. 737)', () => {
    const res = simuler(
      situation((s) => {
        s.famille.freresSoeurs = [frereSoeur('F1'), frereSoeur('F2')];
        s.patrimoine.biensPropres = 100_000;
      }),
    );
    expect(quotes(res)).toEqual({ F1: '1/2 en pleine propriété', F2: '1/2 en pleine propriété' });
  });

  it('un parent survivant et une fratrie : 1/4 au parent, 3/4 à la fratrie', () => {
    const res = simuler(
      situation((s) => {
        s.famille.pere.vivant = true;
        s.famille.freresSoeurs = [frereSoeur('F1')];
        s.patrimoine.biensPropres = 100_000;
      }),
    );
    expect(quotes(res)).toEqual({ pere: '1/4 en pleine propriété', F1: '3/4 en pleine propriété' });
  });

  it('demi-frères et demi-sœurs : mêmes droits que les germains (loi du 3 décembre 2001)', () => {
    /* Germain, consanguin et utérin : 1/3 chacun. */
    const res = simuler(
      situation((s) => {
        s.famille.freresSoeurs = [frereSoeur('G'), frereSoeur('C', { lignee: 'consanguin' }), frereSoeur('U', { lignee: 'uterin' })];
        s.patrimoine.biensPropres = 400_000;
      }),
    );
    expect(quotes(res)).toEqual({ G: '1/3 en pleine propriété', C: '1/3 en pleine propriété', U: '1/3 en pleine propriété' });
  });

  it('un germain et trois consanguins : 1/4 chacun', () => {
    const res = simuler(
      situation((s) => {
        s.famille.freresSoeurs = [frereSoeur('G'), ...['C1', 'C2', 'C3'].map((n) => frereSoeur(n, { lignee: 'consanguin' }))];
        s.patrimoine.biensPropres = 400_000;
      }),
    );
    expect(ligne(res, 'G').valeurRecue).toBe(e(100_000));
    expect(ligne(res, 'C1').valeurRecue).toBe(e(100_000));
  });

  it('demi-frères seuls : partage à égalité', () => {
    const res = simuler(
      situation((s) => {
        s.famille.freresSoeurs = [frereSoeur('C1', { lignee: 'consanguin' }), frereSoeur('C2', { lignee: 'consanguin' })];
        s.patrimoine.biensPropres = 100_000;
      }),
    );
    expect(quotes(res)).toEqual({ C1: '1/2 en pleine propriété', C2: '1/2 en pleine propriété' });
  });

  it('neveux venant par représentation : tarif et abattement des frères et sœurs, divisés', () => {
    /*
     * 300 000 € ; frère vivant 1/2 = 150 000 € ; sœur prédécédée → 2 neveux : 75 000 € chacun.
     * Abattement de la sœur (15 932 €) divisé : 7 966 € chacun → base 67 034 €.
     * Droits : 24 430 × 35 % = 8 550,50 + (67 034 − 24 430) × 45 % = 19 171,80 → 27 722,30 → 27 722 €.
     */
    const res = simuler(
      situation((s) => {
        s.famille.freresSoeurs = [frereSoeur('Frere'), frereSoeur('Soeur', { vivant: false, descendants: [descendant('N1'), descendant('N2')] })];
        s.patrimoine.biensPropres = 300_000;
      }),
    );
    const n = ligne(res, 'N1');
    expect(n.valeurRecue).toBe(e(75_000));
    expect(n.categorieFiscale).toBe('freres_soeurs');
    expect(n.abattementLegal).toBe(e(7_966));
    expect(n.droits).toBe(e(27_722));
  });

  it('neveux d’un frère unique prédécédé : taxés de leur chef, 55 % après 7 967 € (BOI-ENR-DMTG-10-50-80 § 330)', () => {
    /* 200 000 € → 100 000 € par neveu ; (100 000 − 7 967) × 55 % = 50 618,15 → 50 618 €. */
    const res = simuler(
      situation((s) => {
        s.famille.freresSoeurs = [frereSoeur('Frere', { vivant: false, descendants: [descendant('N1'), descendant('N2')] })];
        s.patrimoine.biensPropres = 200_000;
      }),
    );
    const n = ligne(res, 'N1');
    expect(n.valeurRecue).toBe(e(100_000));
    expect(n.categorieFiscale).toBe('neveux_nieces');
    expect(n.abattementLegal).toBe(e(7_967));
    expect(n.droits).toBe(e(50_618));
    expect(res.alertes.some((a) => a.code === 'souche_unique_collaterale')).toBe(true);
  });

  it('neveu représentant et légataire : part légale au tarif des frères et sœurs, legs à 55 % (BOI-ENR-DMTG-10-50-80 § 320)', () => {
    /*
     * 300 000 € ; legs de 100 000 € à N1 ; reste 200 000 € : frère 100 000, N1 et N2 50 000 chacun.
     * N1, part légale : 50 000 − 7 966 = 42 034 → 8 550,50 + 17 604 × 45 % = 16 472,30 → 16 472 €.
     * N1, legs : 100 000 × 55 % (abattement épuisé) = 55 000 €. Total 71 472 €.
     */
    const res = simuler(
      situation((s) => {
        s.famille.freresSoeurs = [frereSoeur('Frere'), frereSoeur('Soeur', { vivant: false, descendants: [descendant('N1'), descendant('N2')] })];
        s.patrimoine.biensPropres = 300_000;
        s.defunt.testament = true;
        s.legs = [legs('N1', { type: 'montant', montant: 100_000 })];
      }),
    );
    expect(ligne(res, 'N1').droits).toBe(e(71_472));
    expect(res.alertes.some((a) => a.code === 'representant_legataire')).toBe(true);
  });

  it('neveu légataire hors représentation : 55 % après 7 967 €', () => {
    /* Legs de 20 000 € ; base 12 033 € × 55 % = 6 618,15 → 6 618 €. */
    const res = simuler(
      situation((s) => {
        s.famille.freresSoeurs = [frereSoeur('Frere', { descendants: [descendant('Neveu')] })];
        s.patrimoine.biensPropres = 100_000;
        s.defunt.testament = true;
        s.legs = [legs('Neveu', { type: 'montant', montant: 20_000 })];
      }),
    );
    const n = ligne(res, 'Neveu');
    expect(n.categorieFiscale).toBe('neveux_nieces');
    expect(n.abattementApplique).toBe(e(7_967));
    expect(n.droits).toBe(e(6_618));
    expect(ligne(res, 'Frere').valeurRecue).toBe(e(80_000));
  });

  it('un seul parent sans fratrie, ascendants dans l’autre branche : moitié / moitié (art. 738-1)', () => {
    const res = simuler(
      situation((s) => {
        s.famille.pere.vivant = true;
        s.famille.grandsParents = [
          { id: 'GPm1', nom: 'GPm1', branche: 'maternelle', handicap: false },
          { id: 'GPm2', nom: 'GPm2', branche: 'maternelle', handicap: false },
          { id: 'GPp', nom: 'GPp', branche: 'paternelle', handicap: false },
        ];
        s.patrimoine.biensPropres = 100_000;
      }),
    );
    expect(quotes(res)).toEqual({ pere: '1/2 en pleine propriété', GPm1: '1/4 en pleine propriété', GPm2: '1/4 en pleine propriété' });
  });

  it('un seul parent sans fratrie ni ascendant dans l’autre branche : totalité', () => {
    const res = simuler(
      situation((s) => {
        s.famille.mere.vivant = true;
        s.patrimoine.biensPropres = 100_000;
      }),
    );
    expect(quotes(res)).toEqual({ mere: 'totalité en pleine propriété' });
  });

  it('ascendants ordinaires : fente entre les branches (art. 746 à 748)', () => {
    const res = simuler(
      situation((s) => {
        s.famille.grandsParents = [
          { id: 'GPp1', nom: 'GPp1', branche: 'paternelle', handicap: false },
          { id: 'GPp2', nom: 'GPp2', branche: 'paternelle', handicap: false },
          { id: 'GPm', nom: 'GPm', branche: 'maternelle', handicap: false },
        ];
        s.patrimoine.biensPropres = 100_000;
      }),
    );
    expect(quotes(res)).toEqual({ GPp1: '1/4 en pleine propriété', GPp2: '1/4 en pleine propriété', GPm: '1/2 en pleine propriété' });
    expect(ligne(res, 'GPm').categorieFiscale).toBe('ligne_directe');
  });

  it('conjoint et un seul parent : créance d’aliments des grands-parents signalée (art. 758)', () => {
    const res = simuler(
      situation((s) => {
        conjoint(s, 'marie', 60);
        s.famille.pere.vivant = true;
        s.famille.grandsParents = [{ id: 'GPm', nom: 'GPm', branche: 'maternelle', handicap: false }];
        s.patrimoine.biensPropres = 100_000;
      }),
    );
    expect(res.alertes.some((a) => a.code === 'creance_aliments_ascendants')).toBe(true);
    expect(res.alertes.some((a) => a.code === 'droits_logement_conjoint')).toBe(true);
  });

  it('parents évincés par un legs universel : droit de retour signalé (art. 738-2)', () => {
    const res = simuler(
      situation((s) => {
        s.famille.pere.vivant = true;
        s.famille.tiers = [{ id: 'Ami', nom: 'Ami', lien: 'non_parent', handicap: false }];
        s.patrimoine.biensPropres = 100_000;
        s.defunt.testament = true;
        s.legs = [legs('Ami', { type: 'fraction', numerateur: 1, denominateur: 1 })];
      }),
    );
    expect(res.alertes.some((a) => a.code === 'droit_retour_parents')).toBe(true);
  });

  it('aucun héritier des quatre ordres : déshérence au profit de l’État', () => {
    const res = simuler(situation((s) => (s.patrimoine.biensPropres = 100_000)));
    expect(res.heritiers).toHaveLength(0);
    expect(res.partEtat).toBe(e(100_000));
    expect(res.alertes.some((a) => a.niveau === 'hors_perimetre')).toBe(false);
  });
});
