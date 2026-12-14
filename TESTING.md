# AccessFlow verification

Reviewed on 14 December 2026 using Windows, Node.js 24.15.0, Java 25.0.1, Firebase CLI/Auth emulator 15.39.0, Firestore emulator 1.22.0 and Playwright 1.66.0 with installed Chrome in headless mode.

| Check | Result |
| --- | --- |
| ESLint | Passed using `node node_modules/eslint/bin/eslint.js .`. |
| Production build | Passed using `node node_modules/vite/bin/vite.js build`. |
| Utility tests | 4 passed, 0 failed (`npm run test:unit`). |
| Firestore rules | 18 passed, 0 failed (`node --test tests/firestore.rules.test.js` with the official local emulator running). |
| Browser workflow | 8 workflow stages passed; 9 Node test entries including the parent, 0 failures (`node --test tests/browser.test.js` with both official local emulators running). |
| Screenshots | Actual desktop and mobile captures in `docs/screenshots/`; see `docs/PREVIEW.md`. |
| Live production deployment | Blocked: actual project ID was not supplied and Firebase project listing returned HTTP 401. |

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

The initial full dependency install failed because the host disk was nearly full. Validation was completed with the exact locked packages, a smaller temporary tool installation, and official emulators started directly on loopback. Dependency source maps/type declarations and temporary caches were removed locally to make room; no application dependency versions or source behavior were changed for the tests. The Firestore emulator download was verified against the SHA-256 published in the locked Firebase CLI package. The real Firebase SDKs, Authentication emulator and Firestore rules handled the browser workflow; backend operations were not mocked. Temporary validation dependencies and emulator downloads were cleaned up after validation to recover disk space; run `npm ci` on a machine with sufficient free space before starting the app.

No hosted CI run or paid service was started. A saved Firebase CLI account was found, but the project-list API rejected its authorization with HTTP 401. No live Firebase configuration, live Auth domain, production workflow or public URL was tested; follow `DEPLOYMENT.md` to finish authorization and deployment. The existing SPA rewrite and Hosting headers remain configured in `firebase.json`, but the Hosting emulator was not rerun during this review.

Chromium viewports are not a substitute for testing every browser or a physical phone. Security rules verify permissions and valid state changes, not rate limits, retention or organisational policy. The administrator's full-collection subscription needs pagination/aggregation and quota review before larger deployments. No current dependency-audit result is claimed from this review.
