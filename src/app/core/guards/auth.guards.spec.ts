import { TestBed } from '@angular/core/testing';
import {
  provideRouter,
  Router,
  UrlTree,
  type ActivatedRouteSnapshot,
  type CanActivateFn,
  type RouterStateSnapshot,
} from '@angular/router';

import { FakeAuthClient, TEST_USER } from '../../../testing/fake-auth-client';
import { AuthClient } from '../auth/auth-client';
import { authGuard, guestGuard, landingRedirectGuard, safeReturnUrl } from './auth.guards';

describe('auth guards', () => {
  let client: FakeAuthClient;
  let router: Router;

  beforeEach(() => {
    client = new FakeAuthClient();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: AuthClient, useValue: client }],
    });
    router = TestBed.inject(Router);
  });

  function run(guard: CanActivateFn, url = '/flight-details') {
    return TestBed.runInInjectionContext(() =>
      guard({} as ActivatedRouteSnapshot, { url } as RouterStateSnapshot),
    ) as Promise<boolean | UrlTree>;
  }

  describe('authGuard', () => {
    it('waits for Firebase to restore the session before deciding', async () => {
      let settled = false;
      const result = run(authGuard).then((value) => {
        settled = true;
        return value;
      });
      await new Promise((resolve) => setTimeout(resolve));
      expect(settled).toBe(false);

      client.emit(TEST_USER);
      await expect(result).resolves.toBe(true);
    });

    it('redirects anonymous visitors to login and remembers where they were going', async () => {
      client.emit(null);
      const result = await run(authGuard, '/flight-details');
      expect(router.serializeUrl(result as UrlTree)).toBe('/login?returnUrl=%2Fflight-details');
    });
  });

  describe('guestGuard', () => {
    it('lets anonymous visitors see the login page', async () => {
      client.emit(null);
      await expect(run(guestGuard, '/login')).resolves.toBe(true);
    });

    it('sends signed-in travelers to the flight form', async () => {
      client.emit(TEST_USER);
      const result = await run(guestGuard, '/login');
      expect(router.serializeUrl(result as UrlTree)).toBe('/flight-details');
    });
  });

  describe('landingRedirectGuard', () => {
    it('routes / according to authentication state', async () => {
      client.emit(null);
      expect(router.serializeUrl((await run(landingRedirectGuard, '/')) as UrlTree)).toBe('/login');
      client.emit(TEST_USER);
      expect(router.serializeUrl((await run(landingRedirectGuard, '/')) as UrlTree)).toBe(
        '/flight-details',
      );
    });
  });

  describe('safeReturnUrl', () => {
    it('keeps in-app paths', () => {
      expect(safeReturnUrl('/flight-details')).toBe('/flight-details');
    });

    it.each([
      undefined,
      '',
      'https://evil.example',
      '//evil.example',
      '/\\evil.example',
      '/login?x=1',
    ])('falls back to the flight form for %j', (value) => {
      expect(safeReturnUrl(value)).toBe('/flight-details');
    });
  });
});
