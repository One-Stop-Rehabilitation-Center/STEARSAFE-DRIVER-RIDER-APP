import React from 'react';
import ReactDOM from 'react-dom/client';
// v1: real accounts, jobs and payments. The old demo App.tsx is no longer shown.
import { V1App } from './v1/V1App';
import { applyAccessPrefs } from './v1/accessibility';
applyAccessPrefs();
import './index.css';
import { registerSW } from 'virtual:pwa-register';

// Register service worker with immediate activation for offline PWA support
registerSW({
  immediate: true,
  onNeedRefresh() {
    console.log('New PWA version available');
  },
  onOfflineReady() {
    console.log('App ready to work offline');
  },
});

const rootElement = document.getElementById('root');
if (rootElement) {
  ReactDOM.createRoot(rootElement).render(
    <React.StrictMode>
      <V1App />
    </React.StrictMode>
  );
}

