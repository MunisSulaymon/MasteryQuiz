import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App';
import {TelegramProvider} from './context/TelegramContext';
import {cleanTelegramHashPayload} from './services/telegramService';
import './index.css';

// Clean Telegram Mini App hash (#tgWebAppData=...) before Router/Navigation mounts
cleanTelegramHashPayload();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <TelegramProvider>
      <App />
    </TelegramProvider>
  </StrictMode>,
);
