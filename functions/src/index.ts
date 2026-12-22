import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import * as logger from 'firebase-functions/logger';
import { defineSecret, defineString } from 'firebase-functions/params';
import { onRequest } from 'firebase-functions/v2/https';

import { createFlightInfoHandler } from './flight-info-handler';
import { assertSafeUpstreamUrl, sendToUpstream } from './upstream';

initializeApp();

/** Stored in Google Cloud Secret Manager; never shipped to the browser. */
const monsterApiToken = defineSecret('MONSTER_API_TOKEN');
/** Non-secret configuration, supplied through functions/.env files. */
const monsterApiUrl = defineString('MONSTER_API_URL');
const monsterCandidateName = defineString('MONSTER_CANDIDATE_NAME');

/** Must stay below the function timeout so the client always receives a response. */
const UPSTREAM_TIMEOUT_MS = 15_000;

const handler = createFlightInfoHandler({
  verifyIdToken: async (idToken) => {
    // checkRevoked rejects tokens belonging to disabled users or revoked sessions.
    const decoded = await getAuth().verifyIdToken(idToken, true);
    return {
      uid: decoded.uid,
      canSubmit: decoded.email_verified === true || decoded['challengeReviewer'] === true,
    };
  },
  forward: (payload) => {
    const url = monsterApiUrl.value();
    assertSafeUpstreamUrl(url);
    return sendToUpstream(payload, {
      url,
      token: monsterApiToken.value(),
      candidate: monsterCandidateName.value(),
      timeoutMs: UPSTREAM_TIMEOUT_MS,
    });
  },
  logger,
});

/**
 * Authenticated proxy for flight arrival submissions. Served same-origin through the
 * Firebase Hosting rewrite at /api/flight-info, so CORS is disabled. Invocation is public
 * at the IAM layer because every request is authenticated with a Firebase ID token instead.
 */
export const flightInfo = onRequest(
  {
    region: 'us-central1',
    secrets: [monsterApiToken],
    cors: false,
    invoker: 'public',
    timeoutSeconds: 30,
    memory: '256MiB',
    maxInstances: 10,
  },
  handler,
);
