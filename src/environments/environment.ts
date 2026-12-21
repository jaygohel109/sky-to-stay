import type { AppEnvironment } from './environment.model';

/**
 * Production configuration.
 *
 * Web app config for the `sky-to-stay-jg` Firebase project (Project settings → Your apps).
 * Firebase web config is public by design; access is enforced by Firebase Authentication
 * and by the server-side token verification in the Cloud Function.
 */
export const environment: AppEnvironment = {
  production: true,
  firebase: {
    apiKey: 'AIzaSyCmBz4InFU0bo0h0LymTcujFe9CWb1XOE4',
    authDomain: 'sky-to-stay-jg.firebaseapp.com',
    projectId: 'sky-to-stay-jg',
    appId: '1:307928402399:web:15075db1e0465bb2385c6a',
  },
  authEmulatorUrl: null,
  apiBaseUrl: '/api',
};
