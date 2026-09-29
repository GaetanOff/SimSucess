import type { Descendant, Enfant, Famille, FrereSoeur, Id, PersonneBase, Tiers } from './types';

export type Role =
  | 'conjoint'
  | 'enfant'
  | 'petit_enfant'
  | 'parent'
  | 'grand_parent'
  | 'frere_soeur'
  | 'neveu_niece'
  | 'descendant_fratrie'
  | 'tiers';

/** Fiche d'une personne saisie : sa place dans la famille du défunt. */
export interface Fiche {
  personne: PersonneBase;
  role: Role;
  /** Degré de parenté civil avec le défunt (C. civ. art. 741 à 745), `null` si non parent. */
  degre: number | null;
  vivant: boolean;
  libelleLien: string;
  /** Pour un descendant ou un membre de la fratrie : l'enfant / le frère-sœur en tête de souche. */
  teteSoucheId: Id | null;
}

export type Annuaire = Map<Id, Fiche>;

/** Recense toutes les personnes saisies, avec leur lien et leur degré de parenté. */
export function construireAnnuaire(famille: Famille): Annuaire {
  const annuaire: Annuaire = new Map();
  const ajouter = (f: Fiche) => annuaire.set(f.personne.id, f);

  if (famille.conjoint) {
    const libelles = { marie: 'Conjoint marié', pacse: 'Partenaire de PACS', concubin: 'Concubin' } as const;
    ajouter({
      personne: famille.conjoint,
      role: 'conjoint',
      degre: null,
      vivant: true,
      libelleLien: libelles[famille.conjoint.statut],
      teteSoucheId: null,
    });
  }

  const marie = famille.conjoint?.statut === 'marie';
  for (const enfant of famille.enfants) {
    ajouter({
      personne: enfant,
      role: 'enfant',
      degre: 1,
      vivant: enfant.vivant,
      libelleLien: marie && !(enfant as Enfant).commun ? 'Enfant (non commun)' : 'Enfant',
      teteSoucheId: enfant.id,
    });
    parcourirDescendants(enfant.descendants, 2, enfant.id, 'descendant', ajouter);
  }

  for (const [parent, libelle] of [
    [famille.pere, 'Père'],
    [famille.mere, 'Mère'],
  ] as const) {
    ajouter({ personne: parent, role: 'parent', degre: 1, vivant: parent.vivant, libelleLien: libelle, teteSoucheId: null });
  }

  for (const gp of famille.grandsParents) {
    ajouter({
      personne: gp,
      role: 'grand_parent',
      degre: 2,
      vivant: true,
      libelleLien: gp.branche === 'paternelle' ? 'Grand-parent paternel' : 'Grand-parent maternel',
      teteSoucheId: null,
    });
  }

  const libellesLignee = { germain: 'germain', consanguin: 'consanguin', uterin: 'utérin' } as const;
  for (const fs of famille.freresSoeurs) {
    ajouter({
      personne: fs,
      role: 'frere_soeur',
      degre: 2,
      vivant: fs.vivant,
      libelleLien: `Frère / sœur (${libellesLignee[(fs as FrereSoeur).lignee]})`,
      teteSoucheId: fs.id,
    });
    parcourirDescendants(fs.descendants, 3, fs.id, 'fratrie', ajouter);
  }

  const libellesTiers: Record<Tiers['lien'], string> = {
    parent_jusqu_au_4e_degre: 'Autre parent (jusqu’au 4e degré)',
    parent_au_dela_du_4e_degre: 'Parent au-delà du 4e degré',
    non_parent: 'Non-parent',
  };
  for (const t of famille.tiers) {
    ajouter({ personne: t, role: 'tiers', degre: null, vivant: true, libelleLien: libellesTiers[t.lien], teteSoucheId: null });
  }

  return annuaire;
}

function parcourirDescendants(
  descendants: readonly Descendant[],
  degre: number,
  teteSoucheId: Id,
  lignee: 'descendant' | 'fratrie',
  ajouter: (f: Fiche) => void,
): void {
  for (const d of descendants) {
    ajouter({
      personne: d,
      role: lignee === 'descendant' ? 'petit_enfant' : degre === 3 ? 'neveu_niece' : 'descendant_fratrie',
      degre,
      vivant: d.vivant,
      libelleLien: lignee === 'descendant' ? libelleDescendant(degre) : libelleDescendantFratrie(degre),
      teteSoucheId,
    });
    parcourirDescendants(d.descendants, degre + 1, teteSoucheId, lignee, ajouter);
  }
}

function libelleDescendant(degre: number): string {
  if (degre === 2) return 'Petit-enfant';
  if (degre === 3) return 'Arrière-petit-enfant';
  return `Descendant (${degre}e degré)`;
}

function libelleDescendantFratrie(degre: number): string {
  if (degre === 3) return 'Neveu / nièce';
  if (degre === 4) return 'Petit-neveu / petite-nièce';
  return `Descendant de frère / sœur (${degre}e degré)`;
}
