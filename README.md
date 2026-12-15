# AccessFlow

**Real-Time Smart Visitor Management System**

**Live application:** [acessflow-7474b.web.app](https://acessflow-7474b.web.app)

AccessFlow replaces a paper visitor register with a shared workspace for visitors and security teams. Request a visit, review it, record arrival and departure, and keep its history synchronized through Firebase.

![AccessFlow administrator dashboard](docs/screenshots/admin-dashboard.png)

## Features

- Firebase email/password registration, Google sign-in, mandatory email verification, and separate visitor and administrator workspaces.
- The owner grants and revokes manager access in the app. Managers handle visits but cannot appoint other managers.
- Password recovery, optional remembered sessions, and Google linking from an existing verified password account.
- Recovery when an Auth account exists but its initial visitor-profile write failed.
- Visit requests with host, purpose and requested arrival time; optional contact and organisation.
- Live approval, rejection, cancellation, check-in and check-out with server audit timestamps.
- Visitor history with all, upcoming/active and previous views.
- Administrator search, date/status filters, occupancy, daily statistics and recent activity.
- CSV export of the currently filtered records, with spreadsheet formula protection.
- Profile settings show verified email, connected providers and the Google picture when available. Password changes require current credentials.
- Responsive tables, accessible labels, keyboard focus, reduced-motion support and loading/error/empty states.

The [final project overview](docs/FINAL_OVERVIEW.md) describes the original visitor workflow and its 14 December 2026 production verification. The [V2 engineering report](ACCESSFLOW_V2_REPORT.md) covers later changes. See the production identity setup below for the release gates for Google sign-in and authentication email delivery.

## Preview

All images come from the running application connected to the official local Firebase emulators, using fictional accounts and actual emulator records.

![AccessFlow landing page](docs/screenshots/landing.png)

See the [complete screenshot gallery and workflow walkthrough](docs/PREVIEW.md) for login, registration, both dashboards, request creation, request management, history, settings and mobile layouts.

The identity screens were captured in Edge against the Auth Emulator with fictional records. [Sign in](docs/screenshots/auth-login.png) · [Registration](docs/screenshots/auth-registration.png) · [Mobile verification](docs/screenshots/auth-verification-mobile.png) · [Password recovery](docs/screenshots/auth-reset.png)

## Technology and architecture

React 19, React Router, Vite, CSS, Lucide React, Firebase Authentication, Cloud Firestore and Firebase Hosting. Tests use Node's test runner, Firebase rules-unit-testing and Playwright. There is no separate application server, billing feature or paid integration.

```mermaid
flowchart LR
  Visitor[Visitor browser] --> App[React application]
  Security[Administrator browser] --> App
  Hosting[Firebase Hosting] --> App
  App --> Auth[Firebase Authentication]
  App --> Rules[Firestore Security Rules]
  Rules --> Profiles[users: identity and trusted roles]
  Rules --> Visits[visits: requests and audit timestamps]
  Visits --> Live[Real-time listeners]
  Live --> App
```

`AuthContext` follows the Firebase session and trusted profile. `Guard` controls navigation; Firestore rules independently enforce permissions. `VisitsContext` subscribes to authorized records. Status changes use transactions, while server timestamps record decisions, arrival and departure.

```text
src/components/   Shared navigation, status indicators, tables and action dialogs
src/context/      Authentication/profile and real-time visit subscriptions
src/pages/        Public pages, visitor/admin workspaces and profile settings
src/services/     Firebase profile writes and transactional visit operations
src/lib/          Firebase setup, IST dates, activity views, CSV and friendly errors
tests/            Security rules, browser workflows and pure utility checks
docs/             Actual screenshots and demonstration walkthrough
```

## Run the local demo

Prerequisites: Node.js 22.12+ (22.x) or 24.x, npm and Java 21+ for the Firestore emulator. Allow space for dependencies and emulator downloads. On PowerShell systems that block `npm.ps1`, use `npm.cmd` and `npx.cmd` in place of `npm` and `npx`.

1. Run `npm ci`.
2. Run `npm run emulators` and leave that terminal open.
3. Run `npm run seed:demo` in a second terminal. Save the generated local owner administrator password for this session only.
4. Run `npm run dev:demo` in a third terminal and open the printed URL.
5. Register a fictional visitor in one browser profile. Open the verification link printed by the Auth Emulator and select **Check verification** in AccessFlow. Sign in as the seeded, verified administrator in a separate browser profile. **Remember me** is needed if you want the same session in a separate tab.

The demo uses isolated project ID `demo-accessflow`, Auth at `127.0.0.1:9099`, Firestore at `127.0.0.1:8080` and emulator UI at `127.0.0.1:4000`. Records are ephemeral unless explicitly exported. Emulators stay on loopback; production builds never connect to them.

## Verify

Stop existing emulators before using the scripts, because they share ports.

```sh
npm ci
npm run lint
npm run build
npm test
npx playwright install chromium
npm run test:e2e
```

`npm test` runs utility and Firestore Rules tests. The browser suite uses the official local Firebase emulators for verified registration, Google provider simulation, account linking, verification and reset action-code handling, remembered sessions, password change, role isolation and the complete visitor workflow. The emulators do not contact Google accounts or deliver email. To use a local Chromium-based browser, set `PLAYWRIGHT_CHROMIUM_EXECUTABLE`. Set `ACCESSFLOW_SCREENSHOTS_DIR` to capture the browser screens.

The identity release passed lint, the production build, 13 utility tests, 25 Firestore Rules tests and 14 browser workflow stages. The browser runner counts 15 test entries including the parent suite. Production Google OAuth and email delivery still require configuration and verification on the hosted app.

See [TESTING.md](TESTING.md) for verified results and limitations.

## Set up a visit manager in the app

1. The staff member registers through normal AccessFlow signup, verifies their email, and signs in. They share their **Account ID** from **Profile & settings** privately with the site owner. They never share their password.
2. The owner signs in, opens **Staff access**, finds that exact Account ID, and verifies the displayed email matches the intended staff member before granting manager access.
3. The staff member uses **Visitor management** to approve or reject requests, check visitors in, and check them out with the same login. The owner can revoke manager access from **Staff access**. This does not delete the account or its visit history.

A trusted Firebase project operator enables owner access once during setup (below); staff members do not need Firebase Console access.

## Security and lifecycle

- Firestore requires the signed Firebase `email_verified` claim. The web app refreshes the ID token after verification. Roles come exclusively from trusted `users/{uid}` documents. Clients can create only their own visitor profile, and account holders can update their own display name.
- Link Google from **Profile & settings** after signing in to the existing verified password account. Linking keeps the same Firebase UID and visit history. If the Google credential already belongs to another UID, contact the owner. Account records are never merged by matching email addresses in the application.
- Visitors query only their own visits. Administrators can read all visit records. Anonymous reads/writes and client deletion are denied.
- Allowed transitions: pending → approved/rejected (administrator), pending → cancelled (owner), approved → checked in (administrator), checked in → checked out (administrator). Terminal records cannot be reactivated.
- Rules enforce field types/lengths, future scheduled dates, immutable visitor details, server timestamps and permitted lifecycle changes. Transactions prevent conflicting status changes.
- User strings render as React text. CSV cells are quoted and formula prefixes are neutralized before download.
- All entered/displayed visit times and daily statistics use Asia/Kolkata. Requests today use scheduled dates; completed today uses actual checkout dates.
- Only an authenticated, email-verified administrator with a protected `staffOwners/{uid}` marker can look up an exact account ID or change another non-owner profile's role. Profiles cannot be listed, and browser clients cannot add or remove owner markers.
- Firebase Web SDK configuration is public application configuration, not an administrator credential. `.env.local`, local credentials and debug logs are excluded from Git.

## Limits and future work

The administrator listener reads authorized visits to calculate live statistics and activity. The archive offers bounded pagination. Aggregated counts, longer-term quota monitoring and abuse controls are still needed before a large rollout. CSV exports contain authorized records and should be handled accordingly.

The Google experience uses Firebase's account-selection popup. On a browser that blocks the popup, allow pop-ups for the AccessFlow origin and try again. Test on supported phones before broad release. Chrome desktop and mobile emulation do not cover every browser and device.

The original implementation brief is retained in [SPECIFICATION.md](SPECIFICATION.md).

## Production identity setup and deployment

The committed `.env.production` contains only public Firebase Web SDK configuration for `acessflow-7474b`; Vite uses it for production builds. Administrator passwords, Google OAuth tokens and service-account credentials are not included. Local `.env.local` overrides must target the same intended project before rebuilding.

1. Open [Authentication in Firebase Console](https://console.firebase.google.com/project/acessflow-7474b/authentication). Keep the project on **Spark** with billing disabled. Under **Sign-in method**, keep **Email/Password** enabled, enable **Google**, select an approved support email, and use `AccessFlow` as the public-facing project name. Keep one account per email. Existing administrator roles stay attached to their original Firebase UID. [Google provider setup](https://firebase.google.com/docs/auth/web/google-signin)
2. Under **Settings → Authorized domains**, confirm `acessflow-7474b.web.app` and `acessflow-7474b.firebaseapp.com`. Under **Password policy**, set **Require** with a minimum length of 12 and a maximum of 128 for new passwords. Verify email enumeration protection under **User actions** where available. Review Firebase Auth quotas and abuse settings for the Spark project. [Firebase password security settings](https://firebase.google.com/docs/auth/web/password-auth)
3. Under **Templates**, review **Email address verification** and **Password reset**. Set the sender name to `AccessFlow` where supported and set the custom action URL for both templates to `https://acessflow-7474b.web.app/auth/action`. Keep the Firebase-generated action link and any required placeholders. The app validates Firebase codes and uses its own fixed continuations. Check that the two templates show the intended sender and organization branding. [Custom email actions](https://firebase.google.com/docs/auth/custom-email-handler)
4. Ask each existing administrator to confirm email verification before rollout. Keep all Firebase Auth users, `users/{uid}` documents and visit records. For the existing owner, verify the Auth UID matches the `users/{uid}` profile with `role: "admin"`. Through a trusted project operator, add a `staffOwners/{uid}` document with that exact UID (not an auto ID) and a `createdAt` timestamp. This is a one-time bootstrap; never add markers for regular managers. Public registration and Google sign-in default to visitor. The owner adds subsequent managers from **Staff access**.
5. Complete validation and sign into the CLI with project deployment access. Keep `VITE_USE_FIREBASE_EMULATORS` unset for live builds. Use the [V2 release and rollback procedure](ACCESSFLOW_V2_REPORT.md), since production may still be on the pre-V2 schema and Firestore rules. Deploy the index first, confirm it is ready, then release the paired Rules and Hosting build.

```sh
npx firebase login --reauth
npx firebase projects:list
npm run lint
npm test
npm run test:e2e
npm run build
npx firebase deploy --project acessflow-7474b --only firestore:indexes
# Confirm the archive index is ready in Firestore before deploying the app.
npx firebase deploy --project acessflow-7474b --only firestore:rules,hosting
```

Verify production with controlled email and Google test accounts. Confirm a real verification email arrives, an unverified user is denied, verification unlocks the workspace, and a real password reset email works for a subsequent sign-in. Check Google account selection, linking and retained visits, and repeat sign-out and protected deep links. Use the Google provider and email templates from the console procedure above. The original release receipt in [DEPLOYMENT.md](DEPLOYMENT.md) does not verify the new identity flows.
