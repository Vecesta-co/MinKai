import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { ThemeProvider } from '@minkai/ui';
import App from './App';
import './index.css';
// Theme bootstrap: applies saved theme before first paint. Must be called
// before App renders so data-mode/data-accent are set on the root element.
import { applyTheme } from './theme-bootstrap.js';
applyTheme();

const container = document.getElementById('root');
if (!container) throw new Error('Root element missing');
createRoot(container).render(
  <StrictMode>
    <BrowserRouter>
      <ThemeProvider>
        <App />
      </ThemeProvider>
    </BrowserRouter>
  </StrictMode>,
);
