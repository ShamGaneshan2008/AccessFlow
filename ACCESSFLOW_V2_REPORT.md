# AccessFlow V2 engineering report

## Initial assessment

Baseline `690fc2a` used Firebase Authentication for identity, a trusted role field on Firestore profiles, scoped visitor reads, Firestore Rules for lifecycle changes, and transactions for administrator actions. Firestore listeners were cleaned up on route teardown. CSV exports already neutralized spreadsheet formula prefixes, and the React views rendered user input as text. No critical authorization bypass was confirmed in the baseline review.

| Severity | Finding | V2 decision |
| --- | --- | --- |
| High | A repeated submit or two browser tabs could create separate visit documents for the same visitor and minute. | Reserve the minute, save the visit and create its audit event in one transaction. |
| High | Critical changes had timestamps on the visit but lacked an independently protected actor/event record. | Require an immutable audit companion for creation and each lifecycle transition. |
| Medium | Approved visits could stay approved indefinitely and still permit check-in. | Apply a two-hour arrival grace period using Firestore server time. Administrators can record expiry. |
| Medium | Every signed-in workspace route attached a visit listener, including settings and request entry. | Skip visit listeners on routes that do not consume visits. Add a paginated server-read archive. |
| Medium | Full collection visits, search and analytics can exhaust free-tier reads as the dataset or number of security consoles grows. | Preserve the full results used by existing operational views. Lazy-load secondary pages and provide the bounded archive as an alternative for routine browsing. |
| Medium | Failed actions and confirmed-data availability had limited operator visibility. | Keep a bounded, redacted operation summary in memory and show the last server-confirmed visit snapshot. |
| Medium | No persistent operator inbox or clear overdue review signals existed. | Derive messages from confirmed visit records and persist private read receipts. Add explicit queue and scheduling explanations. |
| Low | Authentication SDK calls were embedded in React state management, and visit transition mapping was repeated in presentation. | Extract authentication, transition, validation, audit, notification, archive and analytical logic. |
| Low | A render failure could leave the app without a recovery screen. | Add a root error boundary with reload recovery. |
| Low | No formal retention procedure or automated CI check documented the release gates. | Add a manual retention procedure and a credential-free GitHub Actions validation workflow. |

## Data and authorization

| Path | Data and access |
| --- | --- |
| `users/{uid}` | Existing profile. The account owner can read it and change only their display name. A trusted project operator provisions administrators outside the application. |
| `visits/{visitId}` | Existing visit fields plus `schemaVersion: 2` on new requests. Ownership and original details remain immutable. Visitors can read their records. Administrators can read all visits. Legacy records remain readable and can enter supported transitions without backfill. |
| `visitSlots/{uid}/minutes/{millis}` | Immutable link to the opaque visit ID. The key is the millisecond timestamp of the requested whole minute. An owner can fetch a known slot. Rules require a matching new visit in the same commit and deny collection listing, slot overwrites and deletion. |
| `visits/{visitId}/audit/{status}` | Immutable event containing actor UID, visit ID, previous and next status, operation UUID and server timestamp. The owner can fetch a known event. Security administrators can list events for a visit. Rules link the event to the exact parent state change. |
| `users/{uid}/notificationReads/{notificationId}` | Private append-only read timestamp. Only the owner can list, read or create their receipts. The event content comes from authorized visit snapshots. |

Rules deny requests by default. For a new visit, Firestore validates the schema, future whole-minute timestamp, role, owner, server timestamps, reservation link and audit event. A reservation and audit entry cannot be created separately from the corresponding visit write. On a repeated identical submission, the service returns the existing request. Different details at the same minute prompt the visitor to choose another time. A claimed minute remains reserved after cancellation or rejection, which keeps retries stable. Existing V1 rows have no reservation until a trusted migration is planned. The new reservation constraint cannot detect old rows with the same time, so insights also flag duplicate legacy records.

Firestore transactions retry contention with bounded attempts. Lifecycle actions retain their operation UUID across an unchanged dialog retry. A different operation cannot redo a completed transition. The archive uses the `visitorId` plus descending `createdAt` index and an opaque document cursor. Paging fetches at most 26 documents for 25 visible records, including one look-ahead item.

## Lifecycle and entry

