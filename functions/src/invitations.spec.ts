import { Timestamp } from 'firebase-admin/firestore';
import { it, expect } from 'vitest';
import { accessFor } from './invitations';

const invitation = {
  status: 'pending' as const,
  email: 'guest@example.com',
  expiresAt: Timestamp.fromMillis(2000),
  claimedBy: null,
};
const user = { uid: 'guest', email: 'Guest@example.com', verified: true, reviewer: false };

it('requires a matching verified email and honors the claimed user ID', () => {
  expect(accessFor(invitation, undefined, 1000)).toBe('pending');
  expect(accessFor(invitation, user, 1000)).toBe('authorized');
  expect(accessFor(invitation, { ...user, verified: false }, 1000)).toBe('mismatch');
  expect(accessFor(invitation, { ...user, email: 'other@example.com' }, 1000)).toBe('mismatch');
  expect(accessFor({ ...invitation, claimedBy: 'someone-else' }, user, 1000)).toBe('mismatch');
});
it('blocks expired, missing and revoked links', () => {
  expect(accessFor(invitation, user, 2000)).toBe('expired');
  expect(accessFor(undefined, user, 1000)).toBe('invalid');
  expect(accessFor({ ...invitation, status: 'revoked' }, user, 1000)).toBe('invalid');
});
it.each(['processing', 'uncertain', 'completed'] as const)('keeps %s links locked', (status) => {
  expect(accessFor({ ...invitation, status }, user, 1000)).toBe(status);
});
