import { Injectable } from '@angular/core';
import { initializeApp } from 'firebase/app';
import {
  connectAuthEmulator,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  updateProfile,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth';

import { environment } from '../../../environments/environment';
import { AuthClient, type AuthUser } from './auth-client';

@Injectable()
export class FirebaseAuthClient extends AuthClient {
  private readonly auth: Auth = createAuth();

  private listener?: (user: AuthUser | null) => void;

  private async publish(user: User | null): Promise<void> {
    if (!user) {
      this.listener?.(null);
      return;
    }
    const claims = await user
      .getIdTokenResult()
      .then((token) => token.claims)
      .catch(() => null);
    if (this.auth.currentUser !== user) return;
    this.listener?.({
      uid: user.uid,
      email: user.email,
      displayName: user.displayName,
      canSubmit: claims?.['email_verified'] === true || claims?.['challengeReviewer'] === true,
    });
  }

  onUserChanged(listener: (user: AuthUser | null) => void): () => void {
    this.listener = listener;
    return onAuthStateChanged(this.auth, (user) => this.publish(user));
  }

  async signInWithGoogle(): Promise<void> {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    await this.publish((await signInWithPopup(this.auth, provider)).user);
  }

  async signInWithEmail(email: string, password: string): Promise<void> {
    await this.publish((await signInWithEmailAndPassword(this.auth, email, password)).user);
  }

  async register(name: string, email: string, password: string): Promise<void> {
    const { user } = await createUserWithEmailAndPassword(this.auth, email, password);
    await updateProfile(user, { displayName: name });
    await this.publish(user);
    await sendEmailVerification(user);
  }

  async sendVerification(): Promise<void> {
    const user = this.auth.currentUser;
    if (!user) throw new Error('Session ended');
    await sendEmailVerification(user);
  }

  async refreshUser(): Promise<void> {
    const user = this.auth.currentUser;
    if (!user) throw new Error('Session ended');
    await user.reload();
    await user.getIdToken(true);
    await this.publish(user);
  }

  sendPasswordReset(email: string): Promise<void> {
    return sendPasswordResetEmail(this.auth, email);
  }

  async signOut(): Promise<void> {
    await signOut(this.auth);
    if (!this.auth.currentUser) await this.publish(null);
  }

  async getIdToken(): Promise<string | null> {
    return (await this.auth.currentUser?.getIdToken()) ?? null;
  }
}

function createAuth(): Auth {
  const auth = getAuth(initializeApp(environment.firebase));
  if (environment.authEmulatorUrl) {
    connectAuthEmulator(auth, environment.authEmulatorUrl, { disableWarnings: true });
  }
  return auth;
}