| From | To | Actor and condition |
| --- | --- | --- |
| Pending | Approved or rejected | Administrator. Firestore records the reviewer and time. Rejection may include a bounded reason. |
| Pending or approved | Cancelled | Visit owner. |
| Approved | Checked in | Administrator, before the scheduled time plus two hours. Existing early-arrival behavior is preserved. |
| Approved | Expired | Administrator, once the two-hour grace period has ended. |
| Checked in | Checked out | Administrator. |

Cancelled, expired, rejected and checked-out visits are terminal. The grace period uses server time for writes. A pass for an overdue approval is also hidden by the UI. Spark does not run an expiry worker. The record stays approved until an administrator marks it expired, and the rules prevent late check-in in the meantime.

## Intelligence, analytics and notifications

- Scheduling groups confirmed pending and approved requests by normalized host label and flags overlapping inferred 30-minute appointments. It suggests the next gap in recorded bookings. Those records do not establish a host’s real calendar, working hours or capacity. There is no hard cap on concurrent appointments across different visitors.
- The review queue flags pending requests older than 24 hours, checked-in visits longer than two hours, and repeat owner/minute records. The system does not infer visitor risk or auto-reject requests. Failed operation codes from the current tab are available to the administrator. There is no cross-account anomaly tracking.
- Analytics use the last 90 IST days of confirmed arrival, departure, review and scheduled timestamps. The view reports arrivals over today, seven days and 30 days, top hosts, peak hours, duration, review latency, cancellations and recorded no-shows. Past-grace approvals are separate from recorded no-shows. A department directory does not exist, so the host field is a display label rather than a department identifier.
- Today’s forecast uses the seven preceding completed days. It requires a history spanning at least 35 completed days and arrivals on 14 of those days. A seven-day rolling holdout compares mean absolute error against the previous-day baseline. The app withholds the forecast when it loses that comparison. Forecasts are labelled separately from actuals.
- Submission and decision messages regenerate from retained visit records and keep their read status across reloads. Pending work, upcoming visits, overdue checkouts and scheduling conflicts remain visible while relevant. Stable IDs prevent duplicate inbox entries. Time-based reminders update only while the application is open. The application provides no email or push delivery.

## Reliability, security and privacy

The app waits for server acknowledgement before reporting entry actions as successful. Cached snapshots suppress passes and current insights. It cancels listeners on teardown and leaves Firebase Authentication to refresh SDK sessions and recover login state. No new third-party services or dependencies were installed for V2. Browser diagnostics keep at most 20 operation labels, bounded status codes and durations in memory. They exclude names, contact details, tokens, document IDs and raw SDK errors. They are local diagnostics and cannot measure service uptime.

The application avoids collecting identity documents. Exports remain restricted to administrators. Review access and retention with the project owner before publishing personal information. A reasonable starting review is 90 days after checkout, cancellation, rejection or expiry, subject to the organization's recordkeeping obligations. There is no automatic deletion. A trusted operator should preview record IDs and counts, export only authorized records, obtain deletion approval and perform any retention operation in a staging emulator first. If deletion is approved, remove the selected visit, its audit subcollection and any linked reservation explicitly. A parent deletion in Firestore does not remove subcollections. Restrict and expire exported copies according to the same policy. No production deletion or anonymization was performed for V2.

