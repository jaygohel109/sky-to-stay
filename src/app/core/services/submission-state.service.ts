import { computed, inject, Injectable, signal } from '@angular/core';

import { AuthService } from '../auth/auth.service';
import type { ConfirmedSubmission, FlightInfoPayload } from '../models/flight-info.models';

const RECEIPT_STORAGE_KEY = 'sky-to-stay.submission-receipt';

/** Stored for the browser tab only. Contains no travel details. */
interface SubmissionReceipt {
  uid: string;
  submittedAt: string;
}

/**
 * Tracks successful submissions.
 *
 * Flight details are kept in memory only, for the confirmation screen, and disappear on refresh
 * or sign-out. A minimal receipt (user id and time — no travel details) is kept in
 * sessionStorage so the form can mention an earlier submission in the same tab. It is a
 * courtesy notice, not server-side duplicate protection.
 */
@Injectable({ providedIn: 'root' })
export class SubmissionStateService {
  private readonly auth = inject(AuthService);
  private readonly confirmedState = signal<ConfirmedSubmission | null>(null);
  private readonly receipt = signal<SubmissionReceipt | null>(readReceipt());

  readonly confirmed = this.confirmedState.asReadonly();

  readonly previousSubmissionAt = computed(() => {
    const receipt = this.receipt();
    const uid = this.auth.user()?.uid;
    return receipt && receipt.uid === uid ? new Date(receipt.submittedAt) : null;
  });

  recordSuccess(details: FlightInfoPayload, submittedAt = new Date()): void {
    this.confirmedState.set({ details, submittedAt });
    const uid = this.auth.user()?.uid;
    if (uid) {
      const receipt: SubmissionReceipt = { uid, submittedAt: submittedAt.toISOString() };
      this.receipt.set(receipt);
      writeReceipt(receipt);
    }
  }

  clear(): void {
    this.confirmedState.set(null);
    this.receipt.set(null);
    writeReceipt(null);
  }
}

function readReceipt(): SubmissionReceipt | null {
  try {
    const parsed: unknown = JSON.parse(sessionStorage.getItem(RECEIPT_STORAGE_KEY) ?? 'null');
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      typeof (parsed as SubmissionReceipt).uid === 'string' &&
      !Number.isNaN(Date.parse((parsed as SubmissionReceipt).submittedAt))
    ) {
      return parsed as SubmissionReceipt;
    }
  } catch {
    // Storage can be unavailable (privacy modes) or contain malformed data; both are non-fatal.
  }
  return null;
}

function writeReceipt(receipt: SubmissionReceipt | null): void {
  try {
    if (receipt) {
      sessionStorage.setItem(RECEIPT_STORAGE_KEY, JSON.stringify(receipt));
    } else {
      sessionStorage.removeItem(RECEIPT_STORAGE_KEY);
    }
  } catch {
    // Non-fatal: the receipt is only a courtesy notice.
  }
}
