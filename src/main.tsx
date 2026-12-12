import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router/dom';
import { QueryClientProvider } from '@tanstack/react-query';
import '@fontsource-variable/geist';
import '@fontsource-variable/geist-mono';
import './styles/index.css';
import { router } from './router';
import { api } from './api';
import { queryClient } from './hooks/queryClient';

// ?reset=1 restores the demo data before anything renders.
const url = new URL(location.href);
if (url.searchParams.has('reset')) {
  await api.resetDemo('seed');
  url.searchParams.delete('reset');
  history.replaceState(null, '', url);
}
const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');

createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
