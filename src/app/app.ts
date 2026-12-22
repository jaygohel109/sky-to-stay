import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  Injector,
  untracked,
} from '@angular/core';
import { NavigationEnd, Router, RouterOutlet, type ActivatedRouteSnapshot } from '@angular/router';
import { filter } from 'rxjs';

import { AuthService } from './core/auth/auth.service';
import { authGuard } from './core/guards/auth.guards';
import { InvitationService } from './core/services/invitation.service';
import { SubmissionStateService } from './core/services/submission-state.service';
import { BrandMark } from './shared/components/brand/brand-mark';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, BrandMark],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button
      type="button"
      class="btn-primary sr-only-focusable fixed top-3 left-3 z-50 shadow-lift"
      (click)="skipToMain()"
    >
      Skip to main content
    </button>

    @if (!auth.initialized()) {
      <div
        class="fixed inset-0 z-40 grid place-items-center bg-shell"
        role="status"
        data-testid="auth-loading"
      >
        <div class="flex flex-col items-center gap-4">
          <app-brand-mark [size]="56" class="animate-pulse" />
          <p class="text-sm font-medium text-ink-muted">Preparing your check-in…</p>
        </div>
      </div>
    }

    <router-outlet />
  `,
})
export class App {
  private readonly invite = inject(InvitationService);
  private readonly submissions = inject(SubmissionStateService);
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);

  constructor() {
    this.moveFocusAfterNavigation();
    this.leaveProtectedPagesWhenSignedOut();
  }

  protected skipToMain(): void {
    document.querySelector<HTMLElement>('#main-content h1')?.focus();
  }

  /**
   * After client-side navigation, move focus to the new page's heading so screen reader and
   * keyboard users start at the top of the new content (the initial page load is left alone).
   */
  private moveFocusAfterNavigation(): void {
    let isInitialNavigation = true;
    const subscription = this.router.events
      .pipe(filter((event) => event instanceof NavigationEnd))
      .subscribe(() => {
        if (isInitialNavigation) {
          isInitialNavigation = false;
          return;
        }
        afterNextRender(() => document.querySelector<HTMLElement>('main h1')?.focus(), {
          injector: this.injector,
        });
      });
    inject(DestroyRef).onDestroy(() => subscription.unsubscribe());
  }

  /**
   * Firebase syncs sign-out across tabs. If the session ends while a protected page is open,
   * return to the login page instead of leaving a stale form on screen.
   */
  private leaveProtectedPagesWhenSignedOut(): void {
    effect(() => {
      if (
        !this.auth.initialized() ||
        (this.auth.isAuthenticated() && this.auth.user()?.uid === this.invite.authorizedUid())
      )
        return;
      untracked(() => {
        if (requiresAuth(this.router.routerState.snapshot.root)) {
          this.submissions.clear();
          if (!this.auth.user()) this.invite.clear();
          void this.router.navigateByUrl('/login', { replaceUrl: true });
        }
      });
    });
  }
}

function requiresAuth(route: ActivatedRouteSnapshot): boolean {
  return (
    Boolean(route.routeConfig?.canActivate?.includes(authGuard)) ||
    route.children.some(requiresAuth)
  );
}
