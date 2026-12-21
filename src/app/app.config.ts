import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { provideBrowserGlobalErrorListeners, type ApplicationConfig } from '@angular/core';
import { provideRouter, TitleStrategy, withComponentInputBinding } from '@angular/router';

import { routes } from './app.routes';
import { AuthClient } from './core/auth/auth-client';
import { FirebaseAuthClient } from './core/auth/firebase-auth-client';
import { authTokenInterceptor } from './core/interceptors/auth-token.interceptor';
import { AppTitleStrategy } from './core/services/app-title.strategy';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withComponentInputBinding()),
    provideHttpClient(withFetch(), withInterceptors([authTokenInterceptor])),
    { provide: AuthClient, useClass: FirebaseAuthClient },
    { provide: TitleStrategy, useClass: AppTitleStrategy },
  ],
};
