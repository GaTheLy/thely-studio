import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router/dom';
import { QueryClientProvider } from '@tanstack/react-query';
import '@fontsource-variable/geist';
import '@fontsource-variable/geist-mono';
import './styles/index.css';
import { initTheme } from './hooks/useTheme';
import { router } from './router';
import { SplashScreen } from './shell/SplashScreen';
import { api } from './api';
import { queryClient } from './hooks/queryClient';

initTheme();

// ?reset=1 restores the demo data before anything renders.
const url = new URL(location.href);
if (url.searchParams.has('reset')) {
  await api.resetDemo('seed');
  url.searchParams.delete('reset');
  // The router read the address when it was created, so tell it; history.replaceState alone left it holding ?reset=1.
  await router.navigate(`${url.pathname}${url.search}${url.hash}`, { replace: true });
}
const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');

createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
      <SplashScreen />
    </QueryClientProvider>
  </StrictMode>,
);
