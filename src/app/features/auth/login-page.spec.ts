import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';

import { buttonByText, deferred, query, settle, typeInto } from '../../../testing/dom';
import { FakeAuthClient } from '../../../testing/fake-auth-client';
import { AuthClient } from '../../core/auth/auth-client';
import { LoginPage } from './login-page';

describe('LoginPage', () => {
  let client: FakeAuthClient;
  let fixture: ComponentFixture<LoginPage>;
  let root: HTMLElement;
  let navigate: ReturnType<typeof vi.spyOn>;

  beforeEach(async () => {
    client = new FakeAuthClient();
    client.emit(null);
    TestBed.configureTestingModule({
      imports: [LoginPage],
      providers: [provideRouter([]), { provide: AuthClient, useValue: client }],
    });
    navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    fixture = TestBed.createComponent(LoginPage);
    root = fixture.nativeElement;
    await fixture.whenStable();
  });

  async function submitCredentials(email: string, password: string) {
    typeInto(query(root, '#email'), email);
    typeInto(query(root, '#password'), password);
    buttonByText(root, 'Sign in').click();
    await settle();
    await fixture.whenStable();
  }

  it('offers Google and email/password sign-in, and public registration', () => {
    expect(buttonByText(root, /Continue with Google/)).toBeTruthy();
    expect(query(root, '#email')).toBeTruthy();
    expect(query(root, '#password')).toBeTruthy();
    expect(buttonByText(root, 'Create account')).toBeTruthy();
  });

  it('validates required fields before contacting Firebase', async () => {
    const signIn = vi.spyOn(client, 'signInWithEmail');
    buttonByText(root, 'Sign in').click();
    await fixture.whenStable();

    expect(query(root, '#email-error').textContent).toContain('Please enter your email address.');
    expect(query(root, '#password-error').textContent).toContain('Please enter your password.');
    expect(query(root, '#email').getAttribute('aria-invalid')).toBe('true');
    expect(signIn).not.toHaveBeenCalled();
  });

  it('shows a loading state and blocks duplicate attempts while signing in', async () => {
    const pending = deferred();
    client.signInResult = () => pending.promise;
    const signIn = vi.spyOn(client, 'signInWithEmail');

    typeInto(query(root, '#email'), 'jordan@example.com');
    typeInto(query(root, '#password'), 'correct-horse');
    const submit = buttonByText(root, 'Sign in');
    submit.click();
    await fixture.whenStable();

    expect(submit.disabled).toBe(true);
    expect(submit.textContent).toContain('Signing in…');
    expect(buttonByText(root, /Continue with Google/).disabled).toBe(true);
    submit.click();
    expect(signIn).toHaveBeenCalledTimes(1);

    pending.resolve();
    await settle();
    await fixture.whenStable();
    expect(navigate).toHaveBeenCalledWith('/flight-details');
  });

  it('returns travelers to the page they originally requested', async () => {
    fixture.componentRef.setInput('returnUrl', '/flight-details?from=email');
    await submitCredentials('jordan@example.com', 'correct-horse');
    expect(navigate).toHaveBeenCalledWith('/flight-details?from=email');
  });

  it('ignores external return URLs', async () => {
    fixture.componentRef.setInput('returnUrl', 'https://evil.example/phish');
    await submitCredentials('jordan@example.com', 'correct-horse');
    expect(navigate).toHaveBeenCalledWith('/flight-details');
  });

  it('explains invalid credentials and stays on the page', async () => {
    client.signInResult = () => Promise.reject({ code: 'auth/invalid-credential' });
    await submitCredentials('jordan@example.com', 'wrong');

    expect(query(root, '[data-testid="auth-error"]').textContent).toContain(
      'That email and password combination didn’t work',
    );
    expect(navigate).not.toHaveBeenCalled();
    expect(buttonByText(root, 'Sign in').disabled).toBe(false);
  });

  it('toggles password visibility accessibly', async () => {
    const toggle = query<HTMLButtonElement>(root, 'button[aria-controls="password"]');
    expect(query<HTMLInputElement>(root, '#password').type).toBe('password');
    toggle.click();
    await fixture.whenStable();
    expect(query<HTMLInputElement>(root, '#password').type).toBe('text');
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
  });

  it('reports reset service failures without claiming delivery', async () => {
    client.resetResult = () => Promise.reject({ code: 'auth/internal-error' });
    buttonByText(root, 'Forgot password?').click();
    await fixture.whenStable();
    typeInto(query(root, '#email'), 'traveler@example.com');
    buttonByText(root, 'Send reset link').click();
    await settle();
    await fixture.whenStable();
    expect(query(root, '[role="alert"]').textContent).toContain('couldn’t request');
    expect(root.querySelector('[role="status"]')).toBeNull();
  });

  it('sends password reset links without revealing whether an account exists', async () => {
    client.resetResult = () => Promise.reject({ code: 'auth/user-not-found' });
    buttonByText(root, 'Forgot password?').click();
    await fixture.whenStable();
    expect(query(root, 'h1').textContent).toContain('Reset your password');

    typeInto(query(root, '#email'), 'unknown@example.com');
    buttonByText(root, 'Send reset link').click();
    await settle();
    await fixture.whenStable();

    expect(query(root, '[role="status"]').textContent).toContain(
      'If an account exists for unknown@example.com',
    );
    expect(root.querySelector('[role="alert"]')).toBeNull();
  });
});
