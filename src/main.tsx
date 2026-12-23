import '@fontsource/chonburi/400.css';
import '@fontsource/k2d/400.css';
import '@fontsource/k2d/600.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { App } from './App';
import { mockEnabled } from './mocks/enabled';
import './styles/base.css';

if (mockEnabled) {
  const { createWorker } = await import('./mocks/browser');
  await (await createWorker()).start({ onUnhandledFrame: 'bypass', quiet: true });
}

const root = document.getElementById('root');
if (!root) throw new Error('#root is missing');
createRoot(root).render(
  <StrictMode>
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <App />
    </BrowserRouter>
  </StrictMode>,
);
