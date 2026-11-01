# FairConnect — Stall Slot Expansion, Email-Only Student Verification, Global Dark Mode

**Type:** Implementation plan (no code changes until approved)
**Repository facts used:** read directly from `src/`, `index.html`, `package.json`, `docs/BACKEND_ARCHITECTURE.md`.

## 0. Summary and confirmed decisions

| # | Decision | Source |
|---|---|---|
| C1 | **Backend scope:** this round delivers (a) the complete token-based verification UI against a frontend **demo auth adapter** that mirrors the real API contract and is clearly labelled as simulated, and (b) a rewritten backend specification in `docs/BACKEND_ARCHITECTURE.md`. No `server/` code this round. | User |
| C2 | **After the verification link:** the page shows "Email verified" and never creates a session. The student signs in (email pre-filled) and lands on onboarding. This matches backend decision D6. | User |
| C3 | **Zones:** the Add Stall Slots modal can target an existing zone **or create a new zone** (Zone D, E, …). Zones become per-fair data. | User |
| C4 | Academic verification is **removed completely**: data, actions, UI, notifications, policy, seed, statistics and backend spec. Email verification is the only student account requirement. Company approval is untouched. | Brief |
| C5 | Dark mode uses a **semantic-token remap**. Existing Tailwind token names keep their light values. A `.dark` class on `<html>` swaps their CSS variables, and only a small, listed set of class replacements is needed. Light mode output stays visually identical. | Proposed |
| C6 | Theme preference lives in its own `localStorage` key (`fairconnect-theme`), separate from the demo data. It follows the OS until the user picks a theme, and survives logout, role switches and demo resets. | Proposed |
| C7 | Per-fair stall limit stays at the **existing 60** (now a shared constant used by both the Fair wizard and the new modal). New zones are capped at 8 per fair (A–H). | Proposed (one constant to change) |

**Actual stack (differs from AGENTS.md):** this is plain JavaScript (`main.jsx`, `App.jsx`, `vite.config.js`, `jsconfig.json`), not TypeScript. Other facts:
- Routing uses the `react-router` v8 package (`createBrowserRouter`).
- Forms use Formik + Yup (`src/lib/schemas.js`, `src/lib/form.js`), toasts use React Toastify, and animation uses `motion`.
- State is a custom store (`src/store/store.js`) built on `useSyncExternalStore`, persisted to `localStorage` (`fairconnect-demo-v1`, `VERSION = 1`), with the session id in `sessionStorage` and cross-tab sync over `BroadcastChannel`. There is no Redux.
- There is no backend.

---

## Deliverable 1 — Existing Application Analysis

### 1.1 Change 1: Stall slots today

| Aspect | Current implementation |
|---|---|
| Route | `/admin/fairs/:id/stalls`, routed in `src/app/router.jsx` and linked from `AdminShell` nav ("Stalls & QR") and `FairDetail` |
| Page | `src/pages/admin/Stalls.jsx`. It uses `useFairParam()` from `src/pages/admin/common.js`, a floor plan grouped by zone, a "Waiting for a stall" list, a stall `Drawer` (assign + QR generate/regenerate/revoke) and `ConfirmDialog`s |
| Zones | **Hard-coded** `ZONES = { A: "Zone A · Entrance", B: "Zone B · Centre", C: "Zone C · Back wall" }` in `Stalls.jsx` |
| Stall record | `{ id: \`${fairId}_s${n}\`, fairId, number, zone: 'A'\|'B'\|'C', companyId \| null, qr: { status: 'none'\|'active'\|'revoked', code, generatedAt } }` in `state.stalls` |
| Creation | Only in `actions.createFair()` (`store.js`) and `createSeed()` (`seed.js`): loop `1..stallCount`, zone by number (`≤8 → A`, `≤16 → B`, else `C`) |
| Counts | Every count is **derived from `s.stalls`** (Stalls, FairDetail, admin Overview, Reports, LiveMonitor, Analytics). `fair.stallCount` is written at creation and never read again |
| Read-only | `readOnly = fair.status === 'archived'` disables assign and QR buttons. There is no banner |
| Validation | `fairSchema.stallCount`: 4–60 (wizard only) |
| Limitations | No action or UI to add stalls after creation. When all stalls are full, "Assign" shows the toast "No empty stalls left" with no remedy. Zones can't be extended. The zone→number mapping means stalls 17–60 always land in Zone C |

### 1.2 Change 2: Student registration and academic verification today

**Registration and email (simulated):**
- `RegisterStudent.jsx` uses a Formik form (`studentRegisterSchema(domains)` checks the domain against `state.university.domains`) and calls `actions.registerStudent()`. That action creates the student with `verification: 'pending'` and a user with `emailVerified: false`, sends the admin notification *"…is waiting for academic verification"*, then navigates to `/verify-email?u=<userId>`.
- `VerifyEmail.jsx` has a "Continue (demo — simulate link click)" button. It calls `actions.verifyEmail(userId)`, which marks the email verified **and signs the user in**, then routes to `/student/onboarding`. "Resend" only shows a toast. There is no token, no expiry and no email.
- `actions.login()` blocks `emailVerified === false` with code `unverified` and returns the **whole user object**. `Login.jsx` links to `/verify-email?u=<id>`, which exposes the internal id.
- Seeded users have no `emailVerified` field (`undefined` is treated as verified).

**Academic verification dependency inventory** (every item gets removed or rewritten):

| # | Location | What it does today |
|---|---|---|
| 1 | `store.js` `validateShare()` | `if (fair.policy.requireVerification && student.verification !== 'verified') → fail('unverified', 'Your academic record is still being verified…')` |
| 2 | `store.js` `shareProfile()` | Inherits #1 (the only path that creates recruiter interactions) |
| 3 | `store.js` `simulateScan()` | Demo pool filters `s.verification === 'verified'`; message "Every verified student…" |
| 4 | `store.js` `registerStudent()` | `verification: 'pending'` plus the academic admin notification |
| 5 | `store.js` `verifyStudent`, `flagStudent`, `runRegistrarMatch` | Manual verify, flag-with-note, registrar CSV match |
| 6 | `seed.js` | `verification`/`verificationNote` per student (3 pending, 1 flagged), `registrar` array, forced CGPA mismatch on `st13`, `policy.requireVerification: true` on both fairs, notification `n1` "Your profile is verified", audit `a3` "Uploaded registrar records" |
| 7 | `admin/Students.jsx` | Queue tabs (Needs review / Flagged / Verified / All), registrar CSV card, Run match, Verify/Flag buttons, flag modal, stat cards Verified/Pending/Flagged |
| 8 | `admin/AdminShell.jsx` | "Students" nav badge = count of non-verified students |
| 9 | `admin/Overview.jsx` | To-do item "N students need verification", stat card "Verified students", empty state "No approvals, verifications…" |
| 10 | `admin/FairWizard.jsx` | `policy.requireVerification` switch ("Require verified profiles — Only registrar-verified students…") and Review line "Verified only / All students" |
| 11 | `lib/schemas.js` | `flagSchema` |
| 12 | `recruiter/PoolStats.jsx` | Pool = `verification === 'verified'`; stat "Verified students" |
| 13 | `recruiter/LiveDashboard.jsx` | `BadgeCheck` "Verified" icon next to candidate names |
| 14 | `domain/StudentProfileView.jsx` (recruiter + student preview) | Badge "Verified by UOL" / "Verification pending" |
| 15 | `student/Home.jsx` | Hero chip Verified / Needs attention / Verification pending; warning Callout about registrar matching |
| 16 | `student/ShareConsent.jsx` | `unverified` state card ("Career Services hasn't verified your academic record…"); consent row "Verified badge from UOL"; footer badge "Verified" |
| 17 | `student/ProfileEdit.jsx` | Changing CGPA resets `verification` to `pending`; copy "sends your profile back for verification"; roll-no hint "Set by registrar" |
| 18 | `student/Onboarding.jsx` | Copy "Career Services verifies these against registrar records" |
| 19 | `public/RegisterStudent.jsx` | Aside "Career Services verifies your academic record"; consent checkbox "…may verify my academic record" |
| 20 | `public/Landing.jsx`, `shared/AuthLayout.jsx` | "Profile verified", "verified by your university", "share a verified profile" |
| 21 | `shared/DemoPanel.jsx` | Persona "Fatima Noor · pending verification" |
| 22 | `shared/NotificationsList.jsx` | `KIND.verify` icon mapping |
| 23 | `docs/BACKEND_ARCHITECTURE.md` | `StudentProfile.verification`, `requireAcademicVerification`, `ACADEMIC_UNVERIFIED`, RegistrarImport/Record, registrar endpoints, verify/flag endpoints, tests, phases, open question O1 |

Inspected with **no academic checks**: `student/StudentShell.jsx` (guards only onboarding), `student/Scan.jsx` (it always routes to `ShareConsent`, so the gate is `validateShare`), `recruiter/CandidatePanel.jsx` (uses `StudentProfileView`), `admin/Users.jsx`, admin Analytics/Reports.

### 1.3 Change 3: Theming today

