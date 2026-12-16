# Production deployment and verification

## Original release: 14 December 2026

**Working public URL:** [https://acessflow-7474b.web.app](https://acessflow-7474b.web.app)

The production application was deployed and verified on 14 December 2026. The existing application was connected to the dedicated Firebase project without adding application features. The original screenshot gallery remains labelled as emulator captures; the production checks below were performed against the real public website.

| Item | Verified production value |
| --- | --- |
| Project | `acessflow-7474b` |
| Billing | Disabled; no billing account linked |
| Web app | `1:495192088742:web:f6e4e33931fbd6c0cd9467` |
| Authentication | Email/password enabled; both default Hosting domains authorized |
| Database | `(default)`, Native mode, Standard edition, free tier |
| Database region | `asia-south1` — Mumbai, selected by the owner |
| Paid recovery | Point-in-time recovery disabled |
| Rules | Compiled, released and read back to match `firestore.rules` |
| Indexes | Repository configuration deployed; no composite indexes required |
| Hosting version | `sites/acessflow-7474b/versions/edb2134a82bb09b0` |
| Release | `sites/acessflow-7474b/releases/1797257793887000` |
| Released | `2026-12-14T14:16:33.887Z` |

No paid billing, paid recovery features or hosted CI runs were enabled.

## Live verification results

- All 8 browser workflow stages passed (9 Node test entries including the parent) against the live HTTPS URL, with no uncaught page errors.
- Verified registration and missing-profile recovery, sign-in/out, profile persistence, request creation, approval/rejection, cancellation, check-in/out, timestamps, live statistics, search/date/status filters, CSV downloads, visitor isolation, refresh persistence and mobile layouts.
- All 9 direct production-rule checks passed: valid request creation/cancellation, denied anonymous/cross-user reads, denied full-collection reads and foreign profiles, denied role promotion/self-approval, and denied administrator lifecycle skips.
- The permanent owner administrator's actual website login, dashboard access, logout and protected-route enforcement passed. Initial credentials were delivered in a private ignored local file, never in the repository.
- HTTPS and SPA deep links returned HTTP 200 with `X-Frame-Options: DENY` and `X-Content-Type-Options: nosniff`.
- Removed all 4 temporary verification accounts and their 4 visit records. The permanent owner account was preserved.
- Rechecked that billing remained disabled after deployment and testing.

## Configuration reference for future maintenance

1. Select the existing project `acessflow-7474b`. Keep its plan on **Spark**; do not upgrade or link a billing account.
2. At the repository root, renew the CLI login and confirm the project is listed:

   ```sh
   npx firebase login --reauth
   npx firebase projects:list
   ```

3. Email/Password is already enabled and the default Firestore database already exists in Mumbai. Preserve this configuration and do not enable paid services.
4. The committed `.env.production` holds the public Web SDK configuration for the registered AccessFlow app. Keep local environment overrides aligned with this project. Do not set `VITE_USE_FIREBASE_EMULATORS` for production.
5. The owner administrator is already provisioned. For additional trusted administrators, create the Auth account first, then `users/{that-auth-uid}` with these fields:

   | Field | Type | Value |
   | --- | --- | --- |
   | `displayName` | string | Administrator's name |
   | `email` | string | The Auth account's email |
   | `role` | string | `admin` |
   | `createdAt` | timestamp | Provisioning time |

   Do not register the administrator through the public visitor sign-up form. Use a unique password and keep credentials out of Git and screenshots.

## Deploy a newer release

This page records the original production release. The results above do not verify Google sign-in, verification email delivery, or the V2 data model.

For a current checkout, follow the [production identity setup in README.md](README.md#production-identity-setup-and-deployment) and the [V2 engineering report](ACCESSFLOW_V2_REPORT.md). Keep the project on Spark. Verify existing administrators' emails and configure the Google provider and email action templates before publishing the new sign-in screens. Deploy the required Firestore index and wait until it is ready, then deploy the matching Rules and Hosting build together as described in those guides. Do not use a Hosting-only update to move from the original release to V2.

## Repeat live verification after future releases

- Open the URL reported by the successful deployment command; do not infer success from the local build.
- Register a fictional visitor and sign in as the trusted administrator in a separate browser profile.
- Submit a future visit; verify live pending/approved states, check-in/out timestamps, occupancy and completion metrics.
- Confirm rejection with a reason, pending cancellation, search/date/status filtering, CSV export and profile-name changes.
- Refresh `/visitor/history` and `/admin/visits`, sign out and confirm protected pages require sign-in. Confirm another visitor cannot see the original visitor's records.
- Inspect browser console/network failures and the mobile layout. Review Firebase Authentication's authorized domains for the chosen Hosting/custom domain if sign-in fails.
- Keep the README's public URL and verification record current after successful releases.

## Authorize a demo workspace

1. In Firebase Authentication, look up the intended account and confirm its email is verified. Copy its Firebase UID.
2. In the default Firestore database, create `demoWorkspaces/{uid}` with the boolean field `enabled` set to `true`. Use an administrator account in the Firebase console. The web client cannot grant or change this access.
3. Sign in to AccessFlow with the authorized account. Use **Open Demo Workspace** in the sidebar, then select **Demo Visitor** to submit a request or **Demo Visitor Manager** to approve it and record arrival and departure.
4. Set `enabled` to `false` to revoke access. Revocation preserves demo records and leaves the account's production permissions intact.

## V3 release and rollback

- Run lint, the production build, unit tests, Firestore emulator tests and the browser suite before deploying. Record the tested Git commit and the current Hosting release. Check the target's Auth providers, authorized domains, and billing state.
- Deploy `firestore:rules,firestore:indexes,hosting` to `acessflow-7474b` on Spark. Preserve every existing production index. V3 adds an optional expected-duration field on new visits and private alert documents. Older visits remain readable and their recorded lifecycle fields remain intact.
- Test the live registration and email delivery with a controlled mailbox. Use a separate nonexistent address to confirm that direct workspace URLs and protected Firestore reads and writes are denied. Confirm real Google sign-in and password-reset email delivery independently of emulator tests.
- Confirm that the live site can run the demo workflow using an administrator-granted account. Submit, approve, download the pass, validate it, check in, verify a second scan is rejected, then check out and verify the timeline and analytics CSV.
- If Hosting needs a rollback, select a recorded, verified-email-compatible release in the Firebase Hosting release history or rebuild and redeploy a tested compatible commit. Keep the verified-email Firestore rules in place. If a rules regression needs a rule rollback, deploy a reviewed, emulator-tested rules file that still requires verified email. Never restore pre-verification rules. Leave Firestore collections and indexes in place.

## Notification and pass behavior

- Request, review, arrival and departure notifications use persisted Firestore lifecycle timestamps. Read receipts and time-based alerts are separate Firestore records scoped to the signed-in account and workspace. Recent detected alerts remain visible after the underlying condition clears.
- The notification centre records time-based alerts while it is open and connected. It has no background scheduler, push notifications or email delivery. It may miss a transient conflict or reminder that begins and ends while the page is closed.
- A pass QR contains only a version, workspace scope and opaque Firestore visit identifier. Managers validate the current record and confirm check-in online. Camera access needs browser permission and a compatible device. QR image upload and manual reference entry are available on the same screen.
