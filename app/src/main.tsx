import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { AppStateProvider } from './state.tsx';
import './styles.css';

// createRoot, not hydrateRoot: a prerendered verse page's #root holds static text for
// crawlers and no-JS readers, and the app simply replaces it.
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppStateProvider>
      <App />
    </AppStateProvider>
  </StrictMode>,
);

// Production only: a service worker in dev caches modules Vite is hot-reloading.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
      // No offline support this visit; the site works as a normal page (A10: degrade, don't break).
    });
  });
}
