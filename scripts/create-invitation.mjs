import { parseArgs } from 'node:util';
import { createRequire } from 'node:module';
const require = createRequire(new URL('../functions/package.json', import.meta.url));
const { initializeApp, deleteApp } = require('firebase-admin/app');
const { issueInvitation } = require('./lib/invitations.js');
const { values } = parseArgs({
  options: {
    email: { type: 'string' },
    days: { type: 'string', default: '7' },
    name: { type: 'string' },
    reservation: { type: 'string' },
    local: { type: 'boolean' },
    'firebase-cli': { type: 'boolean' },
  },
});
if (!values.email)
  throw new Error('Usage: npm run invite -- --email traveler@example.com [--local] [--days 7]');
const useCli = values['firebase-cli'];
if (values.local && useCli) throw new Error('Choose either --local or --firebase-cli.');
// Opt in explicitly. Keep CLI-specific APIs isolated from the deployed functions.
async function createWithCli(id, data) {
  const auth = require('firebase-tools/lib/auth');
  const { Client } = require('firebase-tools/lib/apiv2');
  const { encodeFirestoreValue } = require('firebase-tools/lib/firestore/encodeFirestoreValue');
  const account = auth.getProjectDefaultAccount(process.cwd());
  if (!account) throw new Error('Sign in with npx firebase login first.');
  auth.setActiveAccount({}, account);
  const client = new Client({ urlPrefix: 'https://firestore.googleapis.com', auth: true });
  await client.post(
    '/v1/projects/sky-to-stay-jg/databases/(default)/documents/flightInvitations',
    { fields: encodeFirestoreValue(data) },
    { queryParams: { documentId: id }, skipLog: { body: true, response: true } },
  );
}
if (values.local) {
  const host = process.env.FIRESTORE_EMULATOR_HOST ?? '127.0.0.1:8080';
  if (!/^(localhost|127\.0\.0\.1):\d+$/.test(host))
    throw new Error('Expected a local Firestore emulator.');
  process.env.FIRESTORE_EMULATOR_HOST = host;
} else if (process.env.FIRESTORE_EMULATOR_HOST)
  throw new Error('Pass --local for emulator invitations.');
const app = initializeApp({ projectId: values.local ? 'demo-sky-to-stay' : 'sky-to-stay-jg' });
try {
  const issued = await issueInvitation(
    values.email,
    Number(values.days),
    values.name,
    values.reservation,
    useCli ? createWithCli : undefined,
  );
  const origin = values.local ? 'http://localhost:4200' : 'https://sky-to-stay-jg.web.app';
  console.log('Invitation ID', issued.id);
  console.log('Expires', issued.expiresAt.toISOString());
  console.log(origin + '/invite#' + issued.token);
} catch (error) {
  if (!/invalid_grant/.test(error.message)) throw error;
  console.error(
    useCli
      ? 'Refresh your login with npx firebase login --reauth, then try again.'
      : 'Google Application Default Credentials were rejected. Retry with --firebase-cli to use your Firebase login, or run gcloud auth application-default login.',
  );
  process.exitCode = 1;
} finally {
  await deleteApp(app);
}
