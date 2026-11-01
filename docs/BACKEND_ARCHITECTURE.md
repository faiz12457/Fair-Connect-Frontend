# FairConnect — Backend Architecture

> **Status:** design specification only. No backend exists yet; nothing below is implemented unless explicitly called "prototype behaviour".
> **Scope:** one university (University of Lahore, UOL), three roles (`student`, `recruiter`, `admin`), one BSCS Final Year Project team.
> **Source of truth:** the current React 19 + Vite + Tailwind frontend (`src/**`), `plans/fairconnect-product-plan.md` and `plans/fairconnect-remaining-build-cd4fa9a0.md`. Where documents disagree with code, the code was checked and the discrepancy is recorded in §2.

**Label legend** — every component is tagged:

| Label | Meaning |
|---|---|
| **MVP** | Required for the first deployable backend and the end-to-end FYP demo. |
| **Later** | Planned, designed here, built after the MVP is stable. |
| **Optional** | Only if time, budget or evaluation evidence justifies it. The system must work without it. |

## Table of contents

1. [Executive summary and architecture decisions](#1-executive-summary-and-architecture-decisions)
2. [Current frontend/prototype audit and assumptions](#2-current-frontendprototype-audit-and-assumptions)
3. [Architecture and request lifecycle](#3-architecture-and-request-lifecycle)
4. [Roles and permissions matrix](#4-roles-and-permissions-matrix)
5. [Authentication and account lifecycle](#5-authentication-and-account-lifecycle)
6. [MongoDB data model](#6-mongodb-data-model)
7. [REST API catalogue](#7-rest-api-catalogue)
8. [Frontend route and action mapping](#8-frontend-route-and-action-mapping)
9. [QR consent and profile sharing](#9-qr-consent-and-profile-sharing)
10. [AI matching and resume processing](#10-ai-matching-and-resume-processing)
11. [Interview scheduling and concurrency](#11-interview-scheduling-and-concurrency)
12. [Real-time events and notifications](#12-real-time-events-and-notifications)
13. [Security, privacy and threat model](#13-security-privacy-and-threat-model)
14. [Environment, deployment and operations](#14-environment-deployment-and-operations)
15. [Testing strategy and implementation phases](#15-testing-strategy-and-implementation-phases)
16. [Open decisions, risks and out of scope](#16-open-decisions-risks-and-out-of-scope)

---

## 1. Executive summary and architecture decisions

FairConnect is an AI-assisted, QR-driven career-fair platform. A company's recruiter stays at a stall that displays a **company stall QR**; a student scans it, signs in, and explicitly confirms **Share My Profile**. The backend derives the student's identity from the authenticated session, scores the student against the company's active jobs (Skills 40 / CGPA 20 / FYP 25 / Certifications 15 by default, per-fair configurable), stores an immutable score snapshot, and notifies only that company's recruiters in real time. Recruiters make every decision (review, shortlist, skip, invite, schedule, interview now); AI output is decision support only.

The backend is a **Node.js + Express + MongoDB modular monolith** (**MVP**) with Socket.IO for real-time updates, a MongoDB-backed in-process job worker, private S3-compatible object storage for resumes, an email adapter, and a pluggable AI provider that defaults to a deterministic, key-free implementation.

### 1.1 Decision register

| # | Area | Decision | Label | Rationale |
|---|---|---|---|---|
| D1 | Runtime | Node.js 22 LTS, Express 5, JavaScript ESM (TypeScript **Later**) | MVP | Matches the JS/JSX frontend; Express 5 forwards async errors natively. |
| D2 | Database | MongoDB 7+ via Mongoose 8, **replica set required** (Atlas, or single-node `rs0` locally) | MVP | Transactions are needed for share creation, slot booking, QR rotation and fair transitions. |
| D3 | Structure | Modular monolith: `route → auth/scope middleware → Zod validation → controller → service → model → serializer` | MVP | One deployable, clear boundaries, FYP-sized. |
| D4 | Validation | Zod `.strict()` schemas for body/query/params; unknown keys rejected | MVP | Stops mass assignment (a prototype gap) and NoSQL operator injection. |
| D5 | Auth | Custom auth only: Argon2id passwords, 15-min access JWT in memory, rotating opaque refresh token in an HttpOnly cookie, reuse detection | MVP | Single source of truth; no Firebase/Supabase auth mixed in. |
| D6 | Email verification | **Required before login**; no restricted pre-verification session; email links never sign the user in | MVP | Matches prototype `actions.login`; removes link-leak session risk. |
| D7 | Enumeration | Registration, resend and forgot-password return generic `202`; owners of existing accounts get an "account exists" email | MVP | Replaces the prototype `exists` error. |
| D8 | Deployment | **Single origin**: SPA, `/api/*` and `/socket.io/*` share one HTTPS host | MVP | Enables `SameSite=Strict` refresh cookie, no CORS in production. |
| D9 | IDs | MongoDB ObjectIds exposed as 24-hex strings in `id`; prototype IDs (`st1`, `arb`, `fair25`) are seed-only | MVP | Opaque, already URL-safe for existing routes such as `/c/:companyId/:fairId`. |
| D10 | QR tokens | 256-bit HMAC-derived token per stall QR, only its SHA-256 stored; URL keeps `/c/:companyId/:fairId?t=<token>`; token is mandatory | MVP | Prototype codes (`ARB-14-X7K2`) are guessable and optional. |
| D11 | Concurrency | Unique indexes + conditional atomic updates inside `withTransaction`; never a frontend uniqueness check | MVP | Duplicate shares and double bookings impossible under races. |
| D12 | Interaction status | Enum value `rejected` is renamed **`skipped`** (labels unchanged: recruiter "Skipped", student "Not progressed") | MVP | Avoids confusion with company `rejected` and with "AI never rejects". |
| D13 | Matching | `match-v1` = port of `src/lib/match.js` with explicit fixes (skill de-duplication, per-component clamp, null safety); **99 cap kept** | MVP | Preserves behaviour and existing UI expectations; fixes a demonstrable >100% bug. |
| D14 | No active jobs | Interaction stores `match.score: null`, `match.status: "no_active_jobs"` instead of `0` | MVP | Absence of a job is not a judgement of the student. |
| D15 | Hidden CGPA | Still used in the score (prototype behaviour) but withheld from recruiter payloads (`cgpa` omitted, `breakdown.cgpa: null`, `cgpaHidden: true`); disclosed to students | MVP | Prevents hiding CGPA from becoming a score lever; residual inference risk documented (§10.6). |
| D16 | Recruiter-visible contact data | Phone, roll number **and email** never sent to recruiters; resume file shared only if `privacy.shareResume` (new, default `true`, disclosed at consent) | MVP | Prototype already omits email from `StudentProfileView`. |
| D17 | Real time | Socket.IO 4 with server-assigned rooms, persisted notifications, refetch-on-reconnect | MVP | `BroadcastChannel` only syncs tabs in one browser. |
| D18 | Jobs/queue | `ProcessingJob` collection + in-process worker (atomic claim, retries) | MVP | No Redis needed; BullMQ is a **Later** swap. |
| D19 | File storage | Private S3-compatible bucket (S3/R2 in prod, MinIO locally), 5-minute signed download URLs | MVP | Cloudinary is media-oriented; private raw documents are simpler on S3. |
| D20 | Email | `EmailProvider` adapter: Console (dev), SMTP via Nodemailer (prod, any vendor) | MVP | No vendor lock-in or invented keys. |
| D21 | AI provider | `AiProvider` interface; default `NoopProvider` (deterministic only); `OpenAICompatibleProvider` behind env vars | MVP interface / Optional LLM | Everything works with no API key. |
| D22 | Python service | Not in MVP; optional FastAPI service for embeddings/NLP behind an internal HTTP contract | Optional | Avoids a second runtime until evaluation shows value. |
| D23 | Notifications | Per-user notification documents (fan-out on write) | MVP | Gives per-user read state; prototype shared read state per channel. |
| D24 | Single university | `UniversitySettings` singleton; no `universityId` on documents | MVP | Multi-tenant SaaS is out of scope; migration path in §16. |
| D25 | Dev tooling | Demo panel, reset, simulate-scan and quick logins exist only as dev routes gated by `NODE_ENV !== "production"` **and** `ENABLE_DEV_ROUTES=true` | MVP | Removes prototype shortcuts from production. |

### 1.2 Alternatives considered

| Alternative | Why not chosen (for MVP) |
|---|---|
| Firebase Auth / Supabase Auth + Express | Two identity sources (provider users + Mongo users) and harder role/company-status gating. Custom auth is fully specified in §5. |
| NestJS | Good structure but heavier learning curve for an FYP team; Express modules achieve the same boundaries. |
| PostgreSQL | Relational integrity is attractive, but the brief and the team's MERN stack favour MongoDB; required invariants are enforced with unique/partial indexes and transactions. |
| Server-Sent Events | One-way only and no room abstraction; Socket.IO gives authenticated rooms, reconnection and connection-state recovery. |
| BullMQ + Redis | Extra infrastructure; job volume (resume parses, fan-out, emails) is small. |
| Microservices / Kafka / Kubernetes | No FYP-scale reason; a single process serves ~1,000 students and ~60 companies comfortably. |
| LLM-first matching | Cost, non-determinism, weak explainability. The deterministic `match-v1` stays the scorer; LLMs are optional helpers. |

### 1.3 What can be delivered first

The MVP is ordered around the demo spine already defined in the repository (§15.3): admin sets a fair Live → a student with a verified university email scans a stall QR and shares → the backend scores, snapshots and notifies only that company → the recruiter sees the candidate live → the recruiter shortlists/invites, the student accepts a slot → admin analytics update from persisted data.

---

## 2. Current frontend/prototype audit and assumptions

### 2.1 What exists today

- **No backend.** `src/store/store.js` persists the full demo dataset in `localStorage` (`fairconnect-demo-v1`), the current user id in `sessionStorage` (`fairconnect-session`), and syncs tabs with `BroadcastChannel('fairconnect')`.
- Seed data (`src/data/seed.js`): university UOL with domains `uol.edu.pk`, `student.uol.edu.pk`; companies (two `pending`: `vd`, `contour`); jobs of type `Full-time`/`Internship`; fairs `fair25` (`upcoming`) and `fair24` (`ended`, with illustrative `totals`); 24 stalls per fair in zones A–C (per-fair `zones`); 42 students, two of them with an unverified university email and pending verification links; slots as `"HH:MM"` strings; historical interactions; audit entries. Persisted demo data is versioned (`version: 3`) with chained, idempotent migrations.
- Routing: `src/app/router.jsx` — 10 public routes, 19 student, 15 recruiter, 16 admin (see §8). Guards are UX only (`RequireRole` in `src/components/shared/Guards.jsx`).
- Validation rules (to mirror server-side) in `src/lib/schemas.js`: passwords ≥ 8 chars; roll number format like `BSCS-F21-118`; CGPA 0.00–4.00 (onboarding requires > 0); ≥ 3 skills at onboarding; semester 1–12; job description ≥ 30 chars, ≥ 1 department, capacity ≥ 1; company about ≥ 40 chars; fair name ≥ 4 chars; 4–60 stalls; weights total 100; ≥ 1 student email domain.

### 2.2 Prototype behaviour the backend preserves

| Behaviour | Prototype location | Backend treatment |
|---|---|---|
| Student identity for sharing comes from the session only | `validateShare` | Same; derived from the access token (§9). |
| Share check order: QR valid → not revoked → current code → signed in → student → university email verified → fair live → onboarding complete → fair not hidden → not duplicate | `validateShare` | Same order plus company approval, mandatory token, consent (§9.2). There is **no academic/registrar check**. |
| Snapshot of score, breakdown, matched/missing skills and weights on each interaction | `createInteraction` | Same, plus `algorithmVersion`, `weightsVersion`, job snapshot, consent record. |
| Best active job at the company is chosen; ties keep the first job | `bestJobMatch` | Same; tie-break formalised (§10.2). |
| Weights must total exactly 100; edits affect new interactions only | `updateWeights` | Same, plus version history and status locks. |
| Login blocks suspended users and unverified emails | `actions.login` | Same (`ACCOUNT_SUSPENDED`, `EMAIL_NOT_VERIFIED`). |
| Pending/rejected company recruiters see the R01 gate | `RecruiterShell` | Same; API returns `COMPANY_PENDING`/`COMPANY_REJECTED`. |
| University email verification is the only student account requirement; academic details (CGPA, programme, batch) are self-reported | `registerStudent`, `consumeEmailToken`, `StudentProfileView` | Same; no academic verification process exists (§5.4, O1). |
| Admins can add stall slots to an existing fair (existing zone or a new zone, max 60 stalls, 8 zones); existing stalls and QR codes are never touched | `addStallSlots`, `AddStallSlotsModal` | `POST /admin/fairs/:fairId/stalls` (§6.3 `Stall`, §6.4). |
| Phone and roll number never shown to recruiters; email not shown | `StudentProfileView` | Enforced in serializers and Mongoose `select: false` (§13.3). |
| Hidden CGPA: bar hidden in `ScoreBreakdown`; total still includes CGPA; `minCgpa` filter excludes hidden students; pool CGPA bands only from disclosed students | `CandidatePanel`, `LiveDashboard`, `PoolStats` | Same semantics, enforced server-side (D15). |
| Opening a candidate moves `pending → reviewed` silently | Remaining-build plan R09 | `POST /recruiter/candidates/:interactionId/review`, no student notification. |
| Only `shortlisted` and interview events notify students | `setInteractionStatus`, interview actions | Same. |
| A booked slot cannot be removed or double-booked | `removeSlot`, `scheduleInterview` | Enforced atomically (§11). |
| Interview `mode` is `in-person` ("At the stall") or `online` | `ScheduleModal.jsx` | Same enum. |
| Pipeline CSV columns: Name, Department, Batch, CGPA (or "Hidden"), Role, Match %, Matched skills, Status, Shared at, Notes | `Pipeline.jsx` | Same columns, generated server-side with formula escaping. |
| Resume: PDF/DOCX ≤ 5 MB; parsed skills require explicit confirmation | `ResumeUploader.jsx` | Same rules with real extraction (§10.7). |

### 2.3 Prototype-only, simulated or static screens

These are **not** working features today; the backend replaces or drops them.

| Item | Prototype reality | Backend plan |
|---|---|---|
| `DemoPanel`, `resetDemo`, `simulateScan`, `loginAs`, Login demo accounts | Demo shortcuts | Dev-only routes (D25); removed from production builds. |
| Scan page camera | `setTimeout` simulation that navigates to the consent URL | Phone camera opens the QR URL; backend resolves token (§9). |
| `ResumeUploader` parsing | Fixed sample skill list after a timeout | Real extraction job + confirmation (§10.7). |
| VerifyEmail | Token-based flow against a demo auth adapter (`src/lib/authApi.js`, `AUTH_MODE = 'demo'`): tokens and a "demo inbox" live in local state (`emailTokens`, `emailOutbox`); no email is sent | Same contract over HTTP with real email delivery (§5.4); demo inbox removed. |
| ForgotPassword | No action | Full reset flow (§5.6). |
| Student Feedback | Static form, nothing persisted | `POST /student/fairs/:fairId/feedback` (**Later**). |
| InterviewPrep | Static tips + interaction skills | Deterministic prep endpoint (**MVP**), LLM prep (**Optional**). |
| Recruiter Settings, student Account | Static preferences; Account only logs out | Preferences + password change + sessions endpoints (**MVP**). |
| Admin Reports / Analytics | Sample/illustrative numbers for `fair24` | Aggregations over persisted data (**MVP**); historical import (**Optional**). |
| LiveMonitor "simulate" | Calls `simulateScan` | Dev-only. |
| Audit page | Seeded entries + entries written by actions | Append-only `AuditLog` (**MVP**). |
| Cross-tab sync | `BroadcastChannel` | Socket.IO rooms (§12); BroadcastChannel kept only for logout UX. |

### 2.4 Gaps and defects the backend must fix

1. **No authorization on actions.** Every `actions.*` function runs in the browser; admin actions can be called from devtools. Every student's phone, roll number and CGPA is in every user's `localStorage`.
2. **Plaintext passwords** in state; login compares in the browser; `inviteTeammate` creates accounts with the password `demo1234`.
3. **Mass assignment:** `updateStudent`, `updateCompany`, `updateFair`, `updateUniversity` merge arbitrary patches (a student could set `onboarded: true` without completing onboarding, a recruiter `status: "approved"`, an admin bypass the weights-total rule via `updateFair`).
4. **Weak QR:** codes like `ARB-14-X7K2` (~20 bits, guessable prefix); `validateShare` accepts a missing code.
5. **Ownership gaps:** `proposeTime`, `declineInvite`, `deleteJob`, `removeSlot` do not check ownership; `respondToInvite` does not check that the slot is one of `offeredSlotIds` or belongs to the same company/fair.
6. **Pending companies join fairs** at registration (`registerRecruiter` pushes into active fairs' `companyIds`).
7. **Fair lifecycle:** any status can be set at any time; multiple fairs could be `live`; `currentFair()` picks the first.
8. **Gate check-in** URL `/fair/:fairId/checkin` has no token (remote check-in possible) and check-in works while the fair is `upcoming` on any day.
9. **Matching defects:** matched skills are not de-duplicated by normalised value, so duplicate synonyms (e.g. `JS` and `JavaScript`) produce a skills component of **200%** (verified: golden vector V6, §10.3); tokens ≤ 2 characters are dropped *before* synonym normalisation (`ml`, `js` lost in FYP overlap); no algorithm version is stored.
10. **Notifications** are addressed to channels (`company:<id>`, `admin`) with shared read state; going Live writes one notification per student synchronously.
11. Slots store only `"HH:MM"` without a date or duration.

### 2.5 Documentation inconsistencies found

- `docs/FRONTEND_GUIDE.md` is referenced by the brief but **does not exist** (there was no `docs/` directory). This document is the first file in `docs/`.
- `AGENTS.md` describes `src/main.tsx`, `src/App.tsx`, `vite.config.ts` and TypeScript 5.7; the real project uses `main.jsx`, `App.jsx`, `vite.config.js`, `jsconfig.json` and plain JS. AGENTS.md guidance was not used for architecture facts.
- `plans/fairconnect-js-conversion.md` and `plans/fairconnect-remaining-build.md` are empty files.
- `plans/fairconnect-remaining-build-cd4fa9a0.md` lists recruiter/admin screens as `ComingSoon` placeholders; all of those page files now exist and are routed.

### 2.6 Assumptions

| # | Assumption |
|---|---|
| A1 | One university (UOL) and at most one Live fair at a time. |
| A2 | Scale: ≤ 2,000 students, ≤ 100 companies, ≤ 300 recruiters, ≤ 10,000 interactions per fair, fair-day peak ≈ 20 shares/second. |
| A3 | Fair-local time zone is `Asia/Karachi`; all timestamps are stored in UTC. |
| A4 | Students and recruiters use modern browsers that support the Web Locks API (fallback: in-tab single-flight only). |
| A5 | No paid AI API is configured; any LLM use is optional and off by default. |
| A6 | An SMTP-capable email provider will be chosen by the team; none is assumed configured. |
| A7 | Gender or other protected attributes are not collected and must not be added for matching. |

---

## 3. Architecture and request lifecycle

### 3.1 System diagram

```mermaid
flowchart LR
  subgraph Clients
    S["Student phone browser"]
    R["Recruiter laptop/tablet"]
    A["Career Services desktop"]
  end
  subgraph Origin["Single HTTPS origin (reverse proxy)"]
    SPA["Static SPA build (dist/)"]
    API["Node.js process: Express REST /api/v1"]
    WS["Socket.IO /socket.io (same process)"]
    WK["In-process worker (ProcessingJob poller)"]
  end
  DB[("MongoDB replica set")]
  OS[("Private S3-compatible bucket")]
  EM["SMTP email provider"]
  AI["Optional AI provider (OpenAI-compatible)"]
  PY["Optional Python NLP service"]
  S & R & A --> SPA
  S & R & A -->|"HTTPS JSON + cookie"| API
  S & R & A <-->|"WebSocket"| WS
  API --> DB
  WS --> DB
  WK --> DB
  API -->|"upload / signed URL"| OS
  WK -->|"read resume"| OS
  WK --> EM
  WK -.-> AI
  WK -.-> PY
```

### 3.2 Module layout (proposed `server/` folder)

```text
server/
  src/
    app.js                 # express app, helmet, pino-http, request-id, routers, error handler
    server.js              # http server + Socket.IO + worker bootstrap
    config/env.js          # Zod-validated environment, fail fast
    lib/                   # errors.js, auth.js (requireAuth/requireRole/requireCompany), serializers/,
                           # rateLimit.js, pagination.js, csv.js, crypto.js (hashToken, hmac), time.js
    modules/
      auth/ users/ university/ students/ companies/ jobs/ fairs/ stalls/ qr/ shares/
      interactions/ interviews/ notifications/ checkins/ analytics/
      ai/ files/ audit/ admin/ dev/
        <module>.routes.js  <module>.controller.js  <module>.schema.js
        <module>.service.js <module>.model.js
    realtime/              # socket auth, room assignment, emit helpers
    jobs/                  # worker loop + handlers: resume_parse, notification_fanout,
                           # email_send, retention_purge
    matching/              # match-v1.js (pure functions), synonyms.js, taxonomy.js
  scripts/                 # seed-dev.js, admin-invite.js, migrate (migrate-mongo)
  test/                    # unit/ integration/ e2e/
```

Rules: controllers never touch models directly; services own business rules and transactions; serializers are the only way data leaves the API (REST, sockets, CSV).

### 3.3 Request lifecycle

```mermaid
sequenceDiagram
  autonumber
  participant C as Client (Axios)
  participant P as Reverse proxy (TLS)
  participant E as Express
  participant M as Middleware chain
  participant S as Service
  participant D as MongoDB
  participant IO as Socket.IO
  C->>P: HTTPS request + Authorization: Bearer <access>
  P->>E: forward (X-Forwarded-For, X-Request-Id)
  E->>M: requestId → pino log → helmet → rate limit
  M->>M: requireAuth (verify JWT, load user, status + tokenVersion)
  M->>M: requireRole / requireCompanyApproved / ownership scope
  M->>M: Zod parse params, query, body (strict)
  M->>S: controller calls service
  S->>D: queries / withTransaction(...)
  D-->>S: result or E11000 / write conflict
  S-->>E: domain result
  E->>E: serializer (role- and privacy-aware)
  E-->>C: { data, meta: { requestId } }
  S-)IO: after commit: emit to authorized rooms
```

Errors thrown anywhere become `AppError(code, httpStatus, message, details)` and are rendered by one error handler as `{ error: { code, message, details, requestId } }`; unknown errors become `INTERNAL_ERROR` without stack traces in production.

---

## 4. Roles and permissions matrix

Legend: ✓ allowed · ○ own records/company only · ◐ aggregate/anonymised only · — denied. "Pending recruiter" = recruiter whose company is `pending` or `rejected`.

| Capability | Student | Recruiter (approved) | Pending recruiter | Admin | Enforced by |
|---|---|---|---|---|---|
| Register (university email) | ✓ | — | — | — | `POST /auth/register/student` domain check |
| Register company + owner account | — | ✓ (public) | — | — | `POST /auth/register/recruiter` |
| Accept invite | — | ✓ (recruiter invite) | — | ✓ (admin invite) | `POST /auth/invites/accept` |
| Edit own profile, resume, privacy, bookmarks | ○ | — | — | — | `requireRole('student')`, `studentId` from session |
| View fairs, approved companies, active jobs | ✓ | ✓ | ✓ (public data) | ✓ | public endpoints |
| Pre-fair company recommendations | ○ | — | — | — | student-only endpoint |
| Edit company profile | — | ○ owner | — | ✓ (view) | `companyRole === 'owner'` |
| Create/edit jobs and slots | — | ○ | — | view | `requireCompanyApproved` + `companyId` scope |
| View stall + QR poster | — | ○ (stall assigned, QR active) | — | ✓ any | scope by `companyId` |
| Generate / revoke / regenerate QR | — | request only | — | ✓ | admin endpoints |
| Pre-fair pool statistics | — | ◐ (k ≥ 5) | — | ✓ | aggregation serializer |
| Scan stall QR + Share My Profile | ✓ (university email verified, onboarding complete, fair Live) | — | — | — | §9 checks |
| Gate check-in | ✓ (token) | — | — | ✓ manual | §7 check-in endpoints |
| Live candidate list, scores, AI summary | — | ○ shares to own company, current fair | — | ◐ live monitor | interaction `companyId` filter |
| Candidate profile (privacy-filtered) | — | ○ | — | ✓ (support) | serializers |
| Review / shortlist / skip / notes / bulk | — | ○ | — | — | interaction scope |
| Invite / schedule / interview now / complete | — | ○ | — | — | interview scope |
| Accept slot / propose time / decline | ○ | — | — | — | `studentId` scope |
| Own interaction status, timeline, own score | ○ | — | — | ✓ | student serializer |
| Recruiter private notes | — | ○ | — | — | never in student serializer |
| Export shortlist CSV | — | ○ | — | ✓ fair reports | CSV serializer |
| Team invite / remove | — | ○ owner | — | — | `companyRole` |
| Fairs CRUD, lifecycle, weights | — | — | — | ✓ | `requireRole('admin')` |
| Approve/reject companies | — | — | — | ✓ | admin |
| Student directory (read-only), resend verification email | — | — | — | ✓ | admin |
| Add stall slots / zones to a fair | — | — | — | ✓ (not archived) | admin |
| Stalls assignment, gate QR | — | — | — | ✓ | admin |
| Analytics/reports | — | ○ own company | — | ✓ | scope |
| Suspend/reactivate users | — | — | — | ✓ (not self, not last admin) | admin |
| University settings, audit log | — | — | — | ✓ | admin |
| Own notifications, sessions, password, preferences | ○ | ○ | ○ | ○ | `userId` scope |

Cross-scope access (e.g. a recruiter requesting another company's `interactionId`) returns **`404 NOT_FOUND`**, not 403, so resource existence does not leak.

---

## 5. Authentication and account lifecycle

All of §5 is **MVP** unless labelled otherwise. One identity system: the `User` collection.

### 5.1 Account types and states

| Field | Values | Notes |
|---|---|---|
| `role` | `student`, `recruiter`, `admin` | Immutable after creation. No super-admin. |
| `status` | `active`, `suspended` | Only admins change it. Prototype value `active` kept. |
| `emailVerifiedAt` | Date or `null` | `null` ⇒ cannot log in (`EMAIL_NOT_VERIFIED`). |
| `companyRole` | `owner`, `member` (recruiters only) | Owner = registering recruiter; manages team and company profile. |
| `Company.status` | `pending`, `approved`, `rejected` | Gates recruiter capabilities, not login. |

Effective capability = role × status × email verified × company status (recruiters). Students have no academic verification state: once the university email is verified and onboarding is complete they can share at stalls.

| Situation | Can log in? | What works |
|---|---|---|
| Any role, email unverified | No → `403 EMAIL_NOT_VERIFIED` | Resend verification (public, generic) |
| Any role, suspended | No → `403 ACCOUNT_SUSPENDED`; existing sessions revoked | Nothing |
| Recruiter, company `pending` | Yes | `/auth/*`, `GET /recruiter/company/status`, notifications, own profile/password. Every other recruiter endpoint → `403 COMPANY_PENDING` |
| Recruiter, company `rejected` | Yes | As above plus rejection reason; others → `403 COMPANY_REJECTED` |
| Student, onboarding incomplete | Yes | Everything except share (→ `403 ONBOARDING_INCOMPLETE`) |
| Admin | Yes (only via invite/bootstrap) | Admin endpoints |

### 5.2 Registration

**Student — `POST /api/v1/auth/register/student`**

1. Zod: `name` (2–80), `email`, `password` (8–128, not equal to email, checked against a small common-password list), `rollNo` matching the prototype regex (normalised to uppercase; duplicate → `409 ROLL_NO_TAKEN`), `department` from `UniversitySettings.departments`, `batch` (e.g. `F21`), `semester` 1–12, `phone` (Pakistani mobile format, optional at registration, required by onboarding), `acceptedTermsVersion`.
2. Email normalised: trim + lowercase. Domain must equal one of `UniversitySettings.studentEmailDomains` (currently `uol.edu.pk`, `student.uol.edu.pk`) — exact match, no subdomain wildcard.
3. Transaction: create `User{role:'student', emailVerifiedAt:null}` and `StudentProfile{onboardingComplete:false, privacy defaults}`; create `ActionToken{purpose:'email_verify'}`; enqueue `email_send` (template `verify-email`). No admin notification and no review queue — there is no academic verification step.
4. If the email already exists: the existing account and password are never modified. Verified owner → `account-exists` email (sign-in + reset links); unverified owner → earlier links superseded and a fresh `verify-email` sent. Same response either way.
5. Response always `202 { data: { status: "verification_sent" } }`.

**Recruiter + company — `POST /api/v1/auth/register/recruiter`**

1. Zod: owner `name`, work `email`, `password`, `company: { name, website, industry, size, about? }`.
2. Email domain must not be in a free-mail block list (`gmail.com`, `yahoo.com`, `outlook.com`, `hotmail.com`, configurable). If `website` domain differs from email domain, the company is flagged `domainMismatch: true` for admin review (not rejected).
3. Duplicate company name (case-insensitive, `nameKey`) → generic response; admin sees potential duplicates.
4. Transaction: create `Company{status:'pending'}`, `User{role:'recruiter', companyRole:'owner', emailVerifiedAt:null}`, email-verify token (duplicate emails handled as for students); **do not** add the company to any fair (fixes gap 6). Notify admins after commit (`company.registered`).
5. Response `202 { status: "verification_sent" }`.

**Admins** are never self-registered. First admin: `node scripts/admin-invite.js --email <addr>` (server shell access required) creates an `admin_invite` token and prints/sends the link. Further admins: `POST /admin/users/invite-admin`. **Recruiter teammates:** owner calls `POST /recruiter/team/invites`; the invitee sets their own password via the invite link (no default passwords).

### 5.3 Action tokens (verification, reset, invites)

One `ActionToken` collection, purposes: `email_verify`, `password_reset`, `recruiter_invite`, `admin_invite`, `email_change` (**Later**).

| Purpose | TTL | Single use | Issuing invalidates previous of same purpose/user | Max active |
|---|---|---|---|---|
| `email_verify` | 24 h | Yes | Yes | 1 |
| `password_reset` | 30 min | Yes | Yes | 1 |
| `recruiter_invite` | 72 h | Yes | per (company, email) | 1 per email |
| `admin_invite` | 72 h | Yes | per email | 1 per email |

- Raw token: 32 random bytes, base64url (43 chars), sent only in the email link `APP_PUBLIC_URL/verify-email?token=…` / `/reset-password?token=…` / `/accept-invite?token=…`. Stored: `tokenHash = SHA-256(raw)`. Compare by hash lookup (constant-time not needed for a hash index lookup).
- Fields: `createdAt`, `expiresAt`, `usedAt`, `supersededAt`. Issuing a new token of the same purpose for the same user sets `supersededAt` on earlier open tokens.
- Consumption is atomic: `findOneAndUpdate({tokenHash, purpose, usedAt:null, supersededAt:null, expiresAt:{$gt:now}}, {$set:{usedAt:now}})`. On a miss, a read-only lookup classifies the failure. For `email_verify` the codes are specific so the UI can help: unknown → `400 TOKEN_INVALID`; superseded → `400 TOKEN_SUPERSEDED`; expired → `400 TOKEN_EXPIRED` (with `details.email` for a pre-filled resend); used or account already verified → `409 ALREADY_VERIFIED`. Other purposes keep one generic `400 TOKEN_INVALID`.
- Raw tokens are never logged.
- Link pages call the API with `POST` (not on page load via `GET` side effects) so email scanners that prefetch links do not consume tokens.
- TTL index deletes token documents 7 days after `expiresAt`.

### 5.4 Email verification

University email verification is the **only** student account requirement. There is no academic, registrar or Career Services approval step; CGPA, programme and batch are self-reported and labelled as such to recruiters. Company approval for recruiters (§5.7) is unchanged.

| Method + path | Body | Success | Errors |
|---|---|---|---|
| `POST /auth/register/student` | `name, email, password, rollNo, department, acceptedTermsVersion` | `202 { status: "verification_sent" }` (also for duplicate emails) | `400 VALIDATION_ERROR` (incl. domain), `409 ROLL_NO_TAKEN`, `429` |
| `POST /auth/verify-email` | `token` | `200 { status: "verified", email, role }` — **no session** | `400 TOKEN_INVALID`, `400 TOKEN_EXPIRED`, `400 TOKEN_SUPERSEDED`, `409 ALREADY_VERIFIED`, `429` |
| `POST /auth/verify-email/resend` | `email` | `202` always | `429` (per IP only) |
| `POST /auth/login` | `email, password` | `200` | `403 EMAIL_NOT_VERIFIED` (only after a correct password) |
| `POST /admin/students/:studentId/resend-verification` | — | `202` | `404`, `409 ALREADY_VERIFIED` |

- **Activation:** in one transaction, consume the token, set `User.emailVerifiedAt = now` and write audit `auth.email_verified`. **No session is created** (D6); the SPA shows "Email verified" and routes to `/login?verified=1` with the email pre-filled; students then land on onboarding.
- **Token security:** 32 random bytes, base64url; only the SHA-256 is stored; link `${APP_PUBLIC_URL}/verify-email?token=…`; 24 h TTL; a new token supersedes earlier ones (§5.3).
- **Email delivery:** `EmailProvider` adapter (Console in development, SMTP via Nodemailer in production) called from the `email_send` ProcessingJob with retries and exponential backoff. Templates: `verify-email` (link + 24 h notice) and `account-exists` (sign-in + reset links). Env: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM`, `APP_PUBLIC_URL`.
- **Rate limits:** register 5/h/IP; resend 60 s cooldown + 3/h per email (silent, still `202`) + 10/h per IP (`429`); verify 30/min/IP.
- **Domain rule:** exact, case-insensitive match against `UniversitySettings.studentEmailDomains`; no wildcard subdomains.
- **Frontend:** `/verify-email` without a token shows "Check your inbox" with a resend button (60 s cooldown); with `?token=` it calls `POST /auth/verify-email` once on load (JS POST, so link prefetchers don't consume it) and renders verified / expired / superseded / already verified / invalid states. The prototype implements this against `src/lib/authApi.js` (demo adapter) with an in-app demo inbox.

### 5.5 Login, refresh, logout

**Login — `POST /auth/login {email, password}`**, order chosen to avoid enumeration:

1. Rate limits (§5.9). Look up user by normalised email. If missing, run a dummy Argon2 verify (equal timing) → `401 INVALID_CREDENTIALS`.
2. Verify Argon2id hash. Wrong → increment failure counters → `401 INVALID_CREDENTIALS`.
3. Password correct: `status === 'suspended'` → `403 ACCOUNT_SUSPENDED`; `emailVerifiedAt == null` → `403 EMAIL_NOT_VERIFIED` (reveals state only to someone who knows the password).
4. Rehash if Argon2 parameters were upgraded. Create `RefreshSession` (new `familyId`), set cookie, return `200 { data: { accessToken, expiresIn: 900, user } }` where `user` = `GET /auth/me` shape.

**Token design**

| Token | Format | Lifetime | Storage (client) | Storage (server) |
|---|---|---|---|---|
| Access | JWT HS256 via `jose`; claims `sub` (userId), `role`, `tv` (tokenVersion), `sid` (session id), `iat`, `exp`, `iss`, `aud`; no PII | 15 min | JavaScript memory only (never localStorage) | Not stored; verified per request |
| Refresh | Opaque 32 random bytes, base64url | 7-day idle, 30-day absolute | `HttpOnly` cookie | `RefreshSession.tokenHash` (SHA-256) |

Refresh cookie (production): `__Secure-fc_rt=<token>; HttpOnly; Secure; SameSite=Strict; Path=/api/v1/auth; Max-Age=604800`. Local HTTP development (`COOKIE_SECURE=false`): name `fc_rt`, no `Secure`. The narrow `Path` means the cookie is only sent to refresh/logout/session endpoints.

`requireAuth` per request: verify signature/`exp`/`iss`/`aud` → load user (lean, cached ≤ 5 s per process) → reject if `status !== 'active'` (`ACCOUNT_SUSPENDED`) or `user.tokenVersion !== tv` (`UNAUTHENTICATED`). Expired JWT → `401 TOKEN_EXPIRED`; anything else invalid → `401 UNAUTHENTICATED`.

**Refresh — `POST /auth/refresh`** (cookie + header `X-CSRF: 1`, Origin checked)

1. Hash cookie value; find `RefreshSession` by `tokenHash`.
2. Not found → `401 REFRESH_EXPIRED`, clear cookie.
3. Found but `revokedAt` set or `rotatedAt` set (already used):
   - If `rotatedAt` is within a **10-second grace window** and the request has the same `userAgentHash`, this is a benign race (two tabs sent the same cookie, §5.8). The successor's raw token is never stored, so the server cannot resend it; instead it returns a fresh access token bound to the successor session and **does not set a cookie** (the browser already holds the successor cookie from the winning response).
   - Otherwise: **reuse detected** → revoke every session in the `familyId`, audit `auth.refresh_reuse`, emit `session.revoked`, `401 REFRESH_EXPIRED`.
4. Expired (`idleExpiresAt` or `absoluteExpiresAt` < now) → `401 REFRESH_EXPIRED`.
5. User suspended/unverified/`tokenVersion` mismatch → revoke, `401 REFRESH_EXPIRED` (suspended returns `403 ACCOUNT_SUSPENDED` so UI can show it).
6. Rotate atomically: `findOneAndUpdate({_id, rotatedAt:null, revokedAt:null}, {$set:{rotatedAt:now}})`; if no match → treat as step 3. Insert successor with same `familyId`, same `absoluteExpiresAt`, `idleExpiresAt = now + 7d`, `parentId`. Set cookie; return `{ accessToken, expiresIn, user }`.

**Logout** — `POST /auth/logout`: revoke current session, clear cookie, `204`. **Logout everywhere** — `POST /auth/logout-all`: increment `tokenVersion`, revoke all sessions, emit `session.revoked` to `user:{id}`, `204`. **Sessions** — `GET /auth/sessions` (device label from user agent, created/last-used, current flag), `DELETE /auth/sessions/:id`.

### 5.6 Password reset and change

- `POST /auth/password/forgot {email}` → always `202`; if active verified account: issue `password_reset` token, email link. Rate limited.
- `POST /auth/password/reset {token, newPassword}` → consume token, set new Argon2id hash, `tokenVersion++`, revoke **all** refresh sessions, set `emailVerifiedAt` if null (reset proves mailbox ownership), audit, send "password changed" email. Response `200`; no auto-login.
- `POST /auth/password/change {currentPassword, newPassword}` (authenticated) → verify current, update, `tokenVersion++`, revoke other sessions, keep the current session by issuing a new access + refresh pair.
- Password policy: 8–128 characters (matches `schemas.js`), not the email/name, not in a bundled common-password list; no composition rules. **Later:** k-anonymity breach check.
- Hashing: Argon2id `m=19456 KiB, t=2, p=1` (OWASP minimum) via `argon2`; fallback bcrypt cost 12 only if the native module cannot build on the host.

### 5.7 Suspension, company approval and role changes

- `PATCH /admin/users/:id/status {status:'suspended', reason}` → `tokenVersion++`, revoke sessions, emit `session.revoked` (sockets disconnected), audit. Admin cannot suspend self or the last active admin (`409 CONFLICT`).
- Company approve → recruiters' next request passes `requireCompanyApproved`; emit `company.status_changed` to `company:{id}` members' `user:` rooms; their sockets join `company:{id}`. Reject (reason required) → same event; recruiters remain logged in at the R01 gate.
- Approved → `rejected` later (e.g. abuse) is allowed for admins with a reason: the stall assignment and existing interactions are preserved for audit, active QRs are revoked, and recruiters are gated. Audit required.
- Roles never change; a person needing another role uses another email.

### 5.8 Frontend session handling (Axios contract)

```text
App bootstrap:
  POST /auth/refresh (withCredentials, X-CSRF:1)
    200 → keep accessToken in memory → GET /auth/me → render role shell → connect socket
    401 → anonymous; public routes render; protected routes redirect to /login?next=…

Axios request interceptor: add Authorization: Bearer <access> when present.
Axios response interceptor:
  if status 401 && error.code === 'TOKEN_EXPIRED' && !config._retried && url not under /auth/:
      await refreshOnce()              # single-flight
      config._retried = true; retry original request once
  if refresh fails (REFRESH_EXPIRED / UNAUTHENTICATED / ACCOUNT_SUSPENDED):
      clear in-memory token + user, disconnect socket,
      BroadcastChannel('fairconnect-auth').postMessage('logout'),
      redirect /login?reason=session_expired (or suspended), toast once.

refreshOnce():
  in-tab: reuse one shared Promise while a refresh is in flight;
  cross-tab: navigator.locks.request('fc-refresh', …) so only one tab rotates the cookie;
  tabs that wait then call /auth/refresh themselves and hit the 10 s grace path if needed.
```

- Proactive refresh ~60 s before `exp`; also on `visibilitychange` when the token is stale.
- Socket handshake uses `auth: { token }`; on `connect_error` with `TOKEN_EXPIRED`, refresh then reconnect.
- Logout in one tab broadcasts to others; others clear state without calling the API.
- `RequireRole` remains a UX guard; every rule is re-checked server-side.

### 5.9 Brute force, enumeration and CSRF protection

| Endpoint | Limit (sliding window, Mongo-backed `rate_limits` collection with TTL) | Response |
|---|---|---|
| `POST /auth/login` | 5 failures / 15 min per (email); 30 / 15 min per IP; after 10 failures per email in 1 h, 15-min soft lock (generic message) | `429 RATE_LIMITED` + `Retry-After` |
| `POST /auth/register/*` | 5 / hour / IP | 429 |
| `POST /auth/verify-email/resend`, `/password/forgot` | 60 s cooldown + 3 / hour / email, 10 / hour / IP | Still `202` when limited per email (no enumeration); 429 per IP |
| `POST /auth/verify-email` | 30 / min / IP | 429 |
| `POST /auth/refresh` | 60 / 15 min / session family | 429 |
| `GET /public/qr/resolve` | 30 / min / IP | 429 |
| `POST /student/shares` | 10 / min / user | 429 |
| Uploads | 10 / hour / user | 429 |
| Default authenticated | 300 / min / user | 429 |

- **CSRF:** access tokens travel in `Authorization` headers (not ambient), so normal API calls are CSRF-safe. Cookie-authenticated endpoints (`/auth/refresh`, `/auth/logout`, `/auth/logout-all`, `/auth/sessions*`) require (a) `Origin`/`Referer` in `CORS_ORIGINS`/`APP_PUBLIC_URL`, (b) custom header `X-CSRF: 1` (forces CORS preflight cross-origin), and (c) `SameSite=Strict`.
- **CORS:** same-origin in production (no CORS headers needed); allowlist from `CORS_ORIGINS` with `credentials: true` only for the dev Vite origin.
- Generic messages: "Email or password is incorrect"; "If an account exists, we've sent an email".
- `trust proxy` set to exactly 1 hop so `req.ip` is the client IP; IPs stored only as salted hashes in audit/consent.

---

## 6. MongoDB data model

### 6.1 Conventions (MVP)

- `_id: ObjectId`; API exposes `id` (string). All references are ObjectIds. **`studentId` always means `StudentProfile._id`**, never `User._id`; it is *never* included in recruiter payloads (recruiters address candidates by `interactionId`).
- `timestamps: true` (`createdAt`, `updatedAt`, UTC). Fair-local logic (fair day, QR expiry, slot dates) uses `UniversitySettings.timezone = "Asia/Karachi"`.
- Mongoose `strict: 'throw'` on writes; `autoIndex: false` in production (indexes built by release script, §14.4).
- Sensitive fields use `select: false` (`passwordHash`, `phone`, `rollNo`, token hashes) so they are absent unless a service explicitly asks.
- Embedding is used for bounded, owned, read-together data (skills, certifications, status history ≤ ~20, notes ≤ 200, consent snapshot, weights). Referencing is used for independently queried or unbounded data (interactions, interviews, notifications, check-ins).
- R = required, O = optional. Lengths are maxima enforced by Zod and Mongoose.

### 6.2 Entity relationship diagram

```mermaid
erDiagram
  USER ||--o| STUDENT_PROFILE : "student owns"
  USER }o--o| COMPANY : "recruiter belongs to"
  USER ||--o{ REFRESH_SESSION : has
  USER ||--o{ ACTION_TOKEN : has
  USER ||--o{ NOTIFICATION : receives
  STUDENT_PROFILE ||--o{ RESUME_FILE : uploads
  COMPANY ||--o{ JOB : posts
  CAREER_FAIR ||--o{ FAIR_PARTICIPATION : includes
  COMPANY ||--o{ FAIR_PARTICIPATION : joins
  CAREER_FAIR ||--o{ STALL : has
  COMPANY |o--o{ STALL : "assigned to"
  STALL ||--o{ STALL_QR : "versions"
  CAREER_FAIR ||--o{ INTERACTION : scopes
  COMPANY ||--o{ INTERACTION : receives
  STUDENT_PROFILE ||--o{ INTERACTION : shares
  JOB |o--o{ INTERACTION : "best match"
  STALL_QR ||--o{ INTERACTION : "scanned via"
  INTERACTION ||--o{ INTERVIEW : leads_to
  COMPANY ||--o{ INTERVIEW_SLOT : offers
  INTERVIEW_SLOT |o--o| INTERVIEW : "booked by"
  CAREER_FAIR ||--o{ CHECK_IN : records
  STUDENT_PROFILE ||--o{ CHECK_IN : attends
  PROCESSING_JOB }o--o| RESUME_FILE : processes
  USER ||--o{ AUDIT_LOG : "acts in"
```

### 6.3 Collections

#### `User` (MVP)

| Field | Type | R/O | Rules |
|---|---|---|---|
| `email` | String | R | lowercase, trimmed, RFC-valid, ≤ 254 |
| `passwordHash` | String | R* | Argon2id; `select:false`; *absent until invite accepted |
| `name` | String | R | 2–80 |
| `role` | enum `student\|recruiter\|admin` | R | immutable |
| `status` | enum `active\|suspended` | R | default `active` |
| `emailVerifiedAt` | Date | O | null = unverified |
| `companyId` | ObjectId→Company | R for recruiter | absent otherwise |
| `companyRole` | enum `owner\|member` | R for recruiter | |
| `title` | String | O | recruiter job title, ≤ 80 |
| `tokenVersion` | Number | R | default 0; incremented on logout-all, password change/reset, suspension |
| `lastLoginAt` | Date | O | |
| `failedLogin` | `{count, firstAt, lockedUntil}` | O | soft-lock bookkeeping |
| `suspension` | `{reason, by, at}` | O | |
| `preferences` | `{emailNotifications: Boolean, digest: enum off\|daily}` | O | replaces static settings pages |
| `acceptedTermsVersion` | String | O | |

Indexes: `{email:1}` unique; `{companyId:1, role:1}`; `{role:1, status:1}`. Retention: kept while account exists; erasure = anonymise (`email` → `deleted+<id>@invalid`, name → "Deleted user") because audit and interactions reference it.

#### `RefreshSession` (MVP)

| Field | Type | R/O | Rules |
|---|---|---|---|
| `userId` | ObjectId→User | R | |
| `familyId` | String (UUID) | R | shared across rotations |
| `parentId` | ObjectId | O | previous session in family |
| `tokenHash` | String | R | SHA-256 hex, `select:false` |
| `createdAt`, `lastUsedAt` | Date | R | |
| `idleExpiresAt` | Date | R | now + `REFRESH_IDLE_TTL_DAYS` |
| `absoluteExpiresAt` | Date | R | login + `REFRESH_ABSOLUTE_TTL_DAYS` |
| `rotatedAt`, `revokedAt` | Date | O | |
| `revokeReason` | enum `logout\|logout_all\|reuse\|password\|suspended\|admin` | O | |
| `userAgentHash`, `ipHash` | String | O | salted SHA-256 |
| `deviceLabel` | String | O | "Chrome on Android" |

Indexes: `{tokenHash:1}` unique; `{userId:1, revokedAt:1}`; `{familyId:1}`; TTL `{absoluteExpiresAt:1}` `expireAfterSeconds: 86400`.

#### `ActionToken` (MVP)

Fields: `purpose` enum (`email_verify|password_reset|recruiter_invite|admin_invite|email_change`) R; `tokenHash` R (`select:false`); `userId` O (absent for invites to new users); `email` R (normalised); `companyId` O (recruiter invite); `invitedBy` O; `expiresAt` R; `usedAt` O; `meta` O (e.g. invitee name). Indexes: `{tokenHash:1}` unique; `{purpose:1, email:1, usedAt:1}`; TTL `{expiresAt:1}` `expireAfterSeconds: 604800`. Issuing a new token of the same purpose for the same email sets `usedAt` on the previous one in the same transaction.

#### `UniversitySettings` (MVP, singleton)

| Field | Type | Rules |
|---|---|---|
| `key` | String `"singleton"` | unique index — guarantees one document |
| `name`, `shortName` | String | "University of Lahore", "UOL" |
| `studentEmailDomains` | [String] | ≥ 1, lowercase, valid hostnames; seeded `uol.edu.pk`, `student.uol.edu.pk` |
| `blockedRecruiterDomains` | [String] | free-mail list |
| `departments` | [String] | ≥ 1; used for validation and job eligibility |
| `timezone` | String | `Asia/Karachi` |
| `retention` | `{interactionDaysAfterArchive:90, notificationDays:180, auditDays:365, processingJobDays:30}` | admin-editable within bounds |
| `contactEmail` | String | Career Services address |
| `consentTextVersion` | String | current share-consent text version |
| `skillSynonyms` | Map | optional overrides to built-in synonyms (Later) |

Updates via `PATCH /admin/settings` with an explicit allowlist; audit before/after.

#### `StudentProfile` (MVP)

| Field | Type | R/O | Rules / visibility |
|---|---|---|---|
| `userId` | ObjectId→User | R | unique |
| `name` | String | R | denormalised from User for listings |
| `rollNo` | String | R | regex as `schemas.js`; uppercase; `select:false`; **never to recruiters** |
| `phone` | String | R after onboarding | `+92` normalised; `select:false`; **never to recruiters** |
| `department`, `batch` | String | R | department ∈ settings |
| `semester` | Number | R | 1–12 |
| `cgpa` | Decimal-safe Number (2 dp) | R after onboarding | 0.00–4.00; **self-reported**, freely editable by the student, labelled "Self-reported" to recruiters |
| `bio` | String | O | ≤ 500 (prototype field name) |
| `skills` | [String] | R | 3–30 items, each ≤ 40, de-duplicated by normalised form |
| `fyp` | `{title ≤ 120, abstract ≤ 2000, stack:[String ≤ 30 items], supervisor ≤ 80}` | O | |
| `certifications` | [String] | O | ≤ 20 items, each ≤ 120 (prototype stores names as strings; structured issuer/year is **Later**) |
| `links` | `{github, linkedin, portfolio}` URLs (https only) | O | |
| `privacy` | `{showCgpa:Boolean=true, showLinks:Boolean=true, shareResume:Boolean=true, hiddenFairIds:[ObjectId]}` | R | `shareResume` is new (D16) |
| `bookmarks` | [ObjectId→Company] | O | ≤ 100 |
| `onboardingComplete` | Boolean | R | |
| `currentResumeId` | ObjectId→ResumeFile | O | |
| `profileVersion` | Number | R | incremented on each update; stored in interaction snapshots |

Indexes: `{userId:1}` unique; `{rollNo:1}` unique (case-normalised; duplicate → `409 ROLL_NO_TAKEN`); `{department:1, batch:1}`; `{createdAt:-1}` (directory sort). Student-writable fields (allowlist): bio, phone, semester, cgpa, skills, fyp, certifications, links, privacy, bookmarks. Never writable by students: `rollNo` (set at registration; admin only), `onboardingComplete` (set by the onboarding endpoint), `userId`. There are no academic verification fields.

#### `Company` (MVP)

Fields: `name` R (2–80), `nameKey` R (lowercase, unique), `industry` R, `size` enum (`1-10|11-50|51-200|201-1000|1000+`), `website` R (https), `about` R for approval (40–1500), `logo` O (`{fileKey, initials, color}`; prototype uses initials + colour), `hiringFor` [String], `status` enum `pending|approved|rejected` R, `rejectionReason` O, `reviewedBy`/`reviewedAt` O, `domainMismatch` Boolean, `contactUserId` R (owner). Indexes: `{nameKey:1}` unique; `{status:1, createdAt:-1}`. Company status writable only by admins. Recruiter-writable allowlist: about, industry, size, website, hiringFor, logo.

#### `Job` (MVP)

Fields: `companyId` R; `title` R (3–100); `type` enum `Full-time|Internship|Part-time` (seed uses first two); `location` R; `description` R (30–5000); `skills` [String] R (1–20, normalised de-dupe); `departments` [String] R (≥ 1); `minCgpa` Number O (0–4; 0/absent = no minimum); `certifications` [String] O; `capacity` Number R (≥ 1); `active` Boolean R; `createdBy` R. Indexes: `{companyId:1, active:1, createdAt:1}`; text index `{title:'text', skills:'text'}` (**Later**). Deleting a job referenced by interactions is a soft delete (`active:false`, `deletedAt`); interactions keep a `jobSnapshot`.

#### `CareerFair` (MVP)

| Field | Type | Rules |
|---|---|---|
| `name` | String R | 4–100 |
| `date` | String R `YYYY-MM-DD` | fair-local date |
| `startTime`, `endTime` | String R `HH:mm` | end > start |
| `venue` | String R | |
| `stallCount` | Number R | 4–60; set at creation, then changed **only** by `POST /admin/fairs/:fairId/stalls` (never decreases) |
| `zones` | [`{id: /^[A-H]$/, label: 2–24 chars}`] R | default `[{A,Entrance},{B,Centre},{C,Back wall}]`; max 8; labels unique per fair (case-insensitive) |
| `status` | enum `upcoming\|live\|ended\|archived` R | transitions below |
| `statusHistory` | [`{from, to, at, by}`] | |
| `weights` | `{skills, cgpa, fyp, certs}` Integers R | each 0–100, **sum = 100** (Mongoose validator + Zod) |
| `weightsVersion` | Number R | incremented per change |
| `weightsHistory` | [`{version, weights, at, by}`] | bounded (~50) |
| `algorithmVersion` | String R | default `match-v1` |
| `slotMinutes` | Number R | default 15 (5–60) |
| `checkinQr` | `{tokenHash (select:false), version, rotatedAt}` | gate QR (§7.10) |
| `liveAt`, `endedAt`, `archivedAt` | Date O | |
| `totals` | Object O | **demo/illustrative import only**, labelled `source:'imported'`; live analytics are computed |

Fair status transitions (service-enforced, conditional updates):

| From → To | Conditions | Side effects |
|---|---|---|
| `upcoming → live` | no other fair `live` (partial unique index); fair has ≥ 1 approved participant with active QR (warning, not block) | `liveAt`; enqueue `notification_fanout` to opted-in students; emit `fair.status_changed` |
| `live → ended` | — | `endedAt`; stall QRs stop accepting shares (status check); recruiters keep access to their shares |
| `ended → archived` | — | `archivedAt`; starts retention clock; QRs `superseded` |
| `ended → live` | same calendar day, admin confirmation | **Later** (reopen) |
| anything else | — | `409 INVALID_STATUS_TRANSITION` |

Indexes: `{status:1}` **unique partial** `{status:'live'}` (one Live fair); `{date:-1}`. Weights may be edited in any status; edits never change existing interactions (they keep their snapshot) — UI warns when the fair is Live.

#### `FairParticipation` (MVP)

Replaces prototype `fair.companyIds`. Fields: `fairId` R, `companyId` R, `status` enum `invited|confirmed|withdrawn` R, `stallId` O, `addedBy` R. Indexes: `{fairId:1, companyId:1}` unique; `{companyId:1}`. Only `approved` companies can be `confirmed`.

#### `Stall` (MVP)

Fields: `fairId` R, `number` Number R (1..stallCount, contiguous — there is no stall deletion endpoint), `zone` R (an id from `CareerFair.zones`), `companyId` O, `assignedAt`, `assignedBy`. Indexes: `{fairId:1, number:1}` unique (safety net for concurrent additions); `{fairId:1, companyId:1}` unique partial `{companyId: {$type:'objectId'}}` (a company has at most one stall per fair). Assignment is a conditional update `{_id, companyId: null}` → `409 CONFLICT` if taken; reassigning a company supersedes its active QR.

#### `StallQR` (MVP)

| Field | Type | Rules |
|---|---|---|
| `fairId`, `companyId`, `stallId` | ObjectId R | binding; copied from stall at generation |
| `version` | Number R | increments per regeneration for the stall |
| `tokenHash` | String R | SHA-256 of the raw token; `select:false`; raw token never stored |
| `status` | enum `active\|revoked\|superseded` R | |
| `expiresAt` | Date R | 23:59:59 fair-local on the fair date |
| `revokedAt`, `revokedBy`, `revokeReason` | O | |
| `scanCount`, `shareCount` | Number | incremented atomically (scan = resolve) |
| `generatedBy` | ObjectId R | admin |

Raw token = `base64url(HMAC-SHA256(QR_TOKEN_SECRET, qrId + ":" + version))` (43 chars). Because it is derivable, the admin and owning recruiter can re-download the poster without storing the token; rotating `QR_TOKEN_SECRET` invalidates all QRs (documented incident procedure). Indexes: `{tokenHash:1}` unique; `{stallId:1}` **unique partial** `{status:'active'}` (one active QR per stall); `{fairId:1, companyId:1, status:1}`. Regeneration (transaction): set current `active → superseded`, insert new `active` with `version+1`.

#### `Interaction` (MVP)

One document per (fair, company, student) share.

| Field | Type | R/O | Notes |
|---|---|---|---|
| `fairId`, `companyId`, `studentId` | ObjectId | R | unique together |
| `stallId`, `qrId`, `qrVersion` | | R | provenance |
| `jobId` | ObjectId→Job | O | best job; null when no active jobs |
| `jobSnapshot` | `{title, type, skills, minCgpa, certifications}` | O | |
| `match` | `{status: 'scored'\|'no_active_jobs', score: 0–99\|null, breakdown:{skills,cgpa,fyp,certs} (0–100 each), matchedSkills:[], missingSkills:[], weights:{…}, weightsVersion, algorithmVersion, computedAt}` | R | immutable after insert |
| `studentSnapshot` | `{profileVersion, department, batch, cgpaDisclosed: Boolean, linksDisclosed: Boolean, resumeShared: Boolean}` | R | privacy state at share time |
| `consent` | `{acceptedAt, textVersion, disclosedFields:[String], ipHash, userAgentHash}` | R | §9.4 |
| `status` | enum `pending\|reviewed\|shortlisted\|skipped\|interview_invited\|interview_scheduled\|interview_completed` | R | default `pending` |
| `history` | [`{status, at, by (userId), source: 'recruiter'\|'student'\|'system'}`] | R | append-only |
| `notes` | [`{id, text ≤ 1000, by, byName, at}`] | O | **recruiter-private**; ≤ 200 |
| `aiSummary` | `{state:'ready'\|'pending'\|'failed'\|'disabled', text, bullets:[{text, evidence:[String]}], generator:'summary-template-v1'\|'llm-…', generatedAt}` | O | decision support only |
| `sharedAt` | Date | R | = createdAt |
| `anonymizedAt` | Date | O | retention |

Indexes: `{fairId:1, companyId:1, studentId:1}` **unique** (duplicate-share guard); `{companyId:1, fairId:1, status:1, 'match.score':-1, sharedAt:-1}` (candidate list sorting/filter); `{companyId:1, fairId:1, sharedAt:-1}` (live feed, `updatedSince`); `{studentId:1, sharedAt:-1}` (student activity); `{fairId:1, sharedAt:1}` (admin analytics).

Status transitions (recruiter unless stated; same status = no-op, not an error):

| From | Allowed to |
|---|---|
| `pending` | `reviewed` (auto on open, silent), `shortlisted`, `skipped`, `interview_invited`*, `interview_scheduled`* |
| `reviewed` | `shortlisted`, `skipped`, `interview_invited`*, `interview_scheduled`* |
| `shortlisted` | `skipped`, `interview_invited`*, `interview_scheduled`* |
| `skipped` | `reviewed` (undo, within the fair's live/ended period) |
| `interview_invited` | `interview_scheduled`* (student accepts or recruiter schedules), `shortlisted` (system, when the student declines or recruiter cancels) |
| `interview_scheduled` | `interview_completed`*, `shortlisted` (system, on cancel) |
| `interview_completed` | terminal (notes still allowed) |

\* only via interview endpoints (§11), which change the interview and interaction in one transaction. Updates use `findOneAndUpdate({_id, companyId, status: {$in: allowedFrom}}, …)`; no match → re-read and return `409 INVALID_STATUS_TRANSITION`. Prototype difference: declining an invite now returns the interaction to `shortlisted` instead of leaving it `interview_invited`.

#### `InterviewSlot` (MVP)

Fields: `companyId` R, `fairId` R, `startsAt` Date R (UTC; UI shows fair-local `HH:mm`), `durationMinutes` R (default fair `slotMinutes`), `location` R (≤ 80, e.g. "Stall 14"), `status` enum `open|booked` R, `interviewId` O, `createdBy` R. Indexes: `{companyId:1, fairId:1, startsAt:1}` **unique** (no duplicate slot times per company); `{companyId:1, fairId:1, status:1, startsAt:1}`. Migration: prototype `"HH:MM"` + fair date → `startsAt`.

#### `Interview` (MVP)

| Field | Type | Rules |
|---|---|---|
| `interactionId`, `fairId`, `companyId`, `studentId` | ObjectId R | |
| `kind` | enum `invite\|direct\|on_the_spot` R | |
| `status` | enum `invited\|proposed\|scheduled\|completed\|declined\|cancelled` R | |
| `isOpen` | Boolean R | true for `invited\|proposed\|scheduled` (supports partial index) |
| `offeredSlotIds` | [ObjectId] | 1–3, same company and fair, `open` at invite time |
| `slotId` | ObjectId O | booked slot |
| `startsAt` | Date O | copy of slot time (or now for on-the-spot) |
| `mode` | enum `in-person\|online` R | |
| `meetingLink` | URL O | required when `online` and scheduled (recruiter adds) |
| `message` | String O ≤ 500 | recruiter → student |
| `proposal` | `{text ≤ 300, proposedStartsAt?, at}` O | student counter-proposal |
| `completion` | `{at, by, notes ≤ 2000}` O | notes are recruiter-private |
| `cancel` | `{at, by, reason}` O | |

Indexes: `{interactionId:1}` **unique partial** `{isOpen:true}` (one open interview per interaction); `{studentId:1, startsAt:1}` **unique partial** `{status:'scheduled'}` (student cannot hold two interviews starting at the same time; overlap of different durations is checked in the transaction); `{companyId:1, fairId:1, status:1, startsAt:1}`; `{studentId:1, status:1}`.

#### `CheckIn` (MVP)

Fields: `fairId` R, `studentId` R, `method` enum `gate_qr|manual` R, `by` O (admin for manual), `at` R. Index `{fairId:1, studentId:1}` **unique**; duplicate → `409 ALREADY_CHECKED_IN` returning the existing record. `{fairId:1, at:1}` for timelines.

#### `Notification` (MVP)

Fields: `userId` R, `type` enum (`share|status|interview|slot|fair|company|account|resume|system`), `title` R ≤ 120, `body` O ≤ 300, `link` O (relative SPA path only, validated against an allowlist of route prefixes), `entity` O `{kind, id}`, `readAt` O, `createdAt`. Content must not include phone/roll number; recruiter-facing notifications use name + department only. Indexes: `{userId:1, readAt:1, createdAt:-1}`; TTL `{createdAt:1}` `expireAfterSeconds` = 180 days.

#### `ResumeFile` (MVP)

Fields: `studentId` R, `objectKey` R (`resumes/<studentId>/<uuid>.<ext>`, never user filename), `originalName` (sanitised, ≤ 120), `mimeType` enum (`application/pdf`, DOCX MIME), `sizeBytes` ≤ 5 MiB, `sha256`, `status` enum `uploaded|processing|parsed|failed|superseded|deleted`, `extracted {skills:[{name, evidence}], text excerpt ≤ 2000 (internal only)}`, `error {code, message}`, `confirmedAt`. Indexes: `{studentId:1, createdAt:-1}`; `{status:1}`. Keep current + previous; older files deleted after 30 days; extracted text never sent to recruiters.

#### `ProcessingJob` (MVP)

Fields: `type` enum `resume_parse|notification_fanout|email_send|ai_summary|retention_purge|csv_export`, `payload` (ids only, no PII), `status` enum `queued|running|succeeded|failed|dead`, `attempts`, `maxAttempts` (default 5), `runAt`, `lockedBy`, `lockedUntil`, `lastError`, `dedupeKey` O. Claim: `findOneAndUpdate({status:'queued', runAt:{$lte:now}} or expired lock, {$set:{status:'running', lockedBy, lockedUntil: now+5m}, $inc:{attempts:1}}, {sort:{runAt:1}})`. Backoff `30s × 2^attempts` (max 30 min) → `dead` after `maxAttempts`, visible in admin health. Indexes: `{status:1, runAt:1}`; `{dedupeKey:1}` unique partial (`{dedupeKey:{$type:'string'}}`); TTL on `{updatedAt:1}` 30 days for `succeeded`/`dead` (TTL via `finishedAt` field only set on terminal states).

#### `AuditLog` (MVP)

Fields: `actorId` O (null = system), `actorRole`, `action` (e.g. `fair.status_changed`, `company.approved`, `qr.revoked`, `weights.updated`, `auth.email_verified`, `stalls.added`, `user.suspended`, `auth.refresh_reuse`, `interaction.status_changed`), `entity {kind, id}`, `before`/`after` (redacted diffs, no secrets/phone/roll numbers), `requestId`, `ipHash`, `at`. Append-only (no update/delete routes; app DB user has no `remove` on this collection beyond the TTL). Indexes: `{at:-1}`, `{'entity.kind':1, 'entity.id':1, at:-1}`, `{actorId:1, at:-1}`; TTL 365 days.

#### Supporting collections

| Collection | Label | Purpose |
|---|---|---|
| `rate_limits` | MVP | `{key, windowStart, count}`, TTL on `expiresAt` |
| `FairFeedback` | Later | `{fairId, studentId, rating 1–5, comments ≤ 1000}`, unique `{fairId, studentId}` |
| `AiEvaluationSet` | Optional | anonymised labelled pairs for matching evaluation (§10.8) |
| `migrations` | MVP | `migrate-mongo` changelog |

Algorithm configuration is code-versioned (`match-v1`, `summary-template-v1`) with per-fair `weights`/`weightsVersion`/`algorithmVersion`; no separate weights collection is needed.

### 6.4 Transactions and atomic operations

Transactions require a replica set (D2). All use `session.withTransaction()` (automatic retry on `TransientTransactionError`), `readConcern: 'snapshot'`, `writeConcern: 'majority'`; socket emits and emails happen **after commit** only.

| Operation | Mechanism |
|---|---|
| Share profile | Transaction: re-read fair (`live`), QR (`active`, not expired, binding), company (`approved`), stall assignment, student checks; insert Interaction (unique index); `$inc` QR `shareCount`; insert Notifications + AuditLog. E11000 → `409 ALREADY_SHARED`. |
| QR revoke vs share race | Revoke = conditional update `{_id, status:'active'}`. Shares read the QR inside the snapshot transaction and write `$inc` to the same QR document, so a concurrent revoke causes a write conflict → the transaction retries and sees `revoked` → `QR_REVOKED`. |
| Fair transition vs share | No shared write on the fair document (it would become a hot spot at ~20 shares/s). A share whose snapshot read `live` is linearised *before* the transition (window of milliseconds); any request starting after the transition commits sees `ended` → `FAIR_NOT_LIVE`. `ended → archived` supersedes QRs, which does conflict with in-flight shares. |
| Fair goes live | Conditional `{_id, status:'upcoming'}` + partial unique index; E11000 → `409 CONFLICT` ("Another fair is live"). |
| Weights update | Conditional `{_id, weightsVersion: expected}` (optimistic concurrency) → `409 CONFLICT` on stale edit. |
| Stall assignment | Conditional `{_id, companyId:null}` + unique `{fairId, companyId}`. |
| QR regeneration | Transaction: supersede active + insert new (partial unique index guards). |
| Slot booking | Transaction: conditional `InterviewSlot {_id, status:'open'}` → `booked`; interview + interaction updates; student overlap check. No match → `409 SLOT_TAKEN`. |
| Add stall slots | Transaction: `CareerFair.findOneAndUpdate({_id, status:{$ne:'archived'}, stallCount:{$lte: 60 - count}}, {$inc:{stallCount:count}, $push?:{zones:newZone}}, {new:false})`. The previous `stallCount` yields contiguous, race-free numbers `prev+1 … prev+count`; then `insertMany` the stalls (`companyId:null`, no QR). Unique `{fairId, number}` is the safety net: E11000 aborts → `409 CONFLICT`. No existing Stall or StallQR document is read for writing. Audit `stalls.added`; emit `fair.stalls_changed` to the admin room after commit. |
| Email verification | Atomic token consume + `User.emailVerifiedAt` set in one transaction (§5.4). |
| Status change | Conditional update with `status: {$in: allowedFrom}`. |
| Check-in | Unique index; E11000 → `ALREADY_CHECKED_IN`. |
| Job claim | Atomic `findOneAndUpdate` claim with lock expiry. |

### 6.5 Retention and deletion defaults (MVP, admin-configurable)

| Data | Default | Mechanism |
|---|---|---|
| Interactions | 90 days after fair `archived` → anonymise (remove notes, aiSummary, studentSnapshot details; keep fair/company/score/status for aggregate analytics) | `retention_purge` job |
| Interviews | with their interaction | job |
| Notifications | 180 days | TTL |
| Audit logs | 365 days | TTL |
| Resume files | current + previous; superseded deleted after 30 days; all deleted on account erasure | job |
| Processing jobs | 30 days after terminal state | TTL |
| Refresh sessions / action tokens | absolute expiry + 1 day / expiry + 7 days | TTL |
| Application logs | 30 days | log platform |
| Backups | 14 days, encrypted | provider |

Student account erasure (**MVP** admin action on request): delete profile PII, resumes, bookmarks; anonymise interactions immediately; keep audit entries with actor anonymised.

---

## 7. REST API catalogue

### 7.1 Conventions (MVP)

- Base path `/api/v1`; JSON only (`Content-Type: application/json`) except multipart uploads and CSV downloads. Body limit 100 KB (uploads 5 MiB).
- **Success envelope:** `{ "data": <object|array>, "meta": { "requestId": "…", "nextCursor"?: "…", "total"?: n } }`.
- **Error envelope:** `{ "error": { "code": "QR_REVOKED", "message": "Human-readable, safe to display", "details"?: {…}, "requestId": "…" } }`. `details` for `VALIDATION_ERROR` is `{ fields: [{ path: "weights.skills", message }] }`.
- **Request IDs:** accept a well-formed inbound `X-Request-Id` from the proxy or generate a UUIDv7; echo as response header and in every log line.
- **Pagination:** cursor-based for feeds (`?limit=1..100&cursor=<opaque base64 of {sortValue,id}>`); offset (`?page&pageSize≤100`) only for admin tables. Default limit 25.
- **Filtering/sorting:** each list endpoint declares an allowlist (e.g. candidates: `sort ∈ {score,-score,sharedAt,-sharedAt}`); unknown params → `VALIDATION_ERROR`. Free-text `q` is escaped before use in a regex (max 64 chars).
- **Incremental sync:** feed endpoints accept `updatedSince=<ISO>` for reconnect refetch (§12.5).
- **Idempotency:** `POST /student/shares`, invites and CSV exports accept `Idempotency-Key` (UUID); the result is cached per user for 24 h. The unique index remains the real guard.
- **Times:** ISO-8601 UTC strings in responses; fair-local strings (`date`, `startTime`) are labelled as such.
- **Versioning:** breaking changes → `/api/v2`; additive fields are non-breaking.

### 7.2 Error codes

| Code | HTTP | Meaning / typical source |
|---|---|---|
| `VALIDATION_ERROR` | 400 | Zod failure, unknown field, bad query |
| `TOKEN_INVALID` | 400 | Action token unknown/malformed (other purposes: also expired/used) |
| `TOKEN_EXPIRED` | 400 | Email-verification link older than 24 h (`details.email`) — note: the access-JWT `TOKEN_EXPIRED` is a 401 on authenticated routes |
| `TOKEN_SUPERSEDED` | 400 | Email-verification link replaced by a newer one |
| `UNAUTHENTICATED` | 401 | Missing/invalid access token, token version mismatch |
| `INVALID_CREDENTIALS` | 401 | Login failure (generic) |
| `TOKEN_EXPIRED` | 401 | Access JWT expired → client refreshes once |
| `REFRESH_EXPIRED` | 401 | Refresh missing/expired/revoked/reused → sign-in required |
| `FORBIDDEN` | 403 | Role not allowed |
| `EMAIL_NOT_VERIFIED` | 403 | Login or action before email verification |
| `ACCOUNT_SUSPENDED` | 403 | Suspended user |
| `COMPANY_PENDING` | 403 | Recruiter company awaiting approval |
| `COMPANY_REJECTED` | 403 | Recruiter company rejected |
| `PROFILE_HIDDEN` | 403 | Student hid profile from this fair |
| `ONBOARDING_INCOMPLETE` | 403 | Share before onboarding |
| `FAIR_READ_ONLY` | 409 | Change attempted on an archived fair (e.g. adding stalls) |
| `ALREADY_VERIFIED` | 409 | Verification link reused, or account already verified |
| `ROLL_NO_TAKEN` | 409 | Student registration with a roll number already registered |
| `NOT_FOUND` | 404 | Missing **or out of scope** resource |
| `QR_INVALID` | 404 | Unknown token or path binding mismatch |
| `ALREADY_SHARED` | 409 | Unique interaction exists (`details.interactionId`) |
| `ALREADY_CHECKED_IN` | 409 | Unique check-in exists |
| `SLOT_TAKEN` | 409 | Slot no longer open |
| `SLOT_CONFLICT` | 409 | Student/company time overlap, or booked slot deletion |
| `INVALID_STATUS_TRANSITION` | 409 | Interaction, interview or fair transition not allowed |
| `CONFLICT` | 409 | Optimistic concurrency / generic uniqueness (another live fair, stall taken, last admin) |
| `FAIR_NOT_LIVE` | 409 | Share/check-in when fair not live (`details.status`) |
| `QR_REVOKED` | 410 | QR revoked or superseded |
| `QR_EXPIRED` | 410 | QR past `expiresAt` |
| `PAYLOAD_TOO_LARGE` | 413 | Body/upload too large |
| `UNSUPPORTED_FILE_TYPE` | 415 | MIME/magic-byte mismatch |
| `WEIGHTS_NOT_100` | 422 | Weights sum ≠ 100 |
| `STALL_LIMIT` | 422 | Adding stalls would exceed 60 per fair (`details.remaining`) |
| `ZONE_INVALID` | 422 | Unknown zone, missing/duplicate new zone label, or 8 zones already |
| `RATE_LIMITED` | 429 | With `Retry-After` |
| `INTERNAL_ERROR` | 500 | Unexpected; message generic |
| `SERVICE_UNAVAILABLE` | 503 | DB/storage down, readiness failing, AI provider unavailable (only where AI is required) |

### 7.3 Master endpoint table

Auth column: **P** public · **C** refresh cookie + CSRF header · **B** Bearer access token. Roles: S student, R approved recruiter, R* any recruiter (incl. pending/rejected), A admin, Any = all roles. All B endpoints also require `status: active` and a matching token version. "Own" = scoped by the session's `studentId`/`companyId`/`userId`; cross-scope → `404`.

| Method | Path | Purpose | Auth / roles | Ownership & business rules | Request | Response | Success / errors |
|---|---|---|---|---|---|---|---|
| **Health** | | | | | | | |
| GET | `/health` | Liveness | P | none | — | `{status:"ok"}` | 200 |
| GET | `/ready` | Readiness (DB ping, storage head, worker heartbeat) | P (no details unless internal IP) | | — | `{status, checks}` | 200 / 503 `SERVICE_UNAVAILABLE` |
| **Auth** | | | | | | | |
| POST | `/auth/register/student` | Student sign-up | P | domain ∈ settings; generic response for duplicate emails | name, email, password, rollNo, department, batch?, semester?, phone?, acceptedTermsVersion | `{status:"verification_sent"}` | 202 / 400, 409 `ROLL_NO_TAKEN`, 429 |
| POST | `/auth/register/recruiter` | Company + owner sign-up | P | free-mail blocked; company `pending`; not added to fairs | name, email, password, title?, company{name, website, industry, size, about?} | same | 202 / 400, 429 |
| POST | `/auth/verify-email` | Confirm email | P | single-use token; no session | token | `{status:"verified", email, role}` | 200 / 400 `TOKEN_INVALID`/`TOKEN_EXPIRED`/`TOKEN_SUPERSEDED`, 409 `ALREADY_VERIFIED`, 429 |
| POST | `/auth/verify-email/resend` | Resend link | P | generic; supersedes earlier links; 60 s + 3/h per email (silent) | email | `{status:"sent_if_exists"}` | 202 / 429 |
| POST | `/auth/login` | Sign in | P | §5.5 order | email, password | `{accessToken, expiresIn, user}` + cookie | 200 / 401 `INVALID_CREDENTIALS`, 403 `ACCOUNT_SUSPENDED`/`EMAIL_NOT_VERIFIED`, 429 |
| POST | `/auth/refresh` | Rotate refresh, new access | C | rotation + reuse detection | — | `{accessToken, expiresIn, user}` | 200 / 401 `REFRESH_EXPIRED`, 403 `ACCOUNT_SUSPENDED` |
| POST | `/auth/logout` | End session | C | revoke current | — | — | 204 |
| POST | `/auth/logout-all` | End all sessions | C + B | `tokenVersion++` | — | — | 204 |
| GET | `/auth/me` | Current user + role context | B Any | | — | `{user:{id,name,email,role,companyRole?}, student?:{id, onboardingComplete}, company?:{id,name,status,rejectionReason?}}` | 200 / 401 |
| PATCH | `/auth/me` | Name, title, preferences | B Any | allowlist | name?, title?, preferences? | user | 200 / 400 |
| GET | `/auth/sessions` | List devices | C + B | own | — | `[{id, deviceLabel, createdAt, lastUsedAt, current}]` | 200 |
| DELETE | `/auth/sessions/:sessionId` | Revoke one device | C + B | own | — | — | 204 / 404 |
| POST | `/auth/password/forgot` | Request reset | P | generic | email | `{status:"sent_if_exists"}` | 202 / 429 |
| POST | `/auth/password/reset` | Reset with token | P | revoke all sessions | token, newPassword | `{status:"password_reset"}` | 200 / 400 |
| POST | `/auth/password/change` | Change password | B Any | current password; revoke others | currentPassword, newPassword | `{accessToken}` + cookie | 200 / 401, 400 |
| POST | `/auth/invites/inspect` | Show invite details before accept | P | valid token only | token | `{email, role, companyName?}` | 200 / 400 `TOKEN_INVALID` |
| POST | `/auth/invites/accept` | Create invited recruiter/admin | P | email from token; email verified by acceptance | token, name, password, title? | `{status:"account_created"}` | 201 / 400 |
| **Public discovery** | | | | | | | |
| GET | `/public/university` | Name, student domains, departments | P | | — | settings subset | 200 |
| GET | `/public/fairs` | List fairs | P | archived excluded unless `?includeArchived` (admin UI uses admin route) | status? | `[fair]` (no checkin token, no internal totals) | 200 |
| GET | `/public/fairs/:fairId` | Fair detail + approved participants with stall numbers | P | | — | fair + `companies[{id,name,industry,logo,stallNumber,activeJobCount}]` | 200 / 404 |
| GET | `/public/companies` | Approved companies directory | P | approved only | fairId?, industry?, q?, cursor | `[company]` | 200 |
| GET | `/public/companies/:companyId` | Company + active jobs | P | approved only; pending → 404 | — | company + jobs | 200 / 404 |
| GET | `/public/qr/resolve` | Resolve stall QR for consent page | P (works before login) | token hash lookup + path binding + status + expiry; increments `scanCount` (rate limited); reveals only fair/company/stall | companyId, fairId, t | `{fair:{id,name,status}, company:{id,name,logo}, stall:{number}, qrState:"valid"}` | 200 / 404 `QR_INVALID`, 410 `QR_REVOKED`/`QR_EXPIRED`, 429 |
| **Student** | | | | | | | |
| GET | `/student/profile` | Own full profile | B S | own; includes phone/rollNo | — | profile + privacy + resume status | 200 |
| PATCH | `/student/profile` | Update allowed fields | B S | allowlist (§6.3); CGPA is self-reported and freely editable | bio?, phone?, semester?, cgpa?, skills?, fyp?, certifications?, links? | profile | 200 / 400 |
| POST | `/student/onboarding/complete` | Finish onboarding | B S | requires phone, CGPA > 0, ≥ 3 skills | full onboarding payload | profile | 200 / 400 |
| PATCH | `/student/privacy` | Privacy toggles + hidden fairs | B S | hiding a fair blocks future shares only | showCgpa?, showLinks?, shareResume?, hiddenFairIds? | privacy | 200 / 400 |
| PUT | `/student/bookmarks/:companyId` | Bookmark | B S | approved company; ≤ 100 | — | `{bookmarked:true}` | 200 / 404 |
| DELETE | `/student/bookmarks/:companyId` | Remove bookmark | B S | | — | — | 204 |
| GET | `/student/bookmarks` | List | B S | | — | `[company]` | 200 |
| POST | `/student/resumes` | Upload resume (multipart `file`) | B S | PDF/DOCX ≤ 5 MiB, magic bytes; enqueue `resume_parse` | file | `{resume:{id,status:"processing"}}` | 202 / 413, 415, 429 |
| GET | `/student/resumes/:resumeId` | Parse status + suggestions | B S | own | — | `{status, suggestions:[{skill, evidence}], error?}` | 200 / 404 |
| POST | `/student/resumes/:resumeId/confirm` | Accept chosen skills | B S | only confirmed skills saved | acceptedSkills[] | profile.skills | 200 / 400 |
| GET | `/student/resumes/:resumeId/download` | Signed URL | B S | own | — | `{url, expiresAt}` (5 min) | 200 |
| DELETE | `/student/resumes/:resumeId` | Delete resume | B S | own | — | — | 204 |
| GET | `/student/fairs/:fairId` | Personal fair state | B S | | — | `{fair, checkedIn, hidden, sharedCompanyIds}` | 200 |
| GET | `/student/fairs/:fairId/recommendations` | Ranked companies (pre-fair OK) | B S | student-only; uses current weights; nothing written; no company sees it | limit? | `[{company, stallNumber, score, status, breakdown, matchedSkills, missingSkills, job}]` | 200 |
| GET | `/student/companies/:companyId/match` | Personal match preview | B S | as above | fairId | match result | 200 / 404 |
| POST | `/student/shares` | **Share My Profile** | B S | §9.2 checks; consent required; idempotent | fairId, companyId, token, consent{accepted:true, textVersion} | `{interaction}` (student view) | 201 / 403 `EMAIL_NOT_VERIFIED`/`ONBOARDING_INCOMPLETE`/`PROFILE_HIDDEN`, 404 `QR_INVALID`, 409 `FAIR_NOT_LIVE`/`ALREADY_SHARED`, 410 `QR_REVOKED`/`QR_EXPIRED`, 429 |
| GET | `/student/interactions` | Activity list | B S | own | fairId?, status?, cursor, updatedSince? | `[interaction(student view)]` | 200 |
| GET | `/student/interactions/:interactionId` | Detail + timeline | B S | own; no recruiter notes | — | student view | 200 / 404 |
| POST | `/student/checkins` | Gate self check-in | B S | fair live; gate token valid | fairId, token | `{checkin}` | 201 / 409 `ALREADY_CHECKED_IN`/`FAIR_NOT_LIVE`, 404 `QR_INVALID` |
| GET | `/student/interviews` | Own interviews | B S | | status? | `[interview + offered slots]` | 200 |
| POST | `/student/interviews/:interviewId/accept` | Book offered slot | B S | slot ∈ `offeredSlotIds`; atomic | slotId | interview | 200 / 409 `SLOT_TAKEN`/`SLOT_CONFLICT`/`INVALID_STATUS_TRANSITION` |
| POST | `/student/interviews/:interviewId/propose` | Propose another time | B S | status `invited`/`scheduled` | text, proposedStartsAt? | interview | 200 / 409 |
| POST | `/student/interviews/:interviewId/decline` | Decline | B S | releases slot | reason? | interview | 200 / 409 |
| GET | `/student/interviews/:interviewId/prep` | Prep tips | B S | deterministic from job snapshot + gaps; LLM Optional | — | `{tips[], focusSkills[]}` | 200 |
| POST | `/student/fairs/:fairId/feedback` | Post-fair feedback (**Later**) | B S | fair ended; once | rating, comments | feedback | 201 / 409 |
| **Recruiter** | | | | | | | |
| GET | `/recruiter/company/status` | Approval gate data | B R* | own company | — | `{status, rejectionReason?, submittedAt}` | 200 |
| GET | `/recruiter/company` | Company profile | B R | own | — | company | 200 / 403 `COMPANY_PENDING`/`COMPANY_REJECTED` |
| PATCH | `/recruiter/company` | Edit company | B R owner | allowlist; name change → admin re-review (**Later**) | about?, industry?, size?, website?, hiringFor? | company | 200 / 400, 403 |
| GET | `/recruiter/jobs` | List jobs | B R | own company | active? | `[job]` | 200 |
| POST | `/recruiter/jobs` | Create job | B R | skills normalised | job fields | job | 201 / 400 |
| GET | `/recruiter/jobs/:jobId` | Job | B R | own | — | job | 200 / 404 |
| PATCH | `/recruiter/jobs/:jobId` | Edit job | B R | affects **future** matches only | partial job | job | 200 / 400, 404 |
| DELETE | `/recruiter/jobs/:jobId` | Soft delete | B R | interactions keep snapshot | — | — | 204 / 404 |
| GET | `/recruiter/fairs/current` | Current/next fair, stall, QR state | B R | participation required | — | `{fair, stall?, qr?:{status, version, expiresAt}}` | 200 |
| GET | `/recruiter/fairs/:fairId/qr` | Poster payload | B R | own active QR only | — | `{url, stallNumber, version, expiresAt}` | 200 / 404 |
| POST | `/recruiter/fairs/:fairId/qr/regeneration-requests` | Ask admin to regenerate | B R | notifies admins | reason | `{status:"requested"}` | 202 |
| GET | `/recruiter/fairs/:fairId/pool-stats` | Pre-live aggregate pool | B R | aggregates over onboarded students; groups < 5 suppressed; CGPA bands only from disclosed | — | `{total, byDepartment, bySkill, cgpaBands}` | 200 |
| GET | `/recruiter/fairs/:fairId/candidates` | Live candidate list | B R | `companyId` = own; only explicit shares | status?, minScore?, minCgpa?, department?, skill?, q?, sort?, cursor, updatedSince? | `[candidate(recruiter view)]` | 200 |
| GET | `/recruiter/candidates/:interactionId` | Candidate detail | B R | own company | — | recruiter view + notes + interview | 200 / 404 |
| POST | `/recruiter/candidates/:interactionId/review` | Mark reviewed on open | B R | `pending → reviewed`, silent | — | `{status}` | 200 |
| PATCH | `/recruiter/candidates/:interactionId/status` | Shortlist / skip / undo skip | B R | transition table; shortlist notifies student | status ∈ {reviewed, shortlisted, skipped} | `{status, history}` | 200 / 409 `INVALID_STATUS_TRANSITION` |
| POST | `/recruiter/candidates/bulk-status` | Bulk shortlist/skip | B R | ≤ 100 ids, all own; per-item results | interactionIds[], status | `{updated[], failed[{id, code}]}` | 200 |
| POST | `/recruiter/candidates/:interactionId/notes` | Private note | B R | never visible to students | text | note | 201 / 400 |
| GET | `/recruiter/candidates/:interactionId/resume` | Signed resume URL | B R | only if `studentSnapshot.resumeShared` and current privacy still allows | — | `{url, expiresAt}` | 200 / 404 |
| POST | `/recruiter/candidates/:interactionId/ai-summary/regenerate` | Re-run summary (**Optional** LLM) | B R | rate limited; human-review label | — | `{aiSummary}` | 202 |
| GET | `/recruiter/fairs/:fairId/slots` | Own slots | B R | | — | `[slot]` | 200 |
| POST | `/recruiter/fairs/:fairId/slots` | Add slot(s) | B R | unique start per company | `[{startsAt, durationMinutes?, location}]` | `[slot]` | 201 / 409 `CONFLICT` |
| DELETE | `/recruiter/slots/:slotId` | Remove open slot | B R | booked → 409 | — | — | 204 / 409 `SLOT_CONFLICT` |
| POST | `/recruiter/candidates/:interactionId/interviews/invite` | Offer 1–3 slots | B R | slots own/open/same fair; one open interview | slotIds[], mode, message? | interview | 201 / 409 |
| POST | `/recruiter/candidates/:interactionId/interviews/schedule` | Direct schedule | B R | atomic booking | slotId, mode, meetingLink? | interview | 201 / 409 `SLOT_TAKEN`/`SLOT_CONFLICT` |
| POST | `/recruiter/candidates/:interactionId/interviews/now` | Interview at the stall now | B R | fair live; creates scheduled interview at now | — | interview | 201 / 409 |
| GET | `/recruiter/fairs/:fairId/interviews` | Interview board | B R | own | status?, date? | `[interview]` | 200 |
| PATCH | `/recruiter/interviews/:interviewId` | Edit mode/link/message | B R | open only | mode?, meetingLink?, message? | interview | 200 |
| POST | `/recruiter/interviews/:interviewId/complete` | Record completion | B R | `scheduled → completed` | notes? | interview | 200 / 409 |
| POST | `/recruiter/interviews/:interviewId/cancel` | Cancel | B R | releases slot; student notified | reason | interview | 200 / 409 |
| GET | `/recruiter/fairs/:fairId/analytics` | Company funnel | B R | own | — | `{shares, byStatus, scoreHistogram, byDepartment, interviews}` | 200 |
| GET | `/recruiter/fairs/:fairId/export.csv` | Pipeline CSV | B R | §13.6 escaping; privacy-filtered | status? | `text/csv` | 200 |
| GET | `/recruiter/team` | Members + pending invites | B R | own company | — | `{members[], invites[]}` | 200 |
| POST | `/recruiter/team/invites` | Invite teammate | B R owner | same-company email; 72 h token | email, name? | invite | 201 / 409 |
| DELETE | `/recruiter/team/invites/:inviteId` | Cancel invite | B R owner | | — | — | 204 |
| DELETE | `/recruiter/team/members/:userId` | Remove member | B R owner | not self; revokes sessions | — | — | 204 |
| **Admin** | | | | | | | |
| GET | `/admin/dashboard` | KPIs + queues | B A | | — | counts, pending approvals, current fair | 200 |
| GET | `/admin/fairs` | List fairs | B A | | status? | `[fair]` | 200 |
| POST | `/admin/fairs` | Create fair | B A | weights sum 100; creates stalls 1..stallCount in default zones A–C (8 per zone, overflow in C) | name, date, startTime, endTime, venue, stallCount (4–60), weights? | fair | 201 / 400, 422 `WEIGHTS_NOT_100` |
| GET | `/admin/fairs/:fairId` | Fair detail | B A | | — | fair + counts | 200 |
| PATCH | `/admin/fairs/:fairId` | Edit details | B A | allowlist (not status/weights/stallCount/zones) | details | fair | 200 / 409 |
| POST | `/admin/fairs/:fairId/status` | Lifecycle transition | B A | transition table §6.3; audit | to, confirm:true | fair | 200 / 409 `INVALID_STATUS_TRANSITION`/`CONFLICT` |
| PUT | `/admin/fairs/:fairId/weights` | Set weights | B A | integers, sum 100, optimistic version; future interactions only | weights{skills,cgpa,fyp,certs}, expectedVersion | `{weights, weightsVersion}` | 200 / 422 `WEIGHTS_NOT_100`, 409 `CONFLICT` |
| GET | `/admin/fairs/:fairId/participants` | Companies in fair | B A | | — | `[participation]` | 200 |
| POST | `/admin/fairs/:fairId/participants` | Add approved company | B A | company approved | companyId | participation | 201 / 409 |
| DELETE | `/admin/fairs/:fairId/participants/:companyId` | Withdraw company | B A | revokes QR; keeps interactions | — | — | 204 |
| GET | `/admin/fairs/:fairId/stalls` | Stall grid | B A | | — | `{zones, stalls:[stall + company + qr meta]}` | 200 |
| POST | `/admin/fairs/:fairId/stalls` | **Add stall slots** | B A | not archived; exactly one of `zone`/`newZone`; total ≤ 60; zones ≤ 8; transaction §6.4; existing stalls/QRs untouched; audit `stalls.added`; socket `fair.stalls_changed` | count (1..60), zone? (`A`..`H`), newZone? `{label}` | `{stalls, fair:{stallCount, zones}}` | 201 / 404, 409 `FAIR_READ_ONLY`/`CONFLICT`, 422 `STALL_LIMIT`/`ZONE_INVALID` |
| PUT | `/admin/fairs/:fairId/stalls/:stallId/assignment` | Assign/unassign | B A | conditional; supersedes QR on change | companyId \| null | stall | 200 / 409 `CONFLICT` |
| POST | `/admin/fairs/:fairId/stalls/:stallId/qr` | Generate/regenerate QR | B A | stall assigned; supersede previous | — | `{qr, url}` | 201 / 409 |
| GET | `/admin/fairs/:fairId/stalls/:stallId/qr` | Poster payload | B A | active only | — | `{url, version, expiresAt}` | 200 / 404 |
| POST | `/admin/qrs/:qrId/revoke` | Revoke QR | B A | conditional `active → revoked`; recruiter notified | reason | qr | 200 / 409 |
| GET | `/admin/fairs/:fairId/live` | Live monitor | B A | aggregates; names only in admin view | — | `{shares/min, topCompanies, checkins, recentEvents}` | 200 |
| GET | `/admin/fairs/:fairId/checkins` | Check-in list | B A | | q?, cursor | `[checkin + student summary]` | 200 |
| POST | `/admin/fairs/:fairId/checkins` | Manual check-in | B A | unique | studentId | checkin | 201 / 409 `ALREADY_CHECKED_IN` |
| GET | `/admin/fairs/:fairId/checkin-qr` | Gate QR payload | B A | | — | `{url, version}` | 200 |
| POST | `/admin/fairs/:fairId/checkin-qr/rotate` | Rotate gate QR | B A | old token invalid | — | `{url, version}` | 200 |
| GET | `/admin/companies` | Companies | B A | | status?, q?, page | `[company]` | 200 |
| GET | `/admin/companies/:companyId` | Detail incl. recruiters, flags | B A | | — | company | 200 |
| POST | `/admin/companies/:companyId/approve` | Approve | B A | `pending\|rejected → approved`; notify; socket rooms | — | company | 200 / 409 |
| POST | `/admin/companies/:companyId/reject` | Reject | B A | reason required; revokes QRs | reason | company | 200 / 409 |
| GET | `/admin/students` | Student directory (read-only) | B A | admin view includes roll no; phone only in detail | q? (name/email/roll), department?, emailStatus? (`verified`\|`unverified`), sort? (`newest`\|`name`), page | `[{id, name, email, rollNo, department, batch, registeredAt, emailVerifiedAt, onboardingComplete}]` + paging | 200 |
| GET | `/admin/students/:studentId` | Student detail | B A | audit `student.viewed_pii` | — | profile + registration (`emailVerifiedAt`, `registeredAt`) + activity counts (check-ins, shares, interviews); admin view incl. phone | 200 / 404 |
| POST | `/admin/students/:studentId/resend-verification` | Resend verification email | B A | unverified only; proves email ownership, approves nothing; audit | — | — | 202 / 404, 409 `ALREADY_VERIFIED` |
| POST | `/admin/students/:studentId/erase` | Erasure request | B A | §6.5 | confirm:true | — | 202 |
| GET | `/admin/analytics` | University analytics | B A | computed from DB | fairId? | aggregates | 200 |
| GET | `/admin/reports/:fairId` | Post-fair report | B A | | — | report JSON | 200 |
| GET | `/admin/reports/:fairId/export.csv` | Report CSV | B A | no phone/roll numbers | — | `text/csv` | 200 |
| GET | `/admin/users` | Users | B A | | role?, status?, q?, page | `[user]` | 200 |
| PATCH | `/admin/users/:userId/status` | Suspend/reactivate | B A | not self/last admin; revoke sessions | status, reason | user | 200 / 409 |
| POST | `/admin/users/invite-admin` | Invite admin | B A | | email, name | invite | 201 |
| GET | `/admin/settings` | University settings | B A | | — | settings | 200 |
| PATCH | `/admin/settings` | Update settings | B A | allowlist; ≥ 1 domain | partial settings | settings | 200 / 400 |
| GET | `/admin/audit` | Audit log | B A | read-only | action?, entityKind?, actorId?, from?, to?, cursor | `[audit]` | 200 |
| GET | `/admin/system/jobs` | Processing job health | B A | | status?, type? | `[job summary]` | 200 |
| POST | `/admin/system/jobs/:jobId/retry` | Retry dead job | B A | | — | job | 202 |
| **Notifications (all roles)** | | | | | | | |
| GET | `/notifications` | Own notifications | B Any (incl. R*) | `userId` = own | unread?, cursor, updatedSince? | `[notification]` | 200 |
| GET | `/notifications/unread-count` | Badge | B Any | | — | `{count}` | 200 |
| POST | `/notifications/:notificationId/read` | Mark read | B Any | own | — | — | 204 / 404 |
| POST | `/notifications/read-all` | Mark all read | B Any | own | — | `{updated}` | 200 |
| **Development only** (absent when `NODE_ENV=production` or `ENABLE_DEV_ROUTES≠true`) | | | | | | | |
| POST | `/dev/reset` | Reseed demo data | P (localhost only) | dev only | — | — | 204 |
| POST | `/dev/login-as` | Demo quick login | P (localhost only) | dev only; seeded demo users | userKey | login response | 200 |
| POST | `/dev/simulate-share` | Random share (LiveMonitor demo) | B A | dev only; uses normal share service | — | interaction | 201 |

**File uploads and callbacks.** MVP uploads go through the API (multer memory storage → validation → server-side `PutObject`), so there are no storage callbacks. **Later:** presigned direct-to-bucket uploads with `POST /student/resumes/:resumeId/complete` verifying object size/hash before enqueueing parsing.

---

## 8. Frontend route and action mapping

Every route in `src/app/router.jsx` and every `actions.*` function in `src/store/store.js` is listed. "Static/simulated" marks behaviour that does not work today and is not implied to.

### 8.1 Public routes

| Route | Page | Backend endpoints | Notes |
|---|---|---|---|
| `/` | Landing | `GET /public/fairs` (optional live/upcoming banner) | Marketing copy static. |
| `/login` | Login | `POST /auth/login`; then `GET /auth/me` | Demo account buttons → dev only (`/dev/login-as`). Show `EMAIL_NOT_VERIFIED` with resend link, `ACCOUNT_SUSPENDED` message, `?reason=session_expired` toast. |
| `/register` | ChooseRole | — | Static. |
| `/register/student` | RegisterStudent | `GET /public/university`, `POST /auth/register/student` | Always shows "check your inbox". |
| `/register/recruiter` | RegisterRecruiter | `POST /auth/register/recruiter` | Same. |
| `/verify-email` | VerifyEmail | `POST /auth/verify-email`, `POST /auth/verify-email/resend` | No token → "Check your inbox" + resend (60 s cooldown); `?token=` → verify once, then "Email verified" → `/login?verified=1`. Prototype uses the demo adapter + demo inbox (**simulated email only**). |
| `/forgot-password` | ForgotPassword | `POST /auth/password/forgot` | Prototype does nothing (**simulated**). |
| *new* `/reset-password` | (to add) | `POST /auth/password/reset` | Frontend integration task. |
| *new* `/accept-invite` | (to add) | `POST /auth/invites/inspect`, `POST /auth/invites/accept` | Replaces default-password team invites. |
| `/c/:companyId/:fairId` | ShareConsent | `GET /public/qr/resolve`, then (after login, `?next=` back) `POST /student/shares` | Core flow, §9. Error states map 1:1 to error codes. |
| `/fair/:fairId/checkin` | CheckIn | `POST /student/checkins` (token from `?t=`) | Prototype has no token (gap 8). |
| `/403` | ErrorPage | — | Static. |

### 8.2 Student routes (`RequireRole student`)

| Route | Page | Backend endpoints | Notes |
|---|---|---|---|
| `/student` | StudentHome | `GET /auth/me`, `GET /public/fairs`, `GET /student/fairs/:fairId`, `GET /student/fairs/:fairId/recommendations?limit=3`, `GET /student/interviews` | |
| `/student/onboarding` | Onboarding | `PATCH /student/profile`, `POST /student/resumes`, `POST /student/onboarding/complete` | Steps unchanged. |
| `/student/profile` | ProfilePreview | `GET /student/profile` + recruiter-view preview built by the client from the same privacy rules (or **Later** `GET /student/profile/recruiter-preview` using the real serializer) | |
| `/student/profile/edit` | ProfileEdit | `PATCH /student/profile` | |
| `/student/profile/resume` | Resume | `POST /student/resumes`, `GET /student/resumes/:id` (poll or `resume.parsed` event), `POST …/confirm`, `GET …/download`, `DELETE` | Prototype parsing is **simulated**. |
| `/student/fairs/:fairId` | StudentFairDetail | `GET /public/fairs/:fairId`, `GET /student/fairs/:fairId` | |
| `/student/companies` | Companies | `GET /public/companies?fairId=`, `GET /student/bookmarks`, `PUT/DELETE /student/bookmarks/:companyId` | |
| `/student/companies/:companyId` | CompanyDetail | `GET /public/companies/:companyId`, `GET /student/companies/:companyId/match?fairId=` | |
| `/student/suggestions` | Suggestions | `GET /student/fairs/:fairId/recommendations` | Allowed pre-fair; never visible to companies. |
| `/student/scan` | Scan | — (camera opens QR URL) | Prototype camera **simulated**; production can use the phone camera app or an in-app scanner library (**Later**). |
| `/student/shared/:interactionId` | Shared | `GET /student/interactions/:interactionId` | |
| `/student/activity` | Activity | `GET /student/interactions` | Status label for `skipped` = "Not progressed". |
| `/student/activity/:interactionId` | InteractionDetail | `GET /student/interactions/:interactionId` | No recruiter notes. |
| `/student/interviews` | Interviews | `GET /student/interviews`, `POST …/accept`, `…/propose`, `…/decline` | `SLOT_TAKEN` → refetch offered slots. |
| `/student/interviews/:id/prep` | InterviewPrep | `GET /student/interviews/:id/prep` | Prototype content **static**. |
| `/student/notifications` | Notifications | `/notifications*` | |
| `/student/settings` | Account | `PATCH /auth/me`, `POST /auth/password/change`, `GET/DELETE /auth/sessions`, `POST /auth/logout(-all)` | Prototype only logs out. |
| `/student/settings/privacy` | Privacy | `PATCH /student/privacy` | Adds `shareResume` toggle (frontend task). |
| `/student/feedback/:fairId` | Feedback | `POST /student/fairs/:fairId/feedback` (**Later**) | Prototype form **static** (not persisted). |

### 8.3 Recruiter routes (`RequireRole recruiter`; non-approved → R01 gate)

| Route | Page | Backend endpoints | Notes |
|---|---|---|---|
| `/recruiter` | RecruiterOverview / R01 gate | `GET /recruiter/company/status`, `GET /recruiter/fairs/current`, `GET /recruiter/fairs/:fairId/analytics` | Gate driven by `COMPANY_PENDING`/`COMPANY_REJECTED`. |
| `/recruiter/stall` | StallProfile | `GET/PATCH /recruiter/company` | |
| `/recruiter/qr` | StallQR | `GET /recruiter/fairs/:fairId/qr`, `POST …/qr/regeneration-requests` | Poster rendered client-side with `qrcode.react` from returned URL. |
| `/recruiter/jobs` | Jobs | `GET /recruiter/jobs`, `DELETE /recruiter/jobs/:jobId` | |
| `/recruiter/jobs/new` | JobEditor | `POST /recruiter/jobs` | |
| `/recruiter/jobs/:id` | JobEditor | `GET/PATCH /recruiter/jobs/:jobId` | |
| `/recruiter/pool` | PoolStats | `GET /recruiter/fairs/:fairId/pool-stats` | Aggregate only. |
| `/recruiter/live` | LiveDashboard | `GET /recruiter/fairs/:fairId/candidates`, socket `interaction.created`/`interaction.updated`, `PATCH …/status`, `POST /recruiter/candidates/bulk-status` | |
| `/recruiter/candidates/:interactionId` | Candidate | `GET /recruiter/candidates/:interactionId`, `POST …/review`, `PATCH …/status`, `POST …/notes`, `GET …/resume`, interview endpoints | |
| `/recruiter/interviews` | RecruiterInterviews | `GET /recruiter/fairs/:fairId/interviews`, `GET/POST /recruiter/fairs/:fairId/slots`, `DELETE /recruiter/slots/:slotId`, `POST /recruiter/interviews/:id/complete|cancel` | |
| `/recruiter/pipeline` | Pipeline | `GET /recruiter/fairs/:fairId/candidates?sort=…`, `GET /recruiter/fairs/:fairId/export.csv` | CSV moves server-side. |
| `/recruiter/analytics` | RecruiterAnalytics | `GET /recruiter/fairs/:fairId/analytics` | Prototype charts partly sample data → computed. |
| `/recruiter/team` | Team | `GET /recruiter/team`, `POST /recruiter/team/invites`, `DELETE …` | |
| `/recruiter/settings` | RecruiterSettings | `PATCH /auth/me`, `POST /auth/password/change`, sessions | Prototype preferences **static**. |
| `/recruiter/notifications` | RecruiterNotifications | `/notifications*` | |

### 8.4 Admin routes (`RequireRole admin`)

| Route | Page | Backend endpoints | Notes |
|---|---|---|---|
| `/admin` | AdminOverview | `GET /admin/dashboard` | |
| `/admin/fairs` | Fairs | `GET /admin/fairs` | |
| `/admin/fairs/new` | FairWizard | `POST /admin/fairs` | |
| `/admin/fairs/:id` | FairDetail | `GET/PATCH /admin/fairs/:fairId`, `POST …/status`, participants endpoints | Status buttons follow the transition table. |
| `/admin/fairs/:id/stalls` | Stalls | `GET …/stalls`, `PUT …/assignment`, `POST/GET …/qr`, `POST /admin/qrs/:qrId/revoke` | |
| `/admin/fairs/:id/live` | LiveMonitor | `GET /admin/fairs/:fairId/live`, socket `fair:{id}` + `admins` | "Simulate scan" → dev only. |
| `/admin/fairs/:id/checkin` | AdminCheckIn | `GET/POST /admin/fairs/:fairId/checkins`, `GET …/checkin-qr`, `POST …/rotate` | |
| `/admin/companies` | AdminCompanies | `GET /admin/companies`, `POST …/approve|reject` | |
| `/admin/students` | AdminStudents (student directory) | `GET /admin/students`, `GET /admin/students/:studentId`, `POST …/resend-verification` | Read-only; `?open=<studentId>` opens the detail drawer. |
| `/admin/analytics` | AdminAnalytics | `GET /admin/analytics` | Prototype figures for `fair24` are **illustrative**. |
| `/admin/reports` | Reports | `GET /admin/reports/:fairId`, `GET …/export.csv` | Same. |
| `/admin/settings` | UniversitySettings | `GET/PATCH /admin/settings` | |
| `/admin/settings/ai` | AISettings | `PUT /admin/fairs/:fairId/weights` | Disable save unless sum = 100 (already in UI). |
| `/admin/users` | Users | `GET /admin/users`, `PATCH /admin/users/:id/status`, `POST /admin/users/invite-admin` | |
| `/admin/audit` | Audit | `GET /admin/audit` | |
| `/admin/notifications` | AdminNotifications | `/notifications*` | |

### 8.5 Store actions → endpoints

| `actions.*` | Replacement |
|---|---|
| `login` / `logout` | `POST /auth/login` / `POST /auth/logout` |
| `loginAs` | `POST /dev/login-as` (dev only) |
| `registerStudent` / `registerRecruiter` | `POST /auth/register/student` / `…/recruiter` |
| `consumeEmailToken` (via `authApi.verifyEmail`) | `POST /auth/verify-email` (token, no auto-login) |
| `resendVerification` (via `authApi.resendVerification`) | `POST /auth/verify-email/resend` |
| `adminResendVerification` | `POST /admin/students/:studentId/resend-verification` |
| `demoExpireToken` | none (demo inbox only) |
| `updateStudent` | `PATCH /student/profile`, `PATCH /student/privacy`, `POST /student/onboarding/complete` |
| `toggleBookmark` | `PUT`/`DELETE /student/bookmarks/:companyId` |
| `shareProfile` (+ `validateShare`) | `POST /student/shares` (+ `GET /public/qr/resolve`) |
| `checkIn` | `POST /student/checkins` |
| `respondToInvite` / `proposeTime` / `declineInvite` | `POST /student/interviews/:id/accept` / `…/propose` / `…/decline` |
| `setInteractionStatus` | `POST …/review` (silent) or `PATCH /recruiter/candidates/:id/status` |
| `bulkStatus` | `POST /recruiter/candidates/bulk-status` |
| `addNote` | `POST /recruiter/candidates/:id/notes` |
| `inviteInterview` / `scheduleInterview` / `completeInterview` | `…/interviews/invite` / `…/interviews/schedule` (or `…/interviews/now`) / `POST /recruiter/interviews/:id/complete` |
| `addSlot` / `removeSlot` | `POST /recruiter/fairs/:fairId/slots` / `DELETE /recruiter/slots/:slotId` |
| `updateCompany` | `PATCH /recruiter/company` |
| `saveJob` / `deleteJob` | `POST` or `PATCH /recruiter/jobs[/:jobId]` / `DELETE /recruiter/jobs/:jobId` |
| `requestQrRegeneration` | `POST /recruiter/fairs/:fairId/qr/regeneration-requests` |
| `inviteTeammate` | `POST /recruiter/team/invites` |
| `approveCompany` / `rejectCompany` | `POST /admin/companies/:id/approve` / `…/reject` |
| `addStallSlots` | `POST /admin/fairs/:fairId/stalls` |
| `assignStall` | `PUT /admin/fairs/:fairId/stalls/:stallId/assignment` |
| `generateQR` / `revokeQR` | `POST /admin/fairs/:fairId/stalls/:stallId/qr` / `POST /admin/qrs/:qrId/revoke` |
| `setFairStatus` | `POST /admin/fairs/:fairId/status` |
| `createFair` / `updateFair` | `POST /admin/fairs` / `PATCH /admin/fairs/:fairId` |
| `updateWeights` | `PUT /admin/fairs/:fairId/weights` |
| `setUserStatus` | `PATCH /admin/users/:userId/status` |
| `adminCheckIn` | `POST /admin/fairs/:fairId/checkins` |
| `updateUniversity` | `PATCH /admin/settings` |
| `markRead` | `POST /notifications/:id/read`, `POST /notifications/read-all` |
| `resetDemo` / `simulateScan` | `POST /dev/reset` / `POST /dev/simulate-share` (dev only) |

Frontend integration (future, not part of this document's change): replace `store.js` reads with an API client + query cache, keep `src/lib/format.js` labels, rename `STATUS.rejected` → `STATUS.skipped`, move CSV generation server-side, and delete `DemoPanel` from production builds.

---

## 9. QR consent and profile sharing

### 9.1 QR model (MVP)

- **One QR per company stall per fair.** Never a student QR; recruiters never scan students.
- URL: `${APP_PUBLIC_URL}/c/<companyId>/<fairId>?t=<token>` — keeps the prototype route shape. The token identifies the `StallQR`; the path is a binding check (token's QR must belong to exactly that company and fair) and gives a readable URL.
- Token: 43-char base64url HMAC (§6.3 `StallQR`), ~256 bits; only `SHA-256(token)` stored. Not guessable, not enumerable, not derived from stall numbers.
- States: `active` → `revoked` (admin, e.g. photo leaked online) or `superseded` (regenerated / reassigned / fair archived). Expires 23:59:59 `Asia/Karachi` on the fair date.
- Printed posters show the stall number and company name; a regenerated QR requires reprinting (UI shows version).
- Gate check-in QR uses the same design on the fair document (`checkinQr`), URL `/fair/<fairId>/checkin?t=<token>`; check-in requires the fair to be `live`.

### 9.2 Share flow

```mermaid
sequenceDiagram
  autonumber
  actor St as Student (phone)
  participant UI as SPA /c/:companyId/:fairId
  participant API as Express
  participant DB as MongoDB
  participant IO as Socket.IO
  actor Rc as Recruiters of that company
  St->>UI: scan stall QR (camera opens URL)
  UI->>API: GET /public/qr/resolve?companyId&fairId&t
  API->>DB: find StallQR by tokenHash, check binding/status/expiry
  API-->>UI: fair, company, stall (no student data)
  alt not signed in
    UI->>St: sign in (returns to same URL via ?next=)
  end
  UI->>St: consent screen: what will be shared, privacy state, "Share My Profile"
  St->>UI: explicit confirm
  UI->>API: POST /student/shares {fairId, companyId, token, consent} + Idempotency-Key
  API->>DB: withTransaction: checks 1–12, compute match-v1, insert Interaction, $inc QR shareCount, notifications, audit
  DB-->>API: commit (or E11000 → ALREADY_SHARED)
  API-->>UI: 201 interaction (student view)
  API-)IO: interaction.created → company:{companyId} (recruiter serializer)
  API-)IO: notification.created → user:{each recruiter}
  IO-)Rc: live dashboard updates
  UI->>St: /student/shared/:interactionId
```

Server checks inside the share transaction (first failure wins; order keeps the prototype's sequence and adds production checks):

| # | Check | Failure |
|---|---|---|
| 1 | Token present, hash found | `404 QR_INVALID` |
| 2 | QR `companyId`/`fairId` equal path/body values; stall still assigned to that company | `404 QR_INVALID` |
| 3 | QR status `active` | `410 QR_REVOKED` (revoked or superseded) |
| 4 | Now < `expiresAt` | `410 QR_EXPIRED` |
| 5 | Authenticated, role `student`, user active | `401`/`403 FORBIDDEN` |
| 6 | Email verified (defence in depth; login already requires it) | `403 EMAIL_NOT_VERIFIED` |
| 7 | Onboarding complete | `403 ONBOARDING_INCOMPLETE` |
| 8 | Fair `live` | `409 FAIR_NOT_LIVE` |
| 9 | Company `approved` and participation `confirmed` | `404 QR_INVALID` (do not reveal company state) |
| 10 | Fair not in `privacy.hiddenFairIds` | `403 PROFILE_HIDDEN` |
| 11 | `consent.accepted === true` and `textVersion` = current | `400 VALIDATION_ERROR` |
| 12 | No existing interaction (unique index on insert) | `409 ALREADY_SHARED` with `details.interactionId` |

Scanning (`resolve`) never creates an interaction, never notifies a company, and is not an interview booking.

### 9.3 Duplicate and idempotency handling

- Unique index `{fairId, companyId, studentId}` is authoritative; E11000 on insert is mapped to `ALREADY_SHARED` and the existing interaction id is returned so the UI can show "You already shared with Arbisoft" with a link.
- `Idempotency-Key` makes double-taps and retries return the original `201` body instead of a 409.
- Replay of a photographed QR by another student is not an attack on its own (the QR is meant to be scanned by anyone at the fair); identity comes from the session, and the fair must be live, the QR active and not expired. Rate limits and anomaly alerts (one QR with > N shares/minute) cover abuse; remote scans of a leaked poster are accepted as residual risk because the student still explicitly consented — **Later:** optional geofence/gate check-in requirement (`fair.requireCheckInBeforeShare`).

### 9.4 Consent record

Stored on the interaction: `acceptedAt`, `textVersion` (from `UniversitySettings.consentTextVersion`), `disclosedFields` (computed: always name, department, batch, semester, bio, skills, FYP, certifications, match result; plus `cgpa` if `showCgpa`, `links` if `showLinks`, `resume` if `shareResume`), `ipHash`, `userAgentHash`, QR id/version. The consent screen lists exactly these fields and states that phone, roll number and email are **not** shared.

### 9.5 After sharing

- Recruiter access is limited to explicit shares with their company for that fair (any fair status after sharing; archived data subject to retention).
- Hiding a fair later blocks **future** shares; existing shares remain visible (consent was given). Turning off `showCgpa`/`showLinks`/`shareResume` later is honoured at read time: recruiter serializers use the **more restrictive** of the share-time snapshot and the current privacy setting.
- **Later:** student-initiated withdrawal of a share (soft delete + recruiter notice) and redaction.

---

## 10. AI matching and resume processing

### 10.1 Principles (MVP)

- **Decision support only.** No AI or matching code may shortlist, skip, invite, change any status, verify academics, or book interviews. Every status change has a human `by` in `history`. Code review rule: the `matching/` and `ai/` modules have no import path to interaction/interview write services.
- **Deterministic first.** `match-v1` (pure JS, no network) is the only scorer in MVP; results are reproducible from snapshot inputs.
- **Explainable.** Every score ships with a component breakdown, matched/missing skills, weights and algorithm version; the UI already renders these (`ScoreBreakdown`, `ScoreRing`).
- **Snapshot, never recompute.** Weights/job/profile changes after a share do not alter stored interactions.

### 10.2 `match-v1` specification

Port of `src/lib/match.js` (`scoreStudentForJob`, `bestJobMatch`) with the listed fixes. Inputs: student `{skills, cgpa, fyp{title, abstract, stack}, certifications}`; job `{title, description, skills, minCgpa, certifications}`; fair `weights` (sum 100).

| Component | Rule (prototype) | `match-v1` change |
|---|---|---|
| Normalisation | `trim().toLowerCase()` then synonym map (`js→javascript`, `node/nodejs→node.js`, `postgres→postgresql`, `ml→machine learning`, `mysql/sql→sql`, …) | Same map moved to `matching/synonyms.js`; admin overrides **Later** |
| Skills | `matched / uniqueNormalisedJobSkills`; `matchedSkills` iterates raw job skills | Iterate **unique normalised** job skills (keep first display label) for matched/missing → fixes >100% bug; empty job skills → 0 |
| CGPA | `minCgpa ? min(cgpa / minCgpa, 1) : 1` | Same; missing/zero `minCgpa` → 1; missing student CGPA → 0 (prototype yields `NaN`) |
| FYP | Requires `fyp.title`; token overlap of FYP title+abstract+stack vs job title+description+skills; tokens lower-cased, non `[a-z0-9.#+ ]` stripped, length > 2, stop-words removed, then synonym-normalised; `min(1, overlap / max(3, round(uniqueJobSkills × 0.8)))` | Same, including the known quirk that short tokens (`js`, `ml`) are dropped before normalisation — kept for score compatibility, flagged for `match-v2` |
| Certifications | If job lists certs: `hits / min(3, jobCerts)` where a hit = some student cert contains the job cert (case-insensitive); else `min(1, studentCerts / 3)` | Same; null arrays treated as empty |
| Clamp | — | Each component clamped to [0, 1] |
| Total | `round(Σ component × weight)` (weights normalised by sum/100) then `min(99, total)` | Same; **99 cap kept** (UI never shows a "perfect" 100) |
| Breakdown | each component `round(× 100)` | Same (0–100) |
| Best job | Highest score among company's **active** jobs; strict `>` keeps the first job on ties | Ties: score desc → `createdAt` asc → `_id` asc (equals prototype order) |
| No active jobs | prototype would return `null` and crash downstream | `match.status: "no_active_jobs"`, `score: null`, breakdown null; recruiters see "No active job to score against" |

Department eligibility (`job.departments`) is shown as a badge, not a score component, in `match-v1` (prototype behaviour).

### 10.3 Golden vectors (prototype outputs — to be pinned as `match-v1` tests)

Generated by running an unmodified copy of `src/lib/match.js` with Node against hand-made inputs (default weights). They are fixtures, not real student data.

| # | Case | Prototype result | Expected `match-v1` |
|---|---|---|---|
| V1 | Strong backend student vs backend job (5 job skills, 4 matched) | 82; `{skills:80, cgpa:100, fyp:100, certs:33}`; matched Python, Django, PostgreSQL, REST; missing Docker | identical |
| V2 | Same, job `minCgpa` absent/0 | 82, same breakdown | identical |
| V3 | CGPA 2.4 vs `minCgpa` 3.0 | 78; `{skills:80, cgpa:80, fyp:100, certs:33}` | identical |
| V4 | No FYP, no certifications | 52; `{skills:80, cgpa:100, fyp:0, certs:0}` | identical |
| V5 | Job with no skills | 50; `{skills:0, cgpa:100, fyp:100, certs:33}` | identical |
| V6 | Job lists duplicate synonyms (`JS`, `JavaScript`) | score capped at 99; `skills: 200`; both labels in `matchedSkills` | `skills: 100`; one label (first) in `matchedSkills`; total recomputed (≤ 99); exact value pinned when the fixture is committed |
| V7 | Job lists a required certification the student holds | 85; `{skills:80, cgpa:100, fyp:100, certs:50}` | identical |

### 10.4 Weights

- Per fair, integers, each 0–100, **sum exactly 100** (`WEIGHTS_NOT_100` otherwise); default 40/20/25/15.
- Changing weights increments `weightsVersion`, appends `weightsHistory`, audits, and affects only interactions created afterwards. Student recommendations use the current weights.
- Weight bounds are a policy decision for Career Services; the UI should explain that 0% removes a component.

### 10.5 AI summary (MVP deterministic, LLM Optional)

- **MVP `summary-template-v1`:** port of prototype `aiSummary()` (first name, fit band ≥ 80 strong / ≥ 60 reasonable / else partial, top 3 matched skills, FYP title and first stack item, up to 2 gaps). Generated synchronously at share time; labelled "AI-assisted summary — verify before deciding".
- **Optional LLM (`AI_PROVIDER=openai-compatible`):** a `ai_summary` job enriches the summary after the share; failures leave the template summary in place (`state: 'failed'`, UI unaffected).
  - Input is redacted: no name, phone, roll number, email, links or CGPA when hidden; only skills, FYP text, certifications, job snapshot and match breakdown.
  - Prompt-injection controls: student/job text is passed as quoted data in a fixed system prompt; output must be strict JSON `{bullets:[{text, evidence:[field paths]}]}` validated by Zod; any bullet whose evidence does not reference provided fields, or that mentions a status/decision word ("reject", "hire", "shortlist"), is dropped.
  - Limits: `AI_TIMEOUT_MS` (default 8000), 2 retries with backoff, `AI_MAX_DAILY_CALLS` budget; on exhaustion fall back to template.
  - Telemetry: latency, token usage, error rate, fallback rate (no prompt bodies in logs).
- **Optional interview prep LLM:** same guard rails.

### 10.6 Fairness, privacy and evaluation

- Inputs exclude protected attributes; name is not used for scoring.
- **Hidden CGPA (D15):** `match-v1` still uses CGPA when `showCgpa=false` (prototype behaviour) so hiding cannot raise a score. Recruiters receive `cgpaHidden: true`, `breakdown.cgpa: null`, no raw CGPA, and are excluded from `minCgpa` filters. **Residual risk:** with the other three components and weights visible, a recruiter can roughly infer the CGPA component. Mitigation in MVP: the consent screen tells the student "your CGPA still contributes to your match score". **Later review item:** renormalise hidden-CGPA scores over the remaining weights (requires Career Services decision, new algorithm version).
- Recruiters can sort by score but the UI must always show the breakdown and allow sorting by time shared.
- Monitoring (MVP, admin analytics): score distribution by department; shortlist rate vs score band; proportion of `no_active_jobs`.
- **Optional evaluation for any new model** (`match-v2`, embeddings): anonymised labelled set (`AiEvaluationSet`, recruiter judgements of relevance), offline NDCG@10 and precision@5 vs `match-v1`; adoption only if NDCG improves and no department's mean score drops disproportionately. No accuracy numbers are claimed in this document.

### 10.7 Resume pipeline

```mermaid
sequenceDiagram
  autonumber
  actor St as Student
  participant API as Express
  participant OS as Object storage
  participant DB as MongoDB
  participant W as Worker
  St->>API: POST /student/resumes (multipart, ≤ 5 MiB)
  API->>API: check size, extension, MIME and file signature (PDF header or DOCX zip structure)
  API->>OS: PutObject resumes/<studentId>/<uuid>.pdf (private, SSE)
  API->>DB: ResumeFile{status: processing} + ProcessingJob{resume_parse}
  API-->>St: 202 {resume.id, status: processing}
  W->>DB: claim job
  W->>OS: GetObject
  W->>W: extract text (pdf-parse / mammoth), 10 s timeout, 200 KB text cap
  W->>W: skill extraction against taxonomy + synonyms (deterministic)
  W->>DB: ResumeFile{status: parsed, extracted.skills[{name, evidence}]}
  W-)St: socket resume.parsed (or poll GET /student/resumes/:id)
  St->>API: POST /student/resumes/:id/confirm {acceptedSkills}
  API->>DB: merge accepted skills into profile (never automatic)
```

- Failures: unreadable/encrypted PDF, scanned image without text, timeout → `status: failed`, `error.code` ∈ `UNREADABLE|NO_TEXT|TIMEOUT|TOO_LARGE`; student sees "We couldn't read this file — add skills manually". Transient errors retry (max 3); permanent errors do not.
- Security: never execute macros, never render the document server-side to HTML; DOCX parsed as zip with entry count/size limits (zip-bomb guard); antivirus scanning (ClamAV) **Optional**.
- Recruiters can download a resume only through a 5-minute signed URL when `resumeShared` (§9.5). OCR for scanned resumes and LLM extraction are **Optional**.

---

## 11. Interview scheduling and concurrency

Interviews are **optional** and always **recruiter-initiated**. Three entry points (prototype parity):

| Flow | Endpoint | Result |
|---|---|---|
| Invite with 1–3 offered slots | `…/interviews/invite` | Interview `invited`; interaction `interview_invited`; student notified. Offered slots are **not held** — the same open slot can be offered to several students; the first acceptance wins. |
| Direct schedule | `…/interviews/schedule` | Slot booked immediately; interview `scheduled`; interaction `interview_scheduled`; student notified and may still propose another time or decline. |
| Interview now (at stall) | `…/interviews/now` | Fair must be `live`; interview `scheduled` with `startsAt = now`, `kind: on_the_spot`, no slot; recruiter then completes it. |

Student responses: **accept** one offered slot, **propose** another time (free text + optional `proposedStartsAt`; recruiter then schedules or re-invites), **decline** (slot released, interaction back to `shortlisted`). Recruiter: complete (private notes), cancel (reason; slot released; student notified), edit mode/meeting link.

Interview state machine:

```mermaid
stateDiagram-v2
  [*] --> invited: invite (1–3 slots)
  [*] --> scheduled: direct schedule / interview now
  invited --> scheduled: student accepts slot
  invited --> proposed: student proposes time
  proposed --> scheduled: recruiter schedules
  proposed --> invited: recruiter re-invites
  scheduled --> proposed: student proposes new time (slot kept until rescheduled)
  invited --> declined: student declines
  proposed --> declined: student declines
  scheduled --> declined: student declines
  invited --> cancelled: recruiter cancels
  proposed --> cancelled: recruiter cancels
  scheduled --> cancelled: recruiter cancels
  scheduled --> completed: recruiter completes
  completed --> [*]
  declined --> [*]
  cancelled --> [*]
```

**Accept slot transaction** (`POST /student/interviews/:id/accept {slotId}`):

1. Load interview `{_id, studentId: own, status: {$in: ['invited','proposed']}}` else `409 INVALID_STATUS_TRANSITION`.
2. `slotId ∈ offeredSlotIds` and slot `companyId`/`fairId` match, else `404 NOT_FOUND`.
3. Student overlap: no other `scheduled` interview for this student with `[startsAt, startsAt+duration)` overlapping, else `409 SLOT_CONFLICT`.
4. `InterviewSlot.findOneAndUpdate({_id: slotId, status: 'open'}, {$set: {status: 'booked', interviewId}})`; null → abort → `409 SLOT_TAKEN` (response includes remaining open offered slots).
5. Release any previously booked slot of this interview; set interview `scheduled`, `slotId`, `startsAt`; interaction `interview_scheduled` + history.
6. Commit → emit `slot.reserved` to `company:{id}` and `interview.updated` to the student and recruiters; offered-but-taken slots refresh in other students' UIs.

Two students accepting the same slot concurrently: exactly one conditional update matches; the other gets `SLOT_TAKEN`. Recruiter direct-scheduling the same slot races identically. Removing a booked slot → `409 SLOT_CONFLICT`. Unique `{companyId, fairId, startsAt}` prevents duplicate slot creation. Partial unique `{interactionId}` where `isOpen` prevents two open interviews for one candidate. Online meetings: recruiter supplies `meetingLink`; calendar/video integrations are **Later** (`.ics` email attachment **Later**).

---

## 12. Real-time events and notifications

### 12.1 Why Socket.IO (MVP)

`BroadcastChannel('fairconnect')` only synchronises tabs inside one browser. Recruiters on different devices need server-pushed shares; students need status/interview updates. Socket.IO provides authenticated handshakes, server-side rooms, auto-reconnect and connection-state recovery; it is attached to the same HTTP server and origin (`/socket.io`). SSE was rejected (one-way, no rooms); polling remains the fallback.

### 12.2 Authentication and rooms

- Handshake: `io({ auth: { token: accessToken } })`; middleware verifies the JWT like `requireAuth` (status, token version). Expired → `connect_error` `TOKEN_EXPIRED` → client refreshes and reconnects. Sockets also re-validate every 15 minutes and are disconnected on `session.revoked`.
- Rooms are assigned **only by the server**; clients cannot join arbitrary rooms (no `join` event).

| Room | Members | Content allowed |
|---|---|---|
| `user:{userId}` | every socket of that user | notifications, own interaction/interview updates, session revocation |
| `company:{companyId}` | recruiters of an **approved** company (joined on approval, left on rejection/removal) | candidate events via recruiter serializer |
| `admins` | admins | operational events |
| `fair:{fairId}` | any authenticated user | non-PII fair events only (status changes, aggregate counters) |

### 12.3 Events

| Event | Room(s) | Payload (always serialized like REST) |
|---|---|---|
| `interaction.created` | `company:{id}`; `admins` gets aggregate only | recruiter candidate view |
| `interaction.updated` | `company:{id}`; `user:{student}` (student view, no notes) | status, history entry |
| `interview.updated` | `user:{student}`, `company:{id}` | interview view |
| `slot.reserved` / `slot.released` | `company:{id}`; affected students' `user:` rooms | `{slotId, status}` |
| `checkin.created` | `admins`; `fair:{id}` (count only) | `{fairId, total}` |
| `fair.status_changed` | `fair:{id}`, all connected | `{fairId, status}` |
| `fair.stalls_changed` | `admins` | `{fairId, stallCount, zones}` (after add stall slots) |
| `fair.counters` | `fair:{id}`, `admins` | `{shares, checkins}` (throttled 1/2 s) |
| `company.status_changed` | recruiters' `user:` rooms, `admins` | `{status, rejectionReason?}` |
| `resume.parsed` / `resume.failed` | `user:{student}` | `{resumeId, status}` |
| `notification.created` / `notification.read` | `user:{id}` | notification / `{ids}` (syncs read state across devices) |
| `session.revoked` | `user:{id}` | `{reason}` → client logs out |

Never broadcast phone, roll number, email or hidden fields; payloads pass through the same serializer as the REST response for that room's audience.

### 12.4 Delivery rules

1. Business write commits (including `Notification` documents) → then emit. A crash between commit and emit loses only the push, never the data.
2. Large fan-out (fair goes live → all students) runs as a `notification_fanout` job in batches of 500 with `insertMany`; emits are batched.
3. Email notifications (verification, reset, invites, company decisions, interview scheduled/cancelled) go through `email_send` jobs; in-app notifications are the primary channel otherwise. User preference `emailNotifications` respected for non-security mail.

### 12.5 Reconnection and consistency

- REST is the source of truth. On `connect` after a disconnect (and if Socket.IO's `connectionStateRecovery` did not recover missed packets — `socket.recovered === false`), the client refetches active views with `updatedSince=<last event time − 5 s>` (candidates, interactions, interviews, notifications).
- Events carry `id` and `updatedAt`; the client ignores events older than its cached `updatedAt` (idempotent apply).
- If WebSocket is blocked, Socket.IO falls back to long-polling; if the socket cannot connect for 30 s, the live dashboard polls `GET …/candidates?updatedSince` every 10 s.
- Single-node MVP needs no adapter. **Later:** `@socket.io/mongo-adapter` (keeps MongoDB-only infra) or Redis adapter when running multiple instances, plus sticky sessions.

---

## 13. Security, privacy and threat model

### 13.1 Threats and controls (MVP)

| Threat | Control |
|---|---|
| Broken access control / IDOR | `requireRole` + service-level scoping on every query (`companyId`, `studentId`, `userId` from session, never from body); cross-scope → 404; tests per endpoint family |
| Mass assignment | Zod `.strict()` per endpoint + explicit `$set` allowlists; status/verification/role fields only via dedicated endpoints |
| NoSQL injection | Zod types reject objects where strings are expected; `mongoose.set('sanitizeFilter', true)`; never pass `req.query` to `find` |
| XSS | React escapes by default; API stores plain text; links restricted to `https:` URLs; notification `link` restricted to SPA path prefixes; CSP via helmet (`default-src 'self'`, no inline scripts in production build) |
| CSRF | Bearer tokens for API; refresh cookie `SameSite=Strict` + Origin check + `X-CSRF` header (§5.9) |
| Credential stuffing / brute force | Argon2id, rate limits, soft lock, generic errors |
| Session theft | Short access JWT in memory; HttpOnly refresh; rotation + reuse detection; logout-all; token version |
| QR forgery / enumeration | 256-bit HMAC tokens, hash storage, binding, expiry, revocation, resolve rate limit |
| Duplicate shares / double bookings | Unique indexes + conditional updates (§6.4) |
| PII leakage to recruiters | Serializer allowlists + `select:false` + tests on REST, socket and CSV output |
| CSV formula injection | Cells starting with `=`, `+`, `-`, `@`, tab or CR are prefixed with `'`; RFC 4180 quoting |
| Malicious uploads | Size limits, magic bytes, private bucket, random keys, no server-side rendering, parse timeouts |
| Secrets exposure | Env vars only, validated at boot; never logged (pino redaction of `authorization`, `cookie`, `password`, `token`, `phone`, `rollNo`); `.env` git-ignored |
| Denial of service | Body limits, rate limits, pagination caps, query timeouts (`maxTimeMS` 5 s), worker concurrency caps |
| Insider misuse (admin PII views) | Audit `student.viewed_pii`; least-privilege DB user; admin invite-only |
| Prompt injection (Optional LLM) | §10.5 controls |

Headers (helmet): HSTS (1 year, includeSubDomains, after HTTPS confirmed), CSP, `X-Content-Type-Options: nosniff`, `Referrer-Policy: same-origin` (prevents QR token leakage via Referer), `frame-ancestors 'none'`, `Permissions-Policy: camera=(self)`. The QR token is removed from the browser address bar after resolve (`history.replaceState`) and kept in memory for the share call.

### 13.2 Privacy-aware serializers (MVP)

| Field | Student (self) | Recruiter (shared with own company) | Admin |
|---|---|---|---|
| name, department, batch, semester, bio, skills, FYP, certifications | ✓ | ✓ | ✓ |
| email | ✓ | **never** | ✓ |
| phone | ✓ | **never** | detail view only (audited) |
| rollNo | ✓ | **never** | ✓ |
| cgpa | ✓ | only if `showCgpa` (snapshot ∧ current) — else omitted + `cgpaHidden: true` | ✓ |
| links | ✓ | only if `showLinks` (snapshot ∧ current) | ✓ |
| resume | ✓ | signed URL only if `shareResume` (snapshot ∧ current) | ✓ |
| emailVerified | ✓ | boolean only (badge "University email verified"); academic fields carry a "self-reported" label | ✓ (+ `emailVerifiedAt`) |
| match score + breakdown | ✓ own | ✓ (`breakdown.cgpa: null` when hidden) | ✓ |
| recruiter notes | **never** | ✓ own company | ✓ |
| `studentId`, `userId` | own | **never** (use `interactionId`) | ✓ |

Implementation: `serializeCandidateForRecruiter(interaction, profile)` builds a new object from an allowlist (never `delete` from a full document); the profile query for recruiters uses an explicit projection that excludes `phone`, `rollNo`, `userId`. The same function feeds REST, Socket.IO and CSV. Pre-live recruiter pool stats are aggregate counts with groups below 5 suppressed.

### 13.3 Data protection

- Transport: HTTPS everywhere (TLS at the proxy); MongoDB connections over TLS (Atlas default).
- At rest: Atlas encryption at rest / encrypted disk; bucket server-side encryption; backups encrypted.
- Minimisation: IPs and user agents stored only as salted hashes (`HASH_SALT`); logs exclude bodies.
- Retention and erasure per §6.5; consent history retained with the interaction.
- Pakistan's personal data protection framework and university policy should be reviewed by the supervisor/Career Services before real student data is used (assumption, not legal advice).
- Demo/seed data uses fictional names; production databases never contain seed users (`seed-dev.js` refuses to run when `NODE_ENV=production`).

---

## 14. Environment, deployment and operations

### 14.1 Environment variables (names and purpose only — no values)

| Variable | Required | Purpose |
|---|---|---|
| `NODE_ENV` | ✓ | `development` / `test` / `production` |
| `PORT` | ✓ | HTTP port behind proxy |
| `APP_PUBLIC_URL` | ✓ | Public origin used in QR URLs, email links, Origin checks |
| `TRUST_PROXY_HOPS` | ✓ | Number of proxies in front (default 1) |
| `MONGODB_URI` | ✓ | Replica-set connection string |
| `FAIR_TIMEZONE` | ✓ | `Asia/Karachi` default for seeding/validation |
| `JWT_ACCESS_SECRET` | ✓ | ≥ 32 random bytes; HS256 signing |
| `JWT_ISSUER`, `JWT_AUDIENCE` | ✓ | Claim validation |
| `ACCESS_TOKEN_TTL_SECONDS` | ✓ | Default 900 |
| `REFRESH_IDLE_TTL_DAYS`, `REFRESH_ABSOLUTE_TTL_DAYS` | ✓ | Defaults 7 and 30 |
| `COOKIE_SECURE` | ✓ | `true` in production; selects `__Secure-fc_rt` vs `fc_rt` |
| `CORS_ORIGINS` | dev | Comma-separated allowed origins (Vite dev server) |
| `QR_TOKEN_SECRET` | ✓ | HMAC key for stall and gate QR tokens |
| `HASH_SALT` | ✓ | Salt for IP/user-agent hashes |
| `EMAIL_PROVIDER` | ✓ | `console` or `smtp` |
| `EMAIL_FROM` | ✓ | Sender address |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_SECURE` | if smtp | SMTP transport |
| `STORAGE_ENDPOINT`, `STORAGE_REGION`, `STORAGE_BUCKET`, `STORAGE_ACCESS_KEY_ID`, `STORAGE_SECRET_ACCESS_KEY`, `STORAGE_FORCE_PATH_STYLE` | ✓ | S3-compatible private bucket (MinIO locally) |
| `SIGNED_URL_TTL_SECONDS` | | Default 300 |
| `AI_PROVIDER` | | `none` (default) or `openai-compatible` |
| `AI_API_BASE_URL`, `AI_API_KEY`, `AI_MODEL` | if AI enabled | LLM endpoint (app-specific names; never platform-reserved variables) |
| `AI_TIMEOUT_MS`, `AI_MAX_DAILY_CALLS` | | AI limits |
| `NLP_SERVICE_URL` | Optional | Python service base URL |
| `ENABLE_DEV_ROUTES` | | `true` only locally |
| `LOG_LEVEL` | | pino level |
| `WORKER_ENABLED`, `WORKER_CONCURRENCY` | | Run worker in this process; default true / 2 |

Config is parsed by Zod at boot; a missing required variable stops the process with a clear message (values never printed).

### 14.2 Deployment

```mermaid
flowchart TB
  U["Browsers (students, recruiters, admins)"] -->|HTTPS 443| RP["Reverse proxy / platform edge (TLS, gzip, WebSocket upgrade)"]
  subgraph Host["App host (container or VM)"]
    RP --> N["Node.js 22 process: Express + Socket.IO + worker"]
    RP --> ST["Static SPA (vite build output)"]
  end
  N --> M[("MongoDB Atlas replica set (M0/M10) — or self-hosted rs")]
  N --> B[("S3 / Cloudflare R2 bucket (private)")]
  N --> E["SMTP provider"]
  N -.-> L["Optional LLM API"]
  CI["CI: lint, test, build, npm audit"] -->|image/tag| Host
  M --> BK[("Encrypted backups, 14 days")]
```

- **Local development:** `docker compose` with MongoDB single-node replica set (`--replSet rs0` + `rs.initiate()`), MinIO, Mailpit; API on `localhost:4000`; Vite dev server proxies `/api` and `/socket.io` to it, so the browser still sees one origin.
- **Production (FYP demo):** one container on a PaaS (e.g. Render/Railway/Fly.io) or a university VM with Caddy/Nginx; MongoDB Atlas; R2/S3; SMTP provider. Express serves `dist/` or the proxy serves it — either keeps a single origin. Platform choice is open (§16).
- Scaling path (**Later**): multiple instances behind sticky sessions + Socket.IO Mongo adapter; worker as a separate process (`WORKER_ENABLED=false` on web instances).

### 14.3 Observability (MVP)

- pino JSON logs with `requestId`, `userId`, `role`, route, status, latency; redaction list (§13.1).
- `/health` (liveness) and `/ready` (DB, storage, worker heartbeat within 60 s).
- Metrics (log-derived or `prom-client` **Later**): request rate/latency/error rate per route, share latency p95, `SLOT_TAKEN`/`ALREADY_SHARED` counts, socket connections, job queue depth/age, dead jobs, email failures, AI latency/cost/error/fallback rate.
- Alerts (platform or uptime checker): readiness failing, 5xx rate > 2% for 5 min, dead jobs > 0, email failures, refresh reuse spikes, QR share-rate anomalies.

### 14.4 Migrations, indexes, CI, backups

- `migrate-mongo` scripts for data changes (e.g. prototype seed import, `rejected → skipped` rename, `"HH:MM"` slots → `startsAt`).
- Indexes declared on schemas; release step runs `Model.syncIndexes()` (or `createIndexes`) before switching traffic; `autoIndex` off in production; index build checked in staging first.
- CI (GitHub Actions): install, lint, unit + integration tests (replica-set memory server), frontend `vite build`, `npm audit --omit=dev` (high severity fails), dependency update bot.
- Backups: Atlas scheduled snapshots or `mongodump` to an encrypted bucket, 14-day retention; **restore drill** before the demo and once per semester; bucket versioning for resumes.
- Rollback: previous image tag redeploy; migrations are written forward-compatible (expand → migrate → contract) so the previous version can run on the new schema.

---

## 15. Testing strategy and implementation phases

### 15.1 Tooling

Vitest (or Jest) for unit/integration; Supertest for HTTP; `mongodb-memory-server` **replica set** mode (transactions); `socket.io-client` for real-time tests; fake email/storage/AI providers. Browser E2E with Playwright is **Later**.

### 15.2 Required test cases

| Area | Cases |
|---|---|
| Auth | register generic responses (new vs existing email); domain enforcement; login order (wrong password vs unverified vs suspended); refresh rotation; reuse detection revokes family; concurrent refresh grace path; idle/absolute expiry; logout-all invalidates access via token version; password reset revokes sessions; invite accept single-use/expiry |
| Company approval | pending/rejected recruiter gets `COMPANY_PENDING`/`COMPANY_REJECTED` on every company-scoped route; approval joins socket room |
| Share rules | each check in §9.2 table produces its exact code; missing token rejected; path/QR binding mismatch; unapproved company; hidden fair; email unverified → `EMAIL_NOT_VERIFIED`; onboarding incomplete → `ONBOARDING_INCOMPLETE` |
| Concurrency | 20 parallel identical shares → 1 created, 19 `ALREADY_SHARED`; QR revoke vs share race; fair end vs share race (no share after end commit is accepted); two students accepting one slot → one `SLOT_TAKEN`; recruiter schedule vs student accept; two fairs going live at once → one `CONFLICT`; stale weights update → `CONFLICT` |
| Scoping | recruiter A cannot read/patch/export company B's interactions (404); student cannot read another student's interview; notifications only reach intended users |
| Privacy leakage | recruiter REST responses, socket payloads and CSV never contain phone, roll number, email, `studentId`, hidden CGPA or hidden links (deep key scan of payloads) |
| Matching | golden vectors V1–V7; weights sum validation; `no_active_jobs`; null arrays; snapshot immutability after weight/job edits; tie-break order |
| Status transitions | allowed/denied matrix; shortlist notifies student; review is silent |
| Resume | MIME spoofing rejected; oversize; parse failure → `failed` + retry policy; confirmation required before skills change |
| Email verification | valid token activates account without a session; expired → `TOKEN_EXPIRED` (+ email); resend supersedes earlier links → `TOKEN_SUPERSEDED`; reuse → `ALREADY_VERIFIED`; malformed → `TOKEN_INVALID`; duplicate registration never modifies the account (verified → account-exists email, unverified → fresh link); duplicate roll number → `ROLL_NO_TAKEN`; resend cooldown/3-per-hour silent limit; domain rule exact match |
| Add stall slots | numbers contiguous from current max; existing stalls/assignments/QR documents unchanged (deep compare); archived → `FAIR_READ_ONLY`; > 60 → `STALL_LIMIT`; new zone id = next free letter, duplicate label/9th zone → `ZONE_INVALID`; two concurrent additions → contiguous, no duplicates (unique index) |
| CSV | column set matches prototype; formula injection escaped |
| Real time | reconnect with `updatedSince` returns missed events; events emitted only after commit (rolled-back transaction emits nothing); revoked session disconnects socket |
| Dev routes | absent in production configuration |

### 15.3 Implementation phases

Each phase ends with passing tests and a demoable increment. The **demo spine** (from the repository plans) is the acceptance test of Phase 5–7: *admin makes fair Live → student (university email verified, onboarded) scans stall QR and explicitly shares → interaction + score snapshot created, only that company notified → recruiter sees only that candidate live → recruiter shortlists, invites/schedules → student accepts slot → admin analytics update.*

| Phase | Scope | Label | Exit criteria |
|---|---|---|---|
| 0. Foundations | `server/` skeleton, env config, error envelope, request IDs, logging, health, Mongo replica set, docker compose, CI, test harness | MVP | `/ready` green; CI runs |
| 1. Auth | User, sessions, action tokens, register/verify/login/refresh/logout/reset/invites, rate limits, Axios contract doc | MVP | §15.2 auth tests pass |
| 2. University, companies, fairs, stalls, QR | settings, company approval, jobs, fair CRUD/lifecycle/weights, participation, stalls, StallQR + gate QR, audit log | MVP | admin can prepare a fair end-to-end |
| 3. Students and matching | profiles, onboarding, privacy, bookmarks, `match-v1` + golden vectors, recommendations | MVP | recommendations match prototype vectors |
| 4. Sharing and real time | QR resolve, share transaction, interactions, recruiter candidate list/detail/status/notes, Socket.IO, notifications | MVP | demo spine steps 1–4 |
| 5. Interviews | slots, invite/schedule/now, accept/propose/decline, complete/cancel, concurrency tests | MVP | demo spine steps 5–6 |
| 6. Admin operations | student directory + resend verification, add stall slots, check-in, live monitor, analytics/reports, users, CSV exports | MVP | demo spine step 7 |
| 7. Resume pipeline | upload, storage, worker, extraction, confirmation, signed URLs | MVP | parse + confirm works on sample PDFs/DOCX |
| 8. Frontend integration | API client, auth bootstrap, replace store reads/actions, socket client, error-code UX, remove DemoPanel from prod | MVP | all routes in §8 work against the API |
| 9. Hardening | retention jobs, backups + restore drill, security review checklist, load test of share endpoint (~20/s), deployment | MVP | demo on production-like deployment |
| 10. Enhancements | LLM summaries/prep, feedback, share withdrawal, presigned uploads, Playwright, mongo adapter, `match-v2` evaluation, Python NLP service | Later / Optional | evaluation evidence where AI is involved |

---

## 16. Open decisions, risks and out of scope

### 16.1 Decisions needing supervisor / Career Services confirmation

| # | Decision | Proposed default |
|---|---|---|
| O1 | Academic verification required to share? | **Resolved:** no academic verification; university email verification only. Academic details are self-reported. |
| O2 | Hidden CGPA still scored (D15) vs renormalise | Keep scoring (prototype), disclose to student; review after first fair |
| O3 | `shareResume` default | `true`, shown on consent screen |
| O4 | Retention periods (§6.5) | As listed |
| O5 | Require gate check-in before sharing | No (Later option) |
| O6 | Hosting platform and email provider | Team choice; architecture is provider-agnostic |
| O7 | Recruiter free-mail block list strictness | Block common free-mail domains; admin can approve exceptions via review |
| O8 | Fair reopen (`ended → live`) | Not in MVP |

### 16.2 Risks

| Risk | Impact | Mitigation |
|---|---|---|
| Venue Wi-Fi/mobile data unreliable | Shares delayed | Small payloads, idempotent retries, clear error/retry UI; offline queue **Later** |
| Team unfamiliar with transactions/replica sets | Bugs in race handling | Phase 0 sets up replica set; concurrency tests early |
| Email deliverability to `uol.edu.pk` | Students cannot verify, so cannot sign in | Test early with Career Services IT (SPF/DKIM, allow-listing); resend flow; admin "resend verification email" from the directory. Admins never verify on a student's behalf. |
| Leaked QR photo used remotely | Unwanted shares (still consented) | Expiry, revocation, rate limit, optional check-in requirement |
| Score over-trust by recruiters | Unfair decisions | Breakdown always visible, decision-support labelling, no automated actions |
| Scope creep (LLM, Python service) | Missed deadline | Strict MVP/Later/Optional labels; deterministic defaults |
| Stale documentation (AGENTS.md TypeScript references) | Wrong assumptions | Update AGENTS.md separately (not part of this change) |

### 16.3 Out of scope

Super Admin; multiple universities/tenancy; payments or paid tiers; student-profile QR or recruiters scanning students; automatic shortlisting/skipping/inviting; native mobile apps; microservices, Kafka, Kubernetes; video-call hosting; calendar sync (Later); SMS/WhatsApp notifications.

**Multi-university note (future, not planned):** adding `universityId` to tenant-owned collections, compound indexes prefixed with it, and per-tenant settings would be required; the singleton `UniversitySettings` and unprefixed indexes are a deliberate MVP simplification.
