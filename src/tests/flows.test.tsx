import { describe, expect, it, beforeEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { db } from '../db/schema';
import { today } from '../domain/dates';
import { routes } from '../router';
import { mealRepo } from '../repos/mealRepo';

// Sem Supabase no ambiente de teste: AuthGate entra direto no modo local.
beforeEach(async () => {
  await db.delete();
  await db.open();
});

describe('fluxo principal', () => {
  it('onboarding → registrar refeição → card de calorias do Início atualiza', async () => {
    const router = createMemoryRouter(routes, { initialEntries: ['/'] });
    render(<RouterProvider router={router} />);

    // sem perfil: vai para as boas-vindas
    await screen.findByText('Como você se chama?', {}, { timeout: 5000 });
    fireEvent.change(screen.getByPlaceholderText('Seu nome'), { target: { value: 'Ana' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));

    await screen.findByText('Seu corpo');
    fireEvent.change(screen.getByLabelText('Data de nascimento'), { target: { value: '1995-05-10' } });
    fireEvent.change(screen.getByPlaceholderText('175'), { target: { value: '170' } });
    fireEvent.change(screen.getByPlaceholderText('70,5'), { target: { value: '65' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));

    await screen.findByText('Atividade e objetivo');
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));

    await screen.findByText('Suas metas');
    fireEvent.click(screen.getByRole('button', { name: 'Começar' }));

    // Início com o card de calorias zerado
    const card = await screen.findByRole('region', { name: 'Calorias' }, { timeout: 5000 });
    const profile = await db.profile.get('me');
    expect(profile?.name).toBe('Ana');
    expect(profile?.kcalGoal).toBeGreaterThan(1000);
    expect(within(card).getByText('Consumido').parentElement?.textContent).toContain('0 kcal');

    // registra uma refeição de hoje
    await act(async () => {
      await mealRepo.create({
        date: today(),
        time: '12:30',
        type: 'almoco',
        items: [{ foodId: 'x', name: 'Arroz', grams: 200, kcal: 260, protein: 5, carb: 56, fat: 0.6 }],
        photos: [],
        note: null
      });
    });

    await waitFor(() => expect(within(card).getByText('Consumido').parentElement?.textContent).toContain('260 kcal'));
  }, 15000);
});
