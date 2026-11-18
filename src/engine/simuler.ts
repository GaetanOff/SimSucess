import { construireAnnuaire, type Fiche } from './annuaire';
import { BAREME_2026, type Bareme } from './config/bareme-2026';
import { estDansLeDelai } from './dates';
import { descriptionMontants, repartirAvecConjoint } from './conjoint';
import { tauxUsufruit } from './demembrement';
import { descriptionQuote, devoluer } from './devolution';
import { calculerDroits, profilFiscal, type CalculDroits } from './fiscalite';
import { Fraction } from './fraction';
import { liquider } from './liquidation';
import { appliquerFraction, euros, formatEuros, mulDiv, somme, type Cents } from './money';
import { verifierPerimetre } from './perimetre';
import { repartirAvecRapport } from './rapport';
import { calculerReserveEtLegs } from './reserve';
import { construireSouches, estRenoncant, membresDesSouches, type PartSouche } from './souches';
import type { Alerte, Descendant, Etape, Id, LigneEtape, LigneHeritier, Resultat, SimulationInput } from './types';
import { valider } from './validation';

interface ValeursNominales {
  pp: Cents;
  us: Cents;
  np: Cents;
}

/**
 * Point d'entrée du moteur : situation saisie → résultat complet (répartition civile, fiscalité,
 * détail pas à pas, alertes). Fonction pure, sans effet de bord.
 *
 * Enchaînement :
 *  1. validation des saisies et détection du hors périmètre ;
 *  2. liquidation du régime matrimonial et actif net successoral ;
 *  3. masse de calcul, réserve, quotité disponible et legs (C. civ. art. 912 et s.) ;
 *  4. dévolution légale de la masse restante (C. civ. art. 731 et s.) ;
 *  5. rapport civil des donations entre descendants (C. civ. art. 843 et s.) ;
 *  6. valorisation fiscale du démembrement (CGI art. 669) ;
 *  7. droits de succession par bénéficiaire (CGI art. 777 et s.).
 */
