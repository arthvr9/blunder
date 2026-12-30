import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import '@fontsource-variable/besley/index.css';
import '@fontsource-variable/rosario/index.css';

import { App } from './App';
import './install';
import './styles/index.css';
import './theme';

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
