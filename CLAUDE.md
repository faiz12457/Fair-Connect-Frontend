> Integration update (2026-12-11): Axios and Redux Toolkit are implemented at the user's request. CODEX_LOGIN_FRONTEND_GUIDE.txt is the current login contract: POST /auth/login now exists with credentialed CORS. Live auth stores the user/access token only in Redux memory; reload requires sign-in. No refresh/logout/current-user or dashboard data endpoints exist. Live role routes show the signed-in account overview until profile/fair APIs are supplied. Demo mode remains opt-in with VITE_DEMO_MODE=true. Read README.md for current setup and limitations. Historical prototype statements below do not override the current guide. The user requested implementation only and will test it themselves; do not run tests unless requested.

# CLAUDE.md — FairConnect Frontend

This document is the authoritative architectural and engineering reference for AI coding agents working on **FairConnect Frontend**. Every file path, symbol name, route, schema, and behavior documented here is derived directly from the repository source code.

---

## 1. Project Overview

**FairConnect** is a university career fair management and talent-matching web application (built as a BSCS Final Year Project for the **University of Lahore (UOL)**).

- **Current State**: Interactive frontend prototype running entirely in the browser with seeded illustrative data (`src/data/seed.js`), `localStorage`/`sessionStorage` persistence, cross-tab synchronization, and simulated async API boundaries (`src/lib/authApi.js`, `src/lib/superAdminApi.js`).
- **No Backend Repository Present**: There is no live HTTP backend connected to this codebase yet. No `fetch()` calls, Axios instances, or backend source files exist in this repository.

---

## 2. Project Purpose

FairConnect digitizes university career fairs before, during, and after fair day across four user roles:

1. **Students (`student`)**: Build a single digital career profile, control privacy (CGPA and links visibility, per-fair visibility), view AI-assisted company/role match suggestions, check in at the fair gate, scan company stall QR codes to share their profile with explicit consent, track application statuses, respond to interview invitations, and review post-fair skill-gap feedback.
2. **Recruiters (`recruiter`)**: Register a company (subject to Career Services approval), configure a public stall profile, post active/paused job roles, view aggregate pre-fair student pool statistics, print/download their stall QR poster, monitor a live match-ranked candidate dashboard on fair day, manage candidates through a hiring pipeline, schedule/conduct interviews, export CSVs, and invite teammates.
3. **University Admins (`admin`)**: Run career fair operations—create and transition fairs (`upcoming` → `live` → `ended` → `archived`), approve/reject companies, assign floor-plan stalls and add stall slots/zones, generate/revoke stall QRs, monitor live fair activity and gate check-ins, tune AI matching weights, suspend/reactivate student and recruiter accounts, manage university settings/allowed student email domains, export aggregate reports, and view operational audit logs.
4. **Super Admins (`super_admin`)**: Govern platform administrators—invite University Admins via single-use 72-hour hashed tokens, resend or revoke invitations, track simulated email delivery failures, suspend or reactivate University Admin accounts with mandatory reasons, and review a filterable append-only audit log covering admin management, auth events, and fair operations.

---

## 3. Technology Stack

Verified against `package.json`, `.mise.toml`, `vite.config.js`, and `src/index.css`:

| Category | Package / Tool | Version / Spec | Notes |
| --- | --- | --- | --- |
| Runtime / PM | Node.js / pnpm | Node `22`, pnpm `10.34.3` | Defined in `.mise.toml` |
| Framework | `react`, `react-dom` | `^19.0.0` | `React.StrictMode` in `src/main.jsx` |
| Build Tool | `vite`, `@vitejs/plugin-react` | `^8.0.5`, `^6.0.0` | Custom Figma Make Vite plugins in `vite.config.js` |
| Routing | `react-router` | `^8.5.0` | Data router (`createBrowserRouter`, `RouterProvider`) |
| Styling | `tailwindcss`, `@tailwindcss/vite` | `^4.0.0` | Tailwind CSS v4 CSS-first config in `src/index.css` |
| Forms & Validation | `formik`, `yup` | `^2.4.9`, `^1.7.1` | Bound via helpers in `src/lib/form.js` & schemas in `src/lib/schemas.js` |
| Icons | `lucide-react` | `^1.61.0` | Used across UI primitives and pages |
| Animations | `motion` (`motion/react`) | `^14.5.0` | Modals, Drawers, QR scan feedback, LiveDashboard rows |
| Charts | `recharts` | `^3.10.1` | BarChart, AreaChart themed via `useChartTheme()` |
| QR Codes | `qrcode.react` | `^4.2.0` | `QRCodeCanvas` (poster download/print), `QRCodeSVG` (admin views) |
| Toasts | `react-toastify` | `^11.1.0` | Wrapped by `src/lib/toast.jsx` and `src/components/shared/CustomToast.jsx` |
| Formatter | `oxfmt` | `^0.2.0` | Configured via `pnpm run format` |

**Explicitly NOT installed**: `@reduxjs/toolkit`, `react-redux`, `axios`, `typescript`, `eslint`, or any testing framework (Vitest/Jest/Playwright).

---

## 4. Architecture Overview

The application uses a **flat, client-side reactive store** with **role-segmented page directories**:

- **Entry & Router**: `src/main.jsx` mounts `src/App.jsx`, which renders `<RouterProvider router={router} />` from `src/app/router.jsx`.
- **Global Store**: `src/store/store.js` holds the entire application state in memory, persisted in `localStorage` (`fairconnect-demo-v1`), synchronized across browser tabs via `BroadcastChannel('fairconnect')` and `window` `storage` events, and subscribed to via React's `useSyncExternalStore` (`useStore()`, `useSession()`).
- **Per-Tab Session**: `sessionStorage` (`fairconnect-session`) stores the signed-in `userId` per tab so multiple roles can be tested simultaneously in separate tabs against the same shared `localStorage` data.
- **API Boundary Adapters**: `src/lib/authApi.js` and `src/lib/superAdminApi.js` expose async functions that mirror planned backend REST endpoints and error codes while delegating to `actions` in `src/store/store.js`.
- **UI & Design System**: All base UI primitives live in `src/components/ui/index.jsx` and style through semantic CSS tokens defined in `src/index.css` (`@theme static` + `html.dark` overrides).
- **Role Shells & Guards**: Each authenticated area (`/student`, `/recruiter`, `/admin`, `/super-admin`) wraps its nested routes in a role shell (`StudentShell`, `RecruiterShell`, `AdminShell`, `SuperAdminShell`), each enforcing `<RequireRole role="..." />` from `src/components/shared/Guards.jsx`.

---

## 5. Directory Structure

