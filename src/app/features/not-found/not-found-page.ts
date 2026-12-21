import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';

import { BrandLockup } from '../../shared/components/brand/brand-lockup';
import { SkyScene } from '../../shared/components/sky-scene/sky-scene';

@Component({
  selector: 'app-not-found-page',
  imports: [RouterLink, BrandLockup, SkyScene],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex min-h-dvh flex-col bg-sand-50">
      <header class="px-5 py-6 sm:px-10">
        <a routerLink="/" class="inline-flex rounded-xl" aria-label="Sky to Stay home">
          <app-brand-lockup />
        </a>
      </header>
      <main id="main-content" class="flex flex-1 items-center justify-center px-5 pb-24">
        <div class="w-full max-w-md animate-rise text-center">
          <!-- A night sky with the plane still holding high above the runway. -->
          <app-sky-scene
            class="h-36 rounded-3xl shadow-card ring-1 ring-line/70"
            [hour]="22.5"
            [progress]="0.12"
          />
          <p class="eyebrow mt-8">Error 404 · Gate not found</p>
          <div class="ornament mt-3 justify-center" aria-hidden="true"><span></span></div>
          <h1
            tabindex="-1"
            class="mt-4 font-display text-3xl leading-tight font-extrabold tracking-tight sm:text-4xl"
          >
            This page missed its connection
          </h1>
          <p class="mt-3 text-lg leading-relaxed text-ink-soft">
            The page you’re looking for doesn’t exist or may have moved.
          </p>
          <a routerLink="/" class="btn-primary mt-8">Back to Sky to Stay</a>
        </div>
      </main>
    </div>
  `,
})
export class NotFoundPage {}
