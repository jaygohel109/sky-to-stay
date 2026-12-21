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

type PendingAction = 'google' | 'email' | 'reset';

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
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly host: HTMLElement = inject(ElementRef).nativeElement;
  protected readonly supportPhone = MONSTER_SUPPORT_PHONE;

  /** Bound from the `returnUrl` query parameter set by the auth guard. */
  readonly returnUrl = input<string>();

  protected readonly mode = signal<'sign-in' | 'reset'>('sign-in');
  protected readonly pending = signal<PendingAction | null>(null);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly resetSentTo = signal<string | null>(null);
  protected readonly showPassword = signal(false);
  protected readonly submitAttempted = signal(false);

  protected readonly form = inject(NonNullableFormBuilder).group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required]],
  });

  protected async signInWithGoogle(): Promise<void> {
    await this.run('google', () => this.auth.signInWithGoogle());
  }

  protected async signInWithEmail(): Promise<void> {
    this.submitAttempted.set(true);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.focus('[aria-invalid="true"]');
      return;
    }
    const { email, password } = this.form.getRawValue();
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

    this.pending.set('reset');
    this.errorMessage.set(null);
    try {
      await this.auth.sendPasswordReset(email.value);
      this.resetSentTo.set(email.value.trim());
    } catch (error: unknown) {
      // Avoid revealing whether an account exists: only connectivity-style problems are shown.
      const code = (error as { code?: unknown } | null)?.code;
      if (
        code === 'auth/network-request-failed' ||
        code === 'auth/too-many-requests' ||
        code === 'auth/invalid-email'
      ) {
        this.errorMessage.set(authErrorMessage(error));
      } else {
        this.resetSentTo.set(email.value.trim());
      }
    } finally {
      this.pending.set(null);
    }
  }

  protected showResetForm(): void {
    this.mode.set('reset');
    this.resetMessages();
    this.focus('h1');
  }

  protected showSignInForm(): void {
    this.mode.set('sign-in');
    this.resetMessages();
    this.focus('h1');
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
      await signIn();
      await this.router.navigateByUrl(safeReturnUrl(this.returnUrl()));
    } catch (error: unknown) {
      this.errorMessage.set(authErrorMessage(error));
    } finally {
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
