import { situationVierge, type CollateralOrdinaire, type Descendant, type Enfant, type FrereSoeur, type SimulationInput } from '../../engine';

const enfant = (id: string, nom: string, o: Partial<Enfant> = {}): Enfant => ({
  id,
  nom,
  vivant: true,
  renonce: false,
  commun: true,
  handicap: false,
  descendants: [],
  ...o,
});
const desc = (id: string, nom: string, o: Partial<Descendant> = {}): Descendant => ({ id, nom, vivant: true, renonce: false, handicap: false, descendants: [], ...o });
const frere = (id: string, nom: string, o: Partial<FrereSoeur> = {}): FrereSoeur => ({
  id,
  nom,
  vivant: true,
  renonce: false,
  handicap: false,
  lignee: 'germain',
  exonerationCohabitation: false,
  descendants: [],
  ...o,
});

const collateral = (id: string, nom: string, o: Pick<CollateralOrdinaire, 'branche' | 'generationsAuteurCommun' | 'generationsDepuisAuteurCommun'>): CollateralOrdinaire => ({
  id,
  nom,
  renonce: false,
  handicap: false,
  ...o,
});

function base(modifier: (s: SimulationInput) => void): SimulationInput {
  const s = situationVierge();
  modifier(s);
  return s;
}

export const EXEMPLES: { id: string; titre: string; creer: () => SimulationInput }[] = [
  {
    id: 'veuf-2-enfants',
    titre: 'Veuf, 2 enfants, 500 000 €',
    creer: () =>
      base((s) => {
        s.famille.enfants = [enfant('ex-a', 'Alice'), enfant('ex-b', 'Bruno')];
        s.patrimoine.biensPropres = 500_000;
      }),
  },
  {
    id: 'communaute-usufruit',
    titre: 'Marié en communauté, 2 enfants communs, usufruit de la totalité',
    creer: () =>
      base((s) => {
        s.famille.conjoint = { id: 'ex-conjoint', nom: 'Claire', statut: 'marie', age: 70, handicap: false };
        s.famille.enfants = [enfant('ex-a', 'Alice'), enfant('ex-b', 'Bruno')];
        s.patrimoine.biensCommuns = 600_000;
        s.optionConjoint = 'usufruit_total';
      }),
  },
  {
    id: 'communaute-quart',
    titre: 'Marié en communauté, 2 enfants communs, 1/4 en pleine propriété',
    creer: () =>
      base((s) => {
        s.famille.conjoint = { id: 'ex-conjoint', nom: 'Claire', statut: 'marie', age: 70, handicap: false };
        s.famille.enfants = [enfant('ex-a', 'Alice'), enfant('ex-b', 'Bruno')];
        s.patrimoine.biensCommuns = 600_000;
        s.optionConjoint = 'quart_pp';
      }),
  },
  {
    id: 'famille-recomposee',
    titre: '1 enfant commun + 1 enfant d’une première union',
    creer: () =>
      base((s) => {
        s.famille.conjoint = { id: 'ex-conjoint', nom: 'Claire', statut: 'marie', age: 65, handicap: false };
        s.famille.enfants = [enfant('ex-a', 'Alice'), enfant('ex-d', 'David', { commun: false })];
        s.patrimoine.biensPropres = 300_000;
        s.patrimoine.biensCommuns = 400_000;
      }),
  },
  {
    id: 'representation',
    titre: 'Enfant prédécédé représenté par 2 petits-enfants',
    creer: () =>
      base((s) => {
        s.famille.enfants = [
          enfant('ex-a', 'Alice'),
          enfant('ex-b', 'Bruno', { vivant: false, descendants: [desc('ex-pe1', 'Emma'), desc('ex-pe2', 'Félix')] }),
        ];
        s.patrimoine.biensPropres = 600_000;
      }),
  },
  {
    id: 'renonciation',
    titre: 'Enfant renonçant représenté par 2 petits-enfants',
    creer: () =>
      base((s) => {
        s.famille.enfants = [
          enfant('ex-a', 'Alice'),
          enfant('ex-b', 'Bruno', { renonce: true, descendants: [desc('ex-pe1', 'Emma'), desc('ex-pe2', 'Félix')] }),
        ];
        s.patrimoine.biensPropres = 600_000;
      }),
  },
  {
    id: 'celibataire-frere',
    titre: 'Célibataire sans enfant, 1 frère, parents vivants',
    creer: () =>
      base((s) => {
        s.famille.pere.vivant = true;
        s.famille.mere.vivant = true;
        s.famille.freresSoeurs = [frere('ex-f', 'Gabriel')];
        s.patrimoine.biensPropres = 400_000;
      }),
  },
  {
    id: 'donation',
    titre: 'Donation de 80 000 € à un enfant il y a 10 ans',
    creer: () =>
      base((s) => {
        s.famille.enfants = [enfant('ex-a', 'Alice'), enfant('ex-b', 'Bruno')];
        s.patrimoine.biensPropres = 500_000;
        const annee = Number(s.dateDeces.slice(0, 4)) - 10;
        s.donations = [{ id: 'ex-don', beneficiaireId: 'ex-a', montant: 80_000, montantExonere: 0, date: `${annee}${s.dateDeces.slice(4)}`, nature: 'avancement_de_part' }];
      }),
  },
  {
    id: 'pacs-testament',
    titre: 'Pacsé avec testament, 1 enfant, legs de la quotité disponible',
    creer: () =>
      base((s) => {
        s.famille.conjoint = { id: 'ex-conjoint', nom: 'Hugo', statut: 'pacse', age: 58, handicap: false };
        s.famille.enfants = [enfant('ex-a', 'Alice')];
        s.defunt.testament = true;
        s.patrimoine.biensPropres = 250_000;
        s.patrimoine.biensCommuns = 300_000;
        s.legs = [{ id: 'ex-legs', beneficiaireId: 'ex-conjoint', type: 'quotite_disponible', numerateur: 1, denominateur: 2, montant: 0 }];
      }),
  },
  {
    id: 'cousins-fente',
    titre: 'Sans proche parent : un oncle paternel, deux cousins maternels',
    creer: () =>
      base((s) => {
        s.famille.collateraux = [
          collateral('ex-oncle', 'Henri', { branche: 'paternelle', generationsAuteurCommun: 2, generationsDepuisAuteurCommun: 1 }),
          collateral('ex-cousin1', 'Inès', { branche: 'maternelle', generationsAuteurCommun: 2, generationsDepuisAuteurCommun: 2 }),
          collateral('ex-cousin2', 'Jules', { branche: 'maternelle', generationsAuteurCommun: 2, generationsDepuisAuteurCommun: 2 }),
        ];
        s.patrimoine.biensPropres = 300_000;
      }),
  },
];