Firebase Auth and privileged data administration can bypass application Rules. Application audit events are therefore not a substitute for trusted infrastructure logs. Administrator role changes and profile edits are outside the visit event stream. Keep a separate owner-controlled role-change register. Enforced email verification, a custom inactivity timeout, a dedicated role-change service, managed backup schedules and a retention console are outside this release. App Check can use reCAPTCHA Enterprise on Spark, subject to its account quota and supported scores. Production enforcement was deferred because an attestation key and real traffic validation are required. See the [Firebase Spark App Check setup](https://firebase.google.com/docs/app-check/web/recaptcha-enterprise-provider).

## Release procedure

1. Authenticate the Firebase CLI with a project deployer. Confirm project `acessflow-7474b` and verify billing is still disabled. Never change plans for this release.
2. Record the current Hosting release, rules source and index inventory. Obtain an owner-approved export of any data needed for recovery using the organization’s available tools. Managed backups are not configured by this project. CSV covers only the exported visit fields. Verify recovery in an emulator using approved exports or synthetic data before using any restore operation on live records.
3. Run lint, the production build, the Rules tests and the browser suite. Deploy the index with `npx firebase deploy --project acessflow-7474b --only firestore:indexes` and check that it is ready before releasing `firestore:rules,hosting` together. Allow a short maintenance window because legacy browser clients cannot write V2 records. New clients also require the V2 Rules. Existing documents need no rewrite.
4. Verify Hosting deep links and the asset version. With isolated visitor and administrator accounts, test registration, owner visibility, reservation replay, approval, notification receipts, check-in, check-out and archive paging. Verify the Firestore Rules and indexes in the project. Clean up test records only with authorization.
5. To roll back, restore both the recorded Hosting release and the corresponding Rules. The index can remain. Existing V2 events and reservations should remain intact. A rollback to V1 temporarily removes V2 write enforcement, and V1-created records during that interval lack reservations and audit events. Keep the maintenance window closed to writes until an operator has decided how to reconcile those records.

Enterprise follow-up should move authoritative guest operations, retention, organization-wide diagnostics and tamper-evident audit logging to trusted infrastructure only if the organization can fund and operate it. The current release stays within Spark services.

## Measurements and validation

The baseline was built from `690fc2a` using the same lockfile and Node 24. The baseline and V2 browser workflows used Edge, local Firebase emulators, a fresh signed-in administrator tab and fictional records. The dashboard number is measured from navigation to the first server-confirmed count. Submission latency runs from pressing Submit to reaching visit history. These are local samples rather than production latency benchmarks.

| Measurement | Baseline | V2 |
| --- | --- | --- |
| Production `dist/assets`, uncompressed | 945,277 bytes across 7 assets | 978,041 bytes across 12 assets, up 32,764 bytes (+3.47%) |
| First confirmed admin dashboard count | 389 ms | 389 ms in the comparison run and 620 ms in the final rerun |
| New visit submission to history | 183–339 ms, three samples | 173–242 ms in the comparison run and 205–374 ms in the final rerun, three samples each. Separate duplicate retries took 145 and 165 ms. |
| Visit subscriptions on settings and request entry | One role-scoped listener per workspace tab | Zero visit listeners. The account profile listener remains. |
| Archive data query | No bounded archive | One server query per page, up to 26 documents. No visit listener on archive routes. |
| New request, logical SDK operations | One document write | One slot read and three writes. Rules perform extra document lookups. An identical retry reads the slot and current visit with zero writes. |
| Lifecycle change, logical SDK operations | One document read and one write | One visit read and two writes. Rules perform extra lookups. An operation retry may also read its audit entry. |

Firestore billing also counts applicable rule document reads, reconnects, minimum query charges and transaction retries. Full live management and insight views may each read the full authorized collection in a separate browser tab. The archive is the bounded alternative. The emulator measurements above are not Spark billing telemetry or evidence of production capacity.

| Check | Result |
| --- | --- |
| ESLint and production build | Passed. The generated JavaScript contains no literal emulator project, demo Auth endpoint or private-key marker. |
| Utility tests | 12 passed. Node measured 95.39% line, 82.58% branch and 93.33% function coverage for the modules loaded by this suite. This is not whole-application coverage. |
| Firestore Rules tests | 24 passed, including atomic audit/reservation companions, concurrent review and check-in, expiry, private notification receipts and archive cursor ownership. |
| Browser tests | 12 workflow stages passed in the emulator, with 13 Node test entries including the parent. |
| npm advisory check | No advisories in the production dependency tree. The full tree reported 14 moderate development findings and no high or critical findings. The CI gate fails on high or critical findings. |
| GitHub Actions | The validation workflow installs locked dependencies and runs lint, coverage, Rules tests, browsers, build and npm audit on `main` and pull requests. It has read-only repository permissions and no deployment credentials. |

## Delivery state and commit summary

V2 code and configuration were tested against local emulators. Firebase CLI access for `acessflow-7474b` was unavailable during preparation. The hosted build, production index readiness, deployed Rules and isolated production workflow must be verified after an authorized release. Existing production records were preserved because no production writes or migrations were performed.

The commits after `690fc2a` were organized by file. The first phase introduced the lifecycle model, strict schema, deterministic reservation and atomic audit trail. The second phase added the analytics and inbox, paginated archive, route-scoped subscriptions, diagnostics and test workflow. The report, deployment gates and recovery procedure are recorded separately. The full sequence is visible in the repository history.
