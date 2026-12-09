import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { DesktopShell } from './app/DesktopShell';
import './styles/argus.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <DesktopShell />
  </StrictMode>
);
