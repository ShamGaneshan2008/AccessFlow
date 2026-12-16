# Sign in and manage a visit

Open [AccessFlow sign-in](https://acessflow-7474b.web.app/login) in two separate browser profiles, or use a normal window and an Incognito window. Both windows use the same visit records.

1. **Visitor.** In the first window, choose **Continue with Google** using a separate Google account, or choose **Create a visitor account** and follow the email verification link. Return to AccessFlow and select **Check verification** if prompted. Your Visitor dashboard opens automatically.
2. **Visitor Manager.** In the other window, sign in with your authorized account. If you already have an AccessFlow password, sign in with it to verify the existing account. Select **Resend verification email**, open the link, then select **Check verification**. Once Google is enabled for the project, **Continue with Google** is also available. A verified password account can explicitly link Google in **Profile and settings → Account security → Connect Google**. Firebase and Firestore use the account's UID for the manager role.
3. **Submit a request.** As Visitor, open **New visit request**, enter the host and purpose, select a future time, and submit. **My visits** shows the request as **Pending**.
4. **Review it.** As Visitor Manager, select **Pending requests** in the sidebar or **View pending requests** on Overview. Choose **Accept visit** or **Decline visit** on the request and confirm your decision. If declining, you can include a reason the visitor will see.
5. **Record arrival and departure.** An accepted visit becomes **Approved** in the visitor's open window, where the visitor can select **View pass**. As manager, open **Approved visits** and select **Check in**. Open **Visitors currently inside** and select **Check out** when the visitor leaves.
6. **Verify the result.** The visitor sees **Checked out** in **My visits**. As manager, open **Visit history** to see the arrival and departure times, then **Analytics** to check **Completed today**.

Use **Sign out** to change accounts within a browser profile. The sidebar and the account menu display your role.

## Screenshots from the running app

These were captured by the browser workflow against the Firebase Auth and Firestore emulators using fictional accounts.

- [Shared sign-in page](screenshots/two-accounts/sign-in.png)
- [Visitor submits a request](screenshots/two-accounts/new-visit.png)
- [Manager sees the pending request and decision buttons](screenshots/two-accounts/pending-requests.png)
- [Visitor opens the issued pass](screenshots/two-accounts/visitor-pass.png)
- [Manager verifies the checked-out visit](screenshots/two-accounts/visit-history.png)

## Local demo

Start the emulators with `npm.cmd run emulators` in PowerShell, then run `npm.cmd run seed:demo` in a second terminal. The seed command prints a verified Visitor Manager and a verified Visitor account and adds three fictional pending requests. Start the app with `npm.cmd run dev:demo` in a third terminal. If the normal Vite port is already in use, use `npm.cmd run dev:demo -- --bypass-lock --port 5174`. Open the printed address in both browser profiles.
