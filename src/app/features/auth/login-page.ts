import { InvitationService } from '../../core/services/invitation.service';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  Injector,
  input,
  signal,
} from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import {
  LucideArrowLeft,
  LucideCircleAlert,
  LucideEye,
  LucideEyeOff,
  LucideLoaderCircle,
  LucideMailCheck,
  LucidePhone,
  LucideShieldCheck,
} from '@lucide/angular';

import { authErrorMessage } from '../../core/auth/auth-errors';
import { AuthService } from '../../core/auth/auth.service';
import { safeReturnUrl } from '../../core/guards/auth.guards';
import { MONSTER_SUPPORT_PHONE } from '../../core/models/company';
import { BrandLockup } from '../../shared/components/brand/brand-lockup';
import { ArrivalsBoard } from './arrivals-board/arrivals-board';

type PendingAction = 'register' | 'resend' | 'verify' | 'leave' | 'google' | 'email' | 'reset';

@Component({
  selector: 'app-login-page',
  imports: [
    ReactiveFormsModule,
    BrandLockup,
    ArrivalsBoard,
    LucideArrowLeft,
    LucideCircleAlert,
    LucideEye,
    LucideEyeOff,
    LucideLoaderCircle,
    LucideMailCheck,
    LucidePhone,
    LucideShieldCheck,
  ],
  templateUrl: './login-page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LoginPage {
  protected readonly invite = inject(InvitationService);
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly host: HTMLElement = inject(ElementRef).nativeElement;
  protected readonly supportPhone = MONSTER_SUPPORT_PHONE;

  /** Bound from the `returnUrl` query parameter set by the auth guard. */
  readonly returnUrl = input<string>();

  protected readonly mode = signal<'sign-in' | 'register' | 'reset'>('sign-in');
  protected readonly pending = signal<PendingAction | null>(null);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly resetSentTo = signal<string | null>(null);
  protected readonly showPassword = signal(false);
  protected readonly submitAttempted = signal(false);

  protected readonly notice = signal('');
  protected readonly signup = inject(NonNullableFormBuilder).group({
    name: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(80)]],
    confirm: ['', Validators.required],
  });

  protected readonly form = inject(NonNullableFormBuilder).group({
    email: [this.invite.email(), [Validators.required, Validators.email]],
    password: ['', [Validators.required]],
  });

  protected async retryAccess() {
    if (await this.invite.check()) await this.router.navigateByUrl('/flight-details');
    else this.form.controls.email.setValue(this.invite.email());
  }

  protected async signInWithGoogle(): Promise<void> {
    await this.run('google', () => this.auth.signInWithGoogle());
  }

  protected async signInWithEmail(): Promise<void> {
    this.submitAttempted.set(true);
    const registering = this.mode() === 'register';
    if (this.form.invalid || (registering && (this.signup.invalid || this.mismatch()))) {
      this.form.markAllAsTouched();
      this.focus('[aria-invalid="true"]');
      return;
    }
    const { email, password } = this.form.getRawValue();
    if (registering) {
      await this.run('register', () =>
        this.auth.register(this.signup.controls.name.value, email, password),
      );
      return;
    }
    await this.run('email', () => this.auth.signInWithEmail(email, password));
  }

  protected async sendPasswordReset(): Promise<void> {
    const email = this.form.controls.email;
    this.submitAttempted.set(true);
    if (email.invalid) {
      email.markAsTouched();
      this.focus('#email');
      return;
    }
    if (this.pending()) return;

    this.resetSentTo.set(null);
    this.pending.set('reset');
    this.errorMessage.set(null);
    try {
      await this.auth.sendPasswordReset(email.value);
      this.resetSentTo.set(email.value.trim());
    } catch (error: unknown) {
      const code = (error as { code?: string } | null)?.code;
      if (code === 'auth/user-not-found' || code === 'auth/user-disabled') {
        this.resetSentTo.set(email.value.trim());
      } else {
        this.errorMessage.set(
          code === 'auth/too-many-requests' || code === 'auth/network-request-failed'
            ? authErrorMessage(error)
            : 'We couldn’t request a reset email. Please try again later.',
        );
      }
    } finally {
      this.pending.set(null);
    }
  }

  protected mismatch(): boolean {
    return this.form.controls.password.value !== this.signup.controls.confirm.value;
  }

  protected switchMode(mode: 'register' | 'sign-in' | 'reset'): void {
    if (this.pending()) return;
    this.mode.set(mode);
    this.resetMessages();
    this.showPassword.set(false);
    const password = this.form.controls.password;
    password.setValidators(
      mode === 'register' ? [Validators.required, Validators.minLength(8)] : [Validators.required],
    );
    password.reset();
    this.signup.reset();
    this.form.markAsUntouched();
    this.focus('h1');
  }

  protected async verification(action: 'verify' | 'resend' | 'leave'): Promise<void> {
    if (this.pending()) return;
    this.pending.set(action);
    this.errorMessage.set(null);
    this.notice.set('');
    try {
      if (action === 'leave') {
        const switchAccount = this.invite.status() === 'mismatch';
        await this.auth.signOut();
        if (!switchAccount) this.invite.clear();
        await this.retryAccess();
        this.pending.set(null);
        this.switchMode('sign-in');
      } else if (action === 'resend') {
        await this.auth.sendVerification();
        this.notice.set('Verification email requested. Check your inbox and spam folder.');
      } else {
        await this.auth.refreshUser();
        if (this.auth.isAuthenticated()) {
          if (await this.invite.check())
            await this.router.navigateByUrl(safeReturnUrl(this.returnUrl()));
        } else
          this.notice.set(
            'Your email is still unverified. Open the latest link, then check again.',
          );
      }
    } catch {
      this.errorMessage.set('We couldn’t complete that request. Wait a moment and try again.');
    } finally {
      this.pending.set(null);
    }
  }

  protected togglePassword(): void {
    this.showPassword.update((visible) => !visible);
  }

  protected showError(name: 'email' | 'password'): boolean {
    const control = this.form.controls[name];
    return control.invalid && (control.touched || this.submitAttempted());
  }

  protected emailError(): string {
    return this.form.controls.email.hasError('required')
      ? 'Please enter your email address.'
      : 'Please enter an email address like name@example.com.';
  }

  private async run(action: PendingAction, signIn: () => Promise<void>): Promise<void> {
    if (this.pending()) return;
    this.pending.set(action);
    this.errorMessage.set(null);
    try {
      this.notice.set('');
      await signIn();
      const authorized = await this.invite.check();
      if (!authorized && this.auth.isAuthenticated()) {
        this.focus('h1');
        return;
      }
      if (!this.auth.isAuthenticated()) {
        if (action === 'register')
          this.notice.set('Verification email requested. Check your inbox and spam folder.');
        this.focus('h1');
        return;
      }
      await this.router.navigateByUrl(safeReturnUrl(this.returnUrl()));
    } catch (error: unknown) {
      this.errorMessage.set(
        action === 'register' && this.auth.user()
          ? 'Your account was created, but setup was interrupted. Request a new verification email below.'
          : authErrorMessage(error),
      );
    } finally {
      if (this.auth.user()) {
        this.form.controls.password.reset();
        this.signup.reset();
        this.showPassword.set(false);
      }
      this.pending.set(null);
    }
  }

  private resetMessages(): void {
    this.errorMessage.set(null);
    this.resetSentTo.set(null);
    this.submitAttempted.set(false);
  }

  private focus(selector: string): void {
    afterNextRender(() => this.host.querySelector<HTMLElement>(selector)?.focus(), {
      injector: this.injector,
    });
  }
}