export function simuler(input: SimulationInput, bareme: Bareme = BAREME_2026): Resultat {
  const alertesValidation = valider(input, bareme);
  const alertes: Alerte[] = [...alertesValidation, ...verifierPerimetre(input)];
  if (alertesValidation.some((a) => a.niveau === 'erreur')) return resultatVide(alertes);

  const etapes: Etape[] = [];
  const { famille } = input;
  const conjoint = famille.conjoint;
  const marie = conjoint?.statut === 'marie';

  // 2. Liquidation
  const liq = liquider(input, bareme);
  etapes.push(liq.etape);
  alertes.push(...liq.alertes);
  const actifNet = Math.max(0, liq.liquidation.actifNet);

  // 3. Réserve, quotité disponible et legs
  const annuaire = construireAnnuaire(famille);
  const souchesDesc = construireSouches(famille.enfants);
  const membresDesc = membresDesSouches(souchesDesc);
  const estRapportable = (beneficiaireId: Id, nature: string) => nature === 'avancement_de_part' && membresDesc.has(beneficiaireId);
  // Donations en avancement de part reçues par un renonçant (C. civ. art. 845) :
  // - non représenté : il n'est pas dans l'arbre des souches ; la donation est traitée comme faite hors part et
  //   s'impute sur la quotité disponible (art. 919-1 al. 2 et 919-2) ;
  // - représenté : elle s'impute sur la part de réserve qui lui serait revenue (art. 754 al. 3) et ses représentants
  //   la rapportent, comme pour un prédécédé (art. 848).
  const renoncants = renoncantsParmi(famille.enfants);
  for (const d of input.donations) {
    if (!renoncants.has(d.beneficiaireId) || d.nature !== 'avancement_de_part') continue;
    const nom = annuaire.get(d.beneficiaireId)?.personne.nom ?? '?';
    alertes.push(
      membresDesc.has(d.beneficiaireId)
        ? {
            niveau: 'info',
            code: 'donation_renoncant_represente',
            message: `${nom} renonce et est représenté : la donation qu’il a reçue s’impute sur la part de réserve qui lui serait revenue (C. civ. art. 754 al. 3) et ses représentants la rapportent comme ceux d’un prédécédé (art. 848, qui ne distingue pas : à confirmer). Si le donateur en a disposé autrement, choisir « hors part » : elle s’imputera sur la quotité disponible.`,
            articles: ['C. civ. art. 754', 'C. civ. art. 848'],
            etape: 'patrimoine',
          }
        : {
            niveau: 'info',
            code: 'donation_renoncant',
            message: `${nom} renonce sans être représenté : la donation en avancement de part qu’il a reçue est traitée comme faite hors part, imputée sur la quotité disponible et non rapportée (C. civ. art. 845, 919-1 al. 2 et 919-2) ; l’excédent éventuel est réductible. La clause imposant le rapport en cas de renonciation (art. 845), qui ferait compter le renonçant parmi les enfants (art. 913 al. 2), n’est pas gérée.`,
            articles: ['C. civ. art. 845', 'C. civ. art. 913', 'C. civ. art. 919-1'],
            etape: 'patrimoine',
          },
    );
  }
  const legs = input.defunt.testament ? input.legs : [];
  const res = calculerReserveEtLegs({
    actifNet,
    donations: input.donations.map((d) => ({ montant: euros(d.montant), rapportable: estRapportable(d.beneficiaireId, d.nature) })),
    legs,
    nombreEnfants: souchesDesc.length,
    conjointReservataire: marie && souchesDesc.length === 0,
    bareme,
  });
  etapes.push(res.etape);
  alertes.push(...res.alertes);

  const legsParBeneficiaire = new Map<Id, Cents>();
  if (legs.length > 0) {
    const lignes: LigneEtape[] = [];
    for (const l of legs) {
      const retenu = res.legsRetenus.get(l.id) ?? 0;
      legsParBeneficiaire.set(l.beneficiaireId, (legsParBeneficiaire.get(l.beneficiaireId) ?? 0) + retenu);
      const nom = annuaire.get(l.beneficiaireId)?.personne.nom ?? '?';
      const objet =
        l.type === 'quotite_disponible' ? 'quotité disponible' : l.type === 'fraction' ? `${l.numerateur}/${l.denominateur} de la succession` : 'somme d’argent';
      lignes.push({ libelle: `Legs à ${nom} (${objet})`, montant: retenu });
    }
    etapes.push({ id: 'legs', titre: 'Legs (testament)', articles: ['C. civ. art. 1002', 'C. civ. art. 1003', 'C. civ. art. 1010', 'C. civ. art. 1014'], lignes });
    if (marie && conjoint && legs.some((l) => l.beneficiaireId !== conjoint.id)) {
      alertes.push({
        niveau: 'info',
        code: 'cumul_legs_conjoint',
        message:
          'Les legs sont prélevés avant la dévolution légale : les droits du conjoint s’exercent sur le solde et ses droits en pleine propriété sont limités à la quotité disponible restante. Avec une donation au dernier vivant, les legs sont supposés s’exécuter en priorité.',
        articles: ['C. civ. art. 758-5', 'C. civ. art. 1094-1'],
        etape: 'options',
      });
    }
  }
  const masseDevolue = actifNet - res.reserve.legsRetenus;

  // 4. Dévolution légale
  const dev = devoluer({
    famille,
    donationDernierVivant: input.defunt.donationDernierVivant,
    optionDemandee: input.optionConjoint,
    bareme,
  });
  alertes.push(...dev.alertes);

  const valeurs = new Map<Id, ValeursNominales>();
  for (const [id, q] of dev.quotes) {
    valeurs.set(id, {
      pp: appliquerFraction(masseDevolue, q.pp),
      us: appliquerFraction(masseDevolue, q.us),
      np: appliquerFraction(masseDevolue, q.np),
    });
  }

  // Droits du conjoint marié en montants (C. civ. art. 757, 757-1, 758-5).
  const donationsRapportables = somme(input.donations.filter((d) => estRapportable(d.beneficiaireId, d.nature)).map((d) => euros(d.montant)));
  const rc =
    marie && conjoint
      ? repartirAvecConjoint({
          dev,
          conjointId: conjoint.id,
          masseDevolue,
          actifNet,
          donationsRapportables,
          liberalitesConjoint: (legsParBeneficiaire.get(conjoint.id) ?? 0) + somme(input.donations.filter((d) => d.beneficiaireId === conjoint.id).map((d) => euros(d.montant))),
          legsConjoint: legsParBeneficiaire.get(conjoint.id) ?? 0,
          tauxUs: tauxUsufruit(conjoint.age, bareme),
          masseDeCalcul: res.reserve.masseDeCalcul,
          quotiteDisponible: res.reserve.quotiteDisponible,
          liberalitesSurQuotite: res.reserve.liberalitesImputeesSurQuotite + res.reserve.legsRetenus,
          legsAutres: res.reserve.legsRetenus - (legsParBeneficiaire.get(conjoint.id) ?? 0),
          reserveGlobale: res.reserve.reserveGlobale,
          bareme,
        })
      : null;
  if (rc && conjoint) {
    valeurs.set(conjoint.id, { pp: rc.conjoint.pp, us: rc.conjoint.us, np: 0 });
    for (const [id, v] of rc.parents ?? []) valeurs.set(id, { pp: v, us: 0, np: 0 });
    alertes.push(...rc.alertes);
  }
  const ajuste = rc?.ajuste ?? false;

  // 5. Rapport civil entre descendants
  let rapportApplique = false;
  let etapeRapport: Etape | null = null;
  if (dev.groupeDescendants) {
    const g = dev.groupeDescendants;
    const ppGroupe = rc?.groupe ? rc.groupe.pp : appliquerFraction(masseDevolue, g.pp);
    const npGroupe = rc?.groupe ? rc.groupe.np : appliquerFraction(masseDevolue, g.np);
    const partGroupe = ppGroupe + npGroupe;
    const rapports = new Map<Id, Cents>();
    for (const d of input.donations) {
      if (estRapportable(d.beneficiaireId, d.nature)) rapports.set(d.beneficiaireId, (rapports.get(d.beneficiaireId) ?? 0) + euros(d.montant));
    }
    const r = repartirAvecRapport(g.souches, partGroupe, rapports);
    for (const [id, { valeur, indemnite }] of r.valeurs) {
      // La part prise sur les biens suit la répartition pleine propriété / nue-propriété du groupe ;
      // l'indemnité de rapport, payée par un cohéritier, est reçue en pleine propriété.
      const surBiens = valeur - indemnite;
      valeurs.set(id, {
        pp: (partGroupe ? mulDiv(ppGroupe, surBiens, partGroupe) : 0) + indemnite,
        us: 0,
        np: partGroupe ? mulDiv(npGroupe, surBiens, partGroupe) : 0,
      });
    }
    alertes.push(...r.alertes);
    if (rapports.size > 0) {
      rapportApplique = true;
      etapeRapport = {
        id: 'rapport',
        titre: 'Rapport civil des donations',
        articles: ['C. civ. art. 843', 'C. civ. art. 848', 'C. civ. art. 858'],
        lignes: [
          { texte: 'Les donations en avancement de part sont rapportées « en moins prenant », pour leur montant nominal (sans réévaluation).' },
          ...r.lignes,
        ],
      };
    }
  }
  const enfantsIds = new Set(famille.enfants.map((e) => e.id));
  for (const d of input.donations) {
    if (d.nature === 'avancement_de_part' && membresDesc.has(d.beneficiaireId) && !enfantsIds.has(d.beneficiaireId) && !renoncants.has(d.beneficiaireId)) {
      const nom = annuaire.get(d.beneficiaireId)?.personne.nom ?? '?';
      alertes.push({
        niveau: 'info',
        code: 'rapport_representant',
        message: `La donation reçue par ${nom}, qui vient par représentation, est traitée comme rapportable. Si elle a été consentie du vivant de son auteur (${nom} n’était alors pas héritier présomptif), elle est dispensée de rapport sauf volonté expresse du donateur (C. civ. art. 846) : choisir alors « hors part ».`,
        articles: ['C. civ. art. 846'],
        etape: 'patrimoine',
      });
    }
  }
  if (
    input.donations.some(
      (d) => d.nature === 'avancement_de_part' && !membresDesc.has(d.beneficiaireId) && !renoncants.has(d.beneficiaireId) && annuaire.get(d.beneficiaireId)?.role !== 'conjoint',
    )
  ) {
    alertes.push({
      niveau: 'info',
      code: 'rapport_hors_descendants',
      message: 'Le rapport civil n’est calculé qu’entre descendants : les autres donations sont traitées comme imputées sur la quotité disponible.',
      articles: ['C. civ. art. 843'],
      etape: 'patrimoine',
    });
  }

  if (rc?.etape) etapes.push({ id: 'conjoint', ...rc.etape });
  const description = (id: Id) =>
    ajuste ? descriptionMontants(valeurs.get(id)!) : descriptionQuote(dev.quotes.get(id)!);

  etapes.push({
    id: 'devolution',
    titre: 'Dévolution légale',
    articles: dev.articles,
    lignes: [
      { libelle: 'Masse à partager (actif net − legs)', montant: masseDevolue },
      ...dev.lignes,
      ...[...dev.quotes.keys()].map((id) => {
        const v = valeurs.get(id)!;
        const fiche = annuaire.get(id)!;
        return {
          libelle: `${fiche.personne.nom} — ${fiche.libelleLien}`,
          texte: `${description(id)}${rapportApplique && membresDesc.has(id) ? ' (valeur après rapport)' : ''}`,
          montant: v.pp + v.us + v.np,
        };
      }),
      ...(dev.desherence ? [{ libelle: 'État — déshérence (C. civ. art. 539, 724 et 811)', montant: masseDevolue }] : []),
    ],
  });

  if (etapeRapport) etapes.push(etapeRapport);

  // 6. Démembrement
  const usufruitPresent = [...valeurs.values()].some((v) => v.us > 0);
  const tauxUs = usufruitPresent && conjoint ? tauxUsufruit(conjoint.age, bareme) : null;
  const tauxNp = tauxUs ? Fraction.UN.moins(tauxUs) : null;
  if (tauxUs && tauxNp && conjoint) {
    etapes.push({
      id: 'demembrement',
      titre: 'Valorisation de l’usufruit et de la nue-propriété',
      articles: ['CGI art. 669'],
      lignes: [
        { texte: `Usufruitier âgé de ${conjoint.age} ans : usufruit ${pourcent(tauxUs)}, nue-propriété ${pourcent(tauxNp)} de la valeur en pleine propriété.` },
      ],
    });
  }

  // Art. 738-2 : droit de retour des père et mère sur les biens donnés, lorsqu'ils reçoivent moins que leur quart.
  if (souchesDesc.length === 0) {
    const quartLegal = appliquerFraction(actifNet, Fraction.of(1, 4));
    const parentsLeses = [famille.pere, famille.mere].filter((p) => p.vivant && (valeurs.get(p.id)?.pp ?? 0) < quartLegal - 1);
    if (parentsLeses.length > 0) {
      alertes.push({
        niveau: 'info',
        code: 'droit_retour_parents',
        message:
          'Les père et mère reçoivent moins que leur quart : ils peuvent exercer un droit de retour, à concurrence d’un quart chacun, sur les biens qu’ils avaient donnés au défunt et qui se retrouvent dans la succession (C. civ. art. 738-2). Il n’est pas calculé.',
        articles: ['C. civ. art. 738-2'],
        etape: 'famille',
      });
    }
  }

  if (dev.nombreSouchesFratrie === 1 && [...dev.representation.values()].some((p) => p.parRepresentation)) {
    alertes.push({
      niveau: 'info',
      code: 'souche_unique_collaterale',
      message:
        'Une seule souche de la fratrie vient à la succession (frère ou sœur unique, ou autres souches renonçantes ou prédécédées sans descendant) : ses descendants héritent civilement à sa place, mais l’administration fiscale n’admet pas la représentation en ligne collatérale en cas de souche unique, même lorsque les autres souches ont renoncé. Ils sont taxés de leur chef (neveux et nièces : 55 % après 7 967 €).',
      articles: ['CGI art. 779 V', 'BOI-ENR-DMTG-10-50-80 § 330'],
      etape: 'famille',
    });
  }

  // Actif fiscal : frais funéraires au forfait de CGI art. 775. L'écart avec l'actif civil est réparti entre les
  // bénéficiaires de la masse dévolue à proportion de ce qu'ils y prennent (C. civ. art. 870).
  const masseFiscale = Math.max(0, masseDevolue + (Math.max(0, liq.liquidation.actifNetFiscal) - actifNet));
  const fiscal = (montant: Cents) => (masseDevolue > 0 && masseFiscale !== masseDevolue ? mulDiv(montant, masseFiscale, masseDevolue) : montant);

  // 7. Fiscalité par bénéficiaire
  const beneficiaires = [...annuaire.keys()].filter((id) => dev.quotes.has(id) || legsParBeneficiaire.has(id));
  const heritiers: LigneHeritier[] = [];
  for (const id of beneficiaires) {
    const fiche = annuaire.get(id)!;
    const v = valeurs.get(id) ?? { pp: 0, us: 0, np: 0 };
    const quote = dev.quotes.get(id) ?? { pp: Fraction.ZERO, us: Fraction.ZERO, np: Fraction.ZERO };
    const valeurLegs = legsParBeneficiaire.get(id) ?? 0;
    const vf = { pp: fiscal(v.pp), us: fiscal(v.us), np: fiscal(v.np) };
    const valeurUs = tauxUs ? appliquerFraction(vf.us, tauxUs) : 0;
    const valeurNp = tauxNp ? appliquerFraction(vf.np, tauxNp) : vf.np;
    const valeurRecue = vf.pp + valeurUs + valeurNp + valeurLegs;
    const ajustementFrais = vf.pp + vf.us + vf.np - (v.pp + v.us + v.np);

    const representation = representationFiscale(dev, fiche, id);
    const profil = profilFiscal(fiche, representation, bareme);
    const donationsDans15Ans = (beneficiaireId: Id) =>
      somme(
        input.donations
          .filter((d) => d.beneficiaireId === beneficiaireId && estDansLeDelai(d.date, input.dateDeces, bareme.rappelFiscalAnnees))
          // Les dons exonérés (CGI art. 790 G, 790 A bis) ne sont pas rappelés (BOI-ENR-DMTG-20-20-20).
          .map((d) => euros(d.montant - Math.min(d.montantExonere, d.montant))),
      );
    const donationsPropres = donationsDans15Ans(id);
    // Les représentants supportent le rappel des donations faites au représenté, au prorata de leurs droits.
    const donationsRepresente = representation?.parRepresentation
      ? appliquerFraction(donationsDans15Ans(representation.teteSoucheId), representation.partDansSouche)
      : 0;
    const donationsRappelees = donationsPropres + donationsRepresente;

    // Représentant collatéral également légataire : la représentation fiscale ne vaut que pour la dévolution
    // légale (BOI-ENR-DMTG-10-50-80 § 320) ; le legs est taxé au tarif personnel du bénéficiaire, sous le seul
    // reliquat de l'abattement (l'abattement personnel ne se substitue pas à la fraction du représenté, § 220).
    const doubleLiquidation =
      !profil.exonere && representation?.parRepresentation === true && valeurLegs > 0 && (fiche.role === 'neveu_niece' || fiche.role === 'descendant_fratrie');
    const calculLegal = profil.exonere
      ? null
      : calculerDroits({
          valeurRecue: doubleLiquidation ? valeurRecue - valeurLegs : valeurRecue,
          abattement: profil.abattement,
          donationsRappelees,
          donations: [
            { montant: donationsRepresente, abattementPropre: 0, abattementConsommable: profil.abattementRepresente },
            { montant: donationsPropres, abattementPropre: profil.abattementDonations, abattementConsommable: profil.abattementCommun },
          ],
          tarif: profil.tarif,
        });
    const profilLegs = doubleLiquidation ? profilFiscal(fiche, undefined, bareme) : null;
    const calculLegs =
      calculLegal && profilLegs
        ? calculerDroits({
            valeurRecue: valeurLegs,
            abattement: Math.max(0, profil.abattement - calculLegal.abattementConsommeParDonations - calculLegal.abattementApplique),
            donationsRappelees: 0,
            tarif: profilLegs.tarif,
          })
        : null;
    const calcul: CalculDroits | null =
      calculLegal && calculLegs
        ? {
            ...calculLegal,
            abattementApplique: calculLegal.abattementApplique + calculLegs.abattementApplique,
            baseTaxable: calculLegal.baseTaxable + calculLegs.baseTaxable,
            droits: calculLegal.droits + calculLegs.droits,
            tranches: [...calculLegal.tranches, ...calculLegs.tranches],
          }
        : calculLegal;
    if (profilLegs) {
      alertes.push({
        niveau: 'info',
        code: 'representant_legataire',
        message: `${fiche.personne.nom} vient par représentation et reçoit aussi un legs : la part légale est taxée au tarif des frères et sœurs, le legs au tarif personnel (${profilLegs.libelleTarif}). Le BOFiP ne prévoit cette double liquidation explicitement que pour l’assurance-vie : à confirmer.`,
        articles: ['BOI-ENR-DMTG-10-50-80 § 320'],
      });
    }
    const droits = calcul?.droits ?? 0;

    const partCivile = [
      !quote.pp.estNulle() || !quote.us.estNulle() || !quote.np.estNulle()
        ? ajuste
          ? descriptionMontants(v)
          : `${descriptionQuote(quote)}${rapportApplique && membresDesc.has(id) ? ' (avant rapport)' : ''}`
        : null,
      valeurLegs ? `legs de ${formatEuros(valeurLegs)}` : null,
    ]
      .filter(Boolean)
      .join(' + ');

    heritiers.push({
      personneId: id,
      nom: fiche.personne.nom,
      lien: fiche.libelleLien,
      partCivile: partCivile || 'aucune part',
      quote,
      valeurPleinePropriete: v.pp,
      valeurUsufruitNominale: v.us,
      valeurNueProprieteNominale: v.np,
      valeurLegs,
      valeurRecue,
      categorieFiscale: profil.categorie,
      libelleTarif: profilLegs ? `${profil.libelleTarif} ; legs : ${profilLegs.libelleTarif}` : profil.libelleTarif,
      exonere: profil.exonere,
      motifExoneration: profil.motifExoneration,
      abattementLegal: profil.abattement,
      donationsRappelees,
      abattementConsommeParDonations: calcul?.abattementConsommeParDonations ?? 0,
      abattementApplique: calcul?.abattementApplique ?? 0,
      baseTaxable: calcul?.baseTaxable ?? 0,
      droits,
      netPercu: valeurRecue - droits,
      tranches: calcul?.tranches ?? [],
    });

    const lignes: LigneEtape[] = [];
    if (ajustementFrais) {
      lignes.push({ libelle: 'Part de l’écart frais réels / forfait fiscal de 1 500 € (CGI art. 775)', montant: ajustementFrais });
    }
    if (vf.pp) lignes.push({ libelle: 'Pleine propriété', montant: vf.pp });
    if (valeurLegs) lignes.push({ libelle: 'Legs', montant: valeurLegs });
    if (vf.us && tauxUs) lignes.push({ libelle: `Usufruit : ${formatEuros(vf.us)} × ${pourcent(tauxUs)}`, montant: valeurUs });
    if (vf.np && tauxNp) lignes.push({ libelle: `Nue-propriété : ${formatEuros(vf.np)} × ${pourcent(tauxNp)}`, montant: valeurNp });
    lignes.push({ libelle: 'Valeur reçue (assiette fiscale)', montant: valeurRecue });
    if (profil.exonere) {
      lignes.push({ texte: `${profil.motifExoneration} : aucun droit dû.` });
    } else if (calcul) {
      lignes.push({ libelle: 'Tarif applicable', texte: profil.libelleTarif });
      lignes.push({ libelle: profil.libelleAbattement, montant: profil.abattement });
      if (donationsRappelees) {
        lignes.push(
          { libelle: `Donations de moins de ${bareme.rappelFiscalAnnees} ans rappelées`, montant: donationsRappelees },
          { libelle: 'Abattement déjà consommé par ces donations', montant: -calcul.abattementConsommeParDonations },
        );
        if (calcul.baseDonationsRappelees) {
          lignes.push({ libelle: 'Tranches du barème déjà utilisées par les donations', montant: calcul.baseDonationsRappelees });
        }
      }
      if (profilLegs && calculLegs) {
        lignes.push({ texte: `Double liquidation : part légale au tarif « ${profil.libelleTarif} », legs de ${formatEuros(valeurLegs)} au tarif « ${profilLegs.libelleTarif} » (droits sur le legs : ${formatEuros(calculLegs.droits)}).` });
      }
      lignes.push({ libelle: 'Abattement appliqué', montant: -calcul.abattementApplique });
      lignes.push({ libelle: 'Base taxable', montant: calcul.baseTaxable });
      for (const t of calcul.tranches) {
        lignes.push({
          libelle: `  ${formatEuros(t.base, t.base % 100 !== 0)} × ${t.tauxPourcent} % (tranche ${formatEuros(t.de)} → ${t.a === null ? '∞' : formatEuros(t.a)})`,
          montant: t.droits,
        });
      }
      lignes.push({ libelle: 'Droits dus (arrondis à l’euro)', montant: droits });
    }
    lignes.push({ libelle: 'Net perçu', montant: valeurRecue - droits });
    etapes.push({ id: `fiscalite-${id}`, titre: `Droits de succession — ${fiche.personne.nom}`, articles: profil.articles, lignes });
  }

  const totalDroits = somme(heritiers.map((h) => h.droits));
  const partEtat = dev.desherence ? masseDevolue : 0;
  return {
    valide: true,
    alertes,
    etapes,
    liquidation: liq.liquidation,
    reserve: res.reserve,
    masseDevolue,
    optionsConjointOuvertes: dev.optionsConjoint,
    optionConjointRetenue: dev.optionRetenue,
    tauxUsufruit: tauxUs,
    heritiers,
    partEtat,
    totalDroits,
    totalNet: somme(heritiers.map((h) => h.netPercu)),
  };
}

