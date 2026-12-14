# Production deployment handoff

## Current status

The production build, utility tests, Firestore security rules and complete local browser workflow have been verified. The included screenshots use the official Firebase emulators; they are not screenshots of a live deployment.

Production deployment is blocked by two concrete items:

1. The supplied project ID is still `[INSERT ACTUAL PROJECT ID]`, not a usable Firebase project ID. No project has been selected by guessing.
2. An existing Firebase CLI account was detected, but listing its projects returned **HTTP 401: invalid authentication credentials**. Renewed CLI authorization is needed. No credentials are recorded in this repository.

No paid billing or hosted CI runs were enabled, and no live database or Hosting site was changed.

## Remaining authorization and configuration

1. In the Firebase console, open the dedicated AccessFlow project and copy **Project settings → General → Project ID**. Verify that its plan is **Spark**; do not upgrade or link a billing account.
2. At the repository root, renew the CLI login and confirm the project is listed:

   ```sh
   npx firebase login --reauth
   npx firebase projects:list
   ```

3. Enable **Authentication → Sign-in method → Email/Password**. Create the default **Cloud Firestore** database in production mode if it does not exist; choose the data region appropriate to the organisation. Do not enable paid services.
4. Add/select a Firebase Web app. Copy `.env.example` to `.env.local`, then fill in its Web SDK values. `VITE_FIREBASE_PROJECT_ID` must equal the intended deployment project. Do not set `VITE_USE_FIREBASE_EMULATORS` in the live environment.
5. Provision a trusted administrator in the console. Create the Auth account first, then `users/{that-auth-uid}` with these fields:

   | Field | Type | Value |
   | --- | --- | --- |
   | `displayName` | string | Administrator's name |
   | `email` | string | The Auth account's email |
   | `role` | string | `admin` |
   | `createdAt` | timestamp | Provisioning time |

   Do not register the administrator through the public visitor sign-up form. Use a unique password and keep credentials out of Git and screenshots.

## Deploy

Use the actual verified project ID in place of the placeholder:

```sh
npm run lint
npm run build
npm test
npm run test:e2e
npx firebase deploy --project YOUR_ACTUAL_PROJECT_ID --only firestore:rules,firestore:indexes,hosting
```

If the project has multiple Hosting sites or already serves another application, verify the intended site before deploying. Do not run `firebase init`; the configuration is already included.

## Verify the live result

- Open the URL reported by the successful deployment command; do not infer success from the local build.
- Register a fictional visitor and sign in as the trusted administrator in a separate browser profile.
- Submit a future visit; verify live pending/approved states, check-in/out timestamps, occupancy and completion metrics.
- Confirm rejection with a reason, pending cancellation, search/date/status filtering, CSV export and profile-name changes.
- Refresh `/visitor/history` and `/admin/visits`, sign out and confirm protected pages require sign-in. Confirm another visitor cannot see the original visitor's records.
- Inspect browser console/network failures and the mobile layout. Review Firebase Authentication's authorized domains for the chosen Hosting/custom domain if sign-in fails.
- Record the verified public URL and date in the README only after these checks succeed.