```text
Fair-Connect-Frontend/
├── .figma/make/                # Figma Make build/dev/deploy scripts & site.json metadata
├── public/
│   └── favicon.svg             # App icon
├── src/
│   ├── app/
│   │   └── router.jsx          # Root layout (ScrollRestoration, ToastContainer, DemoPanel) + all routes
│   ├── components/
│   │   ├── domain/             # Domain-specific composite components
│   │   │   ├── ResumeUploader.jsx
│   │   │   ├── SkillInput.jsx
│   │   │   └── StudentProfileView.jsx
│   │   ├── shared/             # Cross-role layout shells, guards, notifications, theme, demo panel
│   │   │   ├── AuthLayout.jsx
│   │   │   ├── CustomToast.jsx
│   │   │   ├── DashboardShell.jsx
│   │   │   ├── DemoPanel.jsx
│   │   │   ├── Guards.jsx
│   │   │   ├── NotificationBell.jsx
│   │   │   ├── NotificationsList.jsx
│   │   │   ├── PublicShell.jsx
│   │   │   ├── ResendButton.jsx
│   │   │   └── ThemeToggle.jsx
│   │   └── ui/
│   │       └── index.jsx       # Reusable UI primitives (Button, Card, Modal, Drawer, Field, etc.)
│   ├── data/
│   │   └── seed.js             # Deterministic initial dataset (createSeed())
│   ├── lib/                    # Pure utilities, validation, API adapters, theme, matching
│   │   ├── adminInvites.js     # Admin invite constants, token/SHA-256 helpers, status badges
│   │   ├── authApi.js          # Async auth/verify/invite boundary + resend cooldown storage
│   │   ├── csv.js              # Client-side CSV export (downloadCSV)
│   │   ├── form.js             # Formik binding helpers (inputProps, fieldError, validateStep, etc.)
│   │   ├── format.js           # Date/time formatting, status labels, initials, uid, cx
│   │   ├── match.js            # Deterministic candidate-job match scoring & AI summary generator
│   │   ├── qr.js               # Stall QR & check-in URL builders
│   │   ├── schemas.js          # All Yup validation schemas & multi-step field maps
│   │   ├── stalls.js           # Stall/zone constants and pure helpers
│   │   ├── superAdminApi.js    # Async Super Admin API boundary
│   │   ├── theme.js            # Light/dark theme store + Recharts theme helper
│   │   └── toast.jsx           # react-toastify adapter preserving toast({ title, ... }) API
│   ├── pages/
│   │   ├── admin/              # University Admin pages (18 JSX + common.js)
│   │   ├── public/             # Unauthenticated / shared routes (9 pages)
│   │   ├── recruiter/          # Recruiter pages (18 JSX + common.js)
│   │   ├── student/            # Student pages (22 JSX + common.js)
│   │   └── super-admin/        # Super Admin pages (11 JSX + common.js)
│   ├── store/
│   │   └── store.js            # External store, localStorage migrations, session, domain actions
│   ├── App.jsx                 # Top-level RouterProvider
│   ├── index.css               # Tailwind v4 setup, @theme tokens, dark palette, toast styles
│   └── main.jsx                # ReactDOM root mount
├── index.html                  # Pre-paint theme detection script + #root mount
├── jsconfig.json               # Path alias @/* -> ./src/*
├── package.json                # Dependencies and npm/pnpm scripts
└── vite.config.js              # Vite configuration & Figma Make plugins
```

### Placement Conventions

- **Pages**: `src/pages/<role>/<PageName>.jsx` with role-specific hooks/constants in `src/pages/<role>/common.js` and role layout shell in `src/pages/<role>/<Role>Shell.jsx`.
- **Reusable UI primitives**: `src/components/ui/index.jsx`.
- **Cross-role shared components**: `src/components/shared/`.
- **Domain composite widgets**: `src/components/domain/`.
- **Global state & mutations**: `src/store/store.js`.
- **Validation & form helpers**: `src/lib/schemas.js` and `src/lib/form.js`.
- **Async service boundaries**: `src/lib/authApi.js`, `src/lib/superAdminApi.js` (or new `*Api.js` files in `src/lib/`).
- **Pure utilities**: `src/lib/`.

---

## 6. Application Entry Points

1. **`index.html`**:
   - Sets `<meta name="color-scheme" content="light dark" />` and `<meta name="theme-color" content="#ffffff" />`.
   - Executes an inline pre-paint script reading `localStorage.getItem('fairconnect-theme')` (or OS `prefers-color-scheme: dark`), toggling `html.dark` and `document.documentElement.style.colorScheme` before first paint to prevent theme flash.
   - Mounts `/src/main.jsx` into `<div id="root"></div>`.
2. **`src/main.jsx`**:
   - Imports `./index.css` and renders `<App />` inside `<React.StrictMode>`.
3. **`src/App.jsx`**:
   - Renders `<RouterProvider router={router} />` using `router` from `@/app/router`.
4. **`src/app/router.jsx` (`Root` component)**:
   - Wraps `<Outlet />` with `<ScrollRestoration />`, `<ToastContainer />` (from `react-toastify` synced with `useTheme()`), and `<DemoPanel />` (floating bottom-left prototype control widget).

---

## 7. Routing Architecture

Configured via `createBrowserRouter` in `src/app/router.jsx` with `basename: import.meta.env.BASE_URL.replace(/\/$/, "") || "/"` and root `errorElement: <ErrorPage />`.

### Public & Cross-Role Routes

| Path | Component | Layout / Guard | Notes |
| --- | --- | --- | --- |
| `/` | `Landing` | `PublicShell` | Marketing landing page |
| `/login` | `Login` | `AuthLayout` | Supports `?returnTo=`, `?verified=1`, `?reason=suspended`, `?invited=1` |
| `/register` | `ChooseRole` | `AuthLayout` | Role selector (Student / Recruiter) |
| `/register/student` | `RegisterStudent` | `AuthLayout` | Student registration |
| `/register/recruiter` | `RegisterRecruiter` | `AuthLayout` | Company + recruiter registration |
| `/verify-email` | `VerifyEmail` | `AuthLayout` | Check-inbox + demo inbox, or `?token=` verification |
| `/forgot-password` | `ForgotPassword` | `AuthLayout` | Local UI state confirmation only (prototype stub) |
| `/accept-invite` | `AcceptInvite` | `AuthLayout` | Admin invite acceptance (`?token=`), strips token from URL via `history.replaceState` |
| `/c/:companyId/:fairId` | `ShareConsent` | Standalone `Frame` | QR scan consent target (`?t=<qrCode>`) |
| `/fair/:fairId/checkin` | `CheckIn` | Standalone card | Student gate check-in QR target |
| `/403` | `ErrorPage code={403}` | Standalone | Forbidden access page |
| `*` | `ErrorPage code={404}` | Standalone | Root fallback |

### Student Routes (`/student` — wrapped in `StudentShell` / `RequireRole role="student"`)

| Path | Component | Notes |
| --- | --- | --- |
| `/student` | `StudentHome` | Index dashboard; redirects to `/student/onboarding` if `!student.onboarded` |
| `/student/onboarding` | `Onboarding` | 6-step profile wizard (renders without sidebar/tab bar) |
| `/student/profile` | `ProfilePreview` | Recruiter-perspective profile preview + AI summary preview |
| `/student/profile/edit` | `ProfileEdit` | Sectioned profile editor with `useBlocker` unsaved-changes guard |
| `/student/profile/resume` | `Resume` | Resume upload/remove + simulated download |
| `/student/fairs/:fairId` | `StudentFairDetail` | Fair metadata + searchable stall directory |
| `/student/companies` | `Companies` | Approved companies directory with search, filters, bookmarks |
| `/student/companies/:companyId` | `CompanyDetail` | Company profile, stall number, job list with private match scores |
| `/student/suggestions` | `Suggestions` | Private ranked list of companies to visit |
| `/student/scan` | `Scan` | Simulated QR scanner, stall picker bottom sheet, manual stall code entry |
| `/student/shared/:interactionId` | `Shared` | Post-share confirmation with best-fit role & score |
| `/student/activity` | `Activity` | Fair-filterable list of shared profiles and statuses |
| `/student/activity/:interactionId` | `InteractionDetail` | Match score breakdown, skill chips, status timeline |
| `/student/interviews` | `Interviews` | Interview invites: pick slot, propose time, decline |
| `/student/interviews/:id/prep` | `InterviewPrep` | Role-tailored checklist and expected interview questions |
| `/student/notifications` | `Notifications` | `NotificationsList to="student:<id>"` |
| `/student/settings` | `Account` | Sign-in details, password demo form, sign out, deletion request modal |
| `/student/settings/privacy` | `Privacy` | Toggle `showCgpa`, `showLinks`, per-fair `hiddenFairs` |
| `/student/feedback/:fairId` | `Feedback` | Post-fair skill-gap demand vs student skills |

