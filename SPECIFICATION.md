# AccessFlow — Smart Visitor Management System

## 1. Project overview

AccessFlow is a responsive, real-time visitor management web application built using ReactJS and Firebase. It replaces paper-based visitor registers in corporate offices, colleges, factories and residential communities with a digital workflow for requesting, approving and recording visits.

**Project type:** Internship project / MVP
**Deadline:** One day
**Architecture:** React single-page application with Firebase backend services; no separate backend server.

## 2. Problem statement

Traditional visitor registers are difficult to search, maintain and audit. Security personnel cannot easily track current occupancy, pending approvals or visitor history. AccessFlow centralizes these operations in a secure, real-time dashboard.

## 3. Objectives

- Digitize visitor registration and approval.
- Track visitor check-in and check-out timestamps.
- Show live visitor statistics and searchable history.
- Enforce role-based authorization at the database level.
- Deliver a responsive, deployable and demonstrable MVP within one day.

## 4. Technology stack

| Technology | Purpose |
|---|---|
| ReactJS + Vite | Frontend and development environment |
| JavaScript (ES modules) | Application logic |
| React Router | Navigation and protected routes |
| CSS or Tailwind CSS | Responsive interface |
| Firebase Authentication | Email/password accounts |
| Cloud Firestore | Persistent real-time database |
| Firebase Security Rules | Backend authorization and validation |
| Firebase Hosting | Deployment |
| Lucide React | Icons |
| Recharts | Optional analytics chart |

Use compatible stable package versions and commit the generated lockfile. Do not require paid APIs, Cloud Functions, file uploads or a separate backend for the MVP.

## 5. User roles

### Visitor
- Register, log in and log out.
- Submit a visit request containing name, contact number (optional), organisation (optional), person/department to visit, purpose, and requested date/time.
- View only their own requests and status history in real time.
- Cancel their own pending requests.

### Administrator / Security
- Log in using a manually provisioned administrator account.
- View all visit requests and visitor records.
- Approve or reject pending requests; optionally provide a rejection reason.
- Check approved visitors in and checked-in visitors out.
- View live metrics and filter/search visit records.

Do not offer administrator selection during public registration. Administrators must be provisioned using the Firebase console by a trusted project owner. Client-side route guards are UX only; Firestore rules must enforce access.

## 6. Visitor lifecycle

```mermaid
flowchart TD
  A[Visitor submits request] --> B[Pending]
  B --> C[Approved]
  B --> D[Rejected]
  B --> E[Cancelled]
  C --> F[Checked in]
  F --> G[Checked out]
```

Allowed transitions: pending → approved/rejected (admin), pending → cancelled (owner), approved → checked_in (admin), checked_in → checked_out (admin). Rejected, cancelled and checked_out are terminal states. Do not allow arbitrary status edits. Use Firestore transactions for status changes so concurrent actions cannot silently overwrite each other.

## 7. Pages and routes

| Route | Page | Access |
|---|---|---|
| / | Landing page | Public |
| /login | Login | Public |
| /register | Visitor registration | Public |
| /visitor | Visitor dashboard | Visitor |
| /visitor/new | New visit request | Visitor |
| /visitor/history | My visits | Visitor |
| /admin | Admin overview | Admin |
| /admin/visits | Visitor management | Admin |
| * | Not found | Public |

Redirect authenticated users to their role-specific dashboard. Show an authentication loading state before redirecting. Provide a clear recovery message for missing user profiles.

## 8. Dashboard requirements

### Visitor dashboard
- Welcome message, new visit button, and request status summary.
- Recent visits with status badges, requested time and host/department.
- Full visit history and cancellation of pending visits.

### Administrator dashboard
- Total visit requests today (based on requested visit date).
- Pending requests (all dates).
- Visitors currently inside (checked_in status, all dates).
- Completed visits today (based on check-out date).
- Recent requests table with name, host, purpose, date, status and allowed actions.
- Filters by status and date; case-insensitive search by name, host or purpose.
- Optional chart if core functionality is already complete.

Use Firestore onSnapshot listeners with cleanup on unmount. For the small demo, derive metrics from authorized query results; do not imply this approach scales indefinitely. Define 'today' using Asia/Kolkata calendar boundaries and display timestamps in that timezone. Include loading, empty and error states.

## 9. UI/UX design

Build a professional SaaS-style interface, not a generic student CRUD page.

