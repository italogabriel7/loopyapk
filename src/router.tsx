import { createBrowserRouter, Navigate, type RouteObject } from 'react-router-dom';
import App from './App';
import { AppShell, RequireProfile } from './components/AppShell';
import HomePage from './features/home/HomePage';

/** Telas carregadas sob demanda (o Início vai no bundle principal). */
const page = (load: () => Promise<{ default: React.ComponentType }>): Pick<RouteObject, 'lazy'> => ({
  lazy: async () => ({ Component: (await load()).default })
});

export const routes: RouteObject[] = [
  {
    element: <App />,
    children: [
      { path: '/boas-vindas', ...page(() => import('./features/onboarding/OnboardingPage')) },
      {
        element: <RequireProfile />,
        children: [
          // Telas com BottomBar
          {
            element: <AppShell />,
            children: [
              { path: '/', element: <HomePage /> },
              { path: '/comida', ...page(() => import('./features/food/FoodPage')) },
              { path: '/treino', ...page(() => import('./features/workout/WorkoutPage')) },
              { path: '/agenda', ...page(() => import('./features/agenda/AgendaPage')) },
              { path: '/notas', ...page(() => import('./features/notes/NotesPage')) },
              { path: '/rotina', ...page(() => import('./features/routine/RoutinePage')) },
              { path: '/marmitas', ...page(() => import('./features/meals/RecipesPage')) },
              { path: '/compras', ...page(() => import('./features/meals/ShoppingListPage')) },
              { path: '/progresso', ...page(() => import('./features/progress/ProgressPage')) },
              { path: '/perfil', ...page(() => import('./features/profile/ProfilePage')) },
              { path: '/configuracoes', ...page(() => import('./features/profile/SettingsPage')) }
            ]
          },
          // Telas cheias (sem BottomNav)
          { path: '/comida/adicionar', ...page(() => import('./features/food/FoodSearchPage')) },
          { path: '/comida/foto', ...page(() => import('./features/food/PhotoReviewPage')) },
          { path: '/assistente', ...page(() => import('./features/assistant/AssistantPage')) },
          { path: '/habitos', ...page(() => import('./features/habits/HabitsPage')) },
          { path: '/desafios', ...page(() => import('./features/challenges/ChallengesPage')) },
          {
            path: '/desafios/entrar/:code',
            lazy: async () => ({ Component: (await import('./features/challenges/ChallengesPage')).JoinChallengePage })
          },
          { path: '/retrospectiva', ...page(() => import('./features/wrapped/WrappedPage')) },
          { path: '/atalhos', ...page(() => import('./features/shortcuts/ShortcutsPage')) },
          { path: '/instalar', ...page(() => import('./features/install/InstallGuide')) },
          { path: '/treino/sessao/:id', ...page(() => import('./features/workout/WorkoutSession')) },
          { path: '/treino/exercicio/:id', ...page(() => import('./features/workout/ExerciseHistory')) },
          { path: '/treino/fichas/:id', ...page(() => import('./features/workout/TemplatesPage')) },
          { path: '/agenda/novo', ...page(() => import('./features/agenda/EventEditorPage')) },
          { path: '/agenda/:id', ...page(() => import('./features/agenda/EventEditorPage')) },
          { path: '/notas/:id', ...page(() => import('./features/notes/NoteEditorPage')) },
          { path: '/marmitas/:id', ...page(() => import('./features/meals/RecipeEditorPage')) }
        ]
      },
      { path: '*', element: <Navigate to="/" replace /> }
    ]
  }
];

export const router = createBrowserRouter(routes);
