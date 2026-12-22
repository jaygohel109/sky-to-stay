import { createHash, randomBytes } from 'node:crypto';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import type { UpstreamOutcome } from './upstream';

export interface Traveler {
  uid: string;
  email?: string;
  verified: boolean;
  reviewer: boolean;
}

export type Access =
  | 'required'
  | 'invalid'
  | 'expired'
  | 'mismatch'
  | 'completed'
  | 'processing'
  | 'uncertain'
  | 'pending'
  | 'authorized';
interface Invitation {
  email: string;
  expiresAt: Timestamp;
  status: 'pending' | 'processing' | 'completed' | 'uncertain' | 'revoked';
  claimedBy: string | null;
}

const collection = () => getFirestore().collection('flightInvitations');
const digest = (token: string) => createHash('sha256').update(token).digest('hex');

export async function issueInvitation(
  email: string,
  days: number,
  name?: string,
  reservation?: string,
  create: (id: string, fields: Record<string, string | Date | null>) => Promise<unknown> = (
    id,
    fields,
  ) => collection().doc(id).create(fields),
) {
  email = email.trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 254)
    throw new Error('Enter a valid email address.');
  if (!Number.isInteger(days) || days < 1 || days > 365) throw new Error('Use 1–365 whole days.');
  const token = randomBytes(32).toString('base64url');
  const expiresAt = Timestamp.fromMillis(Date.now() + days * 86400000);
  const id = digest(token);
  await create(id, {
    email,
    expiresAt: expiresAt.toDate(),
    createdAt: new Date(),
    status: 'pending',
    claimedBy: null,
    name: name ?? null,
    reservation: reservation ?? null,
  });
  return { token, id, expiresAt: expiresAt.toDate() };
}

export function accessFor(
  invite: Invitation | undefined,
  user?: Traveler,
  now = Date.now(),
): Access {
  if (!invite || invite.status === 'revoked') return 'invalid';
  if (invite.expiresAt.toMillis() <= now) return 'expired';
  if (
    user &&
    (!user.verified ||
      user.email?.trim().toLowerCase() !== invite.email ||
      (invite.claimedBy && invite.claimedBy !== user.uid))
  )
    return 'mismatch';
  if (invite.status !== 'pending') return invite.status;
  return user ? 'authorized' : 'pending';
}

function reference(token: unknown) {
  if (typeof token !== 'string' || !/^[\w-]{43}$/.test(token)) return null;
  return collection().doc(digest(token));
}

// Preview only discloses the address needed for the locked sign-in field.
// A verified account claims the invitation before the form is displayed.
export async function checkInvitation(token: unknown, user?: Traveler) {
  const ref = reference(token);
  if (!ref) return { status: 'invalid' };
  return getFirestore().runTransaction(async (tx) => {
    const invite = (await tx.get(ref)).data() as Invitation | undefined;
    const status = accessFor(invite, user);
    if (status === 'authorized' && user && !invite?.claimedBy)
      tx.update(ref, { claimedBy: user.uid });
    return status === 'pending' ? { status, email: invite?.email } : { status };
  });
}

export type Reservation =
  { ok: false; status: Access } | { ok: true; finish: (result: UpstreamOutcome) => Promise<void> };

// Never send the upstream POST inside a transaction. Firestore can retry the callback.
export async function reserveInvitation(token: unknown, user: Traveler): Promise<Reservation> {
  if (token === undefined && (user.verified || user.reviewer))
    return { ok: true, finish: async () => undefined };
  const ref = reference(token);
  if (!ref) return { ok: false, status: token ? 'invalid' : 'required' };
  const status = await getFirestore().runTransaction(async (tx) => {
    const invite = (await tx.get(ref)).data() as Invitation | undefined;
    const access = accessFor(invite, user);
    if (access === 'authorized')
      tx.update(ref, { status: 'processing', claimedBy: user.uid, startedAt: Timestamp.now() });
    return access;
  });
  if (status !== 'authorized') return { ok: false, status };
  return {
    ok: true,
    async finish(result) {
      const next =
        result.kind === 'accepted'
          ? 'completed'
          : result.kind === 'rejected' || (result.kind === 'unavailable' && result.status === 429)
            ? 'pending'
            : 'uncertain';
      await getFirestore().runTransaction(async (tx) => {
        const current = await tx.get(ref);
        if (current.get('status') !== 'processing' || current.get('claimedBy') !== user.uid) return;
        tx.update(ref, {
          status: next,
          ...(next === 'completed' ? { submittedAt: Timestamp.now() } : {}),
        });
      });
    },
  };
}
