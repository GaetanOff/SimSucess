/** @vitest-environment happy-dom */
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import type { SimulationInput } from '../../engine';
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
  return <Simulateur situation={situation} setSituation={setSituation} etapeInitiale={etape} />;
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

describe('Renonciation, collatéraux et déshérence', () => {
  it('marque un enfant renonçant et propose d’ajouter ses représentants', async () => {
    render(<SimulateurControle initiale={exemple('veuf-2-enfants')} etape="famille" />);
    const statuts = screen.getAllByRole('radio', { name: 'Renonçant(e)' });
    await userEvent.click(statuts[1]!);
    expect(statuts[1]!.getAttribute('aria-checked')).toBe('true');
    expect(screen.getByText(/Sans représentant, sa part accroît à ses cohéritiers/)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Ajouter un représentant/ })).toBeTruthy();
  });

  it('affiche les collatéraux ordinaires à défaut d’héritier plus proche, puis la déshérence', async () => {
    const vierge = exemple('cousins-fente');
    vierge.famille.collateraux = [];
    render(<SimulateurControle initiale={vierge} etape="famille" />);
    expect(screen.getByText('Oncles, tantes, cousins')).toBeTruthy();
    expect(screen.getByText(/la succession revient à l’État/)).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: /Ajouter un oncle, une tante, un cousin/ }));
    expect(screen.getByLabelText('Lien avec le défunt')).toBeTruthy();
    cleanup();

    render(<SimulateurControle initiale={vierge} />);
    expect(screen.getByText(/Déshérence :/)).toBeTruthy();
  });

  it('calcule la fente entre un oncle paternel et deux cousins maternels', () => {
    render(<SimulateurControle initiale={exemple('cousins-fente')} />);
    expect(screen.getAllByText('Henri').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Oncle / tante (branche paternelle)').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Inès').length).toBeGreaterThan(0);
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
});
