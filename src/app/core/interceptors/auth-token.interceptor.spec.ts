import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';

import { FakeAuthClient } from '../../../testing/fake-auth-client';
import { AuthClient } from '../auth/auth-client';
import { authTokenInterceptor } from './auth-token.interceptor';

describe('authTokenInterceptor', () => {
  let client: FakeAuthClient;
  let http: HttpClient;
  let controller: HttpTestingController;

  beforeEach(() => {
    client = new FakeAuthClient();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authTokenInterceptor])),
        provideHttpClientTesting(),
        { provide: AuthClient, useValue: client },
      ],
    });
    http = TestBed.inject(HttpClient);
    controller = TestBed.inject(HttpTestingController);
  });

  afterEach(() => controller.verify());

  async function flushMicrotasks() {
    await new Promise((resolve) => setTimeout(resolve));
  }

  it('adds the Firebase ID token to API requests', async () => {
    client.idToken = 'id-token-abc';
    const response = firstValueFrom(http.post('/api/flight-info', {}));
    await flushMicrotasks();
    const request = controller.expectOne('/api/flight-info');
    expect(request.request.headers.get('Authorization')).toBe('Bearer id-token-abc');
    request.flush({});
    await response;
  });

  it('never sends the token to other URLs', async () => {
    const response = firstValueFrom(http.get('https://example.com/api/flight-info'));
    await flushMicrotasks();
    const request = controller.expectOne('https://example.com/api/flight-info');
    expect(request.request.headers.has('Authorization')).toBe(false);
    request.flush({});
    await response;
  });

  it('sends the request without a token when signed out, letting the server reject it', async () => {
    client.idToken = null;
    const response = firstValueFrom(http.post('/api/flight-info', {}));
    await flushMicrotasks();
    const request = controller.expectOne('/api/flight-info');
    expect(request.request.headers.has('Authorization')).toBe(false);
    request.flush({});
    await response;
  });
});
