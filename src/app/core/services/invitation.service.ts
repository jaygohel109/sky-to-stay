import { inject, Injectable, signal } from '@angular/core';
import { environment } from '../../../environments/environment';
import { AuthService } from '../auth/auth.service';

const key = 'sky.invitation';
let activeLink: string | null = null;

// The fragment never reaches Hosting or the server request logs. Remove it before
// Angular can include it in a login redirect or a return URL.
export function captureInvitation() {
  const incoming = location.pathname.replace(/\/$/, '') === '/invite';
  if (incoming) {
    const raw = location.hash.slice(1);
    activeLink = /^[\w-]{43}$/.test(raw) ? raw : 'invalid';
    history.replaceState(null, '', '/login');
  }
  try {
    if (activeLink) sessionStorage.setItem(key, activeLink);
    else activeLink = sessionStorage.getItem(key);
  } catch {
    /* In private browsing, keep the invitation in memory only. */
  }
}

const messages = {
  invalid:
    'This link is invalid or has been revoked. You can still sign in directly. For a reservation-specific link, ask your vacation representative.',
  expired: 'This invitation has expired. Ask your vacation representative for a new link.',
  mismatch:
    'This invitation belongs to another account. Sign out and use the email that received it.',
  completed: 'Your flight details have already been received. You’re all set.',
  processing:
    'Your submission is being processed. Check again shortly before taking any further action.',
  uncertain:
    'We couldn’t confirm delivery. Contact your vacation representative before submitting again.',
  unavailable: 'We couldn’t check this invitation. Please try again.',
};
type Status = keyof typeof messages | 'pending' | 'authorized' | 'idle';

@Injectable({ providedIn: 'root' })
export class InvitationService {
  private readonly auth = inject(AuthService);
  private readonly statusState = signal<Status>('idle');
  readonly status = this.statusState.asReadonly();
  readonly email = signal('');
  readonly authorizedUid = signal<string | null>(null);
  message() {
    const status = this.status();
    return status === 'authorized' || status === 'pending' || status === 'idle'
      ? ''
      : messages[status];
  }

  get token() {
    return activeLink;
  }

  clear() {
    activeLink = null;
    this.authorizedUid.set(null);
    this.email.set('');
    this.statusState.set('idle');
    try {
      sessionStorage.removeItem(key);
    } catch {
      /* Storage disabled. */
    }
  }

  async check(): Promise<boolean> {
    const user = this.auth.user();
    const token = activeLink;
    if (!token) {
      const allowed = !!user?.canSubmit;
      this.authorizedUid.set(allowed ? user.uid : null);
      this.statusState.set(allowed ? 'authorized' : 'idle');
      return allowed;
    }
    try {
      const idToken = user?.canSubmit ? await this.auth.getIdToken() : null;
      const response = await fetch(environment.apiBaseUrl + '/invitation', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(idToken ? { Authorization: 'Bearer ' + idToken } : {}),
        },
        body: JSON.stringify({ token }),
        signal: AbortSignal.timeout(12000),
      });
      const data = await response.json();
      if (user?.uid !== this.auth.user()?.uid || token !== activeLink) return false;
      if (!response.ok && response.status !== 401) throw new Error('Invitation unavailable');
      if (data.status === 'authorized' && user && idToken) {
        this.statusState.set('authorized');
        this.authorizedUid.set(user.uid);
        return true;
      }
      this.authorizedUid.set(null);
      if (data.status === 'pending' && typeof data.email === 'string') {
        this.email.set(data.email);
        this.statusState.set(
          user && user.email?.toLowerCase() !== data.email ? 'mismatch' : 'pending',
        );
      } else {
        this.statusState.set(Object.hasOwn(messages, data.status) ? data.status : 'invalid');
      }
    } catch {
      this.authorizedUid.set(null);
      this.statusState.set('unavailable');
    }
    return false;
  }
}
