# AccessFlow verification

## In-app staff management verification — 15 December 2026

The production build and lint passed. The suite passed 13 utility tests, 30 Firestore Rules tests, and all 16 Chromium browser stages (17 test entries including the parent suite), with zero failures. The browser used the official Firebase Auth and Firestore emulators with separate visitor, manager, and owner sessions, including a mobile-width owner screen.

The owner located a registered account by its Account ID, confirmed and granted manager access, and revoked it without changing the account or the approved visit. The promoted user approved an actual emulator visit from the admin dashboard, then lost admin access. The existing application tests also covered rejection, check-in, check-out, and live visitor updates. Rules tests confirmed that visitors, ordinary managers, and unverified users cannot grant roles; clients cannot modify owner markers or list profiles. Owner-to-owner and mixed-field role writes are denied.

These are local results, not a production rollout or a test of production Google accounts or email delivery.

## Production verification — 14 December 2026

Verified the real website at [https://acessflow-7474b.web.app](https://acessflow-7474b.web.app), connected to project `acessflow-7474b`.

| Production check | Result |
| --- | --- |
| Current lint/build | Passed with the real production Web SDK configuration. |
| Utility tests | 4 passed. |
| Live browser workflow | All 8 stages passed; 9 Node entries including the parent, 0 failures. |
| Direct live security checks | All 9 passed, including unauthorized reads, role escalation, self-approval and invalid transitions. |
| Permanent administrator | Live login, dashboard, logout and protected-route checks passed. |
| Console errors | No uncaught page errors during live browser checks. |
| HTTPS/SPA routes | Root, login, registration, visitor history, administrator management and unknown routes served the SPA successfully with configured security headers. |
| Deployment verification | Released rules match the repository; index configuration deployed; Hosting release finalized. |
| Test cleanup | Removed 4 isolated verification accounts and 4 visits; preserved the permanent administrator. |
| Free-plan verification | Billing disabled, no linked billing account, Standard free-tier database in Mumbai, paid recovery disabled. |

Live checks covered registration/recovery, invalid login and duplicate registration, profile updates, visit creation, approval/rejection, cancellation, check-in/out, real-time records and statistics, timestamp display, search/filtering, CSV download, visitor isolation, browser refresh and desktop/mobile layouts. Real Firebase services handled these requests; no backend operations were mocked. See [DEPLOYMENT.md](DEPLOYMENT.md) for release identifiers and configuration.

## Earlier local regression verification

Reviewed on 14 December 2026 using Windows, Node.js 24.15.0, Java 25.0.1, Firebase CLI/Auth emulator 15.39.0, Firestore emulator 1.22.0 and Playwright 1.66.0 with installed Chrome in headless mode.

| Check | Result |
| --- | --- |
| ESLint | Passed using `node node_modules/eslint/bin/eslint.js .`. |
| Production build | Passed using `node node_modules/vite/bin/vite.js build`. |
| Utility tests | 4 passed, 0 failed (`npm run test:unit`). |
| Firestore rules | 18 passed, 0 failed (`node --test tests/firestore.rules.test.js` with the official local emulator running). |
| Browser workflow | 8 workflow stages passed; 9 Node test entries including the parent, 0 failures (`node --test tests/browser.test.js` with both official local emulators running). |
| Screenshots | Actual desktop and mobile captures in `docs/screenshots/`; see `docs/PREVIEW.md`. |
| Live production deployment | Subsequently completed and verified; see the production results above. |

## What was exercised

- Signed-out protected deep links, registration, role redirects, sign-in/out and friendly invalid-login/duplicate-registration errors.
- Recovery for an Auth account whose initial Firestore profile was never created, including after page reload.
- Profile display-name validation, persistence and prefilling of new visit requests. Existing visits preserve their original name.
- Request creation and live propagation to a separate administrator session.
- Approval, rejection with a reason, pending cancellation, check-in/out, displayed timestamps, occupancy and completed-today counts.
- Page-refresh persistence and submission confirmation that does not replay after reload.
- Visitor isolation, immutable role/account fields, denied anonymous/cross-user writes, strict schemas, server audit metadata, denied deletion and invalid lifecycle transitions.
- Search, status/date filtering, upcoming/active and previous views, and a CSV download containing only the filtered request.
- CSV quoting, multiline content, Unicode and spreadsheet formula prefixes; IST calendar boundaries and invalid dates; activity event ordering.
- Visitor and administrator layouts at a 390-pixel viewport, desktop screenshot captures and no uncaught browser page errors.

## Reproduce normally

```sh
npm ci
npm run lint
npm run build
npm test
npx playwright install chromium
npm run test:e2e
```

Stop existing emulators before starting the scripted tests. `npm test` runs utilities followed by rule tests; the Firebase CLI starts/stops the required emulators. Browser tests start Vite automatically. Set `PLAYWRIGHT_CHROMIUM_EXECUTABLE` if using an existing Chrome/Chromium binary. Set `ACCESSFLOW_SCREENSHOTS_DIR=docs/screenshots` to capture the gallery.

## Environment and remaining limits

The earlier local review used the exact locked packages and official emulators, with a smaller temporary tool installation because the system disk was nearly full. The Firestore emulator archive was verified against the pinned Firebase CLI's SHA-256. For production deployment, the complete locked toolchain was installed on D: and linked to the existing workspace to avoid exhausting C:. No application dependency versions or features were changed.

No hosted CI run or paid service was started. Live Firebase configuration, authorized domains, production workflows, public URL, SPA rewrites and Hosting headers were verified during the production deployment. Private OAuth credentials and administrator passwords are excluded from Git.

Chromium viewports are not a substitute for testing every browser or a physical phone. Security rules verify permissions and valid state changes, not rate limits, retention or organisational policy. The administrator's full-collection subscription needs pagination/aggregation and quota review before larger deployments. No current dependency-audit result is claimed from this review.
