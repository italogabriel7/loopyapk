import { act, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../db/schema';
import { today } from '../domain/dates';
import { profileRepo } from '../repos/profileRepo';
import { waterRepo } from '../repos/waterRepo';
import { routes } from '../router';

// Arquivo à parte: o app montado continua com tarefas assíncronas depois do teste.
beforeEach(async () => {
  await db.delete();
  await db.open();
});

describe('atalhos pela URL', () => {
  it('/?add=agua500 registra 500 ml e mostra o desfazer', async () => {
    await profileRepo.save({
      name: 'Ana', sex: 'F', birthDate: '1995-05-10', heightCm: 170, weightKg: 65, activity: 'moderado', goal: 'manter',
      kcalGoal: 2000, waterGoalMl: 2300, settings: { glassSizes: [250] }
    });
    const router = createMemoryRouter(routes, { initialEntries: ['/?add=agua500'] });
    render(<RouterProvider router={router} />);
    await screen.findByText('+500 ml de água', {}, { timeout: 5000 });
    expect(screen.getByRole('button', { name: /desfazer/i })).toBeInTheDocument();
    expect(await waterRepo.totalByDate(today())).toBe(500);
    await waitFor(() => expect(router.state.location.search).toBe(''));
    // StrictMode/re-render não registra de novo
    await act(async () => new Promise((r) => setTimeout(r, 50)));
    expect(await waterRepo.totalByDate(today())).toBe(500);
  }, 15000);
});