- `src/index.css` defines a static light palette in Tailwind v4 `@theme`: `navy-*`, `brand-*`, status `*-50/600/700`, `ink-*`, `line`, `surface-muted`, shadows. It also has `body { background: #fff }` and toast CSS with `background: #fff`.
- There is no dark variant and no theme state.
- Hard-coded light usages:
  - `bg-white` 59× in 22 files, `bg-white/90|95` in 5 files, `ring-white` cut-outs in 4 files.
  - Page roots use `bg-surface-muted` (7 files).
  - Overlays use `bg-navy-950/30–60` (5).
  - Solid fills `bg-brand-600 text-white` (≈26) and `bg-success|danger|ai-600 text-white` (≈10).
  - Text `text-success-50`/`text-warning-50` on navy (3).
- Recharts colours are **hex constants in JS** (`CHART`, `axisProps`, `tooltipProps` in `recruiter/common.js`, re-exported by `admin/common.js`). They're used by `admin/Analytics.jsx`, `recruiter/Analytics.jsx` and `recruiter/PoolStats.jsx`.
- QR rendering: `QRCodeSVG` (admin `Stalls.jsx`, admin `CheckIn.jsx`) and `QRCodeCanvas` (recruiter `StallQR.jsx`), each on a white box. The print poster is a separate window with its own inline light HTML, so dark mode doesn't affect it.
- Good news: almost all colour flows through a small set of token names (`ink-*`, `line`, `surface-muted`, `brand-50/700`, status tints), so remapping variables covers most of the UI without JSX edits.

### 1.4 Dependencies between the features

1. **Storage schema:** Change 1 adds `fair.zones`. Change 2 removes `verification`/`registrar` and adds `emailTokens`/`emailOutbox`. Both need a `localStorage` migration, so Phase 1 introduces a chained `migrate()` (v1→v2) and Phase 2 extends it (v2→v3).
2. **Phase 2 and Phase 3 must land together:** removing `verifyStudent`/`flagStudent`/`runRegistrarMatch`/`flagSchema` breaks the current `admin/Students.jsx`. The directory rewrite (Phase 3) is required before the build passes.
3. **Shared primitives first:** the new modal, verify screens and directory must use the existing `Modal`, `Drawer`, `Card`, `Field`, `Badge`, `Callout`, `Table` and avoid raw `bg-white`, so Phase 4 dark mode covers them automatically.
4. `StudentProfileView` changes in Phase 2 and is reused by the Phase 3 directory drawer.
5. Dark mode touches every file edited in Phases 1–3, so it runs last (as requested) to avoid rework.

---

## Deliverable 2 — Proposed UI Changes

All screens reuse existing components (`PageHeader`, `Card`, `CardHeader`, `Button`, `Modal`, `Drawer`, `Field`, `Input`, `Select`, `Badge`, `Callout`, `StatCard`, `Table`, `SegmentedControl`, `EmptyState`). There's no new visual language.

### 2.1 Admin Stall Management

**A. Default state: floor plan with the new button.** The button sits in the existing `CardHeader` `actions` slot, to the right of the legend. On mobile the legend hides (as today) and the button stays.

```
← UOL Career Fair 2026
Stalls & QR
Assign each approved company to a stall, then generate its unique QR poster.
┌──────────────────────────────────────────────────────────────┬──────────────────────┐
│ Floor plan                    ● QR active ● Needs QR ● Revoked│ Waiting for a stall  │
│ 10 of 24 assigned · 8 QR active          [ + Add stall slots ]│ Approved companies…  │
│                                                              │                      │
│ ZONE A · ENTRANCE                                            │ [VD] VentureDive     │
│ ┌1────┐┌2────┐┌3───●┐┌4────┐┌5───●┐┌6────┐┌7───●┐┌8────┐       │          [Assign]    │
│ │Empty││Empty││Syst.││Empty││i2c  ││Empty││NETSOL│Empty│       │                      │
│ └─────┘└─────┘└─────┘└─────┘└─────┘└─────┘└─────┘└─────┘       │                      │
│ ZONE B · CENTRE           (9–16)                             │                      │
│ ZONE C · BACK WALL        (17–24)                            │                      │
└──────────────────────────────────────────────────────────────┴──────────────────────┘
```

Button: `variant="secondary" size="sm" icon={Plus}`, label "Add stall slots". It's disabled when the fair is archived (tooltip "Archived fairs are read-only") or at the limit (tooltip "This fair has reached the 60-stall limit").

**B. Add Stall Slots modal** (`Modal size="md"`). The states below are listed in the order a user moves through them.

```
┌ Add stall slots ─────────────────────────────────────────── [×] ┐
│ New stalls are numbered after the current highest stall.        │
├─────────────────────────────────────────────────────────────────┤
│ Number of stalls to add *                                       │
│ [ − ] [    6    ] [ + ]                                         │
│ You can add up to 36 more (limit 60 per fair).                  │
│                                                                 │
│ Zone *                                                          │
│ [ Zone A · Entrance — 8 stalls                              ▾ ] │
│     Zone A · Entrance — 8 stalls                                │
│     Zone B · Centre — 8 stalls                                  │
│     Zone C · Back wall — 8 stalls                               │
│     + New zone…                                                 │
│ ┌ (only when "+ New zone…" is chosen) ─────────────────────────┐│
│ │ New zone name *  [ Annex                     ]               ││
│ │ Will be created as "Zone D · Annex"                          ││
│ └──────────────────────────────────────────────────────────────┘│
│                                                                 │
│ ┌ Current stalls ┐ ┌ Adding ┐ ┌ Updated total ┐                  │
│ │      24        │ │   +6   │ │      30       │                  │
│ └────────────────┘ └────────┘ └───────────────┘                  │
│ New stall numbers → Zone A · Entrance                           │
│ (25) (26) (27) (28) (29) (30)                                   │
│                                                                 │
│ ⓘ Existing stalls, company assignments and QR codes are not     │
│   changed. New stalls start empty with QR "Not generated".      │
├─────────────────────────────────────────────────────────────────┤
│                                   [ Cancel ]  [ + Add 6 slots ] │
└─────────────────────────────────────────────────────────────────┘
```

| State | Behaviour |
|---|---|
| Default / opened | Quantity defaults to `min(4, remaining)` and zone to the last zone in the list. The summary and preview render right away. Focus lands on the quantity input (existing `Modal` autofocus) |
| Quantity entered | Summary tiles and preview chips update live. With more than 12 new numbers, the preview shows the first 10 chips, then "… 41–60", then the range text "Stalls 25–60" |
| Zone selected | The preview caption shows the zone label. Choosing "+ New zone…" reveals the name field and the generated id (next free letter). The option is disabled with the hint "Maximum 8 zones" once 8 exist |
| Preview | Read-only chips styled like the existing stall-number badge (`bg-surface-muted`, `tabular`, `font-bold`) |
| Validation error | `Field` shows a red message. The preview is replaced by the muted line "Enter a valid number to preview", and **Add** is disabled. Messages: "Enter how many stalls to add." · "Use a whole number." · "Add at least 1 stall." · "This fair can have up to 60 stalls — you can add 36 more." · "Name the new zone." · "Use 2–24 characters." · "A zone with this name already exists." |
| Submitting | Button `loading` (instant locally; the spinner exists for the future API) |
| Success | The modal closes and a success toast reads **"6 stall slots added"** with the description "Stalls 25–30 are ready in Zone A · Entrance." The floor plan scrolls the target zone into view |
| Updated floor plan | See C |
| Archived fair | A new `Callout` (tone `brand`, `Archive` icon) at the top of the page reads "This fair is archived — stalls and QR codes are read-only." The button is disabled and the modal can't open |

**C. Updated floor plan after adding 6 stalls to Zone A.**

```
│ Floor plan                                                   │
│ 10 of 30 assigned · 8 QR active          [ + Add stall slots ]│
│ ZONE A · ENTRANCE                                            │
│ [1][2][3●][4][5●][6][7●][8]                                  │
│ [25 New][26 New][27 New][28 New][29 New][30 New]   ← highlight│
│ ZONE B · CENTRE …                                            │
```

- New cards use the existing **empty-stall** style (dashed border, "Empty"), play the existing `animate-highlight` keyframe once, and show a small "New" tag (`Badge tone="brand"`) until the admin leaves the page.
- The header description, FairDetail "Stalls assigned 10/30", admin Overview and Reports update automatically because they derive from `s.stalls`.
- "Waiting for a stall → Assign" now finds the new empty stalls (first empty by number).
- Clicking a new stall opens the existing drawer. Assigning it shows the QR section with the badge **"Not generated"**.
- A new zone renders as its own section ("ZONE D · ANNEX") in `fair.zones` order.

### 2.2 Student registration and email verification screens

**Register (`/register/student`).** Same form and layout. Only copy changes.

```
Aside: "One profile for every stall."
  ✓ Sign up with your @uol.edu.pk email
  ✓ Confirm your university email with one click
  ✓ Decide what recruiters can see — CGPA can be hidden
Form: Full name · University email (hint: "We'll email a link to confirm you own this address.")
      Roll number · Programme · Password
      [✓] I agree to the FairConnect terms and understand a verification link
          will be sent to my university email.
      [ Create account ]
```

