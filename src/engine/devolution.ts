import type { Bareme } from './config/bareme-2026';
import { Fraction } from './fraction';
import { fractionsReserve } from './reserve';
import { degreCollateral, libelleCollateral } from './annuaire';
import { construireSouches, estRenoncant, partagerParSouche, type PartSouche, type Souche } from './souches';
import type { Alerte, Branche, CollateralOrdinaire, Descendant, Enfant, Famille, Id, LigneEtape, OptionConjoint, Quote } from './types';

export const LIBELLES_OPTIONS: Record<OptionConjoint, string> = {
  usufruit_total: 'Totalité en usufruit',
  quart_pp: '1/4 en pleine propriété',
  quotite_disponible_pp: 'Quotité disponible en pleine propriété',
  quart_pp_trois_quarts_us: '1/4 en pleine propriété et 3/4 en usufruit',
};

export type Ordre =
  | 'descendants'
  | 'conjoint_et_parents'
  | 'conjoint_seul'
  | 'parents_et_fratrie'
  | 'parents'
  | 'ascendants_ordinaires'
  | 'collateraux_ordinaires'
  | 'desherence';

export interface Devolution {
  ordre: Ordre;
  /** Quote de chaque héritier dans la masse dévolue. */
  quotes: Map<Id, Quote>;
  /** Informations de représentation (descendants et fratrie). */
  representation: Map<Id, PartSouche>;
  /** Nombre de souches de la fratrie venant à la succession (0 hors du 2e ordre). */
  nombreSouchesFratrie: number;
  /** Aucun héritier : la masse dévolue revient à l'État (C. civ. art. 539, 724 et 811). */
  desherence: boolean;
  /** Groupe des descendants, pour le rapport civil. */
  groupeDescendants: { souches: Souche[]; pp: Fraction; np: Fraction } | null;
  optionsConjoint: OptionConjoint[];
  optionRetenue: OptionConjoint | null;
  lignes: LigneEtape[];
  articles: string[];
  alertes: Alerte[];
}

const Z = Fraction.ZERO;
const quotePP = (pp: Fraction): Quote => ({ pp, us: Z, np: Z });

/**
 * Dévolution légale (C. civ. art. 731 et s.) de la masse restant après legs.
 *
 * Ordres (art. 734) : descendants > père et mère + frères et sœurs > ascendants ordinaires >
 * collatéraux ordinaires. Le conjoint marié concourt avec les descendants (art. 757) et les
 * père et mère (art. 757-1), et exclut les autres (art. 757-2). Le partenaire de PACS et le
 * concubin n'ont aucune vocation légale.
 */
