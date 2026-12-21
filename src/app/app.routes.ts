import type { Routes } from '@angular/router';

import { authGuard, guestGuard, landingRedirectGuard } from './core/guards/auth.guards';
import { confirmationGuard } from './core/guards/confirmation.guard';
import { unsavedChangesGuard } from './core/guards/unsaved-changes.guard';

export const routes: Routes = [
  { path: '', pathMatch: 'full', canActivate: [landingRedirectGuard], children: [] },
  {
    path: 'login',
    title: 'Sign in',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/login-page').then((m) => m.LoginPage),
  },
  {
    path: 'flight-details',
    title: 'Flight details',
    canActivate: [authGuard],
    canDeactivate: [unsavedChangesGuard],
    loadComponent: () =>
      import('./features/flight-details/flight-details-page').then((m) => m.FlightDetailsPage),
  },
  {
    path: 'confirmation',
    title: 'You’re all set',
    canActivate: [authGuard, confirmationGuard],
    loadComponent: () =>
      import('./features/confirmation/confirmation-page').then((m) => m.ConfirmationPage),
  },
  {
    path: '**',
    title: 'Page not found',
    loadComponent: () => import('./features/not-found/not-found-page').then((m) => m.NotFoundPage),
  },
];
