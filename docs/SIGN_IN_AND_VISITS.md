# Sign in and manage a visit

Open [Choose a portal](https://acessflow-7474b.web.app/login) in two separate browser profiles, or use a normal window and an Incognito window. Both portals use the same visit records.

1. **Visitor.** Open [Visitor Login](https://acessflow-7474b.web.app/visitor/login) in the first window. Choose **Create a visitor account**, then follow the verification link sent to that email. Return to AccessFlow and select **Check verification** if prompted. Returning visitors sign in with their AccessFlow password or use **Forgot password?** to reset it. **Continue with Google** is available when the Firebase Google provider is enabled.
2. **Visitor Manager.** Open [Visitor Manager Login](https://acessflow-7474b.web.app/manager/login) in the other window. Use your authorized account and its AccessFlow password. If prompted, choose **Resend verification email**, open the link, then select **Check verification**. When Google is enabled, you can link it from the verified password account in **Profile and settings → Account security → Connect Google**. A visitor account used in this portal receives an access-denied message.
3. **Submit a request.** As Visitor, open **New visit request**, enter the host and purpose, select a future time, and submit. **My visits** shows the request as **Pending**.
4. **Review it.** As Visitor Manager, select **Pending requests** in the sidebar to open **Pending visit requests**. Choose **Accept visit** or **Decline visit** on the request and confirm your decision. If declining, you can include a reason the visitor will see.
5. **Record arrival and departure.** An accepted visit becomes **Approved** in the visitor's open window, where the visitor can select **View pass**. As manager, open **Approved visits** and select **Check In**. Open **Visitors currently inside** and select **Check Out** when the visitor leaves.
6. **Verify the result.** The visitor sees **Checked out** in **My visits**. As manager, open **Visit history** to see the arrival and departure times, then **Analytics** to check **Completed today**.

To onboard another manager, use [Request Manager Access](https://acessflow-7474b.web.app/manager/access) and review it from the manager dashboard. The [manager approval walkthrough](MANAGER_APPROVAL.md) covers the full process.

Use **Sign out** to change accounts within a browser profile. The sidebar and the account menu display your role.

## Screenshots from the running app

These were captured by the browser workflow against the Firebase Auth and Firestore emulators using fictional accounts.

- [Portal selection](screenshots/portals/selection.png)
- [Visitor Login](screenshots/portals/visitor-login.png)
- [Visitor Manager Login](screenshots/portals/manager-login.png)
- [Manager portal denies a visitor account](screenshots/portals/manager-denied.png)
- [Visitor submits a request](screenshots/two-accounts/new-visit.png)
- [Manager sees the pending request and decision buttons](screenshots/portals/pending-visit-requests.png)
- [Visitor opens the issued pass](screenshots/two-accounts/visitor-pass.png)
- [Manager verifies the checked-out visit](screenshots/two-accounts/visit-history.png)

## Local demo

Start the emulators with `npm.cmd run emulators` in PowerShell, then run `npm.cmd run seed:demo` in a second terminal. The seed command prints a verified Visitor Manager and a verified Visitor account and adds three fictional pending requests. Start the app with `npm.cmd run dev:demo` in a third terminal. If the normal Vite port is already in use, use `npm.cmd run dev:demo -- --bypass-lock --port 5174`. Open the printed address in both browser profiles.
