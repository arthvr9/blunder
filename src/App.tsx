import { createBrowserRouter, RouterProvider } from 'react-router-dom';

import { AppShell } from './components/AppShell';
import { RouteError } from './components/RouteError';

const router = createBrowserRouter([
  {
    Component: AppShell,
    ErrorBoundary: RouteError,
    HydrateFallback: () => null,
    children: [
      {
        path: '/',
        lazy: async () => ({ Component: (await import('./pages/GamesPage')).GamesPage }),
      },
      {
        path: '/partida/:id',
        lazy: async () => ({ Component: (await import('./pages/ReviewPage')).ReviewPage }),
      },
      {
        path: '/ver',
        lazy: async () => ({ Component: (await import('./pages/SharedPage')).SharedPage }),
      },
      {
        path: '/coach',
        lazy: async () => ({ Component: (await import('./pages/CoachPage')).CoachPage }),
      },
      {
        path: '/progresso',
        lazy: async () => ({ Component: (await import('./pages/ProgressPage')).ProgressPage }),
      },
      {
        path: '/aparencia',
        lazy: async () => ({ Component: (await import('./pages/AppearancePage')).AppearancePage }),
      },
      {
        path: '/treino',
        lazy: async () => ({ Component: (await import('./pages/TrainingPage')).TrainingPage }),
      },
    ],
  },
]);

export function App() {
  return <RouterProvider router={router} />;
}
