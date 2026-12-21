import { ChangeDetectionStrategy, Component, computed, inject, output } from '@angular/core';
import { LucideLogOut } from '@lucide/angular';

import { AuthService } from '../../../core/auth/auth.service';
import { BrandLockup } from '../brand/brand-lockup';

@Component({
  selector: 'app-site-header',
  imports: [BrandLockup, LucideLogOut],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header
      class="border-b border-line/70 bg-white/90 backdrop-blur supports-[backdrop-filter]:bg-white/75"
    >
      <div class="mx-auto flex h-18 max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
        <app-brand-lockup [markSize]="36" />
        @if (auth.user(); as user) {
          <div class="flex items-center gap-2 sm:gap-3">
            <div class="flex items-center gap-3" data-testid="user-indicator">
              <span
                class="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-sand-100 text-sm font-bold text-ink ring-1 ring-sand-200"
                aria-hidden="true"
                >{{ initials() }}</span
              >
              <span class="hidden min-w-0 flex-col leading-tight md:flex">
                <span class="sr-only">Signed in as</span>
                <span class="truncate text-sm font-semibold">{{
                  user.displayName || 'Traveler'
                }}</span>
                @if (user.email) {
                  <span class="max-w-56 truncate text-xs text-ink-muted">{{ user.email }}</span>
                }
              </span>
            </div>
            <button type="button" class="btn-quiet" (click)="signOutRequested.emit()">
              <svg lucideLogOut [size]="18" aria-hidden="true"></svg>
              Sign out
            </button>
          </div>
        }
      </div>
    </header>
  `,
})
export class SiteHeader {
  protected readonly auth = inject(AuthService);
  readonly signOutRequested = output();

  protected readonly initials = computed(() => {
    const user = this.auth.user();
    const source = user?.displayName?.trim() || user?.email?.split('@')[0] || '';
    const parts = source.split(/[\s._-]+/).filter(Boolean);
    const letters =
      parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : source.slice(0, 2);
    return letters.toUpperCase() || '·';
  });
}
