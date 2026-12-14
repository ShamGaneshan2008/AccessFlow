# AccessFlow — Final Project Overview

**Real-Time Smart Visitor Management System**

AccessFlow replaces paper visitor registration with one workspace for visit requests, security review, arrival/departure tracking and searchable history. It serves office, campus, industrial and residential reception teams.

**Live application:** [https://acessflow-7474b.web.app](https://acessflow-7474b.web.app)

The application implementation, local verification and visual preview are complete for the scope below. Production Firebase configuration and deployment were completed on 14 December 2026, and all core workflows were verified on the actual public website. Billing is disabled and the default Standard Firestore database uses the free tier in Mumbai.

## Visitor experience

- Register and sign in with email and password.
- Finish registration if account creation succeeded but the initial profile was not saved.
- Submit a visit with name, host, purpose, date and expected arrival time; contact number and organisation are optional.
- Follow decisions, arrival and departure in real time.
- Browse all visits, upcoming/active visits and previous visits.
- Cancel pending requests, update a profile name and sign out.

![Visitor dashboard](screenshots/visitor-dashboard.png)

## Administrator experience

- Access a separate workspace using an explicitly provisioned administrator role.
- Approve or reject pending requests, with an optional rejection reason.
- Record check-in and check-out with server timestamps.
- Monitor requests scheduled today, pending requests, current occupancy and visits completed today.
- Review recent activity and complete visit history.
- Search by name, host or purpose; filter by status/date and export the matching records as CSV.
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

## Verified delivery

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
