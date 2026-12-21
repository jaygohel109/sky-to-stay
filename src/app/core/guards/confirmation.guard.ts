import { inject } from '@angular/core';
import { Router, type CanActivateFn } from '@angular/router';

import { SubmissionStateService } from '../services/submission-state.service';
import { DEFAULT_SIGNED_IN_PATH } from './auth.guards';

/** The confirmation screen is only reachable right after a successful submission. */
export const confirmationGuard: CanActivateFn = () => {
  const submissions = inject(SubmissionStateService);
  return submissions.confirmed() ? true : inject(Router).parseUrl(DEFAULT_SIGNED_IN_PATH);
};
