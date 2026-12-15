# AccessFlow — Final Project Overview

**Real-Time Smart Visitor Management System**

AccessFlow replaces paper visitor registration with one workspace for visit requests, security review, arrival/departure tracking and searchable history. It serves office, campus, industrial and residential reception teams.

**Live application:** [https://acessflow-7474b.web.app](https://acessflow-7474b.web.app)

The [deployment record](../DEPLOYMENT.md) covers the original production release on 14 December 2026. That release verified the core workflows on the hosted application and recorded an unbilled Standard Firestore database in Mumbai. The demo enhancements below use the same Firebase Authentication, Firestore and Hosting architecture.

## Demo walkthrough

1. Open a visitor account and the trusted security account in separate browser profiles. Create a fictional visit in the visitor workspace.
2. Approve the request from **Visitor management**. In the visitor workspace, open **View pass** and show the reference and print option.
3. Search for the reference from **Visitor management**, verify the visitor and scheduled details, then check them in. Keep **Visitor operations** open in a separate admin tab to see the arrival and occupancy update.
4. Check the visitor out. An open pass becomes unavailable, occupancy drops and the IST traffic chart records a departure.

The pass reference matches the visit record. Reception verifies the current status in the authenticated admin workspace before admitting a visitor. The pass displays the name, host and scheduled time. It omits contact details and purpose.

These screenshots were captured in Edge against the Firebase Authentication and Firestore emulators using fictional records.

- [Approved visitor pass on mobile](screenshots/visitor-pass-mobile.png)
- [Administrator traffic chart after checkout](screenshots/visitor-traffic.png)

## Demo enhancement verification

| Check | Result |
| --- | --- |
| Lint and production build | Passed. The production application bundle excludes the emulator project and authentication endpoint. |
| Utility tests | 8 passed, including pass eligibility and traffic across an IST year boundary. |
| Firestore rules | 18 passed against the official emulator. |
| Browser workflow | 10 stages passed in Edge, with 11 Node test entries including the parent. Covered reference lookup, print layout, live pass status and checkout invalidation, traffic, mobile layout and visitor isolation. |

## Visitor experience

- Register and sign in with email and password.
- Finish registration if account creation succeeded but the initial profile was not saved.
- Submit a visit with name, host, purpose, date and expected arrival time; contact number and organisation are optional.
- Follow decisions, arrival and departure in real time.
- Open or print a pass while the visit is approved or checked in.
- Browse all visits, upcoming/active visits and previous visits.
- Cancel pending requests, update a profile name and sign out.

![Visitor dashboard](screenshots/visitor-dashboard.png)

## Administrator experience

- Access a separate workspace using an explicitly provisioned administrator role.
- Approve or reject pending requests, with an optional rejection reason.
- Record check-in and check-out with server timestamps.
- Monitor requests scheduled today, pending requests, current occupancy and visits completed today.
- See confirmed arrivals and departures over the last seven IST dates, including today.
- Review recent activity and complete visit history.
- Search by name, host, purpose or full pass reference. Filter by status and date and export the matching records as CSV.
- Update a profile name and sign out.

![Administrator dashboard and recent activity](screenshots/admin-dashboard.png)

## Visit lifecycle

```mermaid
stateDiagram-v2
    [*] --> Pending: Visitor submits request
    Pending --> Approved: Administrator approves
    Pending --> Rejected: Administrator rejects
    Pending --> Cancelled: Visitor cancels own request
    Approved --> CheckedIn: Administrator records arrival
    CheckedIn --> CheckedOut: Administrator records departure
    Rejected --> [*]
    Cancelled --> [*]
    CheckedOut --> [*]
```

Transactions and security rules enforce the transitions. Rejected, cancelled and checked-out records remain in history and cannot be reactivated through the client.

## Delivered pages

| Area | Pages and capabilities |
| --- | --- |
| Public | Landing, login, registration and not-found page |
| Visitor | Overview, new request, history with visit-period views, profile/settings |
| Administrator | Overview with statistics/activity, visitor management, profile/settings |
| Operations | Approval, rejection, check-in/out and historical records are combined in visitor management |
| Recovery | Missing-profile completion and connection/access feedback |

## Technology and security

React, React Router, Vite, the existing CSS design system and Lucide React provide the interface. Firebase Authentication handles sign-in, Cloud Firestore stores profiles/visits, and snapshot listeners deliver live updates. Hosting configuration, SPA rewrites and security rules are included for the final manual deployment.

Visitors can read only their own records. Administrators receive privileges through trusted profile documents, never through public registration. Profile edits permit only the owner's display name; role, email and creation time remain protected. Visit rules validate schemas, future scheduled times, ownership, immutable details and audit timestamps. CSV export quotes cells and neutralizes spreadsheet formula prefixes.

The interface includes responsive navigation/tables, labelled forms, keyboard focus, reduced-motion support, and loading, empty, success and error states. Entered/displayed dates and daily counts use Indian Standard Time.

![Mobile visitor history](screenshots/mobile.png)

## Original production verification

| Validation | Result |
| --- | --- |
| Lint | Passed |
| Production build | Passed |
| Utility tests | 4 passed |
| Firestore security tests | 18 passed against the official local emulator |
| Browser workflow | All 8 stages passed locally and on the live website; 9 Node test entries per run including the parent |
| Live rule checks | All 9 authorization and lifecycle checks passed |
| Owner administrator | Provisioned and actual website login/logout verified |
| Browser errors | No uncaught page errors during the suite |
| Visual preview | 11 actual screenshots covering desktop and mobile views |

Browser tests exercised registration/recovery, profile persistence, request creation, approval/rejection, cancellation, check-in/out, live statistics, refresh persistence, visitor isolation, filters, CSV download and responsive layouts. Backend operations were handled by the real SDKs and official local emulators. See [testing details](../TESTING.md) and the [complete screenshot gallery and demonstration walkthrough](PREVIEW.md).

## Known scope limits

The administrator currently subscribes to all authorized visits. Larger installations need pagination, aggregated counts, retention policies and quota/abuse monitoring. Tests cover Chromium desktop/mobile viewports, not every browser or physical device. Digital passes, QR codes, notifications, analytics charts, password/email changes and multi-site tenancy remain future enhancements.

## Production deployment and maintenance

Project `acessflow-7474b` now has its Web app configuration, email/password Authentication, Mumbai Firestore database, security rules, required index configuration and public Firebase Hosting release. The permanent owner administrator was provisioned and verified. Disposable verification accounts and visit records were removed after testing.

See the [production deployment receipt and maintenance guide](../DEPLOYMENT.md) for release identifiers and future deployment commands. Keep the project on Spark with billing disabled. Administrator credentials and Google authorization tokens are never included in Git.
