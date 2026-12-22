/** The subset of the signed-in user's profile that the application needs. */
export interface AuthUser {
  uid: string;
  canSubmit: boolean;
  email: string | null;
  displayName: string | null;
}

/**
 * Boundary between the application and the authentication provider.
 *
 * The production implementation is {@link FirebaseAuthClient}. Keeping the Firebase SDK behind
 * this small abstraction keeps services, guards and components unit-testable without a network.
 */
export abstract class AuthClient {
  /**
   * Registers a listener for authentication state changes. The listener is invoked once the
   * persisted session has been restored (or determined absent), then on every change.
   * Returns an unsubscribe function.
   */
  abstract onUserChanged(listener: (user: AuthUser | null) => void): () => void;
  abstract signInWithGoogle(): Promise<void>;
  abstract signInWithEmail(email: string, password: string): Promise<void>;
  abstract register(name: string, email: string, password: string): Promise<void>;
  abstract sendVerification(): Promise<void>;
  abstract refreshUser(): Promise<void>;
  abstract sendPasswordReset(email: string): Promise<void>;
  abstract signOut(): Promise<void>;
  /** A fresh (auto-refreshed) Firebase ID token for the current user, or null when signed out. */
  abstract getIdToken(): Promise<string | null>;
}
