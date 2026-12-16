# Approve a Visitor Manager

Anyone can register as a Visitor using a valid email address and verify it. A verified Google account can also sign in when the project's Google provider is enabled. A Visitor Manager has access to the organization's visit queue and history for that Firebase project. To keep organizations' records separate, configure a Firebase project for each organization.

1. Ask the person to create their own account from **Visitor Login** and complete email verification. They can use an address on any domain. They keep the same account when moving to **Visitor Manager Login**.
2. Confirm the person is authorized to manage visits. In your organization's Firebase Console, open **Authentication → Users** and copy that verified account's **User UID**.
3. From a trusted workstation with [Firebase Admin credentials](https://firebase.google.com/docs/admin/setup), run the approval command. The operator needs permission to look up Firebase Auth users and write Firestore documents in the selected project.

   ```powershell
   node scripts/approve-manager.js --project YOUR_FIREBASE_PROJECT_ID --uid VERIFIED_USER_UID
   ```

   The command checks that the Auth account in the selected project is enabled and its email is verified. It updates `users/{uid}` in Firestore and records the approval time. Running it again for the same UID leaves the existing manager profile intact.
4. Ask the approved person to open **Visitor Manager Login** and sign in with the same account. They can start reviewing requests when the updated role reaches their session.

For a Console-only approval, confirm the Auth account is enabled and verified, then edit the existing `users/{uid}` document in Firestore and set only the string field `role` to `admin`. To remove manager permissions, change that user's `role` back to `visitor`. Existing visit records are retained.

## Google Sign-In for an organization

In the project's **Authentication → Sign-in method**, enable Google and select the organization's approved public support address. This address appears on the Google consent screen. For access from any Google account, choose an **External** audience in the Google Auth Platform. Manager authorization is recorded separately, by Firebase UID. [Firebase Google provider setup](https://firebase.google.com/docs/auth/web/google-signin) · [Google OAuth audience settings](https://support.google.com/cloud/answer/15549945)

## Set up a separate organization

Create a Spark project and register a Firebase web app. The organization uses its own Authentication users and Firestore database. Copy the web app configuration into the `VITE_FIREBASE_*` variables in `.env.production.local` using `.env.example` as a template, and set `hosting.site` in your copy of `firebase.json` to the organization's Hosting site. Enable Email/Password and Google in that project, then build and deploy Hosting, Firestore rules, and indexes to that project explicitly. Follow the [production setup guide](../README.md#production-identity-setup-and-deployment) for the remaining settings.
