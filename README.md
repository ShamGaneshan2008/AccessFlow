# AccessFlow

A visitor management app for offices, colleges and facilities. Visitors request and track a visit. Security staff approve or reject requests and record arrival and departure. React, Firebase Authentication, Cloud Firestore and Firebase Hosting. No separate application server, billing feature or third-party API.

## Run the full demo locally

Prerequisites: Node.js 22.12+ (22.x) or 24.x, npm, Java 21+ for the Firestore emulator. Use three terminals at the repository root. The emulator downloads its binaries on first launch.

1. Run `npm ci`, then `npm run emulators`. Leave that terminal open.
2. Run `npm run seed:demo` in a second terminal. It creates a real local Auth account and corresponding admin document. Save the generated password for this session only. Never reuse these credentials elsewhere.
3. Run `npm run dev:demo` and open the printed localhost URL.
4. Register a fictional visitor in one browser profile. Sign in as the seeded admin in a separate profile or private window. Submit a visit, approve it, check the visitor in and out. Observe the status updates in both sessions without reloading. Use fictional names and contact details.

The demo uses the official Auth and Firestore emulators with isolated project ID `demo-accessflow`; no Google account, external Firebase project, or fake app data is used. The emulator UI is at http://127.0.0.1:4000. Data is ephemeral unless you explicitly export/import it. Keep emulators on loopback; they are not hardened public services.

## Configure a real Firebase project

1. In the [Firebase console](https://console.firebase.google.com/), create or select the intended **Spark** project. Do not link a billing account. Add a Web app.
2. Enable **Email/Password** in Authentication. Create the default Firestore database in production mode. Choose your data region carefully; it determines where visitor records are stored.
3. Copy `.env.example` to `.env.local` (PowerShell: `Copy-Item .env.example .env.local`). Fill in the Web app config from the console. Do not set `VITE_USE_FIREBASE_EMULATORS` in the live environment. The Web SDK settings are not admin credentials; never put a service-account key in the app or this repository.
4. For the first administrator, add an email/password account in the Firebase Authentication console, copy its UID, and use the Firestore console to create `users/{uid}` with `displayName` (string), `email` (string), `role` (string, `admin`), and `createdAt` (timestamp). Use a unique account and password. Do not register via the public page first. Only trusted project operators should provision admins. Removing the role from the document removes the user's authorization on subsequent Firestore requests.
5. Run `npm run dev` to connect the app to that Firebase project once its rules and indexes are deployed. For local testing with live Auth, authorize the development domain in Firebase Auth if necessary; do not add unrelated domains.

## Deploy to Firebase Hosting

```sh
npx firebase login
npm run build
npx firebase deploy --project YOUR_PROJECT_ID --only firestore:rules,firestore:indexes,hosting
```

Use the same project ID as `VITE_FIREBASE_PROJECT_ID`. The project must already exist; do not run `firebase init` in this repository. Hosting serves `dist/` and rewrites application deep links to `index.html`. Before inviting anyone, check the CLI result, sign in via the reported Hosting URL, refresh a protected deep link, and run through a synthetic visitor request. If the project hosts another app, verify that this is the correct Hosting site before deploying. This repository does not deploy automatically.

For a local Hosting rewrite check, run `npm run build` and start the Hosting emulator with `npm run emulators`. Open http://127.0.0.1:5000/visitor/history. Without a live configuration, the page shows the setup message instead of an HTTP 404. Use `npm run dev:demo` for the full local Auth and Firestore workflow; production builds do not connect to emulators.

## Verify

```sh
npm ci
npm run lint
npm run build
npm test
npx playwright install chromium
npm run test:e2e
```

Stop running emulators before launching tests, since the test scripts use the same ports. If Chromium is installed separately, set `PLAYWRIGHT_CHROMIUM_EXECUTABLE` to its path. Browser tests provision synthetic accounts against the local Auth emulator and run the real UI against Firestore. Rule tests exercise permitted lifecycle transitions and denied anonymous, cross-user and unauthorized operations. See TESTING.md for results from this delivery.

## Authorization and scope

- `users/{uid}` is trusted for roles. Clients may create only their own visitor profile; the admin role is not a sign-up option.
- Visitors query only visits where `visitorId` matches their own UID. Firestore rules enforce ownership independently of routes or UI.
- The only transitions are pending → approved / rejected (admin) or cancelled (visitor); approved → checked in (admin); checked in → checked out (admin). Transactions and rules protect audit fields and prevent out-of-order changes. Clients cannot delete records.
- Dates shown and daily counts use Asia/Kolkata. “Requests today” uses the requested date; “completed today” uses actual checkout date.
- The admin listener reads all demo visits to derive live statistics. This is a small-project approach, not a claim of production scalability. Before real visitor data is collected, define retention and access policies, monitor usage within Spark quotas and review protections against abuse. Keep production accounts and records out of test fixtures.

See SPECIFICATION.md for the original project requirements.

## Repository transfer

If you received the delivery archive rather than a GitHub link, extract it. The `AccessFlow/` folder contains the source. To preserve all commits, clone the included bundle from the extracted directory:

```powershell
git clone .\AccessFlow.bundle AccessFlowRepo
cd AccessFlowRepo
```

See the official [Emulator Suite setup](https://firebase.google.com/docs/emulator-suite/install_and_configure) and [Firebase Hosting documentation](https://firebase.google.com/docs/hosting) for platform-specific details.
