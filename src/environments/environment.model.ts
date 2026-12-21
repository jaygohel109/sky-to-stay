/** Public Firebase web configuration. These values identify the project; they are not secrets. */
export interface FirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  appId: string;
}

export interface AppEnvironment {
  production: boolean;
  firebase: FirebaseWebConfig;
  /** Base URL of the Firebase Auth emulator, or null to use the real Firebase Authentication. */
  authEmulatorUrl: string | null;
  /** Same-origin API base path, served by the Firebase Hosting rewrite (or the dev-server proxy). */
  apiBaseUrl: string;
}
