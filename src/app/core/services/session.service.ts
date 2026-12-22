import { InvitationService } from './invitation.service';
import { inject, Injectable } from '@angular/core';
import { Router } from '@angular/router';

import { AuthService } from '../auth/auth.service';
import { SubmissionStateService } from './submission-state.service';

/** Ends the traveler's session and clears everything held for it in this tab. */
@Injectable({ providedIn: 'root' })
export class SessionService {
  private readonly invite = inject(InvitationService);
  private readonly auth = inject(AuthService);
  private readonly submissions = inject(SubmissionStateService);
  private readonly router = inject(Router);

  async signOut(): Promise<void> {
    this.submissions.clear();
    await this.auth.signOut();
    this.invite.clear();
    await this.router.navigateByUrl('/login');
  }
}
