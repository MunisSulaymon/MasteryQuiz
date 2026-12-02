import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App';
import {TelegramProvider} from './context/TelegramContext';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <TelegramProvider>
      <App />
    </TelegramProvider>
  </StrictMode>,
);
