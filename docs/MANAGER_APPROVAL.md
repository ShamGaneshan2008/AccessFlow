# Request or approve Visitor Manager access

Anyone can register as a Visitor using a valid email address and verify it. A verified Google account can also sign in when the project's Google provider is enabled. A Visitor Manager has access to the organization's visit queue and history for that Firebase project. To keep organizations' records separate, configure a Firebase project for each organization.

1. Open [Visitor Manager Login](https://acessflow-7474b.web.app/manager/login) and select **Request Manager Access**. Sign in to your verified account. If you need an account, choose **Create a Visitor account** and verify its email first.
2. Select **Submit access request**. Return to **Request Manager Access** any time to see **Pending Approval**, **Approved**, or **Rejected**.
3. An existing Visitor Manager opens **Manager access requests** in their dashboard and chooses **Approve access** or **Reject access**. Managers can review other accounts only.
4. If approved, open your dashboard from the status page or sign in through **Visitor Manager Login**. Approval records the reviewer UID and time and grants manager permissions to the applicant UID in the same Firestore transaction.

## Bootstrap the first manager

For a new Firebase project, a trusted project operator must provision the first manager once. Confirm that the person is authorized and that their account is enabled and verified. In **Firebase Authentication → Users**, copy the account's **User UID**. From a trusted workstation with [Firebase Admin credentials](https://firebase.google.com/docs/admin/setup), run:

   ```powershell
   node scripts/approve-manager.js --project YOUR_FIREBASE_PROJECT_ID --uid VERIFIED_USER_UID
   ```

The command checks the Auth account in the selected project. It updates `users/{uid}` in Firestore and records the approval time. Repeating it for an existing verified manager leaves the profile intact.

For Console-only bootstrap, confirm the Auth account is enabled and verified, then edit the existing `users/{uid}` document and set the string field `role` to `admin`. Trusted project operators can revoke manager access by changing the role back to `visitor`. Existing visit records are retained.

## Google Sign-In for an organization

In the project's **Authentication → Sign-in method**, enable Google and select the organization's approved public support address. This address appears on the Google consent screen. For access from any Google account, choose an **External** audience in the Google Auth Platform. Manager authorization is recorded separately, by Firebase UID. [Firebase Google provider setup](https://firebase.google.com/docs/auth/web/google-signin) · [Google OAuth audience settings](https://support.google.com/cloud/answer/15549945)

## Set up a separate organization

Create a Spark project and register a Firebase web app. The organization uses its own Authentication users and Firestore database. Copy the web app configuration into the `VITE_FIREBASE_*` variables in `.env.production.local` using `.env.example` as a template, and set `hosting.site` in your copy of `firebase.json` to the organization's Hosting site. Enable Email/Password and Google in that project, then build and deploy Hosting, Firestore rules, and indexes to that project explicitly. Follow the [production setup guide](../README.md#production-identity-setup-and-deployment) for the remaining settings.