export function devoluer(params: {
  famille: Famille;
  donationDernierVivant: boolean;
  optionDemandee: OptionConjoint | null;
  bareme: Bareme;
}): Devolution {
  const { famille, donationDernierVivant, optionDemandee, bareme } = params;
  const quotes = new Map<Id, Quote>();
  let representation = new Map<Id, PartSouche>();
  const lignes: LigneEtape[] = [];
  const articles: string[] = ['C. civ. art. 731', 'C. civ. art. 734'];
  const alertes: Alerte[] = [];
  let optionsConjoint: OptionConjoint[] = [];
  let optionRetenue: OptionConjoint | null = null;
  let groupeDescendants: Devolution['groupeDescendants'] = null;
  let ordre: Ordre;
  let nombreSouchesFratrie = 0;
  let desherence = false;

  const conjoint = famille.conjoint;
  const conjointHeritier = conjoint?.statut === 'marie' ? conjoint : null;
  if (conjointHeritier) {
    alertes.push({
      niveau: 'info',
      code: 'droits_logement_conjoint',
      message:
        'Le conjoint dispose d’un droit temporaire et gratuit au logement pendant un an (C. civ. art. 763) et peut demander, dans l’année, un droit viager d’habitation et d’usage sur le logement et son mobilier, dont la valeur s’impute sur ses droits (art. 764 et 765). Ces droits ne sont pas calculés.',
      articles: ['C. civ. art. 763', 'C. civ. art. 764', 'C. civ. art. 765'],
      etape: 'options',
    });
  }
  if (conjoint && !conjointHeritier) {
    alertes.push({
      niveau: 'info',
      code: 'partenaire_sans_droit_legal',
      message: `${conjoint.statut === 'pacse' ? 'Le partenaire de PACS' : 'Le concubin'} n’a aucun droit légal dans la succession : seul un testament peut le gratifier.`,
      articles: ['C. civ. art. 515-6', 'C. civ. art. 756'],
      etape: 'famille',
    });
  }

  const souchesDesc = construireSouches(famille.enfants);

  if (souchesDesc.length > 0) {
    // ── 1er ordre : descendants ──
    ordre = 'descendants';
    articles.push('C. civ. art. 735', 'C. civ. art. 744', 'C. civ. art. 751', 'C. civ. art. 753');
    const representes = souchesDesc.filter((s) => !s.deSonChef).length;
    lignes.push({
      texte: `Présence de descendants (1er ordre) : ${souchesDesc.length} souche(s)${representes ? `, dont ${representes} par représentation` : ''}.`,
    });
    signalerRenonciations(famille.enfants, 'enfant', lignes, articles, alertes);

    let pp = Fraction.UN;
    let np = Z;
    if (conjointHeritier) {
      const tousCommuns = souchesDesc.every((s) => (s.personne as Enfant).commun);
      if (tousCommuns && famille.enfants.some((e) => !e.commun && estRenoncant(e))) {
        alertes.push({
          niveau: 'info',
          code: 'renoncant_non_commun',
          message:
            'Un enfant qui n’est pas issu des deux époux a renoncé sans être représenté : censé n’avoir jamais été héritier (C. civ. art. 805), il n’est pas retenu pour fermer au conjoint l’option pour l’usufruit (art. 757). Le texte ne tranche pas ce point : à confirmer.',
          articles: ['C. civ. art. 757', 'C. civ. art. 805'],
          etape: 'famille',
        });
      }
      if (donationDernierVivant) {
        optionsConjoint = ['usufruit_total', 'quart_pp_trois_quarts_us', 'quotite_disponible_pp'];
        articles.push('C. civ. art. 1094-1');
        lignes.push({ texte: 'Donation au dernier vivant : options de l’article 1094-1 ouvertes au conjoint.' });
      } else if (tousCommuns) {
        optionsConjoint = ['usufruit_total', 'quart_pp'];
        articles.push('C. civ. art. 757', 'C. civ. art. 758-3');
        lignes.push({ texte: 'Tous les enfants sont issus des deux époux : option entre l’usufruit de la totalité et 1/4 en pleine propriété.' });
      } else {
        optionsConjoint = ['quart_pp'];
        articles.push('C. civ. art. 757');
        lignes.push({ texte: 'Au moins un enfant n’est pas issu des deux époux : le conjoint recueille 1/4 en pleine propriété, sans option.' });
      }
      optionRetenue = choisirOption(optionsConjoint, optionDemandee, alertes, donationDernierVivant);
      lignes.push({ libelle: 'Option retenue pour le conjoint', texte: LIBELLES_OPTIONS[optionRetenue] });

      const quart = Fraction.fromTuple(bareme.civil.conjointQuartPleinePropriete);
      let qConjoint: Quote;
      switch (optionRetenue) {
        case 'usufruit_total':
          qConjoint = { pp: Z, us: Fraction.UN, np: Z };
          pp = Z;
          np = Fraction.UN;
          break;
        case 'quart_pp':
          qConjoint = quotePP(quart);
          pp = Fraction.UN.moins(quart);
          break;
        case 'quotite_disponible_pp': {
          const { quotiteDisponible } = fractionsReserve(souchesDesc.length, false, bareme);
          qConjoint = quotePP(quotiteDisponible);
          pp = Fraction.UN.moins(quotiteDisponible);
          break;
        }
        case 'quart_pp_trois_quarts_us':
          qConjoint = { pp: quart, us: Fraction.UN.moins(quart), np: Z };
          pp = Z;
          np = Fraction.UN.moins(quart);
          break;
      }
      quotes.set(conjointHeritier.id, qConjoint);
    }

    representation = partagerParSouche(souchesDesc, Fraction.UN);
    for (const [id, part] of representation) {
      quotes.set(id, { pp: pp.fois(part.fraction), us: Z, np: np.fois(part.fraction) });
    }
    groupeDescendants = { souches: souchesDesc, pp, np };
    lignes.push({ texte: `Part des descendants : ${descriptionQuote({ pp, us: Z, np })}, partagée par souche.` });
  } else {
    const parents = [famille.pere, famille.mere].filter((p) => p.vivant);
    const souchesFratrie = construireSouches(famille.freresSoeurs);
    // Enfants tous renonçants sans représentant : la succession est dévolue au degré subséquent (art. 805 al. 2).
    signalerRenonciations(famille.enfants, 'enfant', lignes, articles, alertes);
    // Le conjoint marié exclut la fratrie (art. 757-2) : la renonciation d'un frère ou d'une sœur est alors sans effet.
    if (!conjointHeritier) signalerRenonciations(famille.freresSoeurs, 'frère ou sœur', lignes, articles, alertes);

    if (conjointHeritier) {
      if (donationDernierVivant) {
        // Pas de descendant : la quotité disponible entre époux porte sur la totalité (art. 1094).
        ordre = 'conjoint_seul';
        optionsConjoint = ['quotite_disponible_pp'];
        optionRetenue = 'quotite_disponible_pp';
        articles.push('C. civ. art. 1094');
        quotes.set(conjointHeritier.id, quotePP(Fraction.UN));
        lignes.push({ texte: 'Pas de descendant et donation au dernier vivant : le conjoint recueille la totalité en pleine propriété.' });
      } else if (parents.length > 0) {
        // Art. 757-1 : conjoint en concours avec les père et mère.
        ordre = 'conjoint_et_parents';
        articles.push('C. civ. art. 757-1');
        const partConjoint = Fraction.fromTuple(
          parents.length === 2 ? bareme.civil.conjointAvecDeuxParents : bareme.civil.conjointAvecUnParent,
        );
        quotes.set(conjointHeritier.id, quotePP(partConjoint));
        const partParent = Fraction.UN.moins(partConjoint).divisePar(parents.length);
        for (const p of parents) quotes.set(p.id, quotePP(partParent));
        lignes.push({
          texte: `Pas de descendant, ${parents.length} parent(s) survivant(s) : le conjoint recueille ${partConjoint.toString()}, chaque parent ${partParent.toString()}.`,
        });
      } else {
        // Art. 757-2 : le conjoint recueille toute la succession.
        ordre = 'conjoint_seul';
        articles.push('C. civ. art. 757-2');
        quotes.set(conjointHeritier.id, quotePP(Fraction.UN));
        lignes.push({ texte: 'Ni descendant ni père ni mère : le conjoint recueille toute la succession (les frères et sœurs sont exclus).' });
      }
      if (!donationDernierVivant && parents.length === 0 && souchesFratrie.length > 0) {
        alertes.push({
          niveau: 'info',
          code: 'droit_retour_fratrie',
          message: 'Les frères et sœurs disposent d’un droit de retour sur la moitié des biens de famille reçus par le défunt de ses ascendants (C. civ. art. 757-3). Il n’est pas calculé.',
          articles: ['C. civ. art. 757-3'],
        });
      }
      // Art. 758 : créance d'aliments des autres ascendants lorsque le conjoint recueille la totalité ou les 3/4.
      if ((donationDernierVivant || parents.length <= 1) && famille.grandsParents.length > 0) {
        alertes.push({
          niveau: 'info',
          code: 'creance_aliments_ascendants',
          message:
            'Le conjoint recueillant la totalité ou les trois quarts des biens, les ascendants autres que les père et mère, s’ils sont dans le besoin, disposent d’une créance d’aliments contre la succession (C. civ. art. 758). Elle n’est pas calculée.',
          articles: ['C. civ. art. 758'],
        });
      }
    } else if (souchesFratrie.length > 0) {
      // ── 2e ordre : parents privilégiés + collatéraux privilégiés (art. 737 et 738) ──
      ordre = 'parents_et_fratrie';
      articles.push('C. civ. art. 737', 'C. civ. art. 738', 'C. civ. art. 752');
      const partParent = Fraction.fromTuple(bareme.civil.parentEnConcoursAvecFratrie);
      for (const p of parents) quotes.set(p.id, quotePP(partParent));
      const partFratrie = Fraction.UN.moins(partParent.fois(parents.length));
      // Depuis la loi du 3 décembre 2001, demi-frères et demi-sœurs ont les mêmes droits que les germains :
      // partage par tête, ou par souche en cas de représentation (art. 752-2 et 753).
      representation = partagerParSouche(souchesFratrie, partFratrie);
      nombreSouchesFratrie = souchesFratrie.length;
      for (const [id, part] of representation) quotes.set(id, quotePP(part.fraction));
      if (souchesFratrie.some((s) => !s.deSonChef)) articles.push('C. civ. art. 752-2', 'C. civ. art. 753');
      lignes.push({
        texte:
          (parents.length
            ? `${parents.length} parent(s) survivant(s) : ${partParent.toString()} chacun. `
            : 'Père et mère prédécédés. ') +
          `Frères et sœurs (et leurs représentants) : ${partFratrie.toString()}, partagé par souche, sans distinguer germains, consanguins et utérins.`,
      });
    } else if (parents.length > 0) {
      ordre = 'parents';
      articles.push('C. civ. art. 736');
      if (parents.length === 2) {
        for (const p of parents) quotes.set(p.id, quotePP(Fraction.of(1, 2)));
        lignes.push({ texte: 'Ni descendant, ni conjoint, ni frère ou sœur : les père et mère recueillent chacun la moitié.' });
      } else {
        const survivant = parents[0]!;
        const autreBranche = survivant === famille.pere ? 'maternelle' : 'paternelle';
        const ascendantsAutreBranche = famille.grandsParents.filter((g) => g.branche === autreBranche);
        if (ascendantsAutreBranche.length > 0) {
          articles.push('C. civ. art. 738-1');
          quotes.set(survivant.id, quotePP(Fraction.of(1, 2)));
          const part = Fraction.of(1, 2 * ascendantsAutreBranche.length);
          for (const g of ascendantsAutreBranche) quotes.set(g.id, quotePP(part));
          lignes.push({ texte: `Un seul parent survivant : il recueille la moitié, l’autre moitié revient aux ascendants de la branche ${autreBranche}.` });
        } else {
          quotes.set(survivant.id, quotePP(Fraction.UN));
          lignes.push({ texte: 'Un seul parent survivant, sans ascendant dans l’autre branche : il recueille toute la succession.' });
        }
      }
    } else if (famille.grandsParents.length > 0) {
      // ── 3e ordre : ascendants ordinaires, fente (art. 746 à 748) ──
      ordre = 'ascendants_ordinaires';
      articles.push('C. civ. art. 746', 'C. civ. art. 747', 'C. civ. art. 748');
      const branches = (['paternelle', 'maternelle'] as const)
        .map((b) => famille.grandsParents.filter((g) => g.branche === b))
        .filter((l) => l.length > 0);
      const partBranche = Fraction.of(1, branches.length);
      for (const membres of branches) {
        for (const g of membres) quotes.set(g.id, quotePP(partBranche.divisePar(membres.length)));
      }
      lignes.push({
        texte:
          branches.length === 2
            ? 'Ascendants ordinaires : la succession est divisée par moitié entre les branches paternelle et maternelle (fente).'
            : 'Ascendants ordinaires d’une seule branche : ils recueillent toute la succession.',
      });
    } else {
      const collateraux = devoluerCollateraux(famille.collateraux, bareme);
      if (collateraux.branches.length > 0) {
        // ── 4e ordre : collatéraux ordinaires, fente (art. 745, 749 et 750) ──
        ordre = 'collateraux_ordinaires';
        articles.push('C. civ. art. 741', 'C. civ. art. 743', 'C. civ. art. 745', 'C. civ. art. 749', 'C. civ. art. 750');
        for (const [id, part] of collateraux.parts) quotes.set(id, quotePP(part));
        lignes.push(...collateraux.lignes);
      } else {
        // ── Déshérence : la succession revient à l'État (art. 539, 724 et 811) ──
        ordre = 'desherence';
        desherence = true;
        articles.push('C. civ. art. 539', 'C. civ. art. 724', 'C. civ. art. 811');
        if (collateraux.lignes.length) lignes.push(...collateraux.lignes);
        lignes.push({
          texte:
            'Aucun héritier : ni descendant, ni conjoint marié, ni père ou mère, ni frère ou sœur ou descendant de ceux-ci, ni ascendant, ni collatéral jusqu’au 6e degré. Les biens dont le défunt n’a pas disposé par testament reviennent à l’État, qui doit demander l’envoi en possession au tribunal.',
        });
        alertes.push({
          niveau: 'info',
          code: 'desherence',
          message:
            'Faute d’héritier, la succession (après exécution des legs) est acquise à l’État : déshérence (C. civ. art. 539 et 724). L’État doit demander l’envoi en possession au tribunal judiciaire (art. 811) ; il n’acquitte pas de droits de succession.',
          articles: ['C. civ. art. 539', 'C. civ. art. 724', 'C. civ. art. 811'],
          etape: 'famille',
        });
      }
    }
  }

  if (ordre !== 'collateraux_ordinaires' && ordre !== 'desherence' && famille.collateraux.length > 0) {
    alertes.push({
      niveau: 'info',
      code: 'collateraux_exclus',
      message:
        'Les oncles, tantes et cousins saisis ne viennent pas à la succession : un héritier d’un ordre préférable ou le conjoint marié les exclut (C. civ. art. 734 et 757-2). Ils ne reçoivent que les legs qui leur sont consentis.',
      articles: ['C. civ. art. 734', 'C. civ. art. 757-2'],
      etape: 'famille',
    });
  }

  return {
    ordre,
    quotes,
    representation,
    nombreSouchesFratrie,
    desherence,
    groupeDescendants,
    optionsConjoint,
    optionRetenue,
    lignes,
    articles,
    alertes,
  };
}