### Recruiter Routes (`/recruiter` — wrapped in `RecruiterShell` / `RequireRole role="recruiter"`)

Note: If `!company || company.status !== "approved"`, `RecruiterShell` intercepts **all** `/recruiter/*` routes and renders `<Pending />`.

| Path | Component | Notes |
| --- | --- | --- |
| `/recruiter` | `RecruiterOverview` | Checklist, KPIs, top candidates, booked interviews |
| `/recruiter/stall` | `StallProfile` | Company profile editor with live student preview card |
| `/recruiter/qr` | `StallQR` | Printable/downloadable stall QR poster, URL copy, regen request |
| `/recruiter/jobs` | `Jobs` | Active/paused jobs grid with toggle & delete |
| `/recruiter/jobs/new` | `JobEditor` | Create job |
| `/recruiter/jobs/:id` | `JobEditor` | Edit job |
| `/recruiter/pool` | `PoolStats` | Aggregate student pool analytics (no individual PII) |
| `/recruiter/live` | `LiveDashboard` | Locked pre-fair; live ranked leaderboard, filters, skill heatmap, feed, `?open=` drawer |
| `/recruiter/candidates/:interactionId` | `Candidate` | Full-page `CandidatePanel` (403 if wrong `companyId`) |
| `/recruiter/interviews` | `RecruiterInterviews` | Interview agenda + time slot manager |
| `/recruiter/pipeline` | `Pipeline` | Tabbed status table, bulk shortlist/skip, CSV export |
| `/recruiter/analytics` | `RecruiterAnalytics` | Hourly scans, funnel, top skills, score distribution |
| `/recruiter/team` | `Team` | Company team table + invite teammate modal |
| `/recruiter/settings` | `RecruiterSettings` | Read-only account info, local notification switches, demo password inputs |
| `/recruiter/notifications` | `RecruiterNotifications` | `NotificationsList to="company:<id>"` |
| `/recruiter/*` | `ErrorPage` | 404 |

### Admin Routes (`/admin` — wrapped in `AdminShell` / `RequireRole role="admin"`)

| Path | Component | Notes |
| --- | --- | --- |
| `/admin` | `AdminOverview` | Fair banner, KPIs, to-do blockers, pending companies |
| `/admin/fairs` | `Fairs` | List of fairs sorted by date |
| `/admin/fairs/new` | `FairWizard` | 5-step fair creation wizard |
| `/admin/fairs/:id` | `FairDetail` | Fair status switcher (`upcoming`/`live`/`ended`/`archived`), stats, companies |
| `/admin/fairs/:id/stalls` | `Stalls` | Zone-grouped floor plan, company assignment, QR generate/revoke/regen, `AddStallSlotsModal` |
| `/admin/fairs/:id/live` | `LiveMonitor` | Live check-in/share stats, stall activity grid, latest shares feed |
| `/admin/fairs/:id/checkin` | `AdminCheckIn` | Gate QR display, manual student check-in search, attendance list |
| `/admin/companies` | `AdminCompanies` | Tabbed company review (`pending`/`approved`/`rejected`/`all`), detail drawer (`?open=`) |
| `/admin/students` | `AdminStudents` | Paginated student directory (`PAGE_SIZE = 25`), filters, `StudentDetailDrawer` (`?open=`) |
| `/admin/analytics` | `AdminAnalytics` | Fair-wide KPIs, outcome funnel, peak hours, dept breakdown, demand vs supply |
| `/admin/reports` | `Reports` | Printable employability summary + CSV export |
| `/admin/settings` | `UniversitySettings` | University profile + allowed student email domains |
| `/admin/settings/ai` | `AISettings` | Per-fair matching weights editor (`WeightsEditor`) |
| `/admin/users` | `Users` | Manage `student` and `recruiter` status (`active`/`suspended`); `admin` rows read-only |
| `/admin/audit` | `Audit` | Searchable `operations` category audit entries only |
| `/admin/notifications` | `AdminNotifications` | `NotificationsList to="admin"` |
| `/admin/*` | `ErrorPage` | 404 |

### Super Admin Routes (`/super-admin` — wrapped in `SuperAdminShell` / `RequireRole role="super_admin"`)

| Path | Component | Notes |
| --- | --- | --- |
| `/super-admin` | `SuperAdminOverview` | Platform stats, admin status breakdown, quick actions, recent activity & invites |
| `/super-admin/admins` | `Administrators` | Paginated University Admin directory (`?status=`, `?open=`), `AdminDetailDrawer`, `SuspendAdminDialog`, `InviteAdminModal` |
| `/super-admin/invitations` | `Invitations` | Filtered invitations table (`pending`/`expired`/`revoked`/`accepted`/`all`), `InvitationDrawer`, resend/revoke actions |
| `/super-admin/activity` | `ActivityLog` | Full read-only expandable audit log across `admin_management`, `auth`, and `operations` |
| `/super-admin/notifications` | `SuperAdminNotifications` | `NotificationsList to="super_admin"` |
| `/super-admin/*` | `ErrorPage` | 404 |

---

## 8. Authentication and Session Management

### Session Storage
- **Per-tab session**: `sessionStorage` key `fairconnect-session` holds `userId` (`src/store/store.js`).
- **Demo password**: Seeded accounts use `demo1234`. Passwords are stored in plaintext inside the local demo store (`state.users`).
- **Session hook**: `useSession()` returns `{ user, student, company }`. `homeFor(user)` maps roles to `/student`, `/recruiter`, `/super-admin`, `/admin` (or `/login`).

