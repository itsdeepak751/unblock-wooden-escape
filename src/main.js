import { App } from './app/App.js';

const root = document.getElementById('app');

if (root) {
  const app = new App(root);
  app.start();
  // Exposed for e2e diagnostics and debugging; contains no secrets.
  window.__unblock = app;
}

// Offline support: the service worker is only meaningful over http(s) in a
// browser. Electron loads file://, and Capacitor serves a packaged https
// origin; neither should install a service worker that could pin stale assets
// across app updates.
const isNativeApp = Boolean(window.Capacitor?.isNativePlatform?.());
if (import.meta.env.PROD && !isNativeApp && 'serviceWorker' in navigator && /^https?:$/.test(window.location.protocol)) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch((err) => {
      console.warn('Service worker registration failed', err);
    });
  });
}