/**
 * Explique l'effet des renonciations (C. civ. art. 805) : la part du renonçant échoit à ses représentants
 * (art. 754 al. 1) ; à défaut, elle accroît à ses cohéritiers ; s'il est seul, elle est dévolue au degré subséquent.
 */
function signalerRenonciations(
  personnes: readonly Descendant[],
  qualite: string,
  lignes: LigneEtape[],
  articles: string[],
  alertes: Alerte[],
): void {
  const renoncants: { p: Descendant; represente: boolean }[] = [];
  const parcourir = (liste: readonly Descendant[]) => {
    for (const p of liste) {
      if (estRenoncant(p)) renoncants.push({ p, represente: construireSouches(p.descendants).length > 0 });
      // Les descendants d'une personne prédécédée ou renonçante peuvent eux-mêmes renoncer.
      if (!p.vivant || p.renonce) parcourir(p.descendants);
    }
  };
  parcourir(personnes);
  if (renoncants.length === 0) return;
  const code = `renonciation_${qualite === 'enfant' ? 'descendants' : 'fratrie'}`;
  if (!articles.includes('C. civ. art. 805')) articles.push('C. civ. art. 805');
  if (renoncants.some((r) => r.represente) && !articles.includes('C. civ. art. 754')) articles.push('C. civ. art. 754');
  for (const { p, represente } of renoncants) {
    lignes.push({
      texte: represente
        ? `${p.nom} renonce à la succession : ses descendants le représentent et se partagent sa part par souche (art. 754 al. 1 et 753).`
        : `${p.nom} renonce à la succession sans représentant : censé n’avoir jamais été héritier, sa part accroît à ses cohéritiers ou, à défaut, passe au degré subséquent (art. 805).`,
    });
  }
  alertes.push({
    niveau: 'info',
    code,
    message: `Renonciation d’un ${qualite} : le renonçant est censé n’avoir jamais été héritier (C. civ. art. 805). Il ne supporte pas les dettes, mais reste tenu, à proportion de ses moyens, des frais funéraires d’un ascendant ou d’un descendant (art. 806). Il peut retenir les donations reçues et réclamer les legs consentis jusqu’à concurrence de la quotité disponible (art. 845). La renonciation ne se présume pas : elle est adressée ou déposée au tribunal du lieu d’ouverture de la succession, ou faite devant notaire (art. 804).`,
    articles: ['C. civ. art. 804', 'C. civ. art. 805', 'C. civ. art. 806', 'C. civ. art. 845'],
    etape: 'famille',
  });
}