/** Identifiants des renonçants (vivants ayant renoncé), à tous les niveaux de l'arbre des descendants. */
function renoncantsParmi(personnes: readonly Descendant[], acc = new Set<Id>()): Set<Id> {
  for (const p of personnes) {
    if (estRenoncant(p)) acc.add(p.id);
    renoncantsParmi(p.descendants, acc);
  }
  return acc;
}

/**
 * Représentation retenue au plan fiscal, pour les représentants d'un prédécédé comme d'un renonçant (CGI art. 779 I
 * et IV ; BOI-ENR-DMTG-10-50-80 § 270 : règle de liquidation « identique »). En ligne directe, l'administration
 * l'admet même pour une souche unique (petits-enfants d'un enfant unique prédécédé, indigne ou renonçant :
 * BOI-ENR-DMTG-10-50-20 § 50). En ligne collatérale, « aucune dérogation n'est admise » : la représentation suppose
 * plusieurs frères ou sœurs vivants ou ayant des descendants, et ne peut être invoquée lorsque les autres souches ont
 * renoncé (BOI-ENR-DMTG-10-50-80 § 330). Les souches effectives (`construireSouches`) traduisent exactement cette
 * condition ; à défaut, les descendants viennent fiscalement de leur chef — tarif et abattement personnels.
 */
function representationFiscale(dev: ReturnType<typeof devoluer>, fiche: Fiche, id: Id): PartSouche | undefined {
  const part = dev.representation.get(id);
  if (!part?.parRepresentation) return part;
  const collateral = fiche.role === 'neveu_niece' || fiche.role === 'descendant_fratrie';
  return collateral && dev.nombreSouchesFratrie < 2 ? undefined : part;
}

function resultatVide(alertes: Alerte[]): Resultat {
  return {
    valide: false,
    alertes,
    etapes: [],
    liquidation: null,
    reserve: null,
    masseDevolue: 0,
    optionsConjointOuvertes: [],
    optionConjointRetenue: null,
    tauxUsufruit: null,
    heritiers: [],
    partEtat: 0,
    totalDroits: 0,
    totalNet: 0,
  };
}

function pourcent(f: Fraction): string {
  return `${Math.round(f.toNumber() * 100)} %`;
}
