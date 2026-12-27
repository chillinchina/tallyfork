import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/fraunces';
import '@fontsource-variable/dm-sans';
import '@fontsource-variable/jetbrains-mono';
import './styles.css';
import App from './App';
import { SharedListPage } from './pages/SharedListPage';

// Shared lists open from /share/<id> (server) or from a self-contained #share=<data> link (any static host).
const shareHash = window.location.hash.match(/^#share=([A-Za-z0-9_-]+)$/);
const shareMatch = window.location.pathname.match(/^\/share\/([A-Za-z0-9_-]+)\/?$/);
const shareId = shareHash ? shareHash[1] : shareMatch ? shareMatch[1] : null;
const root = document.getElementById('root');

if (root) {
  createRoot(root).render(
    <StrictMode>
      {shareId ? <SharedListPage id={shareId} encoded={Boolean(shareHash)} /> : <App />}
    </StrictMode>,
  );
}
