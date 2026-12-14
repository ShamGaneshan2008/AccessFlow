# AccessFlow

**Real-Time Smart Visitor Management System**

AccessFlow replaces a paper visitor register with a shared workspace for visitors and security teams. Request a visit, review it, record arrival and departure, and keep its history synchronized through Firebase.

![AccessFlow administrator dashboard](docs/screenshots/admin-dashboard.png)

## Features

- Email/password registration and sign-in with separate visitor and administrator workspaces.
- Recovery when an Auth account exists but its initial visitor-profile write failed.
- Visit requests with host, purpose and requested arrival time; optional contact and organisation.
- Live approval, rejection, cancellation, check-in and check-out with server audit timestamps.
- Visitor history with all, upcoming/active and previous views.
- Administrator search, date/status filters, occupancy, daily statistics and recent activity.
- CSV export of the currently filtered records, with spreadsheet formula protection.
- Profile/settings for both roles; users can update their name without changing their access role.
- Responsive tables, accessible labels, keyboard focus, reduced-motion support and loading/error/empty states.

The [final project overview](docs/FINAL_OVERVIEW.md) summarizes the delivered experience, pages, security model and verified results. Firebase configuration and live deployment are reserved for the project owner as the final manual step; the application has been verified locally using official emulators.

## Preview

All images come from the running application connected to the official local Firebase emulators, using fictional accounts and actual emulator records.

![AccessFlow landing page](docs/screenshots/landing.png)

See the [complete screenshot gallery and workflow walkthrough](docs/PREVIEW.md) for login, registration, both dashboards, request creation, request management, history, settings and mobile layouts.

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
3. Run `npm run seed:demo` in a second terminal. Save the generated local administrator password for this session only.
4. Run `npm run dev:demo` in a third terminal and open the printed URL.
5. Register a fictional visitor in one browser profile. Sign in as the seeded administrator in a separate browser profile/private window.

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

`npm test` runs utility tests followed by security-rule tests. Browser tests use the real local Auth/Firestore emulators and cover registration recovery, profile editing, the full visit lifecycle, live updates, record isolation, filtering, downloads and responsive layouts. If using installed Chrome/Chromium, set `PLAYWRIGHT_CHROMIUM_EXECUTABLE` to its executable path. Set `ACCESSFLOW_SCREENSHOTS_DIR=docs/screenshots` to regenerate the gallery during the browser suite; PowerShell syntax is in [docs/PREVIEW.md](docs/PREVIEW.md).

See [TESTING.md](TESTING.md) for verified results and limitations.

## Security and lifecycle

- Roles come from trusted `users/{uid}` documents. Clients can create only their own visitor profile and update only their own display name; they cannot change role, email or creation time.
- Visitors query only their own visits. Administrators can read all visit records. Anonymous reads/writes and client deletion are denied.
- Allowed transitions: pending → approved/rejected (administrator), pending → cancelled (owner), approved → checked in (administrator), checked in → checked out (administrator). Terminal records cannot be reactivated.
- Rules enforce field types/lengths, future scheduled dates, immutable visitor details, server timestamps and permitted lifecycle changes. Transactions prevent conflicting status changes.
- User strings render as React text. CSV cells are quoted and formula prefixes are neutralized before download.
- All entered/displayed visit times and daily statistics use Asia/Kolkata. Requests today use scheduled dates; completed today uses actual checkout dates.
- Firebase Web SDK configuration is public application configuration, not an administrator credential. `.env.local`, local credentials and debug logs are excluded from Git.

## Limits and future work

The administrator listener reads all authorized visits to calculate statistics and activity. This suits a small demonstration; pagination, aggregated counts, retention policies, quota monitoring and abuse controls are needed before collecting real visitor data at scale. CSV exports contain the authorized records and should be handled accordingly.

Email/password changes, digital passes/QR codes, notifications, multi-site tenancy and analytics charts are future enhancements. Check-in/out and historical records are deliberately combined in visitor management. Tests use Chromium desktop/mobile viewports rather than every browser or physical device. The project owner will complete Firebase configuration and live deployment as the final manual step.

The original implementation brief is retained in [SPECIFICATION.md](SPECIFICATION.md).

## Final manual step: Firebase configuration and deployment

1. Select the dedicated Firebase **Spark** project. Do not enable billing.
2. Enable Email/Password in Authentication and create the default Firestore database in production mode. Choose the data region deliberately.
3. Copy `.env.example` to `.env.local` and fill in the Firebase Web app configuration. Keep `VITE_USE_FIREBASE_EMULATORS` unset for live use. Never put service-account keys in the frontend.
4. Provision the first administrator using the Firebase console: create an Auth account, then create `users/{uid}` with `displayName`, `email`, `role: "admin"` and a `createdAt` timestamp. The public registration page creates visitors only.
5. Authenticate and deploy to the same project ID as `VITE_FIREBASE_PROJECT_ID`:

```sh
npx firebase login --reauth
npm run build
npx firebase deploy --project YOUR_ACTUAL_PROJECT_ID --only firestore:rules,firestore:indexes,hosting
```

Do not run `firebase init`; the repository already includes rules, indexes, SPA rewrites and Hosting headers. Before deploying, verify the intended Hosting site if the project contains other applications. After deployment, verify the CLI-reported URL, refresh a protected deep link, and complete a fictional visitor request through checkout. Detailed remaining authorization steps are in [DEPLOYMENT.md](DEPLOYMENT.md).
