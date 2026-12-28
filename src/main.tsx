import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/fraunces';
import '@fontsource-variable/dm-sans';
import '@fontsource-variable/jetbrains-mono';
import './styles/chunks/full-01.css';
import './styles/chunks/full-02.css';
import './styles/chunks/full-03.css';
import './styles/chunks/full-04.css';
import './styles/chunks/full-05.css';
import './styles/chunks/full-06.css';
import './styles/chunks/full-07.css';
import App from './App';
import { SharedListPage } from './pages/SharedListPage';

const rootElement = document.getElementById('root');
const root = rootElement ? createRoot(rootElement) : null;

/**
 * Shared lists open from /share/<id> (server) or from a self-contained #share=<data> link (any host).
 * Re-rendered on hash changes so pasting another share link or using Back/Forward stays in sync.
 */
function renderRoute() {
  if (!root) return;
  const shareHash = window.location.hash.match(/^#share=([A-Za-z0-9_-]+)$/);
  const sharePath = window.location.pathname.match(/^\/share\/([A-Za-z0-9_-]+)\/?$/);
  const shareId = shareHash ? shareHash[1] : sharePath ? sharePath[1] : null;
  const encoded = Boolean(shareHash);
  root?.render(
    <StrictMode>
      {shareId ? <SharedListPage key={shareId} id={shareId} encoded={encoded} /> : <App />}
    </StrictMode>,
  );
}

renderRoute();
window.addEventListener('hashchange', renderRoute);
