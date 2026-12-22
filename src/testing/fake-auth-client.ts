import { AuthClient, type AuthUser } from '../app/core/auth/auth-client';

export const TEST_USER: AuthUser = {
  uid: 'user-123',
  canSubmit: true,
  email: 'jordan@example.com',
  displayName: 'Jordan Rivera',
};

/**
 * In-memory stand-in for Firebase Authentication. Tests decide when the initial auth state
 * "arrives" by calling {@link emit}, which mirrors how Firebase restores a persisted session.
 */
export class FakeAuthClient extends AuthClient {
  idToken: string | null = 'test-id-token';
  signInResult: () => Promise<void> = () => Promise.resolve();
  resetResult: () => Promise<void> = () => Promise.resolve();

  private listener: ((user: AuthUser | null) => void) | null = null;
  private state: { user: AuthUser | null } | null = null;

  /** Like Firebase, late subscribers immediately receive the current state once known. */
  onUserChanged(listener: (user: AuthUser | null) => void): () => void {
    this.listener = listener;
    if (this.state) listener(this.state.user);
    return () => (this.listener = null);
  }

  emit(user: AuthUser | null): void {
    this.state = { user };
    this.listener?.(user);
  }

  async signInWithGoogle(): Promise<void> {
    await this.signInResult();
    this.emit(TEST_USER);
  }

  async signInWithEmail(email: string, password: string): Promise<void> {
    void email;
    void password;
    await this.signInResult();
    this.emit(TEST_USER);
  }

  async register(name: string, email: string): Promise<void> {
    this.emit({ ...TEST_USER, displayName: name, email, canSubmit: false });
  }

  async sendVerification(): Promise<void> {
    await this.resetResult();
  }

  async refreshUser(): Promise<void> {
    this.emit(TEST_USER);
  }

  sendPasswordReset(email: string): Promise<void> {
    void email;
    return this.resetResult();
  }

  async signOut(): Promise<void> {
    this.emit(null);
  }

  async getIdToken(): Promise<string | null> {
    return this.idToken;
  }
}