### Login Flow (`src/pages/public/Login.jsx` + `actions.login`)
1. Email is normalized (`trim().toLowerCase()`) and matched against `state.users`.
2. Password is checked directly (`user.password !== password` → returns `{ ok: false, code: 'invalid' }`). Privileged failed logins (`admin` / `super_admin`) write an `auth.login_failed` audit entry.
3. Suspended accounts (`user.status === 'suspended'`) are blocked with `{ ok: false, code: 'suspended' }`; privileged attempts log `auth.login_blocked_suspended`.
4. Unverified emails (`!isEmailVerified(user)`, i.e. `user.emailVerified === false`) are checked **only after password verification** (preventing email enumeration) and return `{ ok: false, code: 'unverified', email }`, prompting resend/inbox navigation.
5. On success: `recordSignIn` updates `user.lastLoginAt` (and logs `auth.login_succeeded` for privileged users), `setSession(user.id)` updates `sessionStorage`, and `Login` redirects to `returnTo` (validated to start with `/c/`, `/fair/`, or the user's `homeFor(user)` prefix) or `homeFor(user)`.

### Registration & Email Verification (`src/lib/authApi.js` + `src/pages/public/VerifyEmail.jsx`)
- **Student registration (`registerStudent`)**:
  - Validates email domain against `state.university.domains` (default: `uol.edu.pk`, `student.uol.edu.pk`).
  - Existing email returns `{ ok: true, email }` without modifying the account (triggers `handleExistingSignup`: resends verify link up to `RESEND_LIMIT_PER_HOUR = 3` if unverified, or sends `account_exists` notice to `emailOutbox` if verified).
  - Checks unique `rollNo` (case-insensitive).
  - Creates `student` (`onboarded: false`) and `user` (`emailVerified: false`), issues a 24-hour `email_verify` token (`EMAIL_TOKEN_TTL_MS`), and writes to `state.emailOutbox`.
- **Recruiter registration (`registerRecruiter`)**:
  - Rejects free webmail domains (`gmail`, `yahoo`, `hotmail`, `outlook`) in `recruiterRegisterSchema`.
  - Creates `company` (`status: 'pending'`), appends `companyId` to non-ended/non-archived fairs, creates `user` (`emailVerified: false`), pushes an `'admin'` notification, and issues an `email_verify` token.
- **Email verification (`verifyEmail(token)` → `actions.consumeEmailToken`)**:
  - Never creates a session automatically; marks `user.emailVerified = true` and `emailVerifiedAt`, then routes user to `/login?verified=1` (with `&returnTo=/student/onboarding` for students).
  - Handles `TOKEN_INVALID`, `ALREADY_VERIFIED`, `TOKEN_SUPERSEDED`, and `TOKEN_EXPIRED`.
  - Resend cooldown (`RESEND_COOLDOWN_S = 60`) is tracked per email per tab in `sessionStorage` (`fc-resend-at`) and `fc-pending-email`.
  - **Demo Inbox**: When `AUTH_MODE === 'demo'`, `VerifyEmail.jsx` renders `<DemoInbox />` reading `state.emailOutbox` with buttons to open verification links or simulate expiry (`actions.demoExpireToken`).

### Logout & Instant Suspension Enforcement
- `actions.logout()` logs `auth.logout` for active privileged users and clears `sessionStorage`.
- `RequireRole` (`src/components/shared/Guards.jsx`) checks `user.status === 'suspended'` on every render; because `BroadcastChannel('fairconnect')` and `storage` events sync state across tabs, suspending a user in one tab immediately signs out open tabs on next render via `<SuspendedSignOut />` → `/login?reason=suspended`.

---

## 9. Role-Based Access Control

Implemented via `RequireRole` (`src/components/shared/Guards.jsx`), shell-level checks, action-level checks in `src/store/store.js`, and resource ownership checks in detail pages:

| Role (`user.role`) | Home Route | Shell / Guard | Scope & Restrictions |
| --- | --- | --- | --- |
| `student` | `/student` | `StudentShell` (`RequireRole role="student"`) | Redirects to `/student/onboarding` until `student.onboarded` is true. Can only view own interactions (`ix.studentId === student.id`, else 403) and own interviews. Cannot see unapproved companies (`c.status === 'approved'`) or archived fairs. |
| `recruiter` | `/recruiter` | `RecruiterShell` (`RequireRole role="recruiter"`) | Blocked by `<Pending />` screen until `company.status === 'approved'`. Interactions, jobs, slots, and interviews are strictly scoped to `user.companyId` (`requireRecruiterInteraction` in `store.js`; `Candidate.jsx` returns 403 on mismatch). Pool stats show aggregates only—never individual students. |
| `admin` | `/admin` | `AdminShell` (`RequireRole role="admin"`) | Can manage fairs, stalls, QRs, company approvals, student/recruiter suspension (`setUserStatus` forbids modifying `admin` or `super_admin`), AI weights, and university settings. `Audit.jsx` only displays `category === 'operations'`. Cannot access `/super-admin`. |
| `super_admin` | `/super-admin` | `SuperAdminShell` (`RequireRole role="super_admin"`) | Manages University Admins (`inviteAdmin`, `resendAdminInvitation`, `revokeAdminInvitation`, `suspendAdmin`, `reactivateAdmin`). Cannot suspend self (`CANNOT_MODIFY_SELF`). Views full audit log (`admin_management`, `auth`, `operations`). |

---

## 10. State Management (Custom `useSyncExternalStore` Store — No Redux)

**Important**: This codebase does **not** use Redux, Redux Toolkit, Zustand, or React Context for global state. All global state lives in `src/store/store.js`.

### Architecture of `src/store/store.js`
- **Backing Store**: Single module-level `state` object initialized from `localStorage.getItem('fairconnect-demo-v1')` or `createSeed()` (`src/data/seed.js`).
- **Schema Migrations**: `VERSION = 4` with chained `MIGRATIONS` (`1→2` per-fair zones, `2→3` removed academic verification in favor of email verification, `3→4` Super Admin role, `adminInvitations`, structured `audit`).
- **Subscriptions**:
  - `useStore()`: Subscribes via React's `useSyncExternalStore` and returns the full `state` object.
  - `useSession()`: Subscribes to both `useStore()` and `sessionListeners`, returning `{ user, student, company }`.
  - `onStoreEvent(fn)`: Subscribes to domain events emitted on mutations (e.g., `{ type: 'interaction', companyId, studentId }`, `{ type: 'checkin' }`, `{ type: 'interview' }`, `{ type: 'reset' }`), including events synced from other tabs.
  - `getState()`, `getSessionUser()`: Non-reactive reads for helpers/actions.
- **Mutations (`commit(mutator, event)`)**:
  - Clones state with `structuredClone(state)`, executes `mutator(draft)`, reassigns `state`, writes JSON to `localStorage`, notifies local listeners, and posts `{ type: 'sync', event }` on `BroadcastChannel('fairconnect')`.
- **Top-Level State Shape** (from `createSeed()`):
  - `version`, `university`, `users`, `students`, `companies`, `jobs`, `fairs`, `stalls`, `slots`, `interactions`, `interviews`, `notifications`, `checkins`, `emailTokens`, `emailOutbox`, `audit`, `adminInvitations`, `meta`.

### Selector / Context Helpers
Each role directory provides a `common.js` hook wrapping `useStore()` and `useSession()`:
- `src/pages/student/common.js`: `useStudent()`, `suggestionsFor(s, student, fair)`
- `src/pages/recruiter/common.js`: `useRecruiter()`, `useTick(ms)`
- `src/pages/admin/common.js`: `useAdmin()`, `useFairParam()`
- `src/pages/super-admin/common.js`: `useSuperAdmin()`, `useNow(intervalMs)`, `platformStats(s, now)`, `adminsOf(s)`, etc.

---

## 11. API Integration Architecture

There are **no real HTTP endpoints** called by this prototype. However, two async boundary modules exist in `src/lib/` to isolate future backend integration:

1. **`src/lib/authApi.js`** (`AUTH_MODE = 'demo'`):
   - Simulates `400ms` latency and returns `{ ok, code?, message?, ... }`.
   - Functions and planned HTTP mappings documented in its header:
     - `registerStudent(values)` → `POST /api/v1/auth/register/student`
     - `registerRecruiter(values)` → `POST /api/v1/auth/register/recruiter`
     - `resendVerification(email)` → `POST /api/v1/auth/verify-email/resend`
     - `verifyEmail(token)` → `POST /api/v1/auth/verify-email`
     - `adminResendVerification(studentId)` → `POST /api/v1/admin/students/:id/resend-verification`
     - `inspectInvite(token)` → `POST /api/v1/auth/invites/inspect` (hashes token via `sha256Hex(token)`)
     - `acceptInvite({ token, name, password })` → `POST /api/v1/auth/invites/accept`
   - Also exports `cooldownLeft`, `markResent`, `rememberPendingEmail`, `pendingEmail`, `RESEND_COOLDOWN_S`.

2. **`src/lib/superAdminApi.js`**:
   - Simulates `450ms` latency and delegates to `actions` in `src/store/store.js`.
   - Generates invitation tokens client-side in demo mode (`randomToken()`, `sha256Hex(token)`, `inviteLink(token)`).
   - Functions: `inviteAdmin`, `resendInvitation`, `revokeInvitation`, `suspendAdmin`, `reactivateAdmin`.

All other mutations (student profile updates, QR share creation, recruiter pipeline updates, interviews, fair/stall/QR admin actions) currently call `actions.*` synchronously from `@/store/store`.

---

## 12. Axios Configuration (Not Used)

- **Axios is not installed** in `package.json`, and no Axios instance, base URL env var, or request/response interceptors exist.
- All async error handling currently relies on the `{ ok: boolean, code?: string, message?: string, field?: string }` return convention from `authApi.js`, `superAdminApi.js`, and `actions.*`.

---

## 13. Frontend Feature Workflows

### Core Fair Lifecycle & QR Profile Share
1. **Fair Creation & Setup**: Admin creates a fair via `FairWizard.jsx` (`upcoming`, 4–60 stalls, default zones `A`/`B`/`C`, default weights `40/20/25/15`), optionally adds stall slots/zones via `AddStallSlotsModal.jsx`, assigns approved companies to stalls (`Stalls.jsx`), and generates unique stall QR codes (`actions.generateQR`).
2. **Gate Check-In**: Admin displays `checkinUrl(fairId)` QR or checks students in manually (`src/pages/admin/CheckIn.jsx`). Students scan `/fair/:fairId/checkin` (`src/pages/student/CheckIn.jsx`) to record attendance in `state.checkins` (only allowed when fair is `upcoming` or `live`).
3. **Going Live**: Admin sets fair status to `live` (`FairDetail.jsx` or `DemoPanel.jsx`), pushing notifications to all students and participating companies.
4. **Stall QR Scan & Consent**:
   - Student opens `/student/scan` (`Scan.jsx`) or scans a stall QR URL `/c/:companyId/:fairId?t=<code>` (`ShareConsent.jsx`).
   - `validateShare(companyId, fairId, code)` checks: valid fair/company, active non-revoked QR matching `code`, signed-in `student` user, `isEmailVerified`, `fair.status === 'live'`, `student.onboarded`, `!hiddenFairs.includes(fairId)`, and no duplicate interaction for `(studentId, companyId, fairId)`.
   - Student reviews exactly what will and will not be shared (phone, roll number, and other company activity are never shared) and taps **Share My Profile** (`actions.shareProfile`).
5. **AI Match Computation (`src/lib/match.js`)**:
   - At share time, `createInteraction()` runs `bestJobMatch(student, activeCompanyJobs, fair.weights)`.
   - Score breakdown (`score` capped at `99`): `skills` (normalized with `SYNONYMS`), `cgpa` (`min(student.cgpa / job.minCgpa, 1)`), `fyp` (token overlap between FYP and job text), and `certs`.
   - Snapshot of `score`, `breakdown`, `matchedSkills`, `missingSkills`, and `weights` is stored on the interaction so later weight/job edits don't mutate historical rankings.

---

## 14. Student Features

- **Onboarding (`Onboarding.jsx`)**: 6-step wizard (`Academic`, `Skills`, `FYP`, `Resume`, `Links`, `Privacy`) using `ONBOARDING_STEP_FIELDS` and `onboardingSchema` (requires `cgpa > 0` and `>= 3` skills).
- **Profile Management (`ProfilePreview.jsx`, `ProfileEdit.jsx`, `Resume.jsx`)**:
  - Live recruiter-view preview (`StudentProfileView.jsx`), completeness percentage (`completeness(student)`), and per-company `aiSummary()` preview.
  - `ProfileEdit.jsx` blocks navigation on unsaved changes via React Router `useBlocker`.
  - `ResumeUploader.jsx` simulates parsing `.pdf`/`.doc`/`.docx` files (1.5s skeleton) and lets the student confirm extracted skills before saving.
- **Discovery & Bookmarks (`Companies.jsx`, `CompanyDetail.jsx`, `Suggestions.jsx`, `FairDetail.jsx`)**:
  - Search by name/industry/role/skills, filter by industry/type/saved, bookmark companies (`actions.toggleBookmark`), view private match scores per job, and browse ranked suggestions.
- **QR Scanning & Sharing (`Scan.jsx`, `ShareConsent.jsx`, `Shared.jsx`)**:
  - Simulated camera reticle, searchable stall picker bottom sheet, manual stall code form (`stallCodeSchema`), and explicit consent flow.
- **Activity & Interviews (`Activity.jsx`, `InteractionDetail.jsx`, `Interviews.jsx`, `InterviewPrep.jsx`)**:
  - Track interaction status timeline (`pending` → `reviewed` → `shortlisted` → `interview_invited` → `interview_scheduled` → `interview_completed` / `rejected`).
  - Confirm an offered interview slot (`respondToInvite`), propose an alternate time (`proposeTime`), decline (`declineInvite`), and view interview prep questions (`InterviewPrep.jsx`).
- **Privacy & Account (`Privacy.jsx`, `Account.jsx`, `Feedback.jsx`)**:
  - Toggle `showCgpa`, `showLinks`, and per-fair `hiddenFairs`.
  - View post-fair skill-gap demand vs. personal skills (`Feedback.jsx`).

---

## 15. Recruiter Features

- **Approval Gate (`Pending.jsx`)**: Until Career Services sets `company.status === 'approved'`, all `/recruiter/*` routes display company approval progress or rejection reason.
- **Stall Setup (`StallProfile.jsx`, `StallQR.jsx`, `Jobs.jsx`, `JobEditor.jsx`)**:
  - Edit industry, city, website, size, about, perks, and brand swatch color with a sticky live student card preview.
  - Download stall QR poster PNG (from `QRCodeCanvas`), open print window, copy stall link, or request QR regeneration (`requestQrRegeneration`).
  - Create, edit, pause/activate, and delete jobs (`jobSchema`).
- **Pre-Fair Pool Insights (`PoolStats.jsx`)**: Aggregate-only Recharts visualizations (departments, CGPA bands for disclosed students, top skills, likely 70+ fits).
- **Live Dashboard & Candidate Review (`LiveDashboard.jsx`, `CandidatePanel.jsx`, `Candidate.jsx`, `ScheduleModal.jsx`)**:
  - Locked until fair goes `live` (remains accessible in `ended` mode with frozen notice).
  - Ranks visitors by `score`, highlights newly arrived scans (`flash` animation + cross-tab toast via `onStoreEvent`), filters by name/role/dept/min CGPA/skill/hide skipped, and shows a skills coverage heatmap.
  - Opening a candidate auto-transitions `pending` → `reviewed` silently. Supports Shortlist/Skip (with Undo toast), Invite (1–3 slots), Direct Schedule, Interview Now (walk-in completion + notes), private team notes, and timeline history.
- **Pipeline, Interviews, Analytics & Team (`Pipeline.jsx`, `Interviews.jsx`, `Analytics.jsx`, `Team.jsx`)**:
  - Tabbed status pipeline with bulk shortlist/skip (skipping candidates already in `interview*` statuses) and CSV export (`downloadCSV`).
  - Add/remove unbooked interview time slots (`slotSchema`) and view agenda.
  - Invite teammates (`actions.inviteTeammate`).

---

## 16. Admin Features

- **Fair Lifecycle (`Fairs.jsx`, `FairWizard.jsx`, `FairDetail.jsx`, `Stalls.jsx`, `AddStallSlotsModal.jsx`)**:
  - Create fairs, transition statuses (`upcoming`, `live`, `ended`, `archived`), view zone floor plans, assign/reassign companies to stalls, add up to `STALL_LIMITS.max` (`60`) stalls and `MAX_ZONES` (`8`) zones (`A`–`H`), and generate/regenerate/revoke stall QRs.
- **Company & Student Directories (`Companies.jsx`, `Students.jsx`, `StudentDetailDrawer.jsx`)**:
  - Approve or reject pending companies (with `rejectSchema` reason presets).
  - Search/filter/paginate registered students (`PAGE_SIZE = 25`), inspect registration + profile details, and resend verification emails via `adminResendVerification`.
- **Day-Of Operations (`LiveMonitor.jsx`, `CheckIn.jsx`)**:
  - Real-time stall activity heat grid and live shares feed; gate check-in QR poster + manual student check-in.
- **Analytics, Reports & Configuration (`Analytics.jsx`, `Reports.jsx`, `AISettings.jsx`, `WeightsEditor.jsx`, `UniversitySettings.jsx`, `Users.jsx`, `Audit.jsx`)**:
  - Outcome funnel, hourly scans, dept breakdown, demand vs supply skill chart, printable employer summary report + CSV export.
  - Per-fair AI weight sliders (must sum to `100`).
  - Manage university profile & allowed student email domains (`universitySchema`, `domainSchema`).
  - Suspend/reactivate students and recruiters (`Users.jsx`) and search operational audit logs (`Audit.jsx`).

---

## 17. Super Admin Features

- **Platform Overview (`Overview.jsx`)**: Real-time counts computed by `platformStats()` (students, verified count, recruiters, approved companies, fairs, admin status bar, latest admin sign-ins, failed invitation email alerts, recent activity & invites).
- **Administrator Management (`Administrators.jsx`, `AdminDetailDrawer.jsx`, `SuspendAdminDialog.jsx`)**:
  - Search, filter (`all`/`active`/`suspended`), sort (`name`/`newest`/`login`), paginate (`PAGE_SIZE = 25`), inspect invitation timeline & recent activity, suspend with mandatory `10–500` char reason (`suspendSchema`), or reactivate.
- **Administrator Invitations (`Invitations.jsx`, `InviteAdminModal.jsx`, `InvitationDrawer.jsx`, `InvitationActions.jsx`)**:
  - Invite `@uol.edu.pk` staff (`adminInviteSchema`), track `pending`/`expired` (72h TTL)/`revoked`/`accepted` statuses, inspect simulated email delivery (`sent` vs `failed` with `SMTP_TIMEOUT` when `demoEmailOutage` is toggled in `DemoPanel`), resend with 60s cooldown and 5/day cap, revoke with optional reason, and test via Demo Inbox + "Simulate expiry".
- **Activity Log (`ActivityLog.jsx`)**: Expandable, filterable (search, category, actor, outcome, time range, sort), paginated (`25`/page), read-only audit log of `admin_management`, `auth`, and `operations` events.

---

## 18. Forms and Validation

All validated forms use **Formik (`useFormik`) + Yup** (`src/lib/schemas.js`) with adapters from `src/lib/form.js`:

### `src/lib/form.js` Patterns
- `fieldError(formik, name)`: Returns error string only when field is touched or `submitCount > 0`.
- `errorsOf(formik)`: Proxy allowing `errors.foo` or `errors['links.github']`.
- `inputProps(formik, name, id)`: Binds `id`, `name`, `value`, `onChange`, `onBlur`, `aria-invalid`, `aria-describedby`.
- `numberProps(formik, name, id, { blankZero })`: Stores numeric values in Formik state.
- `valueProps(formik, name, key)` / `boolProps(formik, name)`: Binds custom controls (`Switch`, `Checkbox`, `SkillInput`) and marks them touched on change.
- `setterFor(formik)`: Legacy `{ set, touch }` adapter used in `StallProfile`, `JobEditor`, `FairWizard`, `UniversitySettings`.
- `validateStep(formik, fields)` & `submitSteps(formik, stepFields, goTo)`: Used in multi-step wizards (`Onboarding`, `FairWizard`) with `ONBOARDING_STEP_FIELDS` and `FAIR_STEP_FIELDS`.

### Schemas in `src/lib/schemas.js`
- `loginSchema`, `studentRegisterSchema(domains)`, `recruiterRegisterSchema`, `forgotSchema`, `resendSchema(domains)`
- `passwordChangeSchema(currentPassword)`, `onboardingSchema`, `profileSchema`
- `jobSchema`, `stallSchema`, `inviteSchema(users)`, `slotSchema(slots)`
- `fairSchema`, `universitySchema`, `domainSchema(existing)`, `rejectSchema`, `addStallsSchema({ current, zones })`, `stallCodeSchema`
- `adminInviteSchema`, `acceptInviteSchema`, `suspendSchema`

---

## 19. Reusable Components

### UI Primitives (`src/components/ui/index.jsx`)
- **Brand & Navigation**: `Logo`, `PageHeader`, `Tabs`, `SegmentedControl`, `Stepper`
- **Actions**: `Button` (variants: `primary`, `secondary`, `ghost`, `danger`, `danger-outline`, `success`, `dark`, `white`, `ai`; supports `to`, `href`, `loading`, `icon`, `iconRight`), `IconButton`
- **Surfaces & Data Display**: `Card`, `CardHeader`, `StatCard`, `IconTile`, `Badge`, `StatusPill`, `MatchPill`, `ScoreRing`, `ScoreBreakdown`, `ProgressBar`, `Avatar`, `CompanyLogo`, `Timeline`, `LiveIndicator`, `DecisionSupportNote`, `PrivacyNote`, `Callout`, `EmptyState`, `Skeleton`, `Table`, `th`, `td`
- **Form Controls**: `Field`, `Input`, `Textarea`, `Select`, `Checkbox`, `Switch`, `Slider`, `Chip`
- **Overlays**: `Modal`, `ConfirmDialog`, `Drawer` (portaled to `document.body`, Escape key + backdrop dismiss, animated via `motion/react`)

### Shared Components (`src/components/shared/`)
- `DashboardShell.jsx`: Responsive sidebar (`248px` desktop, slide-over drawer mobile), sticky header, fair status pill, `ThemeToggle`, `NotificationBell`, user menu.
- `AuthLayout.jsx`: Split 2-column auth shell with marketing aside.
- `PublicShell.jsx`: `PublicNav`, `PublicFooter`, `<Outlet />`.
- `Guards.jsx`: `RequireRole` + `SuspendedSignOut`.
- `NotificationBell.jsx` & `NotificationsList.jsx`: Role/entity notification popover and full list (`useNotifications(to)`).
- `ResendButton.jsx`: Cooldown-aware email resend button.
- `ThemeToggle.jsx`: Accessible `radiogroup` light/dark toggle (`tone="default" | "onDark"`).
- `CustomToast.jsx`: Custom React Toastify card supporting `title`, `description`, `tone`, and `action`.
- `DemoPanel.jsx`: Fixed floating demo toolbar (role persona switcher, fair phase switcher, simulate stall scan, simulate admin email outage, open second tab, reset demo data).

### Domain Components (`src/components/domain/`)
- `SkillInput.jsx`: Tag/chip input with Enter/comma addition and clickable suggestion pills.
- `ResumeUploader.jsx`: Drag-and-drop / file picker / sample resume flow with simulated AI skill extraction.
- `StudentProfileView.jsx`: Recruiter-facing student profile card (enforces privacy settings and never renders phone or roll number).

---

## 20. Custom Hooks

There is no `src/hooks/` directory. Custom hooks are colocated where used:

- `useStore()` (`src/store/store.js`): Subscribes to global demo store via `useSyncExternalStore`.
- `useSession()` (`src/store/store.js`): Subscribes to per-tab auth session + resolved `{ user, student, company }`.
- `useTheme()` & `useChartTheme()` (`src/lib/theme.js`): Subscribes to resolved `'light' | 'dark'` theme and returns Recharts colors/tooltip/axis props.
- `useNotifications(to)` (`src/components/shared/NotificationBell.jsx`): Filters notifications and counts unread items for a recipient key (`'admin'`, `'super_admin'`, `'student:<id>'`, `'company:<id>'`).
- `useStudent()` (`src/pages/student/common.js`): `{ s, student, user, fair }`.
- `useRecruiter()` (`src/pages/recruiter/common.js`): `{ s, user, company, fair, stall, jobs, interactions }`.
- `useTick(ms)` (`src/pages/recruiter/common.js`): Interval re-render helper for relative timestamps (`timeAgo`).
- `useAdmin()` & `useFairParam()` (`src/pages/admin/common.js`): `{ s, user, fair }` and `:id`-resolved fair helper.
- `useSuperAdmin()` & `useNow(intervalMs)` (`src/pages/super-admin/common.js`): `{ s, user }` and live clock ticker for invite expiry/cooldowns.

---

## 21. Styling and Design System

Defined in `src/index.css` using **Tailwind CSS v4** (`@import 'tailwindcss';` and `@theme static`):

- **Typography**: `Inter` (`--font-sans`), `JetBrains Mono` (`--font-mono`), `@utility tabular` (`font-variant-numeric: tabular-nums`), `@utility eyebrow` (`12px`, bold, uppercase, `tracking-[0.12em]`, `brand-600`).
- **Semantic Surface Tokens**: `bg-canvas` (`#f4f7fc`), `bg-surface` (`#ffffff`), `bg-surface-muted` (`#f4f7fc`), `bg-surface-raised` (`#ffffff`), `bg-scrim`, `bg-qr` (`#ffffff`, never remapped in dark mode).
- **Text & Border Tokens**: `ink-900`, `ink-700`, `ink-600`, `ink-400`, `ink-300`, `border-line`.
- **Brand & Semantic Palette**: `navy-950/900/800/700`, `brand-50..700`, `primary` / `primary-hover`, `success-*`, `warning-*`, `danger-*`, `ai-*` (violet `#7c3aed` for AI decision-support elements), `orange-*`.
- **Shadows & Animations**: `shadow-card`, `shadow-raised`, `shadow-pop`, `animate-scan`, `animate-ping-slow`, `animate-highlight`.
- **Accessibility**: `:focus-visible` 2px outline (`--color-brand-600`), `@media (prefers-reduced-motion: reduce)` disables transitions/animations.

---

## 22. Dark Mode

- **Variant**: `@custom-variant dark (&:where(.dark, .dark *));` in `src/index.css`.
- **Token Remapping**: `html.dark` overrides semantic tokens (`--color-canvas: #0a1222`, `--color-surface: #0f1a2e`, `--color-ink-*`, `--color-brand-*`, etc.) so all Tailwind utilities update automatically without duplicating `dark:` classes on every element. Solid button tokens (`--color-primary`, `--color-success-solid`, etc.) and `--color-qr` stay constant for contrast and QR scannability.
- **State & Sync (`src/lib/theme.js`)**:
  - Stored in `localStorage` under `fairconnect-theme` (`'light' | 'dark'`, or OS default when unset).
  - Pre-paint inline script in `index.html` prevents FOUC.
  - Cross-tab sync via `window` `storage` event; forces `'light'` during `beforeprint` and restores on `afterprint`.
  - Applies `.fc-theme-switching` for two animation frames (`requestAnimationFrame`) when toggling to prevent mid-switch CSS transition artifacts.

---

## 23. Error Handling

- **Router Error Boundary**: `ErrorPage` (`src/pages/public/ErrorPage.jsx`) handles `404` and `403` routes and acts as root `errorElement`.
- **Record Ownership / Missing Resource**: Pages validate entity existence and ownership (`ix.studentId === student.id`, `ix.companyId === company.id`) and render `<ErrorPage code={403} />` or `<ErrorPage code={404} />` inline.
- **Store & API Boundary Errors**: Mutations and API adapters return `{ ok: false, code, message, field?, ... }`. Callers surface errors via Formik (`helpers.setFieldError`, `helpers.setStatus`), `<Callout tone="danger" />`, or `toast({ tone: 'danger' | 'warning' })`.
- **Toast System**: `src/lib/toast.jsx` adapts `toast(string | { title, description, tone, duration, action })` to `react-toastify` rendered with `CustomToast`.

---

## 24. Loading States

- **Form Submissions**: Formik's `formik.isSubmitting` drives `<Button loading={...} disabled={...}>` (renders spinning `LoaderCircle`).
- **Async Token Inspection / Verification**: `VerifyEmail.jsx` (`TokenResult`) and `AcceptInvite.jsx` show centered spinning `LoaderCircle` status states while resolving `verifyEmail(token)` / `inspectInvite(token)`.
- **Resume Parsing**: `ResumeUploader.jsx` renders `<Skeleton />` placeholders during the simulated 1.5s parsing stage.
- **Resend Actions**: `ResendButton.jsx` and `ResendInviteButton` manage local `sending` / `busy` state and countdown timers.

---

## 25. Environment Variables

Only environment variable **names** referenced in code (`vite.config.js`, `src/app/router.jsx`, `src/lib/qr.js`, `src/pages/recruiter/StallQR.jsx`, `src/pages/super-admin/InvitationDrawer.jsx`):

- `BASE_URL` (via `import.meta.env.BASE_URL` — Vite built-in, used for router `basename` and absolute QR/invite URL construction)
- `FIGMA_PUBLIC_URL` (used in `vite.config.js` to compute Vite `base`)
- `FIGMA_DEV_SERVER_HOST` (used in `vite.config.js` for `server.host` and `preview.host`, defaults to `'0.0.0.0'`)
- `PORT` (used in `vite.config.js` for `server.port` and `preview.port`, defaults to `8443`)

No `.env` files exist in the repository (`.env*` is gitignored).

---

## 26. Development Commands

Verified from `package.json`:

| Command | Script | Purpose |
| --- | --- | --- |
| `pnpm run dev` | `vite` | Start Vite dev server (default `0.0.0.0:8443`) |
| `pnpm run build` | `vite build` | Production bundle output to `dist/` |
| `pnpm run preview` | `vite preview` | Preview production build (`0.0.0.0:8443`) |
| `pnpm run format` | `oxfmt` | Format source files with `oxfmt` |

---

## 27. Build and Deployment

- **Vite Build**: Outputs to `dist/`. When `mode === 'development'`, `vite.config.js` emits inline sourcemaps and disables minification; otherwise sourcemaps are disabled and minification is enabled.
- **Path Alias**: `@/` resolves to `./src/` in both `vite.config.js` and `jsconfig.json`.
- **Figma Make Integration**: `.figma/make/` contains shell wrappers (`dev`, `build`/`deploy`, `deploy-preview`, `format`, `install`) and `site.json` (injects SEO/OpenGraph/robots `noindex, nofollow` metadata via `figmaSiteConfiguration` in `vite.config.js`). The `/.figma/make/kit.html` route is served virtually in dev mode only (`apply: 'serve'` in `figmaMakeKitPlugin`).
- **Print Support**: `StallQR.jsx` opens a print popup window; `Reports.jsx` uses `window.print()`, with `src/lib/theme.js` temporarily forcing light mode on `beforeprint`.

---

## 28. Coding Conventions

Observed consistently across the codebase:

- **JavaScript (JSX), ES Modules**: No TypeScript; `"type": "module"` in `package.json`.
- **Imports**: Always use the `@/` alias for `src/` imports (e.g., `@/components/ui`, `@/store/store`, `@/lib/format`).
- **Styling**: Use semantic Tailwind tokens (`bg-surface`, `bg-canvas`, `text-ink-900`, `border-line`, `bg-primary`) rather than hardcoded hex colors or manual `dark:` utility duplication (except rare cases like dark-mode borders/rings or Recharts via `useChartTheme()`). Use `cx(...)` from `@/lib/format` for conditional class composition.
- **Formatting**: Notice mixed quote/semicolon style across older vs. newer files (some use single quotes without semicolons, others use double quotes without semicolons); match the local file's style and run `pnpm run format` if requested.
- **Accessibility**: Maintain `aria-label`, `aria-invalid`, `aria-describedby`, `aria-live`, `role="dialog"`, `role="tablist"`, `role="switch"`, and `htmlFor` bindings on `<Field>`.
- **Immutability in Store**: Mutate state only inside `commit((draft) => ...)` in `src/store/store.js`.

---

## 29. Rules for AI Coding Agents

1. **Preserve Prototype Architecture**: Use `src/store/store.js` (`useStore`, `useSession`, `actions`, `toast`) and existing API boundary modules (`src/lib/authApi.js`, `src/lib/superAdminApi.js`). Do **not** install Redux, Zustand, Axios, or TypeScript without explicit user approval.
2. **Reuse Existing Primitives**: Always compose UI from `src/components/ui/index.jsx` (`Button`, `Card`, `Modal`, `Drawer`, `Field`, `Input`, `Select`, `Callout`, `EmptyState`, `Table`, `PageHeader`, etc.) and shared components in `src/components/shared/` and `src/components/domain/`.
3. **Follow Formik + Yup Conventions**: Add new validation schemas to `src/lib/schemas.js` and bind inputs using `src/lib/form.js` (`inputProps`, `numberProps`, `boolProps`, `valueProps`, `fieldError`, `errorsOf`).
4. **Preserve Role-Based Access & Privacy**:
   - Wrap new role pages in the appropriate `<Role>Shell` (`RequireRole`) and verify entity ownership (`studentId` / `companyId`) in detail views.
   - Never expose student `phone` or `rollNo` in recruiter views (`StudentProfileView.jsx`, `LiveDashboard.jsx`, `Pipeline.jsx`, `PoolStats.jsx`).
   - Respect `student.privacy.showCgpa`, `student.privacy.showLinks`, and `student.privacy.hiddenFairs`.
5. **Preserve AI Decision-Support Messaging**: Keep `DecisionSupportNote` and never auto-advance or auto-reject candidates based on match scores.
6. **Maintain Dark Mode & QR Scannability**: Use semantic tokens from `src/index.css`. Never remap `bg-qr` or render dark-on-dark QR codes. Use `useChartTheme()` for all Recharts components.
7. **No Hardcoded Secrets or Live Backend Assumptions**: Do not hardcode backend URLs, API keys, or tokens, and do not invent backend endpoints beyond the contracts documented in `authApi.js` and `superAdminApi.js`.
8. **Scoped Edits Only**: Do not modify unrelated files, remove existing demo controls (`DemoPanel`), or break cross-tab `BroadcastChannel` sync. Always check `pnpm run build` after code edits.

---

## 30. Known Limitations

Verified from inspecting every page and helper:

1. **Client-Side Prototype Only**: All data resets to `createSeed()` if `localStorage` (`fairconnect-demo-v1`) is cleared; passwords are stored in plaintext in `localStorage` for demo login convenience.
2. **`ForgotPassword.jsx` is a UI Stub**: Submitting sets local `sent` state to `true` without generating a reset token or writing to `state.emailOutbox`.
3. **Simulated Password & Account Deletion (`student/Account.jsx`, `recruiter/Settings.jsx`)**:
   - `student/Account.jsx` validates `passwordChangeSchema` and shows a toast (`"Password updated (demo)"`), and account deletion shows a toast, without mutating `state.users`.
   - `recruiter/Settings.jsx` stores notification preferences in local React `useState` (not persisted) and has uncontrolled password inputs with no validation or store mutation.
4. **Simulated File Upload & Scanning**:
   - `ResumeUploader.jsx` mocks parsing with a fixed `PARSED` skill list after `1500ms`; `Resume.jsx` stores metadata only (`fileName`, `uploadedAt`, `size`) and simulates download with a toast.
   - `Scan.jsx` simulates a camera viewfinder; real QR scanning relies on manual stall selection, manual stall code entry, or opening `/c/:companyId/:fairId?t=<code>` directly.
5. **Static GitHub Card**: `StudentProfileView.jsx` (`showGithubCard`) renders static placeholder numbers (`24`, `412`, `'Python'`).
6. **Recruiter Teammate Invite Gap (`Team.jsx` / `store.js`)**: `actions.inviteTeammate` creates a user with `status: 'invited'` and hardcoded password `'demo1234'` without an invite token/outbox flow, and `actions.login` does not explicitly handle `status === 'invited'`.
7. **Batch Select Mismatch**: `Onboarding.jsx` offers fixed `<Select>` options (`Fall 2020`, `Fall 2021`, `Spring 2022`, `Fall 2022`), whereas `registerStudent` can derive later years (e.g., `Fall 2023`) from roll numbers.
8. **Router 404 Child Coverage**: `/recruiter`, `/admin`, and `/super-admin` define child `{ path: '*', element: <ErrorPage /> }`, whereas `/student` relies on the root `*` fallback.
9. **Missing Referenced Doc**: `src/lib/authApi.js` references `docs/BACKEND_ARCHITECTURE.md`, which is not present in this repository.
10. **Compatibility Exports**: `src/pages/recruiter/common.js` still exports static `CHART`, `axisProps`, and `tooltipProps` light-theme constants for backwards compatibility alongside `useChartTheme()`.

---

## 31. Backend Information That Cannot Be Verified

Because the backend repository is not present, the following cannot be verified from this codebase alone:

- Actual production API base URL, CORS policy, cookie/JWT/Bearer token transport, and token refresh mechanism (`refreshToken`, `tokenVersion` revocation enforcement on server).
- Real HTTP status codes, payload schemas, and server-side validation rules beyond the planned demo contracts noted in `src/lib/authApi.js` and `src/lib/superAdminApi.js`.
- Real email provider integration (SMTP/transactional service), rate limiting enforcement, and password reset endpoint behavior.
- Real Python/AI matching service implementation, NLP/embedding model, and resume PDF/DOCX parsing pipeline (currently mocked by `src/lib/match.js` and `ResumeUploader.jsx`).
- Real file/object storage for uploaded student resumes and company logos, plus automated data-retention cleanup jobs (`fair.policy.retentionDays`).
- WebSockets / SSE / polling transport for real-time `LiveDashboard` and `LiveMonitor` updates across users/devices (currently simulated across tabs via `BroadcastChannel`).
- Database schema, indexing, audit log immutability guarantees, and GitHub API integration.
