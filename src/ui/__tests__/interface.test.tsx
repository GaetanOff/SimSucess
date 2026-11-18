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

  it('affiche les capitaux d’assurance-vie et le prélèvement de l’art. 990 I par bénéficiaire', () => {
    render(<SimulateurControle initiale={exemple('assurance-vie')} />);
    expect(screen.getAllByText('Assurance-vie').length).toBeGreaterThan(0);
    // 200 000 € chacun, issus de primes versées avant 70 ans : (200 000 − 152 500) × 20 % = 9 500 €.
    expect(screen.getAllByText(/dont 9\s500\s€ de prélèvement/).length).toBeGreaterThan(0);
    expect(screen.getByText('Assurance-vie : capitaux hors succession')).toBeTruthy();
    expect(screen.getByText('Assurance-vie — Alice')).toBeTruthy();
  });

  it('ajoute un contrat d’assurance-vie depuis l’étape « Patrimoine »', async () => {
    render(<SimulateurControle initiale={exemple('veuf-2-enfants')} etape="patrimoine" />);
    await userEvent.click(screen.getByRole('button', { name: '+ Ajouter un contrat' }));
    expect((screen.getByLabelText('Contrat') as HTMLInputElement).value).toBe('Contrat n° 1');
    expect(screen.getByText(/le capital décès doit être strictement positif/)).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: '+ Ajouter un bénéficiaire (parts égales)' }));
    expect(screen.getAllByLabelText('Quote-part').map((c) => (c as HTMLInputElement).value)).toEqual(['50', '50']);
  });

  it('bloque le passage à l’étape suivante tant qu’une erreur subsiste', async () => {
    const s = exemple('veuf-2-enfants');
    s.dateDeces = 'pas-une-date';
    render(<SimulateurControle initiale={s} etape="defunt" />);
    expect(screen.getByText('Corrigez les erreurs pour continuer.')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Suivant →' }) as HTMLButtonElement).disabled).toBe(true);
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