The domain rule is unchanged: it validates against `university.domains` and its message says personal emails aren't accepted. There's a new roll-number duplicate error (see 4.2).

**Check your inbox (`/verify-email`, no token).**

```
[✉]  Check your inbox
We sent a verification link to ayesha.r@student.uol.edu.pk.
Open it within 24 hours to activate your account.
[ Resend verification email ]   ← disabled with countdown "Resend in 0:42"
Wrong address? Create the account again · Back to sign in
Didn't get it? Check spam/junk, and make sure the address is your university email.

┌ - - - Demo inbox (prototype only) - - - - - - - - - - - - - - - - - ┐
  No real email is sent in this prototype. A backend sends this message.
  "Verify your FairConnect email" · 2 min ago     [ Open verification link ]
                                                  [ Simulate expired link ]
└ - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - ┘
```

If the page is opened without a known email (fresh tab), it shows an email `Input` plus "Send a new link". The demo card renders only when `AUTH_MODE === 'demo'`.

**Verify (`/verify-email?token=…`).** The token is consumed automatically on load (guarded against StrictMode's double call).

| Result | Icon / tone | Title | Body | Actions |
|---|---|---|---|---|
| Verifying | spinner | Verifying your email… | — | — |
| Success | `CircleCheck` / success | Email verified | "Your university email {email} is confirmed and your account is active." | **Continue to sign in** → `/login?verified=1` (email pre-filled; students continue to onboarding) |
| Expired | `Clock` / warning | This link has expired | "Verification links work for 24 hours." | Resend verification email (pre-filled) |
| Superseded | `MailWarning` / warning | A newer link was sent | "Use the most recent email we sent you." | Resend · Back to sign in |
| Already verified / used | `CircleCheck` / brand | Your email is already verified | — | Sign in |
| Invalid | `CircleX` / danger | This link isn't valid | "It may be incomplete or mistyped." | Email input + Send a new link · Back to sign in |

**Login.**
- After verification: success `Callout` "Email verified. Sign in to set up your profile." with the email pre-filled.
- Unverified attempt: warning `Callout` "Confirm your university email to sign in" with **Resend verification email** (with cooldown) and "Open check-your-inbox page".

**ShareConsent (QR flow).** The academic `unverified` card is removed. Two self-service states are added; neither is an approval step:
- `email_unverified` (defensive only): "Confirm your university email first" → Resend.
- `onboarding`: "Finish setting up your profile to share" → Continue onboarding.

Consent row "Verified badge from UOL" becomes **"University email verified"**, and the footer becomes "Signed in as Ayesha Rehman · University email verified".

**Student Home.** The hero chip becomes **"University email verified"** (white text, success icon on the navy hero). The verification warning Callout is removed.

**Recruiter-facing profile (`StudentProfileView`).**
- The badge becomes **"University email verified"**.
- The CGPA tile caption reads "Self-reported".
- The footer note adds: "Academic details are self-reported by the student."
- `LiveDashboard` loses the per-row academic `BadgeCheck`.

### 2.3 Admin Student Directory (replaces Student Verification)

Route and nav stay `/admin/students` with label "Students". **No badge.**

```
Student directory
Everyone registered on FairConnect with a university email. Academic details are self-reported.
┌ Registered ┐ ┌ Email verified ┐ ┌ Awaiting email ┐ ┌ Profiles complete ┐
│    42      │ │      40        │ │       2        │ │        40         │
└────────────┘ └────────────────┘ └────────────────┘ └───────────────────┘
┌──────────────────────────────────────────────────────────────────────────────┐
│ [🔍 Search by name, university email or roll number            ]              │
│ [All programmes ▾]  (All · Verified · Awaiting)   [Newest first ▾]  Clear     │
├──────────────────────────────────────────────────────────────────────────────┤
│ STUDENT              UNIVERSITY EMAIL           PROGRAMME   REGISTERED  EMAIL  │
│ (AR) Ayesha Rehman   ayesha.rehman@student…     BSCS · F21  12 Oct      ●Verified      [View ›]
│      BSCS-F21-118                                                              │
│ (ZI) Zara Imtiaz     zara.imtiaz@student…       BSSE · F22  Today       ●Awaiting email [View ›]
├──────────────────────────────────────────────────────────────────────────────┤
│ Showing 1–25 of 42                                       [‹ Previous] [Next ›] │
└──────────────────────────────────────────────────────────────────────────────┘
```

- Columns collapse responsively. Email hides below `md`, Programme below `sm`, Registered below `lg`. Student and Email-status columns always show.
- Empty states: "No students registered yet" or "No students match 'xyz'" with a **Clear filters** button.
- The URL supports `?open=<studentId>` (same pattern as admin Companies).

**Student detail drawer** (`Drawer width={560}`):

```
(AR) Ayesha Rehman                                  [×]
     ayesha.rehman@student.uol.edu.pk
     [✓ University email verified]  [Profile complete]
── Registration ─────────────────────────────────────
University email   ayesha.rehman@student.uol.edu.pk
Roll number        BSCS-F21-118
Programme · Batch  BSCS · Fall 2021 · Semester 8
Phone              +92 300 1234567  (Career Services only)
Registered         12 Oct 2025
Email verified     12 Oct 2025, 10:42
Onboarding         Complete · profile 92%
── Fair activity ────────────────────────────────────
Check-ins 1 · Profile shares 3 · Interviews 1
── Profile (as recruiters see it) ───────────────────
<StudentProfileView …/>   "Academic details are self-reported."
```

For an unverified student, a warning `Callout` reads "Zara hasn't confirmed her university email yet. She can't sign in until she does." with **Resend verification email**. That action is about email ownership only, so it doesn't approve anything.

**Removed:** the registrar CSV card, Run match, Needs review / Flagged / Verified tabs, Verify and Flag buttons, the flag modal, the Verified/Pending/Flagged stat cards and the Registrar column.

### 2.4 Dark Mode

**Theme toggle (`ThemeToggle`).** One compact two-segment control, used identically everywhere:

```
 ┌───────────┐
 │ ☀ │ ☾     │   64×32 pill · radiogroup "Color theme"
 └───────────┘   active segment = raised surface + shadow (same look as SegmentedControl)
```

Sun = Light, Moon = Dark, each with a `title`/`aria-label` ("Light mode"/"Dark mode"). Arrow keys switch between them. An `onDark` tone exists for navy headers (the student scan header on mobile).

| Location | Placement |
|---|---|
| Public nav (`PublicShell`) | Desktop: before "Log in". Mobile: left of the hamburger |
| Auth screens (`AuthLayout`: login, choose role, both registrations, verify email, forgot password) | Top row: Logo left, toggle right |
| Admin and recruiter header (`DashboardShell`) | Between the fair pill / `topLeft` and `NotificationBell` |
| Student header (`StudentShell`) | Before `NotificationBell` at every breakpoint. On the mobile scan screen it uses `tone="onDark"`. Below 420 px the "FairConnect" wordmark hides (FC mark stays) so the header fits 320–419 px |
| Standalone student/recruiter screens: `ShareConsent`, `Onboarding`, `CheckIn` (student), `ErrorPage`, recruiter `Pending` | Right side of their existing top bar |

**Dark palette and semantic tokens** (light values = current values, unchanged):

| Tailwind class / token | Role | Light | Dark |
|---|---|---|---|
| `bg-canvas` *(new)* | Main app background | `#f4f7fc` | `#0a1222` |
| `bg-surface` *(new)* | Cards, sidebar, header, inputs, tables | `#ffffff` | `#0f1a2e` |
| `surface-muted` | Secondary background: inset panels, hovers, chips | `#f4f7fc` | `#16233b` |
| `bg-surface-raised` *(new)* | Modals, drawers, dropdowns, popovers, toasts, tooltips, user menu | `#ffffff` | `#17253f` |
| `line` | Borders, separators, table dividers | `#e5eaf2` | `#24344f` |
| `ink-300` | Strong/dashed borders, disabled, switch-off track | `#cbd5e1` | `#3a4b68` |
| `ink-900` | Primary text, headings | `#0f172a` | `#e8eef7` |
| `ink-700` | Strong secondary text | `#334155` | `#c6d1e1` |
| `ink-600` | Secondary / body text | `#475569` | `#a7b4c8` |
| `ink-400` | Muted text, icons | `#94a3b8` | `#7d8ca5` (5.1:1 on surface) |
| `bg-primary` *(new)* | Solid primary fills with white text (buttons, switch on, checkbox, nav count badge, scan FAB) | `#2563eb` | `#2563eb` (white text 5.2:1) |
| `hover:bg-primary-hover` *(new)* | Primary hover | `#1d4ed8` | `#1d4ed8` |
| `brand-600` | Accent text, links, icons, selected borders, focus ring | `#2563eb` | `#60a5fa` (6.8:1) |
| `brand-700` | Text on tints, active nav text | `#1d4ed8` | `#93b4fb` |
| `brand-50 / 100 / 200` | Active nav, selected rows, tints, highlight keyframe | light blues | `#13264a` / `#1a3263` / `#244283` |
| `success-50 / 600 / 700` | Success tint / icon-dot / text | unchanged | `#0f2a1f` / `#22c55e` / `#4ade80` |
| `warning-50 / 600 / 700` | Warning | unchanged | `#2e220c` / `#f59e0b` / `#fbbf24` |
| `danger-50 / 600 / 700` | Danger, validation text | unchanged | `#331518` / `#f87171` / `#fca5a5` |
| `ai-50 / 100 / 600 / 700` | AI accents | unchanged | `#221a42` / `#2c2160` / `#a78bfa` / `#c4b5fd` |
| `orange-50 / 600` | Orange tints | unchanged | `#33200f` / `#fb923c` |
| `bg-success-solid`, `bg-danger-solid`, `bg-ai-solid` *(new)* | Solid status buttons and pills with white text | `#16a34a` / `#dc2626` / `#7c3aed` | same as light |
| `navy-950 / 900` | Brand surfaces (student hero, auth aside, footer, poster, scanner) | `#0a1630` / `#0f1f45` | `#0c1936` / `#132552`, plus `ring-1 ring-white/8` where they sit on canvas |
| `bg-scrim` *(new)* | Modal/drawer/sheet overlay | `rgb(10 22 48 / .5)` | `rgb(2 6 15 / .72)` |
| `bg-qr` *(new)* | QR backgrounds, **never remapped** | `#ffffff` | `#ffffff` |
| `shadow-card / raised / pop` | Elevation | unchanged | black-based, deeper, plus a 1 px `white/4` highlight |
| Chart palette (`useChartTheme`) | Recharts | current `CHART` | brand `#60a5fa`, brandLight `#2b4a80`, ai `#a78bfa`, success `#22c55e`, warning `#f59e0b`, navy→`#c6d1e1`, grid `#24344f`, ticks `#7d8ca5`, cursor `#16233b`, tooltip `surface-raised` / `line` / `ink-900` |

**How each area looks in dark mode:**
- **Admin dashboard:** canvas `#0a1222`; sidebar and sticky header on `surface` with `line` borders. The active nav item is a `brand-50` tint with `brand-700` text. Stat cards and tables sit on `surface`, table hover uses `surface-muted`, and the fair pill shows a `line` border. On the floor plan, assigned stalls use `surface`, empty stalls keep the dashed `ink-300` look, the selected stall gets a `brand-600` ring, and status dots get brighter. Drawers and modals are `surface-raised` over `scrim`. Charts use the dark palette.
- **Recruiter dashboard:** same shell. The live candidate list rows use `surface`, the selected row gets a `brand-50/60` tint, and the top-3 rank tiles stay navy. The pipeline kanban columns are `surface-muted` with cards on `surface`. The Stall & QR poster stays navy with a **white QR box**.
- **Student dashboard:** the navy hero stays (lifted with a subtle ring). The bottom tab bar is `surface/95` with a `line` top border. The scan screen is already navy; its bottom sheet becomes `surface-raised`. ShareConsent, onboarding and check-in use canvas + surface.
- **Public and auth:** the landing page goes on `surface`, its section cards on `surface` with `line` borders. The navy top bar and footer stay (the footer gets a `line` top border in dark). The auth form column is `surface`, and the navy aside is unchanged.

---

## Deliverable 3 — Technical Implementation Plan

### 3.1 Change 1: Add Stall Slots

**New files**
- `src/lib/stalls.js` holds pure helpers shared by store and UI:
  - `STALL_LIMITS = { min: 4, max: 60 }` and `MAX_ZONES = 8`.
  - `DEFAULT_ZONES = [{id:'A',label:'Entrance'},{id:'B',label:'Centre'},{id:'C',label:'Back wall'}]`.
  - `zonesFor(fair)` returns `fair.zones` or the defaults, and `zoneTitle(zone)` returns `"Zone A · Entrance"`.
  - `nextStallNumbers(stalls, count)` returns `max(number)+1 … +count`, and `nextZoneId(zones)` returns the next unused letter A–H.
- `src/pages/admin/AddStallSlotsModal.jsx` contains the modal from 2.1B. It uses Formik with `addStallsSchema`, renders through the existing `Modal`/`Field`/`Input`/`Select`/`Callout`, and receives `{ open, onClose, fair, stalls, onAdded }`.

**Modified files**

| File | Change |
|---|---|
| `src/store/store.js` | New action `addStallSlots(fairId, { count, zone, newZoneLabel })` (below). `createFair` stores `zones: DEFAULT_ZONES` and uses the helpers. Add migration v1→v2: every fair without `zones` gets `DEFAULT_ZONES`; `VERSION = 2` |
| `src/data/seed.js` | Both fairs get `zones: DEFAULT_ZONES`; `version: 2` |
| `src/lib/schemas.js` | `fairSchema.stallCount` uses `STALL_LIMITS`. New `addStallsSchema({ current, zones })`: `count` integer 1…(max−current); `zone` required; `newZoneLabel` required when `zone === '__new__'`, 2–24 chars, unique case-insensitively among labels |
| `src/pages/admin/Stalls.jsx` | Replace the `ZONES` constant with `zonesFor(fair)`. Add the header button, the archived `Callout`, modal state, a `justAdded` id set (highlight + "New" tag) and scroll-to-zone (`id="zone-{id}"`). Zones with no stalls show the muted line "No stalls in this zone yet" |
| `src/pages/admin/FairWizard.jsx` | Number-of-stalls input `min/max` come from `STALL_LIMITS` |

**`addStallSlots` contract** (prototype; mirrors the future API):
1. Guards return `fail()` and never commit:
   - Fair not found → `invalid`.
   - `status === 'archived'` → `read_only`.
   - `count` not an integer, or outside 1 to `max − currentCount` → `quantity`.
   - Unknown `zone` → `zone`.
   - New zone with an invalid or duplicate label, or 8 zones already → `zone`.
2. Inside `commit()`:
   - Recompute numbers from the draft (`max(number)+1…`).
   - Assert that no `id` or `number` already exists for the fair (defensive, so there are never duplicates).
   - If it's a new zone, push `{ id: nextZoneId, label }`.
   - Push new stalls `{ id: \`${fairId}_s${n}\`, fairId, number: n, zone, companyId: null, qr: { status: 'none', code: '', generatedAt: null } }`.
   - Set `fair.stallCount = total`.
   - `audit(d, 'Added stall slots', \`${fair.name} · Stalls 25–30 → Zone A\`)`.
   - Fire the event `{ type: 'stalls', fairId }` for cross-tab refresh.
3. Return `{ ok: true, numbers, zone }`.
4. Existing stall objects are **never touched**, so assignments and QR codes and statuses stay exactly as they were.

**Routes:** none added.

**Backend (spec only, added to `docs/BACKEND_ARCHITECTURE.md`):**
- `CareerFair.zones: [{ id: /^[A-H]$/, label: 2–24 chars }]`, default A/B/C, labels unique per fair (case-insensitive).
- `POST /api/v1/admin/fairs/:fairId/stalls`, admin only, body `{ count: 1..60, zone?: 'A'..'H', newZone?: { label } }` (exactly one of `zone` / `newZone`):
  - In a transaction, run `findOneAndUpdate({ _id, status: { $ne: 'archived' }, stallCount: { $lte: 60 - count } }, { $inc: { stallCount: count }, $push?: { zones } }, { new: false })`.
  - The previous `stallCount` gives the numbers `prev+1 … prev+count`, which are contiguous and race-free. Then `insertMany` the stalls; the unique `{ fairId, number }` index is the safety net, and E11000 aborts with `409 CONFLICT`.
  - Also: audit `stalls.added`, a socket event `fair.stalls_changed` to the admin room, response `201 { stalls, fair: { stallCount, zones } }`.
  - Errors: `404`, `409 FAIR_READ_ONLY`, `422 STALL_LIMIT`, `422 ZONE_INVALID`.
- `PATCH /admin/fairs/:fairId` no longer accepts `stallCount`; it changes only through the endpoint above. There's no stall deletion endpoint, so numbers stay contiguous.

### 3.2 Change 2: University email verification only

#### Frontend

**New file `src/lib/authApi.js`** is the auth boundary for the future backend. It exports `AUTH_MODE = 'demo'` and async functions returning `{ ok, code?, message?, … }` with the **same codes as the API**:

| Function | Demo implementation | Future HTTP call |
|---|---|---|
| `registerStudent(values)` | `actions.registerStudent` | `POST /auth/register/student` |
| `registerRecruiter(values)` | `actions.registerRecruiter` | `POST /auth/register/recruiter` |
| `resendVerification(email)` | `actions.resendVerification` | `POST /auth/verify-email/resend` |
| `verifyEmail(token)` | `actions.consumeEmailToken` | `POST /auth/verify-email` |

A short artificial delay (~400 ms) exercises loading states. Only the demo path is implemented this round. The module's JSDoc documents the HTTP mapping and points to the backend doc.

**Store (`src/store/store.js`)**, with `VERSION = 3`:
- **New state:**
  - `emailTokens: [{ token, userId, purpose: 'email_verify', createdAt, expiresAt (+24 h), usedAt, supersededAt }]`
  - `emailOutbox: [{ id, to, kind: 'verify' | 'account_exists', subject, link, at }]`
  - Both are prototype-only stand-ins for the backend's `ActionToken` collection and the email provider.
- **`registerStudent({ name, email, password, rollNo, department })`:**
  - Normalise the email (trim + lowercase). Domain not allowed → `fail('domain')`. Roll number already registered → `fail('roll_taken', 'This roll number is already registered. Sign in, or contact Career Services.')`.
  - Email exists and is unverified → supersede old tokens and issue a new one plus an outbox "verify" email. Email exists and is verified → outbox "account exists" email. In both cases the existing account isn't changed.
  - Otherwise create the student **without any `verification` field** and the user with `{ emailVerified: false, emailVerifiedAt: null }`, then issue a token and an outbox email.
  - **No admin notification.**
  - Always return `{ ok: true, email }` for a valid domain (generic, anti-enumeration; matches backend D7).
- **`registerRecruiter`:** same token and outbox pattern and generic response. Company creation and the approval notification are **unchanged**.
- **`resendVerification(email)`:** for an existing unverified user who has had fewer than 3 issues in the last hour, supersede old tokens and issue a new token plus outbox email. Always return `{ ok: true }`.
- **`consumeEmailToken(token)`:**
  - Unknown token → `TOKEN_INVALID`; `supersededAt` set → `TOKEN_SUPERSEDED`; `usedAt` set or user already verified → `ALREADY_VERIFIED`; expired → `TOKEN_EXPIRED` (returns the email for a pre-filled resend).
  - Otherwise set `usedAt`, `emailVerified = true` and `emailVerifiedAt = now`, `audit('Email verified', email)`, and return `{ ok: true, email, role }`.
  - It **doesn't set a session**. Replaces `verifyEmail(userId)`.
- **`demoExpireToken(token)`:** test helper used only by the demo inbox card.
- **`login`:** the unverified failure returns `{ code: 'unverified', email }` and no longer returns the user object.
- **`loginAs` (demo):** doesn't set a session for `emailVerified === false`; it returns the user so DemoPanel can route to the inbox page.
- **New exported helpers:**
  - `isEmailVerified(user)` → `user?.emailVerified !== false`
  - `userForStudent(s, studentId)`
  - `isShareReady(s, student)` → email verified, account `active` and `onboarded`
- **`validateShare`** new order:
  1. QR valid → not revoked → current code.
  2. Signed in → student role.
  3. **Email verified** (`email_unverified`) → fair live → **onboarded** (`onboarding`).
  4. Not hidden → not duplicate.
  - The `fair.policy.requireVerification` / `student.verification` check is **deleted**.
- **`shareProfile`:** unchanged; it inherits the new gate.
- **`simulateScan`:** pool = `isShareReady` students (not `verification`); message "Every eligible student has already visited this stall."
- **Deleted:** `verifyStudent`, `flagStudent`, `runRegistrarMatch`.
- **Migration v2→v3:**
  - Delete `state.registrar`.
  - Delete `verification` and `verificationNote` from every student.
  - Delete `policy.requireVerification` from every fair.
  - Set `emailVerified: true, emailVerifiedAt: createdAt` where the field is undefined.
  - Add empty `emailTokens` and `emailOutbox`.
  - Rewrite seeded notification kinds `verify` → `account`.
  - Migrations are idempotent and chained (v1→v2→v3). `load()` runs them instead of discarding old data and persists the result.

**Seed (`src/data/seed.js`):**
- Remove the `verification`/`verificationNote` fields, the `registrar` array, the `st13` CGPA override, `policy.requireVerification`, and audit `a3`.
- Notification `n1` becomes `{ kind: 'account', title: 'University email verified', body: 'Your FairConnect account is active. Complete your profile before the fair.' }`.
- All existing seeded users get `emailVerified: true, emailVerifiedAt`.
- Append **2 unverified demo students**, Zara Imtiaz (BSSE) and Omer Siddiq (BSAI), with `onboarded: false` and minimal profiles. Push them right before `return` so the seeded RNG sequence and historical data don't change.
- Each gets an outbox email and token: Zara's is active, Omer's expired 2 days ago.
- `version: 3`.

**Pages and components:**

| File | Change |
|---|---|
| `src/pages/public/RegisterStudent.jsx` | Copy per 2.2; calls `authApi.registerStudent`; on success `navigate('/verify-email', { state: { email } })` and stores `fc-pending-email` in `sessionStorage`; maps `domain`/`roll_taken` to field errors; button `loading` |
| `src/pages/public/VerifyEmail.jsx` | Rewrite with two modes (no token → Check inbox; `?token=` → verify) and all result states from 2.2. Resend cooldown is 60 s, persisted per email in `sessionStorage`. Demo inbox card when `AUTH_MODE === 'demo'` (reads `emailOutbox` for that address; buttons Open verification link / Simulate expired link). Success CTA → `/login?verified=1&returnTo=/student/onboarding` (students) or `/login?verified=1` (recruiters) with `state.email` |
| `src/pages/public/Login.jsx` | Verified success callout and email pre-fill; unverified callout with Resend (cooldown) and link to the inbox page via `state.email`; the `?u=` link is removed. Demo account buttons stay |
| `src/pages/public/RegisterRecruiter.jsx` | Uses `authApi.registerRecruiter`; navigates to `/verify-email` with state (approval copy unchanged) |
| `src/components/shared/Guards.jsx` | `RequireRole` also redirects users with `emailVerified === false` to `/verify-email` (defence in depth) |
| `src/components/shared/DemoPanel.jsx` | Persona "Fatima Noor · pending verification" becomes **"Zara Imtiaz · Student, email not verified"**; `switchTo` routes unverified personas to the inbox page with a toast |
| `src/components/shared/AuthLayout.jsx` | Default aside point "share a verified profile" → "share your profile" |
| `src/components/shared/NotificationsList.jsx` | `KIND.verify` → `KIND.account` (`['ID','success']`) |
| `src/components/domain/StudentProfileView.jsx` | New prop `emailVerified = true`; badge "University email verified"; CGPA tile "Self-reported" caption; footer note; academic badge logic removed |
| `src/pages/student/Home.jsx` | Hero chip "University email verified"; academic Callout removed |
| `src/pages/student/ShareConsent.jsx` | Remove `unverified`; add `email_unverified` and `onboarding` states; consent row and footer copy per 2.2 |
| `src/pages/student/ProfileEdit.jsx` | Remove the CGPA→`pending` logic and toast description; Academic section copy "Self-reported details shown to companies you share with."; roll number hint "Set at registration." |
| `src/pages/student/Onboarding.jsx` | Academic step copy "These details are self-reported and shown only to companies you share with." |
| `src/pages/recruiter/PoolStats.jsx` | Pool = `isShareReady(s, st)` and not hidden for the fair; stat label "Registered students" with hint "University email verified" |
| `src/pages/recruiter/LiveDashboard.jsx` | Remove the per-row verified `BadgeCheck` (all sharers are email-verified, so it carries no information) |
| `src/pages/admin/AdminShell.jsx` | Remove the `pendingSt` badge on Students |
| `src/pages/admin/Overview.jsx` | Remove the verification to-do. Stat 3 becomes "Students" (total, hint "N email verified"). Stat 4 for an upcoming fair becomes "Profiles ready" (`isShareReady` count, hint "can share at stalls"). Empty-state copy "No approvals or stall setup pending." |
| `src/pages/admin/FairWizard.jsx` | Remove the `requireVerification` initial value, switch and review fragment. Review policy line = CGPA hiding · link sharing · retention |
| `src/pages/public/Landing.jsx` | Copy: mock chip "University email verified"; "…share their profile"; card text "…linked to your university email" |
| `src/lib/schemas.js` | Delete `flagSchema`; `agree` message unchanged; add `resendSchema` (email + domain check for the inbox fallback input) |

**Routes:** no new routes. `/verify-email` changes its query contract from `?u=<id>` to `?token=` plus navigation state.

#### Backend (specification written into `docs/BACKEND_ARCHITECTURE.md`; server built later)

**Endpoints (`/api/v1`):**

| Method + path | Body | Success | Errors |
|---|---|---|---|
| `POST /auth/register/student` | `name, email, password, rollNo, department, acceptedTermsVersion` | `202 { status: 'verification_sent' }` (also for duplicate emails) | `400 VALIDATION` (incl. domain), `409 ROLL_NO_TAKEN`, `429` |
| `POST /auth/verify-email` | `token` | `200 { status: 'verified', email, role }` (no session) | `400 TOKEN_INVALID`, `400 TOKEN_EXPIRED`, `400 TOKEN_SUPERSEDED`, `409 ALREADY_VERIFIED`, `429` |
| `POST /auth/verify-email/resend` | `email` | `202` always | `429` (per IP only) |
| `POST /auth/login` | `email, password` | `200` | `403 EMAIL_NOT_VERIFIED` (only after a correct password) |
| `POST /admin/students/:studentId/resend-verification` | — | `202` | `404`, `409 ALREADY_VERIFIED` |
| `GET /admin/students` | query `q, department, emailStatus=verified\|unverified, sort=newest\|name, page` | `[{ id, name, email, rollNo, department, batch, registeredAt, emailVerifiedAt, onboardingComplete }]` + paging | — |
| `GET /admin/students/:studentId` | — | profile + registration + activity counts (admin view incl. phone) | `404` |

**Data model:**
- `User.emailVerifiedAt: Date|null`, where `null` means login is refused.
- `ActionToken { userId, purpose: 'email_verify', tokenHash, createdAt, expiresAt (24 h), usedAt, supersededAt }`, with a unique index on `tokenHash` and a TTL index 7 days after `expiresAt`.
- `StudentProfile` **loses** `verification`, `verificationNote`, `verifiedAt`, `verifiedBy`; CGPA is freely editable and documented as self-reported.
- Unique indexes: `User.email` (normalised), `StudentProfile.rollNo` (normalised).

**Token security:**
- 32 random bytes, base64url. Only the SHA-256 is stored. The link is `${APP_PUBLIC_URL}/verify-email?token=…`.
- Consumption is a single atomic `findOneAndUpdate({ tokenHash, usedAt: null, supersededAt: null, expiresAt: { $gt: now } }, { $set: { usedAt: now } })`. On a miss, a read-only lookup classifies the failure as expired / superseded / used / unknown.
- Issuing a new token supersedes earlier ones. Tokens are never logged.

**Activation:** in the same transaction, set `emailVerifiedAt` and write the audit entry `auth.email_verified`. No session is created; the SPA routes to `/login`.

**Email delivery:**
- `EmailProvider` adapter: Console in dev, SMTP via Nodemailer in prod.
- Sent through the `email_send` ProcessingJob with retries and exponential backoff.
- Templates: `verify-email` (link + 24 h notice) and `account-exists` (sign-in + reset links).
- Env vars: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM`, `APP_PUBLIC_URL`.

**Rate limiting:**
- Register: 5/h/IP.
- Resend: 60 s cooldown + 3/h per email (silent; still `202`) + 10/h per IP (`429`).
- Verify: 30/min/IP.
- Login: unchanged (§5.9).

**Duplicate handling:**
- Verified email → `account-exists` email.
- Unverified email → a fresh verification email.
- The existing account and password are never modified. The response is identical either way.

**Domain rule:** exact, case-insensitive match against `UniversitySettings.studentEmailDomains`; no wildcard subdomains.

**Doc edits** (all in `docs/BACKEND_ARCHITECTURE.md`; no academic process is reintroduced):
- §2.2 rows: share order, delete the registrar row.
- §2.3 VerifyEmail row; §2.4 item 3 wording.
- §3.2: delete the `verification/` module and the `registrar_import` job.
- §4 permission rows (share, registrar).
- §5.1: drop the `StudentProfile.verification` and academic rows; capability = role × status × email verified × company status.
- §5.2 student registration; §5.3 token codes and supersede; §5.4 rewritten per above; §5.9 resend cooldown.
- §6.2 ERD (delete registrar entities); §6.3 `UniversitySettings` (delete `requireAcademicVerification`, `retention.registrarDays`), `StudentProfile`, `CareerFair` (delete `requireAcademicVerification`, add `zones`), `Stall` (zones, contiguous numbers), `Notification.type` (`verification` → `account`).
- Delete §`RegistrarImport and RegistrarRecord`; `ProcessingJob.type` enum; §6.4 replace the "Registrar verification" row with "Add stall slots"; §6.5 retention.
- §7.2: delete `ACADEMIC_UNVERIFIED`; add `TOKEN_EXPIRED`, `TOKEN_SUPERSEDED`, `ALREADY_VERIFIED`, `ROLL_NO_TAKEN`, `FAIR_READ_ONLY`, `STALL_LIMIT`, `ZONE_INVALID`, `ONBOARDING_INCOMPLETE` (kept).
- §7.3 endpoint table per above (delete registrar and verify/flag endpoints; `/auth/me` drops `verification`; `/student/shares` errors; `POST /admin/fairs` drops `requireAcademicVerification`; add the stall endpoint).
- §8 route and store-action mapping; §9.2 share table (replace row 10 with email-verified and onboarding rows); §10.1 wording; §13 serializer row → `emailVerified` boolean.
- §14 tests (delete registrar tests; add email-verification and add-stall tests); §15 phase 6 (delete registrar); §16 O1 → "Resolved: no academic verification; university email verification only."

### 3.3 Admin Student Directory

**Modified:** `src/pages/admin/Students.jsx` is fully rewritten per 2.3.
- Derived rows join `s.students` with `s.users` (via `user.studentId`). Each row: `{ student, user, emailVerified, completeness: completeness(student) }`.
- Search is a case-insensitive substring over name, email and roll number.
- Filters: programme (`BSCS…BSDS`) and email status (`SegmentedControl` with counts). Sort: newest first (`createdAt`) or name A–Z.
- Pagination is 25 per page and resets when filters change. `?open=` deep link.

**New:** `src/pages/admin/StudentDetailDrawer.jsx`, the drawer from 2.3.
- Activity counts come from `s.checkins`, `s.interactions` and `s.interviews`.
- **Resend verification email** calls `authApi.resendVerification(email)`, shows a toast "Verification email resent to …", and audits "Resent verification email".
- It reuses `StudentProfileView` with `emailVerified`.

**Imports removed:** `flagSchema`, `Upload`, `Flag`, `FileSpreadsheet`, and registrar logic.

**State:** no new store actions beyond 3.2. All of it is read-only except resend.

### 3.4 Change 3: Global Dark Mode

**New files**
- **`src/lib/theme.js`** is a tiny external store in the same style as `store.js` (`useSyncExternalStore`):
  - Key `fairconnect-theme` holds `'light' | 'dark'`; absent means follow the OS.
  - Exports `getPreference()`, `getResolvedTheme()`, `setTheme(t)`, `toggleTheme()`, `useTheme()` → `{ theme, preference, setTheme, toggle }`, and `useChartTheme()` → `{ CHART, axisProps, tooltipProps }` for the current theme.
  - `applyTheme()` toggles `html.dark`, sets `style.colorScheme` and updates `<meta name="theme-color">`. It adds `fc-theme-switching` for one frame, which suppresses transitions so colours don't animate mid-switch.
  - Listeners: `matchMedia('(prefers-color-scheme: dark)')` (only while there's no stored preference), the `storage` event (cross-tab sync), and `beforeprint`/`afterprint` (temporarily light for printing).
  - Every `localStorage` access sits in `try/catch`, falling back to in-memory + OS.
  - It is **independent of** `fairconnect-demo-v1`, the session, `logout`, `loginAs` and `resetDemo`.
- **`src/components/shared/ThemeToggle.jsx`:** the 2.4 control; props `className`, `tone = 'default' | 'onDark'`.

**`index.html`.** Inside the existing head block, keeping all `figma:` placeholders intact:
- `<meta name="color-scheme" content="light dark">` and `<meta name="theme-color" content="#ffffff">`.
- A **blocking inline script** before any CSS or JS: read `fairconnect-theme`, fall back to `matchMedia`, toggle `html.dark`, set `colorScheme`.
- A tiny inline style `html{background:#fff}html.dark{background:#0a1222}` so there's no wrong-theme flash before CSS loads.

**`src/index.css`:**
1. Add the new tokens from 2.4 to `@theme` with their **light** values (`canvas`, `surface`, `surface-raised`, `primary`, `primary-hover`, `*-solid`, `scrim`, `qr`).
2. Add `@custom-variant dark (&:where(.dark, .dark *));` for rare `dark:` exceptions.
3. In `@layer base`:
   - Add `html.dark { color-scheme: dark; --color-…: <dark values> }` covering every remapped token in the 2.4 table, plus dark shadows.
   - Body background → `var(--color-surface)`.
   - Selection and focus use tokens (auto).
   - Autofill fix: `input:-webkit-autofill` gets an inset `box-shadow` in `--color-surface` and `-webkit-text-fill-color` in `--color-ink-900`.
4. `.fc-theme-switching *{transition:none!important}`.
5. Toast CSS: `background: var(--color-surface-raised)`; border `var(--color-line)`.
6. Tailwind v4 utilities read `var(--color-*)` at runtime, so remapping covers every `text-ink-*`, `border-line`, `bg-surface-muted`, `bg-brand-50/60`, status tint, `ring-*` and the `animate-highlight` keyframe automatically. Opacity modifiers use `color-mix` over the variable and keep working.

**Class replacement rules** (the only JSX edits; everything else is automatic):

| Rule | Replace | With | Where |
|---|---|---|---|
| R1 | `bg-white` meaning a surface | `bg-surface` | `ui/index.jsx` (Card, Input/Select/Textarea, Checkbox, Chip missing, Stepper active, secondary and danger-outline buttons), `PublicShell` root + mobile menu, `DashboardShell` sidebar, `StudentShell` sidebar + fair pill, `ShareConsent`/`Onboarding`/`CheckIn` headers, `Landing` cards, `ProfileEdit` (nav chips, unsaved bar), `CandidatePanel` footer + `DecisionSupportNote`, `Pending` step dots, `Stalls` assigned card, `Reports` stat cells, `ResumeUploader` icon tile |
| R2 | `bg-white` on overlays and menus | `bg-surface-raised` | `Modal`, `Drawer`, `DashboardShell` user menu + mobile sidebar, `NotificationBell` panel, `Scan` sheet + sheet trigger, `SegmentedControl` active segment |
| R3 | `bg-white/90`, `/95`, `lg:bg-white/90` | `bg-surface/90`, `/95` | `DashboardShell`, `PublicShell`, `StudentShell` (×3), `ShareConsent` |
| R4 | Page root `min-h-screen bg-surface-muted` | `bg-canvas` | `DashboardShell`, `StudentShell`, `ShareConsent`, `Onboarding`, student `CheckIn`, `ErrorPage`, recruiter `Pending` |
| R5 | Cut-out `ring-white` (no opacity) | `ring-surface` | `Timeline` dots, `NotificationBell` count, `StudentShell` scan FAB, `StallProfile` logo. Translucent `ring-white/NN` on navy stays |
| R6 | `bg-navy-950/30…/60` scrims | `bg-scrim` | `Modal`, `Drawer`, `DashboardShell` mobile, `Scan` sheet. `StudentShell`'s scan header `bg-navy-950/95` stays (it's a surface) |
| R7 | Every `bg-brand-600` / `checked:bg-brand-600`; `hover:bg-brand-700` | `bg-primary` / `checked:bg-primary`; `hover:bg-primary-hover` | ≈26 occurrences in 14 files (button, switch, checkbox, stepper, progress, chip active, badges, FAB, logo mark, landing, live list, LiveMonitor level 4) |
| R8 | `bg-{success,danger,ai}-600` paired with `text-white`; `hover:bg-*-700` on those buttons | `bg-*-solid`, `hover:brightness-95` | `BTN` success/danger/ai, `NotificationBell` count, `Shared`, student `CheckIn`, recruiter `Pending`/`Overview`. Status **dots** keep `bg-*-600` and brighten in dark on purpose |
| R9 | `text-success-50`, `text-warning-50` on navy | `text-white` | `AuthLayout` match chip (`Home` is rewritten in Phase 2) |
| R10 | `BTN.white` hover `hover:bg-brand-50` | `hover:bg-white/90` | `ui/index.jsx` (white button stays light on navy in both themes) |
| R11 | QR wrappers `bg-white` | `bg-qr`; add explicit `bgColor="#FFFFFF" fgColor="#000000"` to `QRCodeSVG`/`QRCodeCanvas` and keep the padding (quiet zone) | admin `Stalls`, admin `CheckIn`, recruiter `StallQR` |
| R12 | Static `CHART`/`axisProps`/`tooltipProps` imports | `const { CHART, axisProps, tooltipProps } = useChartTheme()` | `admin/Analytics.jsx`, `recruiter/Analytics.jsx`, `recruiter/PoolStats.jsx`. `recruiter/common.js` keeps `CGPA_BANDS`/`useRecruiter`/`useTick` and re-exports the chart values from `theme.js` for compatibility. Tooltip `contentStyle` uses CSS variables; SVG fills get hex values from the hook. `ToastContainer` gets `theme={theme}` |
| R13 | `CompanyLogo` | Add `ring-1 ring-inset ring-black/5 dark:ring-white/15` | `ui/index.jsx` (dark brand colours like Afiniti `#0F1F45` stay visible) |
| R14 | Navy brand surfaces sitting on canvas | Add `dark:ring-1 dark:ring-white/8` | Student `Home` hero, `StallQR` poster, `Scan` desktop frame. `PublicFooter` gets `dark:border-t dark:border-line` |
| R15 | `Logo` | New optional prop `wordmarkClassName` | `StudentShell` passes `max-[419px]:hidden` |

**Toggle placement edits:** `PublicShell`, `AuthLayout`, `DashboardShell`, `StudentShell`, `ShareConsent` (Frame), `Onboarding`, student `CheckIn`, `ErrorPage`, recruiter `Pending`.

**Unchanged by design:** the print poster window (its own HTML); `DemoPanel` (already navy in both themes); inline heat-map `rgb(37 99 235 / x)` in `LiveDashboard` (blue on dark stays readable; cell text uses remapped ink); GitHub squares in `StudentProfileView`; native `date`/`time`/`select` controls (themed by `color-scheme`).

---

## Deliverable 4 — Edge Cases and Validation

### 4.1 Stall management

| Case | Handling |
|---|---|
| Duplicate stall numbers | Numbers are computed inside `commit()` from the latest draft (`max+1`). There's a defensive assert on both `id` and `number` before pushing. Backend: atomic `$inc` on `stallCount` plus a unique `{fairId, number}` index |
| Fair with existing assignments | Only new objects are pushed. Assigned stalls, `companyId`, `qr` and notifications are untouched. Verify by diffing before and after |
| Existing active QR codes | No QR field of an existing stall is read or written. `validateShare` resolves stalls by `companyId`, so new empty stalls can't affect scans. Live fairs can add stalls safely |
| Archived fair | Button disabled, banner shown, and the action returns `read_only`, so even a programmatic call fails |
| Ended fair | Allowed, consistent with the page today (only archived is read-only) |
| Invalid quantity | Blank, 0, negative, decimal, non-numeric or above the remaining limit → field error, Add disabled. The action re-validates too |
| At limit (60) | Button disabled with a tooltip; the modal shows "You can add 0 more" if it's already open in another tab. The action returns `quantity` |
| Zone allocation | New stalls go only to the chosen zone. A zone's cards render sorted by number, so Zone A may show 1–8 then 25–30, and the preview tells the admin this |
| New zone | Id is the next unused letter. The label is required, 2–24 chars and unique (case-insensitive). Max 8 zones. Other pages show "Zone D" via `stall.zone` |
| Concurrent tabs | The store commit is synchronous and re-reads state, and the BroadcastChannel refreshes other tabs. A stale modal re-validates on submit against current state |
| Wizard consistency | `createFair` and the modal share `STALL_LIMITS` and `DEFAULT_ZONES` |

### 4.2 Student registration and verification

| Case | Handling |
|---|---|
| Duplicate university email | Generic "check your inbox" (no enumeration). Verified owner → "account exists" email; unverified owner → fresh link. The account is never modified |
| Duplicate roll number | Field error `roll_taken` (backend `409 ROLL_NO_TAKEN`) |
| Invalid domain / personal email | Yup field error before submit, and the store or API re-checks. The message lists the allowed domains |
| Expired link | `TOKEN_EXPIRED` → "This link has expired" with a pre-filled resend |
| Invalid or malformed token | `TOKEN_INVALID` → email input + "Send a new link" |
| Superseded link (after a resend) | `TOKEN_SUPERSEDED` → "A newer link was sent" |
| Already used / already verified | `ALREADY_VERIFIED` → "Already verified" + Sign in |
| StrictMode double effect / double click | The verify call is guarded by a ref keyed on the token, and the result is kept in component state |
| Resend spam | 60 s button cooldown (persisted per email for the tab), max 3 issues/hour per email (silent), IP limit on the backend |
| Unverified student logs in | Password checked first, then `unverified` → callout with Resend and the inbox link. No session |
| Unverified user via demo `loginAs` / stale session | `loginAs` refuses the session; `RequireRole` redirects `emailVerified === false` users to `/verify-email` |
| Share before verifying | They can't be signed in, so ShareConsent shows "Sign in" and login blocks them. Defensive `email_unverified` state in `validateShare` |
| Share before onboarding | `onboarding` state → "Finish setting up your profile" (self-service, no approval) |
| Verified email, missing profile fields | Can share once onboarding is done. Academic fields are labelled self-reported |
| Existing localStorage from older versions | Chained idempotent migration v1→v2→v3. Formerly pending or flagged students become fully eligible, which is the intended outcome |
| Company approval | Untouched: `approveCompany`/`rejectCompany`, `RecruiterShell` → `Pending`, admin Companies page and its nav badge stay as they are |

### 4.3 Dark mode

| Case | Handling |
|---|---|
| Refresh persistence | Blocking head script applies the stored or OS theme before first paint |
| Initial load flash | Inline `html` background colours, the head script, `color-scheme` meta |
| Navigation and role switches, logout, demo reset | Separate storage key, never touched by store or session code |
| OS preference changes while the app is open | Live update only when the user hasn't chosen a theme |
| Another tab toggles | The `storage` event syncs |
| localStorage blocked | `try/catch` → OS theme, in-memory toggle |
| Charts | `useChartTheme` re-renders on theme change: grid, ticks, tooltip, cursor, series colours |
| Tables | `th` muted ink, `divide-line`, row hover on `surface-muted` |
| Modals, drawers, dropdowns, notification panel, toasts | `surface-raised` + `scrim` + dark shadows |
| Native date, time and select | `color-scheme: dark` themes the pickers and option lists. The select chevron (`#94a3b8`) is legible in both themes |
| Autofill | Inset box-shadow fix |
| QR readability | QR always on `bg-qr` (#fff), black modules, quiet-zone padding; the downloaded PNG and print window are unaffected |
| Logos, avatars | Logo ring in dark; avatar tints remap |
| Contrast | Targets ≥ 4.5:1 for body and muted text on `surface`/`surface-muted`/`surface-raised` (values in 2.4 were chosen to meet this) and ≥ 3:1 for borders and UI glyphs |
| Mobile | Toggle fits every header. Below 420 px the student wordmark hides. Bottom tab bar, sheets and drawers use dark tokens. Touch target ≥ 32 px per segment |
| Printing app pages | `beforeprint` switches to light temporarily |
| Light mode regression | Light token values unchanged. Renamed classes (`bg-surface`, `bg-canvas`, `bg-primary`…) resolve to the exact previous light colours |

---

## Deliverable 5 — Implementation Roadmap

Verification for every phase: `pnpm build` must succeed (the repo has no test runner or linter). Then run the phase's manual scenarios in the running preview, using the Demo panel to switch roles and fair phases. Format touched files with `pnpm format` (oxfmt) if desired.

### Phase 1 — Admin Stall Slot Management

- **Files:** new `src/lib/stalls.js`, new `src/pages/admin/AddStallSlotsModal.jsx`; edit `src/store/store.js`, `src/data/seed.js`, `src/lib/schemas.js`, `src/pages/admin/Stalls.jsx`, `src/pages/admin/FairWizard.jsx`.
- **Depends on:** nothing.
- **Steps:**
  1. Add the helpers and constants.
  2. Add `migrate()` (v1→v2 zones) and `VERSION = 2`; seed zones.
  3. Add `addStallSlots`; update `createFair` to store zones.
  4. Add `addStallsSchema`; switch `fairSchema` to `STALL_LIMITS`.
  5. Build the modal.
  6. Wire `Stalls.jsx`: button, archived banner, dynamic zones, highlight, scroll.
- **Testing:**
  - Fair25 (24 stalls, 10 assigned, 8 QR active): add 6 to Zone A, then check numbers 25–30, all empty and "Not generated", header "10 of 30", FairDetail/Overview counts, existing QR codes identical (compare `stall.qr.code` before and after), and existing scans still work (go Live, scan Arbisoft).
  - Create Zone D "Annex" with 3 stalls → 31–33.
  - Validation messages (0, −1, 2.5, blank, 40).
  - Limit reached at 60 → button disabled.
  - Set fair24 to archived via FairDetail → banner, button disabled.
  - Two tabs → second tab updates.
  - Assign a waiting company to a new stall → generate its QR.

### Phase 2 — Student Email Verification (frontend + backend spec)

- **Files:** new `src/lib/authApi.js`.
  - Edit `src/store/store.js`, `src/data/seed.js`, `src/lib/schemas.js`.
  - Public pages: `RegisterStudent`, `VerifyEmail`, `Login`, `RegisterRecruiter`, `Landing`.
  - Shared: `Guards`, `DemoPanel`, `AuthLayout`, `NotificationsList`, `StudentProfileView`.
  - Student pages: `Home`, `ShareConsent`, `ProfileEdit`, `Onboarding`.
  - Recruiter pages: `PoolStats`, `LiveDashboard`.
  - Admin pages: `AdminShell`, `Overview`, `FairWizard`.
  - Docs: `docs/BACKEND_ARCHITECTURE.md`.
- **Depends on:** Phase 1 migration framework. **Must ship with Phase 3** (the old `Students.jsx` imports deleted actions).
- **Steps:**
  1. Store: token/outbox state, new and changed actions, deleted academic actions, `validateShare` and `simulateScan` changes, helpers, migration v2→v3.
  2. Seed cleanup + 2 unverified demo students.
  3. `authApi.js`.
  4. Registration, Check inbox, Verify and Login screens.
  5. Guard + DemoPanel.
  6. Remove academic UI and copy across student, recruiter and admin files.
  7. Rewrite the backend doc sections listed in 3.2.
  8. Repo-wide grep confirming zero hits for `verification`, `registrar`, `requireVerification`, `verifyStudent`, `flagStudent`, `flagSchema`, `Verified by UOL` (except the email-verification wording).

### Phase 3 — Admin Student Directory

- **Files:** rewrite `src/pages/admin/Students.jsx`; new `src/pages/admin/StudentDetailDrawer.jsx`.
- **Depends on:** Phase 2 store and `StudentProfileView`.
- **Steps:**
  1. Derived rows, search, filters, sort, pagination, stat cards.
  2. Drawer with registration, activity and profile.
  3. Resend action for unverified students.
  4. `?open=` deep link.
  5. Empty states.
- **Testing (Phases 2 + 3 together):**
  - Register a new student with a personal email → domain error.
  - Register with a valid email → Check inbox → demo inbox → Open link → "Email verified" → Sign in (pre-filled) → onboarding → finish → Home with no academic notices.
  - Go Live → scan → Share → appears in the Arbisoft live dashboard and pool stats.
  - Re-open the used link → "Already verified".
  - Resend → old link → "A newer link was sent".
  - "Simulate expired link" → expired state → resend.
  - Malformed token → invalid state.
  - Duplicate email → generic inbox page + "account exists" email in the demo inbox.
  - Duplicate roll number → field error.
  - Login as unverified Zara → callout + resend cooldown.
  - Demo persona Zara → routed to the inbox page.
  - Admin: directory counts (42 / 40 / 2), search by name, email and roll, programme filter, email-status filter, pagination, drawer for verified and unverified students, resend toast, no Verify/Flag/registrar anywhere, no Students badge, Overview stats and to-dos updated, Fair wizard has no verification switch.
  - Recruiter company approval: register a recruiter → verify → Pending gate → admin approves → recruiter dashboard.
  - Old localStorage (v1) loads without errors.

### Phase 4 — Global Dark Mode

- **Files:**
  - New `src/lib/theme.js` and `src/components/shared/ThemeToggle.jsx`.
  - Edit `index.html`, `src/index.css`, `src/app/router.jsx` (ToastContainer theme), `src/components/ui/index.jsx`, all files in `src/components/shared/`, `src/components/domain/`, and the pages listed under R1–R15 plus the toggle placements.
- **Depends on:** Phases 1–3 merged (so their new UI is swept too).
- **Steps:**
  1. Tokens and dark block in CSS.
  2. Theme store and head script.
  3. `ThemeToggle` + `Logo` prop.
  4. Shared primitives (`ui/index.jsx`, shells, `AuthLayout`, `NotificationBell`, toasts).
  5. Apply R1–R15 across pages.
  6. Chart hook in the 3 chart pages.
  7. QR safeguards.
  8. Grep checks: no remaining `bg-white` except `BTN.white`, the Switch knob and translucent `bg-white/NN` on navy; no hex colours in chart pages.
- **Testing:** toggle on each surface; refresh (no flash, in both OS modes); clear storage → follows OS; change OS theme live; logout, role switch and demo reset keep the theme; two tabs sync; contrast spot-checks with devtools.

### Phase 5 — Testing and Refinement

**Route-by-route visual pass in both themes**, at 1440 / 1024 / 768 / 390 / 320 px:
- **Public:** `/`, `/login`, `/register`, `/register/student`, `/register/recruiter`, `/verify-email` (all states), `/forgot-password`, `/403`, 404.
- **Student:** home, onboarding, profile, profile edit, resume, companies, company detail, suggestions, scan (+ sheet, denied state), share consent (all states), shared, activity, interaction detail, interviews, interview prep, notifications, privacy, account, feedback, fair detail, gate check-in.
- **Recruiter:** overview, live dashboard (+ candidate panel), pipeline, interviews (+ schedule modal), jobs, job editor, candidate, stall profile, stall & QR (poster, download, print), pool stats, analytics, team, settings, notifications, pending gate.
- **Admin:** overview, fairs, fair wizard (all steps, date and time inputs), fair detail, companies (+ reject modal), student directory (+ drawer), stalls & QR (+ modal, drawer, QR), live monitor, check-in (QR), analytics, reports, AI settings, users, university settings, audit, notifications.

**Functional regression:**
- Full demo spine in both themes: admin Live → student scan and share → recruiter live list → shortlist and invite → student accepts a slot → analytics update.
- QR scan via code entry.
- QR regenerate and revoke on old stalls after adding new ones.
- Toasts, notification panel and DemoPanel over dark pages.
- Scan a printed or on-screen QR with a phone camera in dark mode to confirm readability.

**Final checks:** `pnpm build`. Fix the issues found, then summarise the changes and any remaining known gaps.

---

## Out of scope (unchanged in this round)

- Building the Express/MongoDB server or sending real email (spec only, per C1).
- Other known prototype gaps listed in the backend doc §2.4 (mass assignment, pending companies auto-joining fairs, check-in token, etc.).
- A "use device setting" reset control for the theme. The OS is followed until the first manual choice.
- Redesigning any page beyond the listed copy, controls and token changes. The company approval workflow, AI matching, interviews and QR generation logic are untouched.
