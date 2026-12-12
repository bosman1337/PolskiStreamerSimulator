import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './theme/themes.css';
import './ui/ui.css';
import './game/screens.css';
import { applyTheme, readStoredTheme } from './theme/themes';

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');

// Before the first render, so the saved theme is on screen from the start.
applyTheme(readStoredTheme());

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
