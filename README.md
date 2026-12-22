<p align="center">
  <img src="public/favicon.svg" width="72" height="72" alt="Sky to Stay logo" />
</p>

<h1 align="center">Sky to Stay</h1>
<p align="center"><em>From runway to resort.</em></p>
<p align="center">A secure flight-arrival check-in for Monster Reservations Group travelers.</p>

---

## Try the app

[Firebase Hosting](https://sky-to-stay-jg.web.app) · [Run locally](#local-setup)

Travelers open the site directly or follow a personal invitation link, sign in with Google or create an email/password account, enter their flight details, review them, and submit. A confirmation page shows what was received. If the request fails, the form keeps their entries. A timeout means delivery is uncertain, so the app never retries automatically.

Review credentials are shared privately. The hosted app targets the real challenge API. Use the local setup for repeatable tests with fictional data.

| Desktop                                                        | Mobile                                                                  |
| -------------------------------------------------------------- | ----------------------------------------------------------------------- |
| ![Sign in](docs/screenshots/desktop-login.jpg)                 | ![Sign in on mobile](docs/screenshots/mobile-login.jpg)                 |
| ![Flight details](docs/screenshots/desktop-flight-details.png) | ![Flight details on mobile](docs/screenshots/mobile-flight-details.png) |
| ![Review](docs/screenshots/desktop-review.png)                 | ![Review on mobile](docs/screenshots/mobile-review.png)                 |
| ![Confirmation](docs/screenshots/desktop-confirmation.png)     | ![Confirmation on mobile](docs/screenshots/mobile-confirmation.png)     |

<details>
<summary>Account creation and arrival date and time pickers</summary>

| Desktop                                                | Mobile                                                          |
| ------------------------------------------------------ | --------------------------------------------------------------- |
| ![Create account](docs/screenshots/desktop-signup.jpg) | ![Create account on mobile](docs/screenshots/mobile-signup.jpg) |
| ![Arrival date](docs/screenshots/desktop-date.png)     | ![Arrival date on mobile](docs/screenshots/mobile-date.png)     |
| ![Arrival time](docs/screenshots/desktop-time.png)     | ![Arrival time on mobile](docs/screenshots/mobile-time.png)     |

</details>

_Screenshots were captured from the app running locally against the Firebase emulators, with a fictional demo traveler._

## How it works

- Angular 21 uses standalone components, signals, typed reactive forms, Tailwind CSS, Lato and Montserrat. Route guards wait for Firebase Authentication before opening the form or confirmation page.
- Firebase Hosting routes `POST /api/flight-info` to a Node.js 24 Cloud Function. It verifies the Firebase ID token, validates the fields and sends the request to Monster with the candidate name and the token from Secret Manager.
- The payload contains `airline`, `arrivalDate` (YYYY-MM-DD), `arrivalTime` (HH:mm), `flightNumber`, numeric `numOfGuests` and optional nonblank `comments`. The app assumes 1–20 guests, a two-year booking window and up to 500 characters of comments.
- An upstream 2xx response counts as success. A manual request to the real endpoint returned HTTP 200 with the body `true`; the app doesn't depend on the body. The app keeps the confirmation in memory. It blocks repeated clicks during submission, but the upstream contract provides no idempotency key.

## Access and secure invitations

**Reviewers** can sign in at the home page with the supplied credentials. Only an administrator can grant the `challengeReviewer` custom claim. Reviewers can submit repeatedly without using a customer invitation. A fictional demo mailbox cannot receive reset links.

**Direct access** allows any verified traveler to sign in or register without an invitation. Direct submissions do not claim or consume a reservation invitation. The one-submission restriction applies per invitation, not per customer.

**Invited travelers** open the link from their reservation email. Use Google with the same email, sign in with a password, or choose **Create account**. For a new account, open the Firebase verification email and return to the original tab to choose **I verified my email**. If the tab is closed, reopen the original invitation.

### Issue a link

Run from the project root after installing dependencies. Local links use the running Firestore emulator. For live links, use a trusted terminal and an account with Firestore document creation permission. By default the script uses Google Application Default Credentials. Pass `--firebase-cli` to use the project’s signed-in Firebase CLI account instead.

```bash
npm run invite -- --local --email guest@example.com
npm run invite -- --firebase-cli --email guest@example.com --days 7 --reservation MRG10245
```

Replace the example address with the intended recipient. Share the printed link privately with that person. The script doesn't send mail. Name (`--name`), reservation and days are optional. Links expire in seven days by default. Each run creates a separate invitation, even for the same reservation.

- The URL fragment is removed before routing. The token stays in the current tab's session storage until sign-out or tab closure. A valid pending link reveals the email in a locked field, so treat links as confidential.
- Firestore holds the token hash as the document ID in `flightInvitations`. It stores the email and invitation state, never the submitted flight details. The server checks the verified email and binds the first authorized account ID. It rechecks authorization and atomically reserves the invitation before forwarding a POST.
- To revoke a pending invitation, set its `status` to `revoked` in the Firebase console using its printed ID. Expiration blocks use but does not delete records. Retain records only as long as needed.
- An accepted submission marks the invitation `completed`. A validation rejection or rate limit allows a retry. If delivery is uncertain or processing stalls, reconcile with the reservation team before issuing another invitation. The external API has no idempotency key.

## Local setup

### Prerequisites

- **Node.js 24 LTS** (recommended) or newer. The project was developed on Node 25.7 and CI uses Node 24.
- **npm 11**
- **Java 25+** for the Firebase Emulator Suite
- No global installs are needed. `firebase-tools` and the Angular CLI are project dev dependencies (use `npx firebase …` and `npx ng …`).

### Install and run against the emulators (no Firebase account needed)

```bash
npm run ci:install          # npm ci for the app and the functions package

# Terminal 1: mock Monster API (keeps local testing away from the real endpoint)
npm run mock:upstream

# Terminal 2: Auth, Firestore and Functions emulators, using the offline demo-sky-to-stay project
npm run emulators

# Terminal 3: create a verified local traveler (prints a random password unless SEED_PASSWORD is set)
npm run seed:emulator

# Terminal 3: Angular dev server; /api/flight-info is proxied to the Functions emulator
npm start                   # http://localhost:4200
```

- The Emulator UI is at http://127.0.0.1:4000. Password-reset links appear in the Auth emulator logs.
- **Continue with Google** opens the emulator's fake Google account picker.
- The functions emulator needs a `functions/.secret.local` file. The `emulators` and `e2e` scripts create it from `functions/.secret.local.example` (placeholder value only) when it's missing.

## Checks

```bash
npm run format:check
npm run lint
npm run typecheck
npm run test:all
npm run build
npx playwright install chromium
npm run e2e
```

Stop any running local emulators before starting the end-to-end suite. Playwright starts its own services and checks authentication, flight submission, error handling, accessibility and responsive layouts against the mock API.

## Automatic Hosting deployments

After setup, pushes to `main` in `jaygohel109/sky-to-stay` publish the Angular app to [Firebase Hosting](https://sky-to-stay-jg.web.app) after quality checks and browser tests pass. Pull requests run checks only. Cloud Functions still require a manual deployment.

The deploy job uses Google Cloud Workload Identity Federation. Its dedicated service account has Firebase Hosting permissions, and the provider trusts pushes to this repository’s `main` branch from the CI workflow. GitHub stores no service account key or Monster token.

Check **Actions → CI → Deploy Firebase Hosting** for the release status. The support number on the demo site is fictional.

## Manual deployment

The configured Firebase project is `sky-to-stay-jg`. Deploying Functions requires billing. For another project, update `.firebaserc` and the public Firebase web configuration in `src/environments/environment.ts`.

1. Enable Google and email/password sign-in in Firebase Authentication and authorize the hosting domain.
2. Create a dedicated reviewer account, assign the boolean custom claim `challengeReviewer: true` with the Admin SDK, and share credentials privately.
3. Copy `functions/.env.example` to `functions/.env` if missing. Verify the endpoint and candidate name in `functions/.env`. Set the token through the CLI prompt on first setup.
4. Create the default Firestore database. These rules deny all client reads and writes, so review them before using a project with existing collections. Grant the Functions runtime account permission to read and update invitations. Deploy the rules, both functions and the site.

```bash
npx firebase login
npx firebase functions:secrets:set MONSTER_API_TOKEN
npx firebase deploy --only firestore:rules,functions,hosting
```

In a fresh browser session, open `/flight-details` and confirm redirection to login. Test each provider, sign out, and confirm the form is protected again.

## Image credits

Hero photograph: [Turquoise water beach with palm trees, Cozumel, Mexico](https://unsplash.com/photos/Ox_6M68VqfQ) by [Fallon Michael](https://unsplash.com/@fallonmichaeltx), used under the [Unsplash License](https://unsplash.com/license). Stored locally as resized WebP so the app has no runtime dependency on external image URLs. The brand mark, favicon and app icons are original.

## Developer

Built by **Jay Gohel** for **Monster Reservations Group**. Licensed under the terms in [LICENSE](LICENSE).