- Clean light theme: white surfaces, slate text, subtle gray borders, blue primary accent (#2563eb).
- Desktop sidebar, mobile navigation, consistent top bar and card layout.
- Use accessible labels, keyboard focus indicators, adequate contrast and responsive tables/cards.
- Status colors: pending amber, approved blue, checked_in green, checked_out gray, rejected red, cancelled gray. Always show textual status as well.
- Use confirmation dialogs for consequential actions and clear success/error feedback.
- Avoid excessive animation, gradients and decorative elements.
- Never display fake metrics as live data. Empty databases should show meaningful empty states.

## 10. Firestore schema

### users/{uid}

| Field | Type | Notes |
|---|---|---|
| displayName | string | Required |
| email | string | Account email |
| role | string | visitor or admin |
| createdAt | timestamp | Server timestamp |

### visits/{visitId}

| Field | Type | Notes |
|---|---|---|
| visitorId | string | Auth UID of owner |
| visitorName | string | Required |
| contactNumber | string | Optional, empty string allowed |
| organisation | string | Optional, empty string allowed |
| host | string | Person or department |
| purpose | string | Reason for visit |
| scheduledAt | timestamp | Requested visit time |
| status | string | pending, approved, rejected, cancelled, checked_in, checked_out |
| createdAt | timestamp | Server timestamp |
| updatedAt | timestamp | Server timestamp |
| reviewedBy | string/null | Admin UID |
| reviewedAt | timestamp/null | Review time |
| rejectionReason | string | Empty unless applicable |
| checkedInAt | timestamp/null | Actual check-in |
| checkedOutAt | timestamp/null | Actual check-out |

Use consistent field names throughout. Initialize nullable lifecycle fields on creation. Treat visitor input as untrusted. Validate required fields, data types, maximum lengths and timestamps. Preserve records rather than allowing destructive deletion in the MVP. Avoid collecting government IDs, photos or other unnecessary sensitive information.

## 11. Security requirements

Generate complete firestore.rules and test them against the schema. Rules must deny access by default.

- Authenticated visitors may create their own profile only with role=visitor; restrict allowed fields. They must never be able to modify their role or create someone else's profile.
- Users may read their own profile; admins may read profiles only where needed. No public profile reads.
- Admin role must come from the trusted users document, not from localStorage or a client-supplied value.
- Visitors can create visits only with their own UID, pending status, server timestamps and empty/null administrative lifecycle fields.
- Visitors can read only their own visits. Their query must include visitorId == currentUser.uid; rules are not filters.
- Visitors may change only status and updatedAt for a pending-to-cancelled transition.
- Admins can read all visits and perform only the lifecycle transitions described above. Restrict affected fields per transition and require appropriate server timestamps and reviewer identity. Keep original visitor details and ownership immutable during transitions.
- Deny client deletions and unknown collections. Never deploy open/test-mode rules.
- Use serverTimestamp() for audit timestamps and request.time validation where applicable.
- Firebase web configuration is not an admin secret; security comes from rules and authentication. Never place service account credentials in client code or Git.
- Include a rules test plan covering anonymous access, cross-user access, role escalation, illegal transitions and allowed workflows. Do not claim tests passed unless executed.

## 12. Suggested folder structure

```text
AccessFlow/
├── public/
├── src/
│   ├── components/
│   │   ├── Navbar.jsx
│   │   ├── Sidebar.jsx
│   │   ├── ProtectedRoute.jsx
│   │   ├── StatusBadge.jsx
│   │   ├── StatCard.jsx
│   │   └── VisitTable.jsx
│   ├── context/AuthContext.jsx
│   ├── pages/
│   │   ├── Landing.jsx
│   │   ├── Login.jsx
│   │   ├── Register.jsx
│   │   ├── VisitorDashboard.jsx
│   │   ├── NewVisit.jsx
│   │   ├── VisitHistory.jsx
│   │   ├── AdminDashboard.jsx
│   │   ├── ManageVisits.jsx
│   │   └── NotFound.jsx
│   ├── services/visitService.js
│   ├── lib/firebase.js
│   ├── App.jsx
│   ├── main.jsx
│   └── index.css
├── .env.example
├── .gitignore
├── firebase.json
├── firestore.rules
├── firestore.indexes.json
├── index.html
├── package.json
├── package-lock.json
├── vite.config.js
└── README.md
```

This structure is a suggestion; consolidate small components if needed to meet the deadline. Include every referenced file and ensure imports match filenames.

## 13. Firebase setup

1. Create a project at https://console.firebase.google.com/ and register a web app.
2. Enable Email/Password in Authentication > Sign-in method.
3. Create a Firestore database using production mode.
4. Copy `.env.example` to `.env.local` and fill in the web configuration.

```env
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
```

5. Deploy the provided rules and indexes to your chosen Firebase project using the CLI, or publish rules in the console and create any necessary indexes.
6. Provision an admin: create an email/password user in Firebase Authentication, copy the UID, and create `users/{uid}` in Firestore with displayName, email, role=admin and createdAt timestamp. Never expose a public admin provisioning action. Do not commit admin credentials.

Handle missing Firebase configuration with a readable error rather than a blank page. Keep .env.local and credentials out of Git.

## 14. Local development (Windows / VS Code)

Install a Node.js version compatible with the chosen Vite version. From the project root:

```powershell
npm install
Copy-Item .env.example .env.local
# Fill .env.local before starting
npm run dev
```

Open the URL printed by Vite (usually http://localhost:5173).

```powershell
npm run build
npm run preview
```

## 15. Deployment

Configure Firebase Hosting to serve the Vite `dist` folder and rewrite unmatched routes to `/index.html`. Include rules and indexes in firebase.json. Do not overwrite the Vite index.html or source code with Firebase defaults.

```powershell
npm run build
npx firebase-tools login
npx firebase-tools use --add
npx firebase-tools deploy --only firestore:rules,firestore:indexes,hosting
```

Choose the intended project explicitly. Verify the hosted app and authentication authorized domains if needed. Do not assume deployment succeeded until the CLI confirms it and the URL is tested. Use Firebase's no-cost services within their applicable quotas; no billing-dependent feature is required for the MVP.

## 16. Acceptance tests

- Visitor can register and log in; duplicate/invalid credentials produce friendly errors.
- A visitor submits a request; it appears immediately on the admin dashboard.
- Admin approves it; visitor sees the status update without refreshing.
- Admin checks visitor in and out; timestamps and metrics update correctly.
- Rejection and visitor cancellation work only for pending requests.
- A second visitor cannot read or modify the first visitor's data.
- A visitor cannot promote themselves or access administrator data via direct SDK calls.
- Anonymous requests are denied; illegal lifecycle transitions are denied.
- Refreshing protected routes retains valid sessions; logout removes protected access.
- Mobile layout, loading, empty and error states work.
- `npm run build` succeeds; hosted deep links load if deployed.

Use Firebase Emulator Suite for security tests if available; otherwise document which checks are manual and which remain unverified. Use synthetic demo data only.

## 17. One-day implementation plan

| Time budget | Work |
|---|---|
| Hour 1 | Scaffold project, configure Firebase, implement auth and roles |
| Hours 2–3 | Visitor request form and real-time history |
| Hours 4–5 | Admin dashboard and lifecycle transitions |
| Hour 6 | Responsive UI, validation, search and filters |
| Hour 7 | Security rules and end-to-end checks |
| Hour 8 | Build, deployment, documentation and demo preparation |

Estimates assume Firebase access and working development tools. Prioritize a working end-to-end flow over optional polish. If short on time, remove charts and landing-page embellishments, not security or validation.

## 18. Future enhancements (not required today)

QR visitor passes, host/employee role, email notifications, multi-organisation support, exportable reports, scheduled visit reminders and scalable server-side analytics. Do not implement these until the MVP passes its acceptance criteria.

## 19. Demo script

Open the visitor account in one browser and the admin account in a separate browser profile/incognito window. Create a fictional meeting request, show it appear on the admin dashboard, approve it, demonstrate the visitor's live status change, check in, then check out. Show the updated metrics and history. Explain Firebase Authentication, Firestore listeners and database security rules.

## 20. Instructions for the AI coding agent

Act as a senior full-stack engineer and implement this specification as a complete runnable project, not merely a tutorial or UI mockup.

1. Inspect the existing workspace first; preserve useful existing work. If empty, scaffold a Vite React project.
2. Implement the smallest complete end-to-end MVP using the specified stack. Make reasonable nonessential design decisions without blocking on questions.
3. Write all source files, package scripts, configuration, security rules, indexes, and `.env.example`. Use real Firebase SDK calls, not hardcoded mock authentication or fake database operations.
4. Ensure the UI is professional, responsive and accessible. Reuse components and isolate authentication/database logic.
5. Install dependencies and run lint (if configured), build and available tests. Fix errors before declaring completion. Do not fabricate results or bypass security to make tests pass.
6. If live Firebase credentials or project access are missing, complete the code and provide precise user setup steps; clearly identify untested integration. Never invent credentials or deploy to an unintended project.
7. Maintain README setup instructions and report files created/changed, commands executed, test results, remaining blockers and exact launch/deployment instructions. Do not mark the application production-ready merely because the demo works.
8. Keep scope within a single day. Finish required workflows before optional features. Do not add AI services, payments, external APIs or unnecessary backend infrastructure.

**Definition of done:** A visitor and trusted administrator can authenticate, complete the full request-to-checkout workflow with real-time updates, and access only permitted records; the project builds successfully and has reproducible setup instructions. Any unverified live integration must be explicitly documented.
