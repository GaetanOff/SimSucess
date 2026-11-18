/** @vitest-environment happy-dom */
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { formatEuros, hypothesesSecondDecesParDefaut, type SimulationInput } from '../../engine';
import { creerServiceAuthLocal } from '../../services/auth';
import { creerDepotLocal } from '../../services/dossiers';
import { stockageMemoire } from '../../services/stockage';
import { App } from '../App';
import { ChampMontant } from '../composants/ui';
import { EXEMPLES } from '../simulateur/exemples';
import { Simulateur, type EtapeId } from '../simulateur/Simulateur';

afterEach(cleanup);

function SimulateurControle({ initiale, etape = 'resultats' }: { initiale: SimulationInput; etape?: EtapeId }) {
  const [situation, setSituation] = useState(initiale);
  const [hypotheses, setHypotheses] = useState(hypothesesSecondDecesParDefaut);
  return <Simulateur situation={situation} setSituation={setSituation} hypotheses={hypotheses} setHypotheses={setHypotheses} etapeInitiale={etape} />;
}

const exemple = (id: string) => EXEMPLES.find((e) => e.id === id)!.creer();

describe('Simulateur', () => {
  it('affiche la répartition, les droits et le détail du calcul d’un exemple', () => {
    render(<SimulateurControle initiale={exemple('veuf-2-enfants')} />);
    expect(screen.getAllByText('Alice').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Bruno').length).toBeGreaterThan(0);
    expect(screen.getByText('Répartition par bénéficiaire')).toBeTruthy();
    expect(screen.getByText('Détail du calcul, pas à pas')).toBeTruthy();
  });

  it('bloque le passage à l’étape suivante tant qu’une erreur subsiste', async () => {
    const s = exemple('veuf-2-enfants');
    s.dateDeces = 'pas-une-date';
    render(<SimulateurControle initiale={s} etape="defunt" />);
    expect(screen.getByText('Corrigez les erreurs pour continuer.')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Suivant →' }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('Comparateur des options du conjoint', () => {
  /** Valeurs calculées à la main dans src/engine/__tests__/secondDeces.test.ts (sans forfait funéraire). */
  const montant = (euros: number) => formatEuros(euros * 100);

  function ouvrir() {
    const s = exemple('communaute-usufruit');
    s.patrimoine.deduireForfaitFuneraire = false;
    render(<SimulateurControle initiale={s} etape="options" />);
    const tableau = () => screen.getByRole('table', { name: 'Comparaison des options sur les deux décès' });
    const ligne = (libelle: string) => within(tableau()).getByRole('rowheader', { name: libelle }).closest('tr')!.textContent;
    return { tableau, ligne };
  }

  it('chiffre le premier et le second décès de chaque option', () => {
    const { tableau, ligne } = ouvrir();
    expect(within(tableau()).getAllByRole('columnheader').map((c) => c.textContent)).toEqual([
      'Poste',
      'Totalité en usufruitoption retenueDroits cumulés les plus faibles',
      '1/4 en pleine propriété',
    ]);
    expect(ligne('Patrimoine du conjoint')).toBe(`Patrimoine du conjoint${montant(300_000)}${montant(375_000)}`);
    expect(ligne('Total des droits')).toBe(`Total des droits${montant(16_388)}${montant(33_120)}`);
    expect(ligne('Net transmis aux enfants')).toBe(`Net transmis aux enfants${montant(583_612)}${montant(566_880)}`);
  });

  it('recalcule selon les hypothèses et les conserve d’une étape à l’autre', async () => {
    const { ligne } = ouvrir();
    const patrimoine = screen.getByLabelText('Patrimoine propre du conjoint');
    await userEvent.clear(patrimoine);
    await userEvent.type(patrimoine, '100000');
    expect(ligne('Total des droits')).toBe(`Total des droits${montant(36_388)}${montant(53_120)}`);

    await userEvent.click(screen.getByLabelText('Les biens reçus en pleine propriété au premier décès'));
    expect(ligne('Total des droits')).toBe(`Total des droits${montant(36_388)}${montant(38_120)}`);

    await userEvent.click(screen.getByRole('button', { name: 'Voir les résultats →' }));
    await userEvent.click(screen.getByRole('button', { name: '← Modifier la saisie' }));
    expect(ligne('Total des droits')).toBe(`Total des droits${montant(36_388)}${montant(38_120)}`);
  });

  it('signale l’enfant non commun, qui n’hérite pas du conjoint', () => {
    render(<SimulateurControle initiale={exemple('famille-recomposee')} etape="options" />);
    expect(screen.getByText(/David n’est pas issu\(e\) du conjoint survivant/)).toBeTruthy();
  });
});

describe('Champ montant', () => {
  it('transmet la valeur saisie et la reformate hors saisie', async () => {
    function Champ() {
      const [v, setV] = useState(0);
      return (
        <>
          <ChampMontant label="Montant" valeur={v} onChange={setV} />
          <output data-testid="valeur">{v}</output>
        </>
      );
    }
    render(<Champ />);
    const input = screen.getByLabelText('Montant') as HTMLInputElement;
    await userEvent.clear(input);
    await userEvent.type(input, '1500000');
    expect(screen.getByTestId('valeur').textContent).toBe('1500000');
    await userEvent.tab();
    expect(input.value).toMatch(/^1\D?500\D?000$/);
  });
});

describe('Espace client', () => {
  it('ouvre le compte de démonstration et liste les dossiers d’exemple', async () => {
    const stockage = stockageMemoire();
    const services = { auth: creerServiceAuthLocal(stockage, { iterations: 1_000 }), dossiers: creerDepotLocal(stockage), stockage };
    window.history.pushState({}, '', '/espace/connexion');
    render(<App services={services} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Utiliser le compte de démonstration' }));
    expect(await screen.findByRole('heading', { name: 'Mes dossiers' })).toBeTruthy();
    expect(await screen.findByText('Marié en communauté, 2 enfants communs, usufruit de la totalité')).toBeTruthy();
  });

  it('conserve les hypothèses du second décès après rechargement du dossier et les reprend dans les résultats', async () => {
    const stockage = stockageMemoire();
    const services = { auth: creerServiceAuthLocal(stockage, { iterations: 1_000 }), dossiers: creerDepotLocal(stockage), stockage };
    const u = await services.auth.inscrire({ nom: 'Notaire', email: 'notaire@exemple.fr', motDePasse: 'motdepasse' });
    const s = exemple('communaute-usufruit');
    s.patrimoine.deduireForfaitFuneraire = false;
    const dossier = await services.dossiers.creer(u.id, 'Succession', s);
    const montant = (euros: number) => formatEuros(euros * 100);
    const ligne = (libelle: string) =>
      within(screen.getByRole('table', { name: 'Comparaison des options sur les deux décès' })).getByRole('rowheader', { name: libelle }).closest('tr')!.textContent;
    const ouvrirEtape = async (titre: string) => {
      const etapes = await screen.findByRole('navigation', { name: 'Étapes de la simulation' });
      await userEvent.click(within(etapes).getByRole('button', { name: new RegExp(titre) }));
    };
    const ouvrirDossier = () => {
      window.history.pushState({}, '', `/espace/dossiers/${dossier.id}`);
      render(<App services={services} />);
    };

    ouvrirDossier();
    await ouvrirEtape('Options');
    const patrimoine = screen.getByLabelText('Patrimoine propre du conjoint');
    await userEvent.clear(patrimoine);
    await userEvent.type(patrimoine, '100000');
    await userEvent.click(screen.getByLabelText('Les biens reçus en pleine propriété au premier décès'));
    expect(ligne('Total des droits')).toBe(`Total des droits${montant(36_388)}${montant(38_120)}`);
    // Enregistrement automatique (après un court délai) dans le dépôt.
    await waitFor(
      async () => expect((await services.dossiers.obtenir(u.id, dossier.id))?.hypothesesSecondDeces).toMatchObject({ patrimoinePropre: 100_000, inclureBiensRecus: false }),
      { timeout: 3_000 },
    );

    // Rechargement : nouvelle application sur le même stockage.
    cleanup();
    ouvrirDossier();
    await ouvrirEtape('Options');
    expect((screen.getByLabelText('Les biens reçus en pleine propriété au premier décès') as HTMLInputElement).checked).toBe(false);
    expect(ligne('Total des droits')).toBe(`Total des droits${montant(36_388)}${montant(38_120)}`);

    await ouvrirEtape('Résultats');
    expect(screen.getByRole('heading', { name: 'Options du conjoint : premier et second décès' })).toBeTruthy();
    const hypothese = (libelle: string) => screen.getByText(libelle, { selector: 'dt' }).nextElementSibling?.textContent;
    expect(hypothese('Patrimoine propre du conjoint')).toBe(montant(100_000));
    expect(hypothese('Biens reçus en pleine propriété au premier décès')).toBe('exclus');
    expect(ligne('Total des droits')).toBe(`Total des droits${montant(36_388)}${montant(38_120)}`);
    expect(ligne('Net transmis aux enfants')).toBe(`Net transmis aux enfants${montant(663_612)}${montant(586_880)}`);
  });
});
