# AccessFlow verification

Verified on 14 December 2026 using Node.js 24.24.0, Java 21, Firebase CLI 15.39.0, Playwright and headless Chromium 158.

| Check | Result |
| --- | --- |
| Lint — `npm run lint` | Pass |
| Production build — `npm run build` | Pass. Missing Firebase config displays a setup message. |
| Firestore rules — `npm test` | 17 passed, 0 failed. |
| Browser integration — `npm run test:e2e` | Six workflow stages passed (seven Node test entries including the parent). |
| Firebase Hosting emulator | Protected deep link returned the SPA HTML with HTTP 200 and configured security headers. |
| Runtime dependency audit — `npm audit --omit=dev` | No advisories reported at the time of the run. |
| Full dependency audit — `npm audit` | 14 moderate findings remain in the Firebase CLI development dependency tree; no high or critical findings after updating its archive dependency. |

Browser tests used a synthetic visitor, a different visitor, and a console-equivalent trusted administrator in separate browser contexts. They verified registration, login, friendly duplicate and invalid credential errors, deep-link guards, refresh persistence, logout, live request and status updates, approvals, rejection with a reason, pending cancellation, check-in and check-out, timestamp display, live admin counts, search, date and status filters, visitor isolation and a 390-pixel viewport. The test asserts no uncaught browser errors and checks that the visit-submitted confirmation appears after submission but does not replay on reload. Firebase Auth and Firestore calls were served by the official local emulators, not mocked.

Rules tests covered access without authentication, cross-user access, trusted admin access, role immutability, strict profile and request schema, state transitions, immutable visitor details, audit fields, terminal states, client deletion denial and default denial. The emulator logs permission denials for negative tests; these are expected.

## Residual risks and verification limits

- No live Firebase project, hosting URL, or production callback was tested. A successful build and emulator run do not prove live deployment.
- Firebase CLI advisories do not ship in the Vite browser bundle. Keep the CLI up to date, run the emulators on loopback, and do not feed the development tools untrusted inputs or archives. The archive override is scoped to that CLI and can be removed once Firebase CLI ships a patched version.
- The admin dashboard reads authorized visit records to derive counts, and this MVP does not include rate limiting, retention automation or abuse monitoring. Review these before general public use or real visitor-data collection. Use Firebase quotas and least-privilege project access.
- The responsive check was performed in Chromium with a mobile-width viewport, not on a physical phone or in every browser.
