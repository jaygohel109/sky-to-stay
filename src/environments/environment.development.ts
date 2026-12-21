import type { AppEnvironment } from './environment.model';

/**
 * Local development and end-to-end testing against the Firebase Emulator Suite.
 * `demo-*` project IDs are offline-only: they never touch real Firebase resources.
 */
export const environment: AppEnvironment = {
  production: false,
  firebase: {
    apiKey: 'demo-api-key',
    authDomain: 'demo-sky-to-stay.firebaseapp.com',
    projectId: 'demo-sky-to-stay',
    appId: 'demo-app-id',
  },
  authEmulatorUrl: 'http://127.0.0.1:9099',
  apiBaseUrl: '/api',
};
