import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';

import { AuthClient, type AuthUser } from './auth-client';

/**
 * Reactive authentication state for the whole application.
 *
 * `initialized` stays false until the authentication provider has restored (or ruled out) a
 * persisted session, so guards can wait for it instead of guessing on first load.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly client = inject(AuthClient);

  private readonly userState = signal<AuthUser | null>(null);
  private readonly initializedState = signal(false);
  private readonly ready: Promise<void>;

  readonly user = this.userState.asReadonly();
  readonly initialized = this.initializedState.asReadonly();
  readonly isAuthenticated = computed(() => this.userState()?.canSubmit === true);
  /** First name for friendly greetings, when the provider supplies a display name. */
  readonly firstName = computed(
    () => this.userState()?.displayName?.trim().split(/\s+/)[0] || null,
  );

  constructor() {
    let resolveReady!: () => void;
    this.ready = new Promise((resolve) => (resolveReady = resolve));

    const unsubscribe = this.client.onUserChanged((user) => {
      this.userState.set(user);
      this.initializedState.set(true);
      resolveReady();
    });
    inject(DestroyRef).onDestroy(unsubscribe);
  }

  /** Resolves once the initial authentication state is known. */
  whenReady(): Promise<void> {
    return this.ready;
  }

  signInWithGoogle(): Promise<void> {
    return this.client.signInWithGoogle();
  }

  signInWithEmail(email: string, password: string): Promise<void> {
    return this.client.signInWithEmail(email.trim(), password);
  }

  register(name: string, email: string, password: string): Promise<void> {
    return this.client.register(name.trim(), email.trim(), password);
  }

  sendVerification(): Promise<void> {
    return this.client.sendVerification();
  }

  refreshUser(): Promise<void> {
    return this.client.refreshUser();
  }

  sendPasswordReset(email: string): Promise<void> {
    return this.client.sendPasswordReset(email.trim());
  }

  signOut(): Promise<void> {
    return this.client.signOut();
  }

  getIdToken(): Promise<string | null> {
    return this.client.getIdToken();
  }
}
