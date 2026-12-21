import { TestBed } from '@angular/core/testing';

import { FakeAuthClient, TEST_USER } from '../../../testing/fake-auth-client';
import { AuthClient } from './auth-client';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  let client: FakeAuthClient;
  let auth: AuthService;

  beforeEach(() => {
    client = new FakeAuthClient();
    TestBed.configureTestingModule({ providers: [{ provide: AuthClient, useValue: client }] });
    auth = TestBed.inject(AuthService);
  });

  it('is not initialized until the provider reports the restored session', async () => {
    let ready = false;
    void auth.whenReady().then(() => (ready = true));
    await Promise.resolve();

    expect(auth.initialized()).toBe(false);
    expect(ready).toBe(false);

    client.emit(TEST_USER);
    await auth.whenReady();

    expect(auth.initialized()).toBe(true);
    expect(ready).toBe(true);
    expect(auth.user()).toEqual(TEST_USER);
    expect(auth.isAuthenticated()).toBe(true);
  });

  it('reflects sign-out reactively', async () => {
    client.emit(TEST_USER);
    await auth.signOut();
    expect(auth.user()).toBeNull();
    expect(auth.isAuthenticated()).toBe(false);
  });

  it('derives a first name for greetings when a display name exists', () => {
    client.emit({ ...TEST_USER, displayName: '  Jordan   Rivera ' });
    expect(auth.firstName()).toBe('Jordan');
    client.emit({ ...TEST_USER, displayName: null });
    expect(auth.firstName()).toBeNull();
  });

  it('trims the email before signing in', async () => {
    const spy = vi.spyOn(client, 'signInWithEmail');
    await auth.signInWithEmail('  jordan@example.com ', 'secret');
    expect(spy).toHaveBeenCalledWith('jordan@example.com', 'secret');
  });

  it('propagates sign-in failures to the caller', async () => {
    client.signInResult = () => Promise.reject({ code: 'auth/invalid-credential' });
    await expect(auth.signInWithEmail('a@b.co', 'wrong')).rejects.toEqual({
      code: 'auth/invalid-credential',
    });
    expect(auth.isAuthenticated()).toBe(false);
  });

  it('exposes fresh ID tokens from the provider', async () => {
    client.idToken = 'fresh-token';
    await expect(auth.getIdToken()).resolves.toBe('fresh-token');
  });
});
