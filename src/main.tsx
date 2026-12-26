import '@fontsource-variable/instrument-sans/standard.css';
import './style.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { loadOffers } from './api.ts';
import { Explorer } from './pages/Explorer.tsx';
import { Sales } from './pages/Sales.tsx';
import { Studios } from './pages/Studios.tsx';
import { YourWindow } from './pages/YourWindow.tsx';
import { computeSun, useStore } from './store.ts';
import { Header, useTitle } from './ui/parts.tsx';

function NotFound() {
  useTitle('Page not found | Storeysun');
  return (
    <main className="page">
      <h1>There is no page here.</h1>
      <p>
        <a href="/">Go to the building</a>
      </p>
    </main>
  );
}

const pages: Record<string, () => React.JSX.Element> = {
  '/': Explorer,
  '/your-window': YourWindow,
  '/sales': Sales,
  '/studios': Studios,
};
const path = location.pathname.replace(/(.)\/$/, '$1');
const Page = pages[path] ?? NotFound;

if (path === '/' || path === '/sales') {
  computeSun();
  // Without the server the list prices from the building's file stay in place.
  loadOffers().catch(() => {});
  useStore.subscribe((now, before) => {
    if (now.building !== before.building) loadOffers().catch(() => {});
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Header />
    <Page />
  </StrictMode>,
);
