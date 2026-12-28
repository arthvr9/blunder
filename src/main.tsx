import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { App } from './App';
import './styles/index.css';

const root = document.getElementById('root');
if (!root) throw new Error('Elemento #root não encontrado');

const queryClient = new QueryClient({
  // App local: os dados só mudam quando o usuário age, e o IndexedDB funciona sem internet.
  defaultOptions: { queries: { refetchOnWindowFocus: false, retry: false, networkMode: 'always' } },
});

createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </StrictMode>,
);
