# AccessFlow visual and functional preview

See the [final project overview](FINAL_OVERVIEW.md) for delivered features, architecture, security and verified results. The [production application](https://acessflow-7474b.web.app) is deployed and its core workflows are verified; the [deployment receipt](../DEPLOYMENT.md) records the live checks.

These screenshots were captured from the actual React application using official local Firebase Auth and Firestore emulators. Names, email accounts and visit purposes are fictional test data. The visible emulator banner identifies the environment. Counts, status changes and activity come from the actual records created during the workflow, not hardcoded dashboard values.

## Landing page

![Landing page](screenshots/landing.png)

## Sign-in and visitor registration

![Sign-in page](screenshots/login.png)

![Visitor registration](screenshots/registration.png)

## Visitor overview

![Visitor dashboard with a completed visit](screenshots/visitor-dashboard.png)

## Request a visit

![New visit form](screenshots/new-visit.png)

## Administrator overview and recent activity

![Administrator dashboard](screenshots/admin-dashboard.png)

## Request management, check-in/out and records

![Request management](screenshots/management.png)

This page combines approval, rejection, check-in/out and historical records. Search, date/status filters and CSV export apply to the same authorized records.

## Visitor history

![Visitor history](screenshots/history.png)

## Profile and settings

![Profile settings](screenshots/settings.png)

## Mobile visitor and administrator views

![Visitor history at 390 pixels](screenshots/mobile.png)

![Administrator management at 390 pixels](screenshots/management-mobile.png)

## Demonstration walkthrough

1. Start the emulators, seed a local administrator and start `npm run dev:demo` using the README instructions.
2. Register a fictional visitor. Open the administrator account in a separate browser profile/private window.
3. Submit a future visit with a host and purpose. Observe it appear in the administrator's pending requests without refreshing.
4. Approve it. Observe the visitor's status update in the other session.
5. Check the visitor in: occupancy increases and the arrival timestamp appears. Check them out: occupancy decreases, completed-today increases and departure appears in history and recent activity.
6. Submit two more requests. Cancel one as the visitor and reject the other as the administrator with a reason. Confirm the terminal records offer no further status actions.
7. Search/filter the records and export a CSV. Switch visitor history between upcoming/active and previous visits.
8. Change the visitor's name in profile/settings, reload, and confirm new requests use the new name while existing records retain their original details.
9. Sign out and refresh a protected URL to demonstrate authentication enforcement. Use another visitor account to demonstrate record isolation.

The browser suite automates these flows and asserts no uncaught page errors. It also creates an Auth-only account to verify recovery from an interrupted initial profile write.

## Regenerate screenshots

Stop already running emulators first. After `npm ci` and `npx playwright install chromium`, run in PowerShell:

```powershell
$env:ACCESSFLOW_SCREENSHOTS_DIR = 'docs/screenshots'
npm.cmd run test:e2e
```

For a separately installed Chrome/Chromium executable, set `PLAYWRIGHT_CHROMIUM_EXECUTABLE` to its full path before running the suite. Screenshot mode captures desktop pages at 1440 pixels and mobile pages at 390 pixels, clears field focus and returns to the top before capture. Review regenerated images before committing them; the gallery deliberately contains only synthetic local data.