interface DevolutionCollaterale {
  branches: { branche: Branche; degre: number; heritiers: CollateralOrdinaire[] }[];
  parts: Map<Id, Fraction>;
  lignes: LigneEtape[];
}

/**
 * Collatéraux ordinaires (4e ordre). La succession se divise par moitié entre les branches paternelle et
 * maternelle (fente, C. civ. art. 749). Dans chaque branche succède, à l'exclusion de tout autre, le collatéral au
 * degré le plus proche ; à degré égal, par tête ; à défaut de collatéral dans une branche, l'autre branche recueille
 * tout (art. 750). Pas de représentation (art. 752-2) ; pas au-delà du 6e degré (art. 745).
 */
function devoluerCollateraux(collateraux: readonly CollateralOrdinaire[], bareme: Bareme): DevolutionCollaterale {
  const lignes: LigneEtape[] = [];
  const max = bareme.civil.degreMaxSuccessible;
  const renoncants = collateraux.filter((c) => c.renonce);
  const tropEloignes = collateraux.filter((c) => !c.renonce && degreCollateral(c) > max);
  const successibles = collateraux.filter((c) => !c.renonce && degreCollateral(c) <= max);
  if (renoncants.length) {
    lignes.push({ texte: `Renonciation de ${renoncants.map((c) => c.nom).join(', ')} : leur part accroît à leurs cohéritiers ou passe au degré subséquent (art. 805).` });
  }
  if (tropEloignes.length) {
    lignes.push({ texte: `${tropEloignes.map((c) => c.nom).join(', ')} : parent(s) au-delà du ${max}e degré, sans vocation successorale (art. 745).` });
  }

  const branches: DevolutionCollaterale['branches'] = [];
  for (const branche of ['paternelle', 'maternelle'] as const) {
    const membres = successibles.filter((c) => c.branche === branche);
    if (membres.length === 0) continue;
    const degre = Math.min(...membres.map(degreCollateral));
    branches.push({ branche, degre, heritiers: membres.filter((c) => degreCollateral(c) === degre) });
  }
  const parts = new Map<Id, Fraction>();
  if (branches.length === 0) return { branches, parts, lignes };

  const partBranche = Fraction.of(1, branches.length);
  lignes.push({
    texte:
      branches.length === 2
        ? 'Collatéraux ordinaires (4e ordre) dans les deux branches : la succession est divisée par moitié entre la branche paternelle et la branche maternelle (fente, art. 749).'
        : `Collatéraux ordinaires (4e ordre) dans la seule branche ${branches[0]!.branche} : elle recueille toute la succession (art. 750 al. 3).`,
  });
  for (const b of branches) {
    const partTete = partBranche.divisePar(b.heritiers.length);
    for (const c of b.heritiers) parts.set(c.id, partTete);
    const exclus = successibles.filter((c) => c.branche === b.branche && degreCollateral(c) > b.degre);
    lignes.push({
      texte:
        `Branche ${b.branche} : degré le plus proche ${b.degre}e — ${b.heritiers.map((c) => `${c.nom} (${libelleCollateral(c.generationsAuteurCommun, c.generationsDepuisAuteurCommun).toLowerCase()})`).join(', ')} : ${partTete.toString()}${b.heritiers.length > 1 ? ' chacun' : ''}` +
        (exclus.length ? ` ; ${exclus.map((c) => c.nom).join(', ')}, à un degré plus éloigné, exclu(s) (art. 750 al. 1).` : '.'),
    });
  }
  return { branches, parts, lignes };
}

