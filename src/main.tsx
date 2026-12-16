import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Debug/automation handle (used by the Playwright smoke run).
import { useGame } from './game/store';
import { live } from './game/live';
import { simulateShot, sweetSpot } from './sim/shot';
import { useCareer } from './game/career';
import * as Play from './sim/play';
(window as unknown as { __topbins: unknown }).__topbins = { useGame, useCareer, live, simulateShot, sweetSpot, Play };
