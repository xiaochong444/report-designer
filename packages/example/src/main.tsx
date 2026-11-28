import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@report-designer/barcode/register';
import '@report-designer/chart/register';
import '@report-designer/monaco/register';
import App from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