/**
 * Vrai si les collatéraux ordinaires sont appelés (4e ordre) : ni conjoint marié, ni descendant, ni père ou mère,
 * ni frère ou sœur ou descendant de ceux-ci venant à la succession, ni ascendant ordinaire (C. civ. art. 734, 757-2).
 */
export function collaterauxOrdinairesAppeles(famille: Famille): boolean {
  return (
    famille.conjoint?.statut !== 'marie' &&
    construireSouches(famille.enfants).length === 0 &&
    !famille.pere.vivant &&
    !famille.mere.vivant &&
    construireSouches(famille.freresSoeurs).length === 0 &&
    famille.grandsParents.length === 0
  );
}

/**
 * Retient l'option demandée si elle est ouverte ; à défaut, la première option ouverte.
 * Option légale (art. 757) : le conjoint qui ne prend pas parti dans les trois mois d'une invitation écrite
 * d'un héritier (art. 758-3), ou qui décède sans avoir opté (art. 758-4), est réputé avoir choisi l'usufruit.
 * Donation au dernier vivant : aucune option par défaut n'est prévue par la loi ; l'usufruit est une hypothèse.
 */
function choisirOption(ouvertes: OptionConjoint[], demandee: OptionConjoint | null, alertes: Alerte[], ddv: boolean): OptionConjoint {
  const defaut = ouvertes[0]!;
  if (demandee && ouvertes.includes(demandee)) return demandee;
  if (demandee) {
    alertes.push({
      niveau: 'avertissement',
      code: 'option_non_ouverte',
      message: `L’option « ${LIBELLES_OPTIONS[demandee]} » n’est pas ouverte au conjoint dans cette situation : « ${LIBELLES_OPTIONS[defaut]} » est retenue.`,
      articles: ['C. civ. art. 757'],
      etape: 'options',
    });
  } else if (ouvertes.length > 1) {
    alertes.push({
      niveau: 'info',
      code: 'option_par_defaut',
      message: ddv
        ? `Aucune option exprimée : « ${LIBELLES_OPTIONS[defaut]} » est retenue à titre d’hypothèse (la loi ne prévoit pas d’option par défaut pour la donation au dernier vivant).`
        : `Aucune option exprimée : « ${LIBELLES_OPTIONS[defaut]} » est retenue (le conjoint est réputé avoir opté pour l’usufruit faute d’avoir pris parti dans les trois mois d’une invitation écrite d’un héritier, ou s’il décède sans avoir opté).`,
      articles: ddv ? ['C. civ. art. 1094-1'] : ['C. civ. art. 758-3', 'C. civ. art. 758-4'],
      etape: 'options',
    });
  }
  return defaut;
}

/** « 3/8 en pleine propriété », « totalité en usufruit », « 1/4 en pleine propriété et 3/4 en usufruit »… */
export function descriptionQuote(q: Quote): string {
  const morceaux: string[] = [];
  const fmt = (f: Fraction) => (f.egale(Fraction.UN) ? 'totalité' : f.toString());
  if (!q.pp.estNulle()) morceaux.push(`${fmt(q.pp)} en pleine propriété`);
  if (!q.us.estNulle()) morceaux.push(`${fmt(q.us)} en usufruit`);
  if (!q.np.estNulle()) morceaux.push(`${fmt(q.np)} en nue-propriété`);
  return morceaux.length ? morceaux.join(' et ') : 'aucune part légale';
}
