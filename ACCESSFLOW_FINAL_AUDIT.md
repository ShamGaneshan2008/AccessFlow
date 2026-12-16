# AccessFlow V3.1 final audit

Audited December 16, 2026. [GitHub repository](https://github.com/ShamGaneshan2008/AccessFlow) · [Public Firebase Hosting](https://acessflow-7474b.web.app)

## Executive summary

**Release readiness — BLOCKED.** The code and public Hosting release are separate baselines. GitHub `main` entered this audit at `6d450aeefa936a69e7d2bf538b879f36e9bb5e23`, with a successful [baseline GitHub Actions run](https://github.com/ShamGaneshan2008/AccessFlow/actions/runs/49746149427). The public Firebase site still served the December 14, 2026 bundle. In a clean browser the live site redirected signed-out visitors and managers to login, but the verification, password recovery, demo, and scanner URLs rendered the application's missing-page screen. Its sign-in page had no Google sign-in button. Hosted HTML returned HTTP 200 on the missing application routes because of the SPA rewrite.

The audit found a local authorization gap after a visitor role was removed and a transaction recovery gap under concurrency. The candidate closes the role gap, reconciles competing writes only after an authorized server read confirms a winner, and improves initial bundle loading and exact-reference reads. Public checks used read-only browsing. All security write tests and load tests used synthetic records on the loopback emulator.

## Architecture and baseline

| Area | Observed baseline |
| --- | --- |
| Application | React and Vite SPA with React Router, shared workspace layout and route guards. Production and demo routes reuse pages with explicit workspace scope. |
| Auth and roles | Firebase Auth provides the ID token. Firestore role documents identify visitors and managers. The protected SPA waits for profile data. An administrator-maintained grant enables a user's isolated demo workspace. |
| Data | Firestore rules validate verified principals, visit fields, transition fields and audit companions. Visit creation writes the visit, minute slot and initial audit record atomically. Reviews and arrival/departure writes pair the visit change with an audit entry. |
| Visitor management | Production and demo visits, slots, notifications and workspace grants use distinct collection paths. Archive pages use cursors. The pass camera and QR image decoder load on the manager scanner route. |
| Deployment | Firebase Hosting targets `acessflow-7474b`, with default-database Rules and two visit archive composite indexes configured in version control. GitHub Actions validates the code and does not publish Firebase deployments. |
| Reviewed scope | All 86 tracked baseline paths were inventoried, including app modules, Firebase configuration, scripts, tests, CI, documentation, and screenshots. Ignored local build outputs and emulator files are excluded from the source inventory. |

The public response for `/verify-email` returned Last-Modified `Mon, 14 Dec 2026 14:16:32 GMT`, preloaded `AccessFlow-D16_ZMNT.js`, and disabled camera access. The baseline repository build produced `AccessFlow-DU9IvcVy.js`. A clean live browser independently confirmed the application route mismatch. The Firebase CLI reported no authorized account. The deployed Firestore rules, active indexes, IAM, provider settings and Spark plan could not be read from the administrative API during this audit. The configured project name and previous release documentation do not establish the current billing state.

## Department assessments

Scores apply only to the cited, verified scope. **9–10** means the tested behavior, failure paths, and evidence are strong with minor or no gaps. **7–8** means the core works with material operational or coverage gaps. **5–6** means a significant shortfall limits use or confidence. **0–4** means a verified core failure. A score is withheld when the relevant behavior cannot be verified. Severity describes impact and is separate from the score.

| Department | Score and status | Verified criteria and evidence | Weakness, severity and corrective action |
| --- | --- | --- | --- |
| Frontend architecture | **8/10 · PASS (local)** | Route guards, shared role layouts, isolated route outlets, and separate lazy chunks built and ran. | Medium · Protected dashboard code was eagerly loaded by the public entry. Deferred it. A shared dashboard chunk still covers several routes. |
| UI/UX design | **8/10 · PASS (tested layouts)** | Browser workflows exercised layout, keyboard modal dismissal, form errors, theme and mobile overflow. | Medium · Live camera hardware, screen readers, and a full accessibility conformance audit were not tested. |
| Backend architecture | **8/10 · PASS (local)** | Verified that lifecycle writes use guarded Firestore transactions and immutable audit companions. | Medium · Rule races returned generic permission errors. Added read-confirmed reconciliation with bounded attempts. |
| Firebase integration | **8/10 · PASS (emulator)** | Auth and Firestore emulators exercised real SDK subscriptions, queries and transactions. | High · Production provider configuration and administrative access remain unverified. No emulator result is credited to real OAuth or mail delivery. |
| Database integrity | **8/10 · PASS (synthetic data)** | Load tests asserted one winner, terminal state, audit count and unique cursor enumeration. | Medium · Old production visits and any unbackfilled pre-slot duplicates require a read-only inventory. Existing production data was never migrated in this audit. |
| Authentication | **8/10 · PASS (emulator)** | Verified local registration, verification link, password reset, Google emulator flow, remembered session, expiry and logout. | Critical release gap · Public production app lacks the verification and reset screens. Real verification mail, Google and reset delivery remain unscored. |
| Authorization | **9/10 · PASS (local)** | Rules and routes denied cross-user data, direct admin access, self-promotion and unverified access. | High, fixed locally · A verified former visitor retained own-record reads after role removal. Rules now require the active visitor role. |
| Firestore Security Rules | **9/10 · PASS (candidate emulator)** | Negative and positive tests cover protected roles, writes, timestamps, audit and demo scope. | High · Published rules and actual composite index readiness are blocked on Firebase access. |
| Visitor management | **8/10 · PASS (local)** | Creation, history, cancellation, rejection, conflicts and persisted states exercised. | Medium · Date/host filters on full history remain client-side. Use paginated archive for historical browsing. |
| Visitor Manager operations | **8/10 · PASS (local)** | Manager lifecycle, pass validation, read-only/offline controls, CSV and decision races tested. | Medium · Ongoing production manager grants and quotas were not available to review. |
| Demo workspace switching | **9/10 · PASS (local)** | Complete role switching in one browser tab on mobile and desktop, with isolated records and analytics. | High release dependency · The intended production UID grant and real demo workflows cannot be confirmed. |
| Digital visitor passes | **8/10 · PASS (QR upload and reference)** | Generated and decoded the downloaded QR, validated it online and denied reuse. | Medium · QR identification is not attendee identity proof. Device-camera capture is unscored. Invalid legacy appointment timestamps now fail closed. |
| Intelligence engine | **8/10 · PASS (deterministic fixtures)** | Conflict windows, fitting gaps, durations and overdue status tested, including 1,000 overlaps. | Medium · The engine sees recorded bookings only and has no external host calendar or business-hour availability. |
| Analytics | **8/10 · PASS (synthetic and browser)** | Known arrivals and check-outs, approval rates, duration, export and demo isolation checked. | Medium · Host/department totals use the recorded free-text value. Historical forecast accuracy and production distribution are unscored. |
| Notifications | **7/10 · PASS (connected page)** | Verified live Firestore event data, persisted alert, read status and visibility after checkout. | Medium · No background, push or mail transport. Transient conditions can be missed with the centre closed. |
| Performance | **7/10 · PASS (local measurements)** | Compared cold Chromium builds, scheduling CPU, search, archive and subscription workloads. | Medium · Full-history live listeners still scale with record count. Production latency, billing and live browser memory are unscored. |
| Reliability | **8/10 · PASS (tested recovery branches)** | Network interruption, slow Firestore, expired token, missing data, stale action and contention tested. | Medium · No live telemetry, SLOs, disaster-recovery exercise or alerting on failed releases. |
| Data privacy | **8/10 · PASS (inspected access boundaries)** | Owner-only exercise, demo separation, formula-safe CSV and QR scope with no embedded personal data. | Medium · Downloaded passes and CSV contain intended PII. Live retention, exports access, and account removal practice require a separate owner review. |
| Automated testing | **8/10 · PASS (executed suites)** | Utility, Firestore, full-browser and load suites cover happy and negative paths. | Medium · Chromium and synthetic data only. Physical devices, other engines and mailbox delivery are unscored. |
| CI/CD | **8/10 · PASS (baseline and candidate CI)** | GitHub Actions runs lint, utilities, rules, browser and build. Candidate CI also ran the deterministic load suite. | Medium · CI does not verify public Hosting parity or provider configuration. Deployment stays with the authorized Firebase CLI operator. |
| Deployment | **Unscored · BLOCKED** | Public Hosting responds, but it serves the older route set and camera policy. | Critical · Candidate is not live. Firebase CLI authentication and a post-deploy security and identity check are required. |
| Documentation | **8/10 · PASS (reviewed)** | Project setup, demo grants, notification limits, indexes, rollback and the verified/unverified split are documented. | Low · Older screenshots remain historical. Refresh them after the actual candidate deploy. |

## Findings and remediations

| ID | Severity | Result and evidence |
| --- | --- | --- |
| A01 | Critical release blocker | **FAIL live / BLOCKED deploy.** Public bundle and browser route checks confirm stale Hosting. The earlier V3 audit observed a disposable unverified account could reach its own profile path. That authenticated live read was not repeated in V3.1. |
| A02 | High | **PASS candidate.** The regression failed against `6d450ae` with “Expected request to fail, but it succeeded” after role removal. Candidate tests deny own visit, collection-query, slot and audit reads while the manager still has access. The provider also ignores pending local writes to profile and grant snapshots. |
| A03 | Medium | **PASS candidate.** The initial emulated workload produced nine losing permission errors per contested group despite one durable winner. Recovery now reads server-confirmed state once after an eligible error, preserves genuine authorization failures, and never fabricates a successful write. |
| A04 | Medium | **PASS candidate.** A malformed approved visit with no usable schedule could be shown as eligible. Display and scan validation now fail closed for missing or malformed times. Scanner input is bounded. |
| A05 | Medium | **PASS candidate.** Scheduling repeatedly rescanned overlapping bookings. It now merges occupied blocks, then indexes eligible gaps by visit duration. Preload behavior was reduced by deferring dashboard code. An exact manager reference opens a one-record query instead of starting a complete history listener. |
| A06 | Medium | **NOT TESTED in production.** Live legacy record compatibility, enabled email providers, grant provisioning, retention, current billing tier and live Firestore rule deployment need administrative access. No production records were deleted or mutated. |
| A07 | Medium | **Known access administration limitation.** A verified account can provision a visitor profile when its document is missing. Retain a profile with no authorized role to revoke AccessFlow permissions, or disable the Firebase Auth account when sign-in must be stopped. |

## Security and recovery evidence

| Requirement | Status and evidence |
| --- | --- |
| Unauthorized administrator, unverified user and protected URLs | **PASS · local.** Rules and Playwright check unauthenticated, unverified, and visitor access against production-style and demo paths. Production signed-out routes redirect to login, but current verified and unverified session outcomes are blocked pending candidate deployment. |
| Privilege escalation, cross-user reads, demo isolation | **PASS · local.** Profile changes cannot self-grant roles, demo grants are trusted-only, visitors cannot read another visitor's records, and manager demo operations do not change production records. |
| Invalid writes, status manipulation, audit modifications | **PASS · local.** Rules reject extra and malformed fields, inconsistent audit actor or timestamp, out-of-order updates and audit changes. |
| QR reuse, cancellation, rejection | **PASS · local.** Browser replay checks a used pass. Rules exercise stale and invalid state transitions independently. |
| Internet disconnection, failed transaction, duplicates | **PASS · local.** Offline submission stays unsent, replay finds the existing visit, and contention tests assert one committed outcome with no duplicate lifecycle event. |
| Slow network, revoked permissions, missing record and invalid route | **PASS · local.** Delayed Firestore listener, role revocation, missing pass and unrecognized route tests exercise recovery and deny actions. |
| Session persistence, expiration, refresh and logout | **PASS · local.** Browser tests exercise a remembered session, refresh, logout and a simulated Firebase token-expired response with no protected visit table appearing. |
| Firebase service failures | **PASS · tested fault.** Verification send failure is injected, reported, then recovered with resend. Wider Firebase outages and project quota exhaustion are **NOT TESTED**. |
| Actual deployed login, email delivery, recovery, verified access and authorized demo | **BLOCKED.** Current login lacks Google, the verification and recovery pages are missing, and candidate Firebase deployment and private project access are unavailable. No simulated result is counted as production evidence. |

## Reproduction and demonstration

Run `npm run lint`, `npm run build`, `npm test`, `npm run test:e2e`, and `npm run test:audit:load`. The load runner rejects non-loopback hosts and uses only the CLI project `demo-accessflow`. For the paired comparison, build `6d450ae` and the candidate in separate directories with the same Node and Chromium versions. Keep the baseline `operationsInsights.js`, `time.js` and `visitLifecycle.js` adjacent in an ES module directory. Run `node tests/audit-performance.js <baseline-dist> <candidate-dist> <baseline-operationsInsights.js>`.

For the internship walkthrough, sign in as the verified user with a trusted demo grant. Open **Demo Workspace**, submit a future appointment from **Demo Visitor**, and approve it from **Demo Visitor Manager**. Switch to the visitor view, open **My visits**, and download the approved pass. Back in the manager view, open **Validate pass**, upload the image, validate and check in. Validate the same reference again to see the used-pass denial. Check out under **Visitor management**, review **Operations insights** and export the CSV, then return to **My visits** to show the recorded timeline. The mobile and desktop scripts use the same authorized demo account and check production/demo isolation.

See [V3 deployment and rollback instructions](DEPLOYMENT.md#v3-release-and-rollback). The historical December 14 release lacks verified-email UI and must not be used as a security rollback. Preserve Firestore data and indexes. If restoring Hosting, use a verified-email-compatible artifact with reviewed, compatible rules.

## Before-and-after performance

The paired run used fresh Chrome 158.0.8127.109 contexts at 1366 × 768 on the same Windows host with Node 24.24.0, gzip level 6, loopback static servers, blocked external requests, and no throttling. Each build had one warm-up and seven recorded runs, interleaved. Scheduling used 20 measured calls per version after five warm-ups with 1,000 overlapping appointments on one host.

| Metric | Baseline | Candidate | Status |
| --- | ---: | ---: | --- |
| Landing-page encoded JavaScript | 297,972 B | 287,956 B | **PASS** · 10,016 B deferred |
| All JavaScript chunks, gzip sum | 363,727 B | 367,055 B | **PASS** · total grew 3,328 B while startup payload decreased |
| Median first contentful paint | 196 ms | 192 ms | **PASS measured** · 4 ms difference is too small to infer a general speedup |
| Median load event | 114.1 ms | 112.4 ms | **PASS measured** · local measurement only |
| Median conflict recommendation for 1,000 overlaps | 4.01 ms | 0.41 ms | **PASS** · same synthetic input and conflict count |
| Exact-reference manager subscription on 1,000 records | 1,000 delivered by collection subscription | 1 returned by exact query | **PASS** · does not reduce general overview/listener reads |
| Browser JavaScript heap over a long session, physical mobile rendering, production quota and index cost | — | — | **NOT TESTED** |
| Individual image transfer, responsiveness under mobile CPU throttling, and production real-time latency | — | — | **NOT TESTED** · local route and Firestore timing only |

Interaction and dashboard timings from the browser suite include app rendering, loopback transport and local SDK/emulator overhead. Process heap from the load suite is a sampled delta without forced garbage collection. Neither measurement establishes a production capacity or per-session memory bound.

The Firestore emulator has differences in contention behavior and does not enforce compound index requirements. The emulator results therefore cannot certify production query index readiness, billing, or production contention latency. [Firebase emulator differences](https://firebase.google.com/docs/emulator-suite/connect_firestore#how_the_cloud_firestore_emulator_differs_from_production)

The single browser-suite dashboard diagnostic increased from 400 ms to 1,049 ms to first confirmed count. Four submissions were 186–309 ms at baseline and 255–424 ms in the candidate run. These diagnostics were not a controlled paired experiment and do not establish a dashboard or synchronization speedup. Median and p95 workload CPU results are recorded below. The controlled cold landing and scheduling comparisons are the only before/after measurements used to claim an improvement.

## Concurrency and stress results

**PASS · isolated emulator.** The workload created the indicated count of unique synthetic visits using up to 20 transactions in flight, then ran four 10-way contests for a single minute and a single visit's approval, arrival and departure. It also traversed cursor pages, verified exact reference lookup, and opened and detached six scoped listeners while alternating production-style visitor, manager and demo queries. The winning contested submission added one row to the archive. The synthetic data used a small set of controlled actor accounts. Concurrent sign-ins by 1,000 people were not tested.

| Records | Creates / errors | Create wall | Create p50 / p95 | Archive queries / rows / wall | Listener docs / wall | Logical reads / writes | Heap delta | Filter / analytics p95 |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 10 | 10 / 0 | 1.87 s | 1,607 / 1,869 ms | 1 / 11 / 31 ms | 46 / 157 ms | 198 / 42 | +12.70 MiB | 0.09 / 1.05 ms |
| 50 | 50 / 0 | 1.12 s | 353 / 639 ms | 3 / 51 / 78 ms | 206 / 220 ms | 478 / 162 | +3.15 MiB | 0.20 / 1.54 ms |
| 100 | 100 / 0 | 1.56 s | 286 / 486 ms | 5 / 101 / 93 ms | 406 / 345 ms | 828 / 312 | +20.26 MiB | 0.70 / 1.70 ms |
| 500 | 500 / 0 | 6.13 s | 233 / 404 ms | 21 / 501 / 696 ms | 2,006 / 656 ms | 3,628 / 1,512 | +36.27 MiB | 3.90 / 4.58 ms |
| 1,000 | 1,000 / 0 | 9.73 s | 185 / 323 ms | 41 / 1,001 / 2,086 ms | 4,006 / 3,797 ms | 7,128 / 3,012 | +47.35 MiB | 4.70 / 9.14 ms |

At every size each contested group produced one committed outcome and nine reconciled outcomes with no duplicate state and no terminal error after reconciliation. There were zero automatic SDK retries in this run. At 1,000 records the p95 for the four contests was 141.13, 95.30, 94.05 and 94.37 ms respectively. Each listener sequence opened and closed six listeners. Accounting estimates document reads from explicit transaction reads, follow-up reads and delivered results, and counts committed fixture operations after setup. It excludes rule-dependent reads, emulator protocol details and billing. The 4,006 initial documents delivered at 1,000 records illustrate the cost of repeatedly opening full-list subscriptions. The automated desktop/mobile workflows exercise real route switching separately. Large **browser DOM** histories and long-session heap behavior remain **NOT TESTED**.

| Records | Duplicate submission p95 | Approval p95 | Check-in p95 | Check-out p95 |
| ---: | ---: | ---: | ---: | ---: |
| 10 | 557.98 ms | 342.38 ms | 249.67 ms | 250.72 ms |
| 50 | 267.89 ms | 169.69 ms | 201.37 ms | 140.00 ms |
| 100 | 189.94 ms | 109.08 ms | 125.98 ms | 124.19 ms |
| 500 | 109.38 ms | 124.63 ms | 94.51 ms | 94.33 ms |
| 1,000 | 141.13 ms | 95.30 ms | 94.05 ms | 94.37 ms |

## Automated checks and release gates

| Requirement | Status | Evidence |
| --- | --- | --- |
| Baseline inventory, deployment fingerprint and independent department audit | **PASS** | 86 tracked paths, repo `6d450ae`, read-only production browser checks and scoped department scores. |
| Production build and lint | **PASS** | Local Vite production build and ESLint completed. |
| Baseline automated tests | **PASS** | 16 utility, 27 rules, 18 browser tests. The added role-revocation regression independently failed against the old rules. |
| Candidate automated tests | **PASS** | 18 utility, 28 rules, 20 browser entries. The browser count includes its parent. |
| Stress and concurrency | **PASS** | 6 test entries, including the parent and all five workloads; 42.6 s total locally. |
| Desktop and mobile demonstration | **PASS · local** | Authorized demo completed the check-in, checkout, analytics and timeline sequence in both layouts. Automated elapsed time was 5.68 s on mobile viewport and 4.30 s on desktop viewport. These are automation timings, not a measured human demonstration. |
| Dependency review | **PASS at high-severity threshold** | npm reported zero production advisories and 14 moderate advisories in the Firebase CLI development dependency tree. No high or critical findings from this scan. |
| Code quality and feature freeze | **PASS** | Removed a service import cycle, consolidated pass validation and collection scope, moved pure filtering into the view library, deferred dashboard loading, and added targeted tests. Existing features and public behavior were retained. |
| No known candidate data-integrity failures | **PASS · tested scope** | All lifecycle and concurrency invariants held on the emulator. Full production integrity is **NOT TESTED**. |
| No unresolved critical vulnerabilities on the public site | **BLOCKED** | The public site still lacks the candidate identity workflow. Privileged live rules and configuration inspection require project access. |
| File-by-file commits and validated push | **PASS · code sequence** | 23 single-file Conventional Commits from the baseline to candidate `75c2fa638ead5c76f076b49fcd0e8440f3996bbc`. The audit report has its own documentation commit. The configured author and existing history were preserved. |
| GitHub Actions | **PASS** | Both the [baseline run](https://github.com/ShamGaneshan2008/AccessFlow/actions/runs/49746149427) and the [candidate code run](https://github.com/ShamGaneshan2008/AccessFlow/actions/runs/49749682708) completed successfully. The report is published separately with no executable changes. |
| Firebase Hosting, rules and necessary indexes | **BLOCKED** | `firebase projects:list --non-interactive` returned “Failed to authenticate, have you run firebase login?”. No release or billing change was made. Existing accounts, visits and indexes were preserved. |
| Deployed identity and demo walkthrough | **BLOCKED** | Real Google sign-in, verification delivery, password-reset delivery, verified sessions, manager permission and live demo actions could not be certified. Public unauthenticated route observations were verified separately. |
| Documentation and rollback | **PASS** | This report, reproducible test commands, walkthrough and [deployment rollback procedure](DEPLOYMENT.md#v3-release-and-rollback). |
| Clean tree | **PASS at publication** | The working tree is checked after the standalone report commit and push. |

**Final gate — BLOCKED.** Local quality gates and a green GitHub run do not change the live release. Complete Firebase CLI sign-in using an authorized account, confirm the project's Spark billing state, inspect active index and Auth settings, deploy the compatible build and rules, and repeat the read-only live checks and authorized mailbox and demo workflows before calling the release complete.
