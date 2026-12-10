# FairConnect Backend Architecture

> **Status:** Proposed production backend design  
> **Frontend reviewed:** https://github.com/faiz12457/Fair-Connect-Frontend (main branch)  
> **Product:** FairConnect — University of Lahore career-fair and talent-matching platform  
> **API base path:** /api/v1  
> **Authentication:** JWT access tokens + rotating refresh tokens (no Firebase)

This document translates the existing frontend into a backend implementation plan. It distinguishes existing frontend behavior from recommended backend implementation. The reviewed repository is a browser-only prototype: it uses seeded data, localStorage, simulated async adapters, and synchronous store actions. It does not currently call a live backend.

---

## 1. Product scope and backend goals

FairConnect digitizes the career-fair journey for four roles:

1. **Students** create a verified university account, complete a reusable career profile, control privacy, discover companies and job matches, check in at fairs, share their profile with recruiters through QR-based explicit consent, track application status, and respond to interview invitations.
2. **Recruiters** register a company, wait for Career Services approval, maintain a stall profile, publish jobs, view aggregate student-pool insights, receive QR-based candidate shares, manage their hiring pipeline, schedule interviews, and invite teammates.
3. **University Admins** create and operate fairs, approve companies, assign stalls, generate and revoke stall QR codes, manage gate check-ins, configure matching weights, manage student/recruiter accounts, and view reports and operational audit logs.
4. **Super Admins** invite University Admins, review invitations, suspend/reactivate administrators, and access the platform-level audit trail.

The backend must preserve the existing frontend's critical rules:

- Student registration requires an allowed UOL email domain and successful email verification.
- No registrar or academic-record verification step is required for student activation.
- Recruiter accounts cannot use recruiter operations until their company is approved.
- A QR scan does not itself share a profile. The student must explicitly press “Share My Profile”.
- Recruiters only see candidates who explicitly shared their profiles with their own company.
- A student's phone number and roll number must never be exposed in recruiter-facing profile responses.
- CGPA and external profile links must respect the student's privacy settings and fair policy.
- AI matching is decision support. The score must never automatically reject, shortlist, or hire a student.
- Every important administrative or recruitment action should be traceable.

## 2. Technology stack

| Layer | Technology | Responsibility |
|---|---|---|
| Runtime | Node.js 22 | Backend JavaScript runtime |
| HTTP framework | Express.js | REST API, middleware, routing |
| Database | MongoDB Atlas + Mongoose | Primary application data |
| Authentication | JWT | Access and refresh tokens |
| Password hashing | bcrypt (or bcryptjs if native build support is an issue) | Secure password hash storage |
| Validation | Zod | Validate params, query strings, and request bodies |
| Real-time events | Socket.IO | Live candidate feed, monitor updates, notifications |
| Workflow automation | n8n | Email delivery, async processing, scheduled workflows |
| File storage | Private S3-compatible object storage (S3 or Cloudflare R2) | Student resumes and company assets |
| Resume processing | PDF/DOCX extraction worker, orchestrated by n8n | Extract text and suggested profile skills |
| Matching | Node.js matching service for v1 | Explainable candidate-job score |
| Logging | Pino | Structured application logs |
| Testing | Vitest/Jest + Supertest | Unit and API integration tests |
| Deployment | Render, Railway, or another Node host; MongoDB Atlas; private object storage | Production hosting |

### 2.1 Architectural style

Start with a **modular monolith**: one Express application, one MongoDB database, and clearly separated domain modules. This is easier to build, test, deploy, and debug than a collection of microservices for a university FYP and initial production deployment.

Keep domain logic independent from HTTP controllers. If resume parsing or matching becomes computationally expensive later, it can be moved behind a worker or Python service without redesigning the entire API.

### 2.2 Responsibilities by system

- **Express API:** authentication, authorization, business rules, database transactions, validation, and the authoritative state changes.
- **MongoDB:** source of truth for users, profiles, fairs, candidate interactions, bookings, notifications, and audit events.
- **JWT:** proves the identity of the request caller. It does not replace database role/status/ownership checks.
- **n8n:** performs asynchronous workflows after the application commits a business event. It does not decide who is authorized to perform an action.
- **Socket.IO:** sends authorized updates to connected clients. MongoDB remains the source of truth.
- **Object storage:** keeps files private and outside the MongoDB document store.

---

## 3. High-level system architecture

~~~text
┌──────────────────────────────────────────────────────────────┐
│ React + Vite frontend                                        │
│ Public | Student | Recruiter | University Admin | Super Admin│
│ JWT API client | Socket.IO client                             │
└───────────────────────────────┬──────────────────────────────┘
                                │ HTTPS
                  Authorization: Bearer <access-token>
                  Refresh token: HttpOnly secure cookie
                                │
                                ▼
┌──────────────────────────────────────────────────────────────┐
│ Express API — Node.js                                         │
│                                                              │
│ Router → JWT middleware → validation → RBAC/ownership         │
│        → controller → domain service → repository             │
│                                                              │
│ REST API | Socket.IO | matching | audit | outbox | uploads    │
└─────────────────┬──────────────────────┬─────────────────────┘
                  │                      │
                  ▼                      ▼
┌─────────────────────────┐   ┌────────────────────────────────┐
│ MongoDB Atlas           │   │ Private object storage         │
│ users, profiles,        │   │ resumes, parsed artifacts,     │
│ companies, jobs, fairs, │   │ company logos and assets       │
│ stalls, interactions,   │   └────────────────────────────────┘
│ interviews, audit,      │
│ notifications, sessions│
│ transactional outbox   │
└─────────────────┬───────┘
                  │ committed outbox events
                  ▼
┌──────────────────────────────────────────────────────────────┐
│ n8n workflows                                                │
│ Verification/reset email | Admin invites | Resume parsing    │
│ Notifications | Retention cleanup | Operational alerts       │
└──────────────────────────────────────────────────────────────┘

JWT signing keys: backend secret manager / environment
Refresh sessions: MongoDB, hashed token values, rotation and revocation
Socket.IO: server-authorized rooms and event delivery
~~~

### 3.1 Trust boundaries

- Treat the browser, request body, query string, and URL parameters as untrusted.
- Never accept a user role, student ID, company ID, or admin privilege from the client as proof of authority.
- JWT verifies the caller's identity; the database provides current role, status, and ownership.
- n8n receives the minimum event payload needed for its task. It must not be able to make arbitrary privileged API calls.
- Object-storage objects are private by default. The API creates short-lived signed URLs after checking file ownership and authorization.

---

## 4. Suggested backend repository structure

Create a separate repository named fair-connect-backend.

~~~text
fair-connect-backend/
├── src/
│   ├── app.js
│   ├── server.js
│   ├── config/
│   │   ├── env.js
│   │   ├── database.js
│   │   ├── jwt.js
│   │   ├── storage.js
│   │   └── socket.js
│   ├── middleware/
│   │   ├── authenticate.js
│   │   ├── requireVerifiedEmail.js
│   │   ├── requireActiveUser.js
│   │   ├── requireRole.js
│   │   ├── requireApprovedCompany.js
│   │   ├── validate.js
│   │   ├── rateLimit.js
│   │   ├── errorHandler.js
│   │   └── notFound.js
│   ├── modules/
│   │   ├── auth/
│   │   ├── users/
│   │   ├── students/
│   │   ├── companies/
│   │   ├── jobs/
│   │   ├── fairs/
│   │   ├── stalls/
│   │   ├── qr/
│   │   ├── checkins/
│   │   ├── matching/
│   │   ├── interactions/
│   │   ├── interviews/
│   │   ├── notifications/
│   │   ├── analytics/
│   │   ├── university/
│   │   ├── audit/
│   │   └── superAdmin/
│   ├── integrations/
│   │   ├── n8n/
│   │   ├── email/
│   │   ├── objectStorage/
│   │   └── resumeParser/
│   ├── jobs/
│   │   ├── outboxWorker.js
│   │   └── retentionWorker.js
│   ├── utils/
│   │   ├── ApiError.js
│   │   ├── asyncHandler.js
│   │   ├── pagination.js
│   │   └── ids.js
│   └── routes/
│       └── v1.js
├── tests/
│   ├── unit/
│   ├── integration/
│   └── fixtures/
├── scripts/
│   ├── bootstrapSuperAdmin.js
│   └── seedDevelopment.js
├── .env.example
├── package.json
└── README.md
~~~

A typical domain module should contain:

- model.js — Mongoose schema.
- routes.js — Express route definitions.
- controller.js — HTTP request/response handling only.
- service.js — business rules and database transactions.
- validation.js — Zod schemas for that module.
- serializer.js — safe response objects for the relevant role.

Do not put database queries, matching rules, or permission logic directly inside React pages or Express route callbacks.

---

## 5. Authentication: JWT access and refresh tokens

**There is no Firebase dependency in this architecture.** The backend owns account registration, password verification, JWT creation, email verification, password reset, and session revocation.

### 5.1 Token strategy

Use two tokens with different lifetimes and storage rules:

| Token | Suggested lifetime | Storage | Purpose |
|---|---:|---|---|
| Access JWT | 10–15 minutes | Frontend memory (recommended) | Authorizes API requests |
| Refresh token | 7–30 days, according to remember-me policy | HttpOnly, Secure cookie | Obtains a new access/refresh pair |

The refresh token should be a cryptographically random opaque value, not a long-lived JWT that cannot be individually revoked. Store only its SHA-256 hash in MongoDB. Rotate it after every successful refresh.

The access JWT should be signed with a server-side secret or private key and should contain only minimal claims:

~~~json
{
  "sub": "user-object-id",
  "role": "student",
  "tokenVersion": 3,
  "type": "access",
  "iat": 1796900000,
  "exp": 1796900900
}
~~~

Do not put a student's CGPA, resume, phone number, roll number, or full profile inside a JWT. JWT payloads are signed, not encrypted.

### 5.2 Login flow

1. Frontend sends email and password to POST /api/v1/auth/login.
2. API normalizes the email and looks up the user.
3. API compares the supplied password against the stored bcrypt hash.
4. If the account is unverified, return a verification-required response without issuing a session.
5. If the account is suspended or disabled, reject the login.
6. If the company belongs to a recruiter and is rejected, suspended, or otherwise blocked, apply the appropriate recruiter access gate.
7. On successful authentication, create a refresh-session record and issue an access JWT plus refresh cookie.
8. Return a safe user summary including role and the relevant studentId or companyId.
9. Frontend redirects to the role's home route.

Never return a password hash or raw refresh token in the JSON response. Never log passwords or token values.

### 5.3 Refresh-token rotation

POST /api/v1/auth/refresh reads the refresh cookie and:

1. Hashes the presented token and finds the matching active session.
2. Checks expiry, revocation, user status, and session/token version.
3. Generates a new random refresh token and a new access JWT.
4. Replaces the stored token hash atomically.
5. Sets the new refresh cookie.
6. Returns the new access token.

If a token that has already been rotated is presented again, treat it as possible refresh-token reuse: revoke the affected token family/session, record a security event, and require sign-in again. Refresh must be atomic so parallel refresh requests cannot both succeed.

### 5.4 Logout and account suspension

- POST /api/v1/auth/logout revokes the current refresh session and clears the cookie.
- POST /api/v1/auth/logout-all revokes all refresh sessions for the current user.
- On suspension, set the database status to suspended, increment tokenVersion, revoke all refresh sessions, and disconnect active Socket.IO sockets.
- The access-token middleware must check current user status and tokenVersion. A valid, unexpired JWT must not preserve access for a suspended account.

### 5.5 Password and account rules

- Hash passwords with bcrypt using a configurable work factor (start at 12 and benchmark the production host).
- Never store plaintext passwords.
- Enforce a minimum of 8 characters for student and recruiter accounts, matching the current frontend registration schema.
- Enforce at least 12 characters for Super Admin-created University Admin accounts, matching the current admin invitation acceptance rules.
- Use generic login and reset responses to reduce account enumeration.
- Rate-limit login, registration, refresh, verification resend, and password-reset endpoints.
- Consider login lockout/backoff and suspicious-login audit events; do not permanently lock an account based only on unauthenticated attempts.

### 5.6 Email verification

Recommended data flow:

1. Create the user with emailVerifiedAt = null.
2. Generate a random, high-entropy verification token.
3. Store only its SHA-256 hash, user ID, purpose, creation time, and expiry.
4. Add an email-verification event to the transactional outbox.
5. n8n sends the email with the raw token link.
6. User opens the link; frontend submits the token to POST /api/v1/auth/verify-email.
7. API hashes the submitted token, checks expiry and one-time use, marks it consumed, and sets emailVerifiedAt.
8. Return success; do not automatically log the user in.

Recommended token validity: 24 hours. Match the current UI's 60-second resend cooldown and the current store's limit of three verification sends per hour per account. Enforce both on the server, not just in sessionStorage.

### 5.7 Password reset

- POST /api/v1/auth/forgot-password always returns a generic accepted response.
- Generate a one-time, hashed reset token with a short expiry (for example 30–60 minutes).
- Deliver the reset link through n8n.
- POST /api/v1/auth/reset-password validates the token and new password, consumes the token, updates the bcrypt hash, increments tokenVersion, and revokes all existing refresh sessions.
- Do not reveal whether an email exists in the system.

### 5.8 Cookie and CORS configuration

The refresh cookie should use HttpOnly and Secure. Use SameSite=Lax when frontend and API are same-site; if deployed on different sites, SameSite=None requires Secure and strict credentialed CORS configuration. Set an explicit allowed-origin list, never wildcard origins when credentials are enabled.

Protect cookie-authenticated refresh/logout routes against CSRF using Origin/Referer validation and an appropriate CSRF strategy. The access-token API should use the Authorization header.

Recommended frontend approach: keep the access token in memory and use a single refresh-on-401 flow. Avoid localStorage for long-lived credentials. If the existing frontend integration requires access tokens in localStorage, document that as a security compromise and prefer changing the API client to in-memory storage.

---

## 6. Authorization and role rules

### 6.1 Server-side middleware

- authenticate — verifies the access JWT, loads the current user, and checks tokenVersion and status.
- requireVerifiedEmail — blocks unverified users from protected product workflows.
- requireActiveUser — denies suspended/disabled users.
- requireRole(...roles) — role-level permission.
- requireApprovedCompany — recruiter must be connected to an approved company.
- Ownership checks in services — verify that the requested student, company, job, interaction, slot, fair, or interview belongs to the caller's permitted scope.

React route guards are only a user-experience layer. Every protected API endpoint must enforce authorization independently.

### 6.2 Permission summary

| Capability | Student | Recruiter | University Admin | Super Admin |
|---|---:|---:|---:|---:|
| Edit own profile and privacy | Yes | No | No | No |
| Browse approved companies/jobs | Yes | Yes | Yes | Read |
| Share own profile | Yes | No | No | No |
| View a company's shared candidates | No | Own company only | No | No |
| Change candidate pipeline | No | Own company only | No | No |
| Manage own company's jobs/team | No | Own company only | No | No |
| Manage fairs | No | No | Yes | Read/platform governance |
| Approve/reject companies | No | No | Yes | No |
| Assign stalls and manage QR | No | No | Yes | No |
| Suspend students/recruiters | No | No | Yes | No |
| Manage University Admin accounts | No | No | No | Yes |
| Read operational audit | No | No | Operations subset | Full authorized audit |

### 6.3 Multi-tenant boundary

The first deployment is for UOL, but every university-owned record should carry universityId (or be scoped through a tenant context). This avoids redesigning all collections if FairConnect is used by another university later.

For the initial single-university deployment, one UOL tenant can be seeded and resolved by the API. Do not let callers select an arbitrary tenant ID without authorization.

---

## 7. MongoDB collections and schemas

The existing frontend seed state includes users, students, companies, jobs, fairs, stalls, slots, interactions, interviews, notifications, check-ins, email tokens/outbox, audit, and admin invitations. Use dedicated collections for these domains instead of one large embedded application-state object.

Use MongoDB ObjectIds internally. The API serializer can expose identifiers as string fields named id to reduce changes to current React components.

### 7.1 users

Stores authentication identity and application authorization; does not store student profile data or company details.

~~~json
{
  "_id": "ObjectId",
  "universityId": "ObjectId",
  "name": "Person Name",
  "email": "person@uol.edu.pk",
  "emailNormalized": "person@uol.edu.pk",
  "passwordHash": "bcrypt-hash",
  "role": "student | recruiter | admin | super_admin",
  "status": "active | suspended | invited",
  "studentId": "ObjectId or null",
  "companyId": "ObjectId or null",
  "emailVerifiedAt": "Date or null",
  "tokenVersion": 1,
  "createdVia": "self_registration | admin_invitation | bootstrap",
  "lastLoginAt": "Date or null",
  "createdAt": "Date",
  "updatedAt": "Date"
}
~~~

Indexes:
- Unique emailNormalized.
- Unique sparse firebaseUid is not applicable; no Firebase identity is used.
- Index universityId + role + status.
- Validate that role-specific linkage is consistent: student users link to a student profile; recruiter users link to a company.

### 7.2 refreshSessions

One document per refresh-token session/device.

~~~json
{
  "_id": "ObjectId",
  "userId": "ObjectId",
  "tokenHash": "sha256-hash",
  "familyId": "UUID",
  "createdAt": "Date",
  "expiresAt": "Date",
  "lastUsedAt": "Date",
  "revokedAt": "Date or null",
  "replacedBySessionId": "ObjectId or null",
  "userAgent": "sanitized user-agent",
  "ipHash": "optional privacy-preserving IP fingerprint"
}
~~~

Indexes: unique tokenHash, userId + revokedAt, TTL on expiresAt with application-side expiry checks retained. Store only the hash of the refresh token.

### 7.3 emailTokens

Stores hashed email-verification and password-reset tokens.

Fields: userId, tokenHash, purpose, createdAt, expiresAt, consumedAt, supersededAt. Index tokenHash unique; TTL on expiresAt. A consumed or superseded token must never be accepted again.

### 7.4 studentProfiles

~~~json
{
  "_id": "ObjectId",
  "universityId": "ObjectId",
  "userId": "ObjectId",
  "name": "Student Name",
  "email": "student@student.uol.edu.pk",
  "phone": "+92...",
  "rollNo": "BSCS-F21-118",
  "department": "BSCS",
  "batch": "Fall 2021",
  "semester": 8,
  "cgpa": 3.4,
  "skills": ["React", "Node.js", "MongoDB"],
  "fyp": {
    "title": "Project title",
    "abstract": "Project summary",
    "stack": ["React", "Express"],
    "supervisor": "Supervisor name"
  },
  "certifications": ["Certification"],
  "links": {
    "github": "https://github.com/example",
    "linkedin": "https://linkedin.com/in/example",
    "portfolio": ""
  },
  "resume": {
    "storageKey": "private/object/key",
    "fileName": "Resume.pdf",
    "mimeType": "application/pdf",
    "sizeBytes": 123456,
    "uploadedAt": "Date",
    "parseStatus": "pending | processing | completed | failed",
    "extractedSkills": []
  },
  "bio": "Short profile summary",
  "privacy": {
    "showCgpa": true,
    "showLinks": true,
    "hiddenFairs": ["ObjectId"]
  },
  "bookmarks": ["company ObjectIds"],
  "onboarded": true,
  "createdAt": "Date",
  "updatedAt": "Date"
}
~~~

Validation:
- CGPA is numeric from 0.00 to 4.00.
- Semester is integer 1–12.
- Onboarding requires at least three skills, consistent with the current onboarding schema.
- Phone is optional and private.
- Never return phone or rollNo in a recruiter response, even when the student has made other fields visible.
- Store resume object metadata and storageKey, not the file itself.

### 7.5 companies

Fields: universityId, name, industry, city, website, about, brand/color metadata, size, perks, status, rejectReason, submittedAt, reviewedAt, reviewedBy, createdAt, updatedAt.

Company status:
- pending — awaiting Career Services review.
- approved — recruiter portal and participating-company features can be used.
- rejected — blocked from recruiter operations until an admin-approved correction/resubmission flow is implemented.
- suspended — company access blocked by administrative decision.

Recruiter user records reference companyId. The company must be approved before recruiter routes that expose candidates, jobs, analytics, or stall controls are available.

### 7.6 jobs

Fields: universityId, companyId, title, type, skills[], minCgpa, departments[], description, certifications[], capacity, location, status, createdAt, updatedAt.

Status: active or paused. Only active jobs participate in candidate matching. Validate minCgpa between 0 and 4, require at least one skill and department, and require a meaningful description.

Indexes: companyId + status; universityId + status; text/search index on title, description, skills, and departments as appropriate.

### 7.7 fairs

Fields: universityId, name, date, startTime, endTime, venue, description, registrationOpen, registrationClose, status, policy, weights, companyIds, stallCount, zones[], createdBy, createdAt, updatedAt.

Fair status lifecycle:
- upcoming → live → ended → archived.
- The service must validate allowed transitions and prevent accidental reopening of an archived fair.
- On transition to live, enqueue student and participating-company notifications.
- Archive should be a controlled final state.

Policy currently represented by the frontend includes allowCgpaHiding, shareLinks, and retentionDays. Keep the policy configurable per fair.

Default matching weights from the frontend: skills 40, CGPA 20, FYP 25, certifications 15. Weight sum must equal 100.

### 7.8 stalls

One stall slot per fair and number.

Fields: universityId, fairId, number, zone, companyId (nullable), qrStatus, qrTokenHash, qrGeneratedAt, qrRevokedAt, createdAt, updatedAt.

Rules:
- Unique index fairId + number.
- A company may have at most one active stall per fair (use a partial unique index on fairId + companyId where companyId is not null, or validate inside a transaction).
- Assigning/reassigning a company invalidates the previous QR.
- QR lifecycle: none → active → revoked; regeneration issues a new random token and invalidates the prior token.
- Current UI limits a fair to 4–60 stalls and up to 8 zones labelled A–H.
- Adding stall slots must append new numbers and must not alter existing assignments or QR status.

### 7.9 checkins

Fields: universityId, fairId, studentId, checkedInAt, checkedInBy (nullable for student self-check-in), method (student_qr | admin_manual), createdAt.

Unique index fairId + studentId prevents duplicate attendance. Check-in is permitted only for an upcoming or live fair according to its configured check-in window.

### 7.10 interactions

An interaction means a student intentionally shared a profile with one company at one fair.

~~~json
{
  "_id": "ObjectId",
  "universityId": "ObjectId",
  "studentId": "ObjectId",
  "companyId": "ObjectId",
  "fairId": "ObjectId",
  "jobId": "ObjectId or null",
  "score": 82,
  "breakdown": {
    "skills": 90,
    "cgpa": 100,
    "fyp": 70,
    "certs": 60
  },
  "matchedSkills": ["React", "Node.js"],
  "missingSkills": ["Docker"],
  "weights": {
    "skills": 40,
    "cgpa": 20,
    "fyp": 25,
    "certs": 15
  },
  "status": "pending",
  "consent": {
    "acceptedAt": "Date",
    "policyVersion": "v1"
  },
  "sharedProfileSnapshot": {
    "name": "Student Name",
    "department": "BSCS",
    "batch": "Fall 2021",
    "cgpa": 3.4,
    "skills": ["React"],
    "fyp": {},
    "certifications": [],
    "links": {},
    "resumeAssetId": "ObjectId or null"
  },
  "createdAt": "Date",
  "history": [
    { "status": "pending", "at": "Date", "by": "ObjectId or null" }
  ],
  "notes": []
}
~~~

Important rules:
- Unique index studentId + companyId + fairId prevents duplicate sharing.
- Student identity comes from the authenticated request, never from the QR body or request parameter.
- The shared profile snapshot records exactly what was disclosed at that moment. It must not include phone or roll number.
- CGPA is omitted or redacted when student privacy is off or fair policy forbids disclosure.
- Links are omitted when student privacy is off or fair policy forbids sharing links.
- If the student later edits their profile, historical recruiter interactions retain the snapshot that was consented to.
- Keep match score, breakdown, matched/missing skills, and weights as a snapshot so later job or weight edits do not rewrite history.
- The score is advisory and must not automatically change interaction status.

Suggested status lifecycle:
pending → reviewed → shortlisted → interview_invited → interview_scheduled → interview_completed
Alternative terminal state: rejected.
If the frontend allows skipped candidates, represent skipped as a separate status or decision field and document its reporting behavior; do not silently map it to rejected.

### 7.11 interviewSlots

Fields: universityId, fairId, companyId, time, startAt, endAt, location, mode, status, bookedInterviewId, createdAt, updatedAt.

Use UTC timestamps as the canonical persisted values. Display timezone-aware time in the frontend. The current prototype stores simple time strings; the production API should store a real date/time and timezone.

### 7.12 interviews

Fields: universityId, interactionId, studentId, companyId, fairId, offeredSlotIds[], slotId, status, mode (in-person | online), message, proposedTime, notes, createdAt, updatedAt, completedAt.

Statuses: invited, scheduled, completed, declined, cancelled.

Rules:
- A recruiter can only create or update interviews for interactions owned by their company.
- Students can only view and respond to their own invitations.
- Booking a slot must be atomic: two users must never book the same slot.
- If a student declines or an interview is cancelled, release the booked slot.
- Student slot confirmation updates the interview and interaction status in one transaction.
- Store private recruiter notes separately from student-visible messages if visibility requirements differ.

### 7.13 notifications

Fields: universityId, recipientType, recipientId, title, body, link, kind, readAt, createdAt, relatedEntityType, relatedEntityId.

Recipient types: user, company, university_admin, super_admin. The current frontend uses keys such as student:<id>, company:<id>, admin, and super_admin; the backend should use typed IDs and serialize to the existing UI shape where necessary.

Notifications should be created through domain services/outbox events. Add a paginated list endpoint and mark-read endpoints. Never trust a recipient identifier supplied by the browser when deciding whose notifications to return.

### 7.14 adminInvitations

Fields: universityId, email, emailNormalized, name, tokenHash, status, expiresAt, invitedBy, createdAt, lastSentAt, resendCount, resentAt[], delivery status/attempt metadata, acceptedAt, acceptedUserId, revokedAt, revokedBy, revokeReason.

Rules taken from the current Super Admin feature:
- Only Super Admin may invite University Admins.
- Only UOL staff domain @uol.edu.pk is currently allowed for University Admin accounts.
- Invitation token is random, high entropy, single-use, and only its SHA-256 hash is stored.
- Invitation expires after 72 hours.
- Resend cooldown is 60 seconds.
- Maximum five resends in a rolling 24-hour window.
- Resend invalidates the previous token and creates a new expiry.
- Acceptance sets role to admin on the server; the caller cannot choose a role.
- An invitation cannot be accepted if revoked, expired, already accepted, or the email already belongs to an account.
- Require at least 12 characters for the new admin password.

### 7.15 auditLogs

Append-only collection. Fields: universityId, actorUserId, actorRole, actionCode, actionLabel, category (admin_management | auth | operations | security), outcome (success | failure), targetType, targetId, targetLabel, reason, details (allowlisted metadata only), ipHash, userAgent, createdAt.

Never store passwords, raw JWTs, refresh tokens, invitation tokens, full resume contents, or other secrets in audit details. The API must not expose an update/delete endpoint for audit rows. Only the audit service and trusted migration tooling should insert records.

### 7.16 outboxEvents

Fields: eventType, aggregateType, aggregateId, payload (minimal), status (pending | processing | delivered | failed), attempts, availableAt, lockedAt, deliveredAt, lastError, createdAt.

The outbox solves a key reliability problem: the API must not commit a database change and then silently lose the email/notification event if the process crashes.

---

## 8. Matching engine

The existing implementation is in src/lib/match.js and currently acts as a deterministic stand-in for a future AI service. Reuse and test its logic on the backend for v1 so the frontend's expected score is preserved.

### 8.1 Default weights

| Factor | Default weight |
|---|---:|
| Skills overlap | 40% |
| CGPA | 20% |
| FYP relevance | 25% |
| Certifications | 15% |
| **Total** | **100%** |

The weights are configurable per fair. Validate that every weight is non-negative and the sum equals 100.

### 8.2 Calculation

For each active company job:

1. **Skills:** normalize aliases (for example JS → JavaScript, React.js → React, Node → Node.js) and calculate matched required skills divided by unique required skills.
2. **CGPA:** if the job has a minimum CGPA, calculate min(student.cgpa / job.minCgpa, 1); otherwise use 1.
3. **FYP:** tokenize the student's FYP title, abstract, and stack; compare against job title, description, and skills; normalize aliases and remove stop words. Convert overlap into a bounded score using a documented denominator.
4. **Certifications:** compare the student's certifications against job-specific certification requirements. If no specific certifications are listed, use a bounded measure of the student's certification count, matching the current frontend algorithm.
5. Multiply each factor's normalized score by its fair weight, sum the results, and round to an integer percentage.
6. Preserve the frontend's score cap of 99 in v1 for compatibility, or explicitly version the scoring algorithm before changing that behavior.
7. Return breakdown, matchedSkills, missingSkills, jobId, and score.

The best active job match for that company is stored on the interaction. If the company has no active jobs, the interaction can still be created with score 0, an empty skill breakdown, and no jobId.

### 8.3 Explainability and governance

- Store scoring algorithm version, weights, and factor-level breakdown with each interaction.
- Never use the matching score as the sole basis for an employment decision.
- Do not automatically reject or shortlist candidates.
- Avoid using sensitive personal attributes in the score.
- Keep matching configuration changes in the audit log.
- Build unit tests that compare backend outputs to representative frontend cases before replacing the demo adapter.

### 8.4 Future AI extension

After the deterministic service is stable, an optional Python/FastAPI worker can be introduced for richer resume extraction or semantic FYP/job similarity. The API should continue to own the interaction, consent, authorization, and pipeline state. The AI worker returns suggestions and evidence, not hiring decisions.

---

## 9. QR-based profile sharing and student consent

This workflow is the core FairConnect differentiator. The public scan page in the existing frontend is /c/:companyId/:fairId with QR token query parameter t.

### 9.1 QR generation

When an admin generates a stall QR:

1. Confirm the fair and stall exist.
2. Confirm the stall has an assigned, approved participating company.
3. Generate a cryptographically secure random token (at least 32 random bytes).
4. Store only SHA-256(token) in the stall record.
5. Build the URL using companyId, fairId, and raw token.
6. Return the QR URL to the authorized admin/recruiter display response.
7. On regeneration, invalidate the old token before activating the new one.
8. On revoke, set the QR state to revoked and clear/invalidate its token hash.

The raw token should be shown only where needed to render or print the current QR. Do not log it.

### 9.2 Scan and consent flow

~~~text
Student scans company QR
          │
          ▼
Open /c/:companyId/:fairId?t=<qr-token>
          │
          ▼
GET /api/v1/qr/stalls/resolve
          │
          ├── invalid/revoked/expired token → error screen
          ├── wrong fair/company → error screen
          ├── not signed in → sign-in then return to consent
          ├── not verified/onboarded → explain required step
          ├── fair not live → explain fair state
          ├── hidden this fair → privacy explanation
          └── valid → display company + exact share preview
                              │
                              ▼
                    Student presses Share My Profile
                              │
                              ▼
               POST /api/v1/interactions/share
                              │
                              ▼
           API revalidates everything in a transaction
                              │
                              ▼
       Create interaction + immutable profile snapshot
       + match breakdown + outbox/notification event
                              │
                              ▼
              Confirmation page and live recruiter feed
~~~

### 9.3 Server-side checks at share time

The API must re-check, at the instant of the POST:

- Current user is an active, verified student.
- Student profile is onboarded.
- Company is approved and participates in this fair.
- Fair is live.
- Stall belongs to that company and fair.
- QR token hash matches the currently active token.
- Student has not hidden their profile from this fair.
- No interaction already exists for this student + company + fair.
- The fair's privacy policy permits the fields being shared.

Do not trust a prior GET/resolve response: the QR could be revoked or the fair could end between page render and submission.

### 9.4 Idempotency

Use the unique studentId + companyId + fairId index to prevent duplicate sharing. Accept an optional Idempotency-Key header for safe retries. If the same request is retried, return the existing interaction where appropriate rather than creating another.

### 9.5 Data exposed to the recruiter

The recruiter-facing interaction serializer must explicitly allowlist:
- Student name.
- Department, batch, and semester where the current UI requires them.
- CGPA only when privacy and fair policy allow it.
- Skills, FYP details, and certifications.
- GitHub/LinkedIn/portfolio links only when privacy and fair policy allow them.
- Resume access through a short-lived authorized download URL if the student consented to share it.

Never include phone number, roll number, authentication email token, password hash, refresh sessions, private notes from another company, other company interactions, or a student's complete account record.

---

## 10. Resume upload and parsing

The current ResumeUploader simulates parsing and uses a fixed sample skill list. The backend must replace this with real file handling.

### 10.1 Upload flow

1. Student requests POST /api/v1/students/me/resume/upload-url with file metadata.
2. API validates file extension, MIME type, size limit, account ownership, and allowed file types.
3. API generates a random private object key and short-lived signed upload URL.
4. Browser uploads directly to private object storage.
5. Browser calls POST /api/v1/students/me/resume/complete with the upload reference.
6. API verifies the uploaded object exists and metadata matches the allowed constraints.
7. API saves resume metadata and enqueues a resume.parse.requested event.
8. n8n triggers the parser workflow (or a dedicated worker), extracts text, and proposes structured skills.
9. Parser result is validated and stored as pending student suggestions.
10. Student reviews and confirms suggested skills before the profile is updated.

### 10.2 File safety

- Start with PDF and DOC/DOCX only, matching the frontend's intended uploader.
- Enforce a configurable size limit (for example 5–10 MB).
- Validate MIME type and file signature; do not rely on filename extension alone.
- Scan uploads for malware where available.
- Keep resumes private and use short-lived signed download links.
- Avoid sending full resume files to unrelated n8n workflows or logging extracted personal data.
- Make parser failures visible and retryable; never fabricate extraction results.

---

## 11. n8n workflow architecture

n8n is an automation/orchestration layer, not the primary business API and not a replacement for Express services.

### 11.1 Event pattern

Use the transactional outbox:

1. Express validates and commits a business operation plus an outbox event in the same MongoDB transaction.
2. A small backend worker claims pending outbox records with a lock/lease and idempotency key.
3. Worker sends a signed event to a dedicated n8n webhook.
4. n8n performs its workflow.
5. n8n acknowledges completion or reports a retryable/final error.
6. Worker marks the outbox item delivered or schedules retry with exponential backoff.
7. Dead-letter/failed events are visible to administrators/operators.

Do not make a user's request depend on the entire n8n workflow finishing, unless the response genuinely requires the workflow output.

### 11.2 Recommended workflows

| Workflow | Trigger | Actions |
|---|---|---|
| Student email verification | user.registered | Send verification email |
| Verification resend | auth.verification.requested | Enforce API-issued request and send new link |
| Password reset | auth.password_reset.requested | Send reset link |
| Recruiter/company submitted | company.submitted | Notify Career Services |
| Company approved/rejected | company.reviewed | Notify recruiter |
| Fair goes live | fair.status_changed | Notify participating students and companies |
| Candidate shared | interaction.created | Notify relevant recruiter team and publish event |
| Candidate shortlisted | interaction.status_changed | Notify student |
| Interview invitation | interview.invited | Notify student with offered slots |
| Interview response | interview.scheduled/declined | Notify company and student |
| Resume parsing | resume.parse.requested | Extract document text and candidate skill suggestions |
| Retention cleanup | scheduled | Delete or anonymize expired fair data/files based on policy |
| Delivery failure alert | workflow.failed | Alert authorized operations staff |

### 11.3 Security for n8n

- Use a secret header or HMAC signature for all inbound webhooks.
- Give each workflow a narrow purpose and minimal payload.
- Do not expose unauthenticated workflows that can update users, roles, statuses, or candidate records.
- Do not put database admin credentials in workflow nodes if a scoped API action can do the job.
- Make workflows idempotent using event ID.
- Keep workflow credentials in n8n's credential store, not in exported workflow JSON or source control.
- Do not place passwords, raw JWTs, or refresh tokens in webhook payloads.

---

## 12. Real-time events with Socket.IO

The current frontend uses local store synchronization/BroadcastChannel for demo behavior. That does not synchronize different users/devices. Use Socket.IO for multi-user updates.

### 12.1 Authentication

Authenticate the Socket.IO connection using the access JWT. Apply the same account status, tokenVersion, role, and verified-email checks as the HTTP API.

### 12.2 Rooms

Suggested server-controlled rooms:

- user:<userId>
- company:<companyId>
- fair:<fairId>
- university:<universityId>
- admins:<universityId>
- super-admins (platform-level, tightly restricted)

Never allow a browser to join an arbitrary room just by submitting its name. The server derives authorized rooms from the authenticated user and database relationships.

### 12.3 Events

| Event | Authorized recipients | Payload |
|---|---|---|
| interaction.created | Relevant company recruiter team | interactionId, companyId, fairId, score, createdAt |
| interaction.updated | Owning company team + owning student | interactionId, status, history entry |
| checkin.created | Fair administrators and fair monitor | fairId, aggregate count, timestamp |
| interview.invited | Student and company team | interviewId, interactionId, status |
| interview.updated | Student and company team | interviewId, status, slot summary |
| notification.created | Specific user | notification summary |
| fair.status_changed | Participating fair users | fairId, status |
| company.status_changed | Company team and authorized admins | companyId, status |

Avoid sending full student profile objects in live events. The client can fetch the authorized resource through REST. Use event IDs and timestamps so clients can ignore duplicate or stale events.

---

## 13. REST API design

All endpoints use JSON except file transfer to object storage. Base path: /api/v1. Use consistent pagination, validation, and error responses.

### 13.1 Response convention

Success:

~~~json
{
  "success": true,
  "data": {},
  "meta": {}
}
~~~

Error:

~~~json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Please correct the highlighted fields.",
    "fieldErrors": {
      "email": "Enter a valid email address."
    },
    "requestId": "request-id"
  }
}
~~~

Use standard HTTP status codes:
- 200 — successful read/update.
- 201 — created.
- 202 — accepted for asynchronous processing.
- 204 — successful action with no response body, where suitable.
- 400 — malformed request.
- 401 — missing or invalid authentication.
- 403 — authenticated but forbidden.
- 404 — resource not found or not visible to the caller.
- 409 — duplicate or conflicting state (e.g. slot already booked).
- 422 — valid JSON but invalid domain input.
- 429 — rate limited.
- 500 — unexpected server error.

Do not leak internal stack traces or database details to the client.

### 13.2 Public and authentication routes

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| POST | /auth/register/student | Public | Create student account/profile |
| POST | /auth/register/recruiter | Public | Create recruiter and pending company |
| POST | /auth/login | Public | Authenticate and issue JWT/cookie |
| POST | /auth/refresh | Refresh cookie | Rotate refresh session and issue access token |
| POST | /auth/logout | Authenticated | Revoke current refresh session |
| POST | /auth/logout-all | Authenticated | Revoke all user sessions |
| POST | /auth/verify-email | Public token | Consume email verification token |
| POST | /auth/verify-email/resend | Public | Request another verification email |
| POST | /auth/forgot-password | Public | Request password-reset email |
| POST | /auth/reset-password | Public token | Reset password and revoke sessions |
| GET | /auth/me | Authenticated | Current user and role summary |
| POST | /auth/invites/inspect | Public token | Inspect admin invitation |
| POST | /auth/invites/accept | Public token | Accept admin invitation |

These routes align with the planned API paths already documented in src/lib/authApi.js, with login, refresh, logout, password reset, and current-user endpoints added for the complete JWT implementation.

### 13.3 Student routes

| Method | Endpoint | Purpose |
|---|---|---|
| GET | /students/me | Own profile |
| PATCH | /students/me | Update profile |
| POST | /students/me/onboarding | Complete onboarding |
| GET | /students/me/profile-preview | Safe preview of what recruiters can see |
| PATCH | /students/me/privacy | Update showCgpa, showLinks, hiddenFairs |
| POST | /students/me/bookmarks/:companyId | Add bookmark |
| DELETE | /students/me/bookmarks/:companyId | Remove bookmark |
| POST | /students/me/resume/upload-url | Create signed upload URL |
| POST | /students/me/resume/complete | Confirm uploaded file and enqueue parsing |
| DELETE | /students/me/resume | Remove resume |
| GET | /students/me/companies | Approved participating companies |
| GET | /students/me/companies/:companyId | Company details and public jobs |
| GET | /students/me/suggestions | Ranked company/job suggestions |
| GET | /students/me/activity | Own interactions |
| GET | /students/me/interviews | Own interview invitations |
| POST | /students/me/interviews/:id/respond | Confirm offered slot |
| POST | /students/me/interviews/:id/propose-time | Propose another time |
| POST | /students/me/interviews/:id/decline | Decline invitation |
| GET | /students/me/feedback/:fairId | Post-fair skill-gap feedback |

### 13.4 QR, share, and check-in routes

| Method | Endpoint | Purpose |
|---|---|---|
| GET | /qr/stalls/resolve | Validate stall QR and return consent-page context |
| POST | /interactions/share | Student explicitly consents and creates interaction |
| GET | /fairs/:fairId/checkin-info | Public/check-in page context |
| POST | /fairs/:fairId/checkins | Student self-check-in |
| POST | /admin/fairs/:fairId/checkins/manual | Admin manually checks in a student |

The share endpoint must derive studentId from the authenticated user, not the request body.

### 13.5 Recruiter routes

All require recruiter role and an approved company.

| Method | Endpoint | Purpose |
|---|---|---|
| GET | /recruiter/company | Own company profile |
| PATCH | /recruiter/company | Update company profile |
| GET | /recruiter/stall | Own current-fair stall and QR status |
| GET | /recruiter/jobs | Own company jobs |
| POST | /recruiter/jobs | Create job |
| PATCH | /recruiter/jobs/:id | Update job |
| DELETE | /recruiter/jobs/:id | Delete/archive job |
| PATCH | /recruiter/jobs/:id/status | Pause/activate job |
| GET | /recruiter/pool-stats | Aggregate-only student-pool insights |
| GET | /recruiter/candidates | Own company's shared candidates, filters and pagination |
| GET | /recruiter/candidates/:interactionId | Candidate details authorized for this company |
| PATCH | /recruiter/interactions/:id/status | Update candidate pipeline |
| POST | /recruiter/interactions/bulk-status | Bulk shortlist/skip operations |
| POST | /recruiter/interactions/:id/notes | Add private company note |
| GET | /recruiter/interviews | Own company's interview agenda |
| POST | /recruiter/interviews/invite | Invite candidate with offered slots |
| POST | /recruiter/interviews/schedule | Directly book a slot |
| PATCH | /recruiter/interviews/:id | Update interview or notes |
| POST | /recruiter/interviews/:id/complete | Mark interview completed |
| POST | /recruiter/slots | Add interview time slot |
| DELETE | /recruiter/slots/:id | Remove an unbooked slot |
| GET | /recruiter/team | Company team |
| POST | /recruiter/team/invitations | Invite teammate |
| GET | /recruiter/analytics | Company analytics |
| POST | /recruiter/qr/regeneration-request | Ask Career Services to regenerate QR |

A recruiter can only query and mutate records belonging to req.user.companyId. Never trust companyId supplied by the request body to scope a recruiter query.

### 13.6 University Admin routes

All require active admin role and the correct university tenant.

| Method | Endpoint | Purpose |
|---|---|---|
| GET | /admin/overview | Operational summary |
| GET | /admin/fairs | List fairs |
| POST | /admin/fairs | Create fair and initial stalls |
| GET | /admin/fairs/:id | Fair details |
| PATCH | /admin/fairs/:id | Update fair |
| PATCH | /admin/fairs/:id/status | Transition fair status |
| GET | /admin/fairs/:id/stalls | List stalls/zones |
| POST | /admin/fairs/:id/stalls/slots | Append stall slots/zones |
| PATCH | /admin/fairs/:id/stalls/:stallId/assignment | Assign/reassign company |
| POST | /admin/fairs/:id/stalls/:stallId/qr | Generate or regenerate QR |
| POST | /admin/fairs/:id/stalls/:stallId/qr/revoke | Revoke QR |
| GET | /admin/companies | Search/filter companies |
| POST | /admin/companies/:id/approve | Approve company |
| POST | /admin/companies/:id/reject | Reject with reason |
| GET | /admin/students | Search/paginate students |
| GET | /admin/students/:id | Student detail with safe admin view |
| POST | /admin/students/:id/resend-verification | Resend verification |
| GET | /admin/users | List student/recruiter accounts |
| PATCH | /admin/users/:id/status | Suspend/reactivate student or recruiter |
| GET | /admin/fairs/:id/live | Fair live monitor data |
| GET | /admin/fairs/:id/checkins | Attendance list |
| GET | /admin/analytics | Fair analytics |
| GET | /admin/reports | Report data |
| GET | /admin/reports/export | CSV export |
| GET | /admin/settings | University settings |
| PATCH | /admin/settings | Update profile and allowed domains |
| PATCH | /admin/fairs/:id/matching-weights | Update per-fair weights |
| GET | /admin/audit | Operational audit subset |
| GET | /admin/notifications | Admin notifications |
| PATCH | /admin/notifications/read | Mark notifications read |

University Admin must not be allowed to suspend or modify admin or super_admin accounts. That boundary belongs to the Super Admin.

### 13.7 Super Admin routes

| Method | Endpoint | Purpose |
|---|---|---|
| GET | /super-admin/overview | Platform overview |
| GET | /super-admin/admins | Search/paginate University Admins |
| GET | /super-admin/admins/:id | Admin detail and recent activity |
| POST | /super-admin/invitations | Create University Admin invitation |
| GET | /super-admin/invitations | List/filter invitations |
| POST | /super-admin/invitations/:id/resend | Resend with token rotation |
| POST | /super-admin/invitations/:id/revoke | Revoke pending invitation |
| POST | /super-admin/admins/:id/suspend | Suspend admin with mandatory reason |
| POST | /super-admin/admins/:id/reactivate | Reactivate admin |
| GET | /super-admin/activity | Filtered platform audit log |
| GET | /super-admin/notifications | Super Admin notifications |
| PATCH | /super-admin/notifications/read | Mark notifications read |

Do not expose a public Super Admin creation endpoint.

---

## 14. Important business workflows

### 14.1 Company review

~~~text
Recruiter registers
       │
       ▼
User + Company(status=pending) created
       │
       ├── email verification event
       └── admin review notification event
                    │
                    ▼
             Admin reviews company
                /          \
           Approve        Reject
             │              │
     company=approved   company=rejected
             │              │
     recruiter portal    recruiter sees
        enabled          rejection reason
             │
     recruiter can set up
     profile/jobs/team
~~~

Approval and rejection must be audited. Company approval should not silently create or activate stall QR codes; an admin assigns the stall and generates its QR through the normal process.

### 14.2 Fair lifecycle

Admin creates a fair → API validates date, registration window, policy, and weights → create fair and initial stall slots in one transaction → attach eligible approved companies → admin assigns companies → generate stall QR tokens → set fair live → notify participants → allow check-ins and consent-based shares → end fair → preserve historical reports → archive under retention policy.

Use a server-side state-transition service. Do not let clients patch the status field freely.

### 14.3 Candidate pipeline

Recruiter opens a candidate → API checks company ownership → optionally changes pending to reviewed → recruiter can shortlist, skip, reject, add private note, invite to interview, or schedule directly → interaction history is appended → notifications/outbox events are created → student activity updates.

Bulk operations must validate every interaction belongs to the recruiter company. Return per-item success/failure details or reject the entire batch atomically according to the documented UI expectation.

### 14.4 Interview booking

When a recruiter offers slots:
- Verify the interaction belongs to the recruiter company.
- Verify each slot belongs to the same company and fair.
- Verify the slots are available and in the future.
- Create invitation and offered slot references in a transaction.
- Notify the student.

When the student confirms:
- Verify invitation belongs to that student.
- Verify the selected slot was offered by that invitation.
- Atomically reserve the slot only if it is still free.
- Set interview status scheduled and interaction status interview_scheduled.
- Append interaction history and notify company.

Use a conditional update or transaction to prevent double booking.

### 14.5 Recruiter team invitation

The current prototype creates a teammate record with a hardcoded demo password. This must not be carried into production.

Production teammate flow:
- Company admin/authorized recruiter invites a work email.
- Backend creates a pending invitation with hashed, one-time token and expiry.
- n8n sends invitation email.
- Recipient sets a password through the invitation acceptance page.
- New user inherits recruiter role and the inviter's companyId.
- Invitation acceptance is audited.
- A team member cannot change their own companyId or role through profile updates.

Define which recruiter permission can invite, remove, or administer teammates. Do not assume every recruiter is a company owner.

---

## 15. Analytics and reporting

The frontend has student suggestions/feedback, recruiter pool stats and analytics, admin fair analytics/reports, and Super Admin platform stats.

### 15.1 Data aggregation

Use MongoDB aggregation pipelines for:
- Unique student check-ins per fair.
- Unique interactions per company/fair.
- Candidate funnel counts by interaction status.
- Interview invitations, confirmed interviews, completed interviews, offers if tracked.
- Hourly scan/share and check-in trends.
- Department and skill distributions.
- Job skill demand versus student skill supply.
- Recruiter match-score distributions.

### 15.2 Privacy-aware analytics

- Recruiter pool statistics must remain aggregate-only and must not reveal individual student identities.
- Suppress or coarsen very small demographic/department groups where an aggregate could identify a student.
- Apply privacy filters to CGPA bands.
- Do not use recruiter analytics endpoints to retrieve the full Student collection.
- Admin and Super Admin reports should expose only the fields necessary for operational governance.

---

## 16. Validation and domain constraints

Use Zod at the API boundary. Reuse the business constraints represented by src/lib/schemas.js and src/lib/stalls.js, but enforce them on the server because client-side Yup validation is bypassable.

Key constraints identified in the frontend:

| Domain | Constraint |
|---|---|
| Student email | Domain must be present in University allowed domains |
| Student roll number | Pattern similar to BSCS-F21-118; unique case-insensitively |
| Student password | At least 8 characters |
| Recruiter work email | Reject common consumer email providers |
| Recruiter password | At least 8 characters |
| Admin email | @uol.edu.pk for current UOL setup |
| Admin password | At least 12 characters |
| Admin invitation | Single use, 72-hour expiry, 60-second resend cooldown, max 5 resends/day |
| Suspension reason | 10–500 characters |
| CGPA | 0.00–4.00 |
| Semester | Integer 1–12 |
| Onboarding skills | At least 3 |
| Job skills | At least 1 |
| Job departments | At least 1 |
| Job description | At least 30 characters |
| Job capacity | Integer at least 1 |
| Fair stall count | 4–60 |
| Fair zones | Maximum 8; zone letters A–H |
| Matching weights | Sum exactly 100 |
| Stall QR | Active token must match current stall/company/fair assignment |

Also validate maximum string lengths, array sizes, URL formats, enum values, uploaded file MIME/type/size, and date ranges. Normalize emails, domain names, skill aliases, and roll numbers consistently.

---

## 17. Security requirements

1. Hash all passwords with bcrypt. Never store plaintext passwords.
2. Use strong, rotated JWT signing secrets/keys. Keep secrets out of Git and client bundles.
3. Keep access tokens short-lived; rotate refresh tokens and store only their hashes.
4. Use HttpOnly, Secure, appropriately SameSite-configured refresh cookies.
5. Check current user status and tokenVersion on every protected request.
6. Enforce role-based and object-level access on the server.
7. Scope recruiter reads/writes to the authenticated user's companyId.
8. Scope student reads/writes to the authenticated user's studentId.
9. Allow only UOL domains for student/admin accounts according to current university settings and role rules.
10. Rate-limit authentication, verification, invitation, QR resolution, and upload URL requests.
11. Apply CORS allowlists, Helmet, strict JSON/body limits, safe headers, and input validation.
12. Protect refresh-cookie routes against CSRF.
13. Use cryptographically secure random tokens for email verification, password reset, admin invitations, and stall QR.
14. Store only hashes of one-time tokens and refresh secrets.
15. Do not expose resumes through public object storage.
16. Keep audit logs append-only and exclude secrets/PII not required for accountability.
17. Sign and validate n8n webhook events.
18. Use database transactions for multi-document operations that must be consistent.
19. Sanitize user-generated text before rendering; avoid HTML injection.
20. Add security tests for cross-company access, role escalation, IDOR, duplicate QR sharing, token replay, slot double booking, and suspended-user access.

---

## 18. Database indexes and consistency

Recommended initial indexes:

| Collection | Index |
|---|---|
| users | unique emailNormalized |
| users | universityId + role + status |
| refreshSessions | unique tokenHash; userId + revokedAt; TTL expiresAt |
| emailTokens | unique tokenHash; userId + purpose; TTL expiresAt |
| studentProfiles | unique userId; universityId + department; text/search index where useful |
| companies | universityId + status; normalized name |
| jobs | companyId + status; universityId + status |
| fairs | universityId + status + date |
| stalls | unique fairId + number; fairId + companyId (unique when non-null) |
| checkins | unique fairId + studentId; fairId + checkedInAt |
| interactions | unique studentId + companyId + fairId; companyId + fairId + createdAt; studentId + createdAt; companyId + status |
| interviewSlots | companyId + fairId + startAt |
| interviews | unique active booking relationship as appropriate; studentId + status; companyId + startAt |
| notifications | recipientType + recipientId + createdAt; recipientType + recipientId + readAt |
| adminInvitations | unique tokenHash; emailNormalized + status; expiresAt |
| auditLogs | universityId + createdAt; category + createdAt; actorUserId + createdAt |
| outboxEvents | status + availableAt; aggregateType + aggregateId |

For interactions, the unique compound index is a business invariant, not just a performance optimization. For check-ins, slot bookings, stall assignments, refresh rotation, and invitations, use transactions or atomic conditional writes to protect against concurrent requests.

MongoDB transactions require a replica set; MongoDB Atlas provides this capability. Ensure indexes are created by deployment migrations/startup process and are verified before production traffic.

---

## 19. Error handling and observability

### 19.1 Error codes

Preserve stable machine-readable codes where practical so the frontend can map server failures to its current callout/toast behavior.

Examples:
- INVALID_CREDENTIALS
- EMAIL_NOT_VERIFIED
- EMAIL_DOMAIN_NOT_ALLOWED
- EMAIL_IN_USE
- ROLL_NUMBER_IN_USE
- ACCOUNT_SUSPENDED
- COMPANY_PENDING
- COMPANY_REJECTED
- FORBIDDEN
- NOT_FOUND
- QR_INVALID
- QR_REVOKED
- FAIR_NOT_LIVE
- PROFILE_NOT_ONBOARDED
- PROFILE_HIDDEN
- ALREADY_SHARED
- SLOT_TAKEN
- INVITE_INVALID
- INVITE_EXPIRED
- INVITE_REVOKED
- RESEND_COOLDOWN
- RATE_LIMITED
- VALIDATION_ERROR
- INTERNAL_ERROR

### 19.2 Logging

Use structured logs with:
- requestId/correlationId
- method, route, response status, latency
- authenticated user ID and role when available
- domain event ID
- safe error code

Do not log Authorization headers, cookies, passwords, raw tokens, QR secrets, reset links, resume data, or complete student profiles.

### 19.3 Monitoring

Track:
- API error rate and latency.
- Authentication failures and refresh-token reuse detections.
- MongoDB transaction failures and slow queries.
- Outbox backlog and repeated n8n delivery failures.
- Resume parse duration/failure rate.
- Socket.IO connection count and event delivery.
- QR resolve/share errors.
- Interview slot conflicts.
- Storage upload/download errors.

---

## 20. Environment configuration

Create a .env.example with placeholders only:

~~~env
NODE_ENV=development
PORT=5000
API_PREFIX=/api/v1
APP_ORIGIN=http://localhost:5173
API_PUBLIC_URL=http://localhost:5000

MONGODB_URI=mongodb://127.0.0.1:27017/fairconnect

JWT_ACCESS_SECRET=replace-with-long-random-secret
JWT_ACCESS_TTL=15m
JWT_REFRESH_TTL_DAYS=14
JWT_ISSUER=fairconnect-api
JWT_AUDIENCE=fairconnect-client

BCRYPT_ROUNDS=12
COOKIE_NAME=fc_refresh
COOKIE_SECURE=false
COOKIE_SAME_SITE=lax

EMAIL_FROM=no-reply@example.com
N8N_BASE_URL=
N8N_WEBHOOK_SECRET=

OBJECT_STORAGE_ENDPOINT=
OBJECT_STORAGE_REGION=
OBJECT_STORAGE_BUCKET=
OBJECT_STORAGE_ACCESS_KEY=
OBJECT_STORAGE_SECRET_KEY=

LOG_LEVEL=info
~~~

Production secrets must be set in the hosting provider's secret manager. Never commit a real .env file. If the frontend and API are deployed on different origins, configure APP_ORIGIN as an explicit allowlist and enable credentialed CORS only for those origins.

---

## 21. Frontend integration plan

The reviewed frontend currently centralizes demo state in src/store/store.js and uses two asynchronous adapters:

- src/lib/authApi.js — currently AUTH_MODE = demo; planned auth route mappings are documented in its header.
- src/lib/superAdminApi.js — currently delegates to the local store and simulates invitation delivery.

Most other actions call synchronous actions.* directly from the local store. A production integration requires a deliberate service-layer migration rather than simply adding a backend URL.

### 21.1 Recommended frontend API layer

Add:
- src/lib/apiClient.js — base URL, Authorization header, request IDs, response normalization, and one refresh retry.
- src/lib/authApi.js — replace demo functions with actual registration/login/verify/refresh/logout/reset requests.
- src/lib/studentApi.js
- src/lib/companyApi.js
- src/lib/recruiterApi.js
- src/lib/fairApi.js
- src/lib/adminApi.js
- src/lib/superAdminApi.js
- src/lib/notificationApi.js
- src/lib/socket.js

Keep page components focused on UI. They should call domain API services or hooks rather than making raw fetch calls throughout the component tree.

### 21.2 Migration away from the demo store

Do this incrementally:

1. Build and test backend auth, user, and student-profile endpoints.
2. Replace login, registration, email verification, password reset, and session handling first.
3. Replace student profile and privacy actions.
4. Replace companies/jobs discovery and matching suggestions.
5. Implement QR resolution and explicit share.
6. Replace recruiter candidate pipeline and interview actions.
7. Replace admin fair/stall/check-in workflows.
8. Replace Super Admin invitations and audit features.
9. Replace notifications and live updates with REST + Socket.IO.
10. Remove production dependence on localStorage seed data and DemoPanel. Keep demo tooling only in an explicitly selected development/demo mode.

Do not ship the demo store as a parallel source of truth in production. After a mutation, update client state from the API response or invalidate/refetch the relevant data.

### 21.3 Frontend data compatibility

The existing UI frequently reads identifiers as id, companyId, studentId, fairId, and uses statuses such as upcoming/live/ended/archived, pending/approved/rejected, and interaction pipeline status values. Use serializers to return stable DTOs matching these expectations, or update the UI consistently in a dedicated API-integration pass.

The current code uses one global store and no Redux Toolkit, Axios, or React Query dependency. Do not add a new state library solely for backend connectivity. A small fetch-based API client plus existing store/hooks is sufficient initially. A server-state library can be considered if cache invalidation and pagination complexity justify it.

---

## 22. Testing strategy

### 22.1 Unit tests

Test pure business functions:
- Password policy and token helpers.
- Student/recruiter/admin registration validation.
- Email and roll-number normalization.
- Matching calculation and synonym normalization.
- Fair status transition rules.
- QR token hashing and validity.
- Profile sharing privacy serializer.
- Candidate pipeline transition rules.
- Invitation expiry, resend cooldown, and daily limit.
- Interview slot availability and status changes.

### 22.2 Integration tests

Use a test MongoDB replica set or isolated test database.

Test:
- Student registration, duplicate email, duplicate roll number, verification and login.
- Recruiter registration and company approval gate.
- JWT expiry, refresh rotation, refresh reuse, logout, and suspension.
- Student profile/privacy update.
- Candidate share requires verified/onboarded student, live fair, valid QR, and explicit consent.
- Duplicate student/company/fair share is rejected or returns the existing interaction.
- Recruiter cannot read another company's interaction even when it knows the interaction ID.
- Recruiter never receives phone/roll number in candidate endpoints.
- Fair admin can create fair, add stalls, assign approved companies, and generate/revoke QR.
- Admin cannot manage another role's administrators.
- Super Admin can invite/resend/revoke/suspend/reactivate only within the defined rules.
- Two concurrent interview bookings cannot reserve the same slot.
- Notification read operations are scoped to the authenticated recipient.
- Audit rows are written for high-impact actions.
- Outbox retries are idempotent.

### 22.3 End-to-end acceptance flows

1. Student signs up with UOL email → verifies email → logs in → completes onboarding.
2. Recruiter signs up → verifies email → company remains pending → admin approves → recruiter creates jobs.
3. Admin creates a fair → assigns recruiter company stall → generates QR → sets fair live.
4. Student opens stall QR → reviews data → consents → interaction appears in that recruiter's live dashboard.
5. Recruiter reviews and shortlists the candidate → student receives notification.
6. Recruiter offers interview slots → student confirms one → slot becomes unavailable to others.
7. Super Admin invites University Admin → recipient accepts → admin can access UOL operations.
8. Admin suspends a user → active sessions and socket connection lose access.

---

## 23. Implementation roadmap

### Phase 1 — Backend foundation
- Create backend repository and Express app.
- Connect MongoDB Atlas.
- Add environment validation, logging, error handling, CORS, Helmet, and health endpoint.
- Add Mongoose models and index setup.
- Add initial development seed script.

### Phase 2 — JWT authentication and account lifecycle
- Registration for students and recruiters.
- bcrypt password hashing.
- Login, access JWT, refresh cookie, refresh rotation, logout, logout-all.
- Email verification and resend through n8n.
- Password reset.
- Super Admin bootstrap script.
- User suspension and token/session revocation.

### Phase 3 — Student profile and resume
- Student onboarding and profile edit.
- Privacy settings and profile serializers.
- Private resume upload.
- Resume parsing workflow and student-confirmed skill extraction.
- Companies directory, job listings, bookmarks, and suggestions.

### Phase 4 — Fair and company operations
- Recruiter company registration and approval.
- Jobs CRUD.
- Fair CRUD and lifecycle transitions.
- Zones, stalls, assignments, and QR token management.
- Student and admin check-in.

### Phase 5 — QR consent and matching
- QR resolve/consent context.
- Explicit share transaction and immutable profile snapshot.
- Matching score service and tests against frontend behavior.
- Interaction history and recruiter candidate views.

### Phase 6 — Recruiter operations
- Pipeline updates, bulk actions, and private notes.
- Interview slots, invitations, confirmation, decline, and completion.
- Team invitations.
- Recruiter analytics and CSV export.

### Phase 7 — Administration, notifications, and live events
- Admin/Super Admin APIs and invitation lifecycle.
- Audit log, dashboards, reports, and university settings.
- Notification service and Socket.IO rooms/events.
- n8n retry monitoring and outbox dashboard.

### Phase 8 — Hardening and production release
- Security and ownership tests.
- Rate limits and abuse protection.
- Backups and restore test.
- Data retention policy and deletion workflows.
- Load tests for fair-day QR scans and live dashboards.
- Production secrets, monitoring, and deployment checklist.

---

## 24. Production release checklist

- [ ] No Firebase SDK or Firebase Admin dependency is used.
- [ ] No plaintext passwords or static demo passwords exist.
- [ ] JWT access tokens are short-lived.
- [ ] Refresh tokens are HttpOnly, Secure in production, rotated, hashed at rest, and revocable.
- [ ] TokenVersion and user status are checked on protected requests.
- [ ] Email verification and password reset are one-time, expiring, rate-limited flows.
- [ ] Super Admin is bootstrapped securely and cannot be created publicly.
- [ ] RBAC and object ownership are enforced by API services.
- [ ] Recruiter candidate responses exclude phone and roll number.
- [ ] Profile privacy and fair policy are enforced at share time and read time.
- [ ] QR secrets are random, hashed at rest, and revocable.
- [ ] Duplicate sharing and duplicate check-ins are prevented by database indexes.
- [ ] Interview booking is atomic and prevents double booking.
- [ ] MongoDB transactions and indexes are verified in the production topology.
- [ ] Outbox delivery and n8n retries are monitored.
- [ ] Socket.IO rooms are derived and authorized server-side.
- [ ] Resumes are private and served using short-lived signed URLs.
- [ ] Audit records are append-only and never contain secrets.
- [ ] Frontend has stopped treating localStorage seed data as production state.
- [ ] All end-to-end acceptance flows pass in a production-like environment.

---

## 25. Verified frontend observations and assumptions

The design above was derived from the current frontend source, especially:

- src/app/router.jsx — public and four role-based route trees.
- src/lib/authApi.js — planned auth endpoint names and the current demo-only adapter.
- src/lib/superAdminApi.js — Super Admin API boundary and invitation behavior.
- src/lib/schemas.js — validation rules for accounts, profiles, jobs, fairs, stalls, and invitations.
- src/lib/match.js — deterministic matching formula and default weights.
- src/lib/stalls.js and src/lib/qr.js — stall limits, zones, QR state, and route construction.
- src/store/store.js — current domain actions, workflows, role checks, and state shape.
- src/data/seed.js — representative university, users, companies, jobs, fairs, stalls, historic interactions, and invitation data.
- CLAUDE.md — detailed route/feature inventory and known prototype limitations.

### Important prototype gaps to replace

1. The current demo store stores passwords in plaintext. Production must store bcrypt hashes only.
2. Forgot-password is currently a UI-only stub.
3. Resume upload and parsing are simulated; actual private file storage and parsing are required.
4. The QR scanner UI is simulated; production QR resolution must verify a server-generated secret.
5. The current teammate invitation creates a hardcoded demo password; production must use a one-time invitation flow.
6. Store/BroadcastChannel updates only synchronize the local browser demo. Production multi-user real-time updates need Socket.IO or a comparable transport.
7. Several current data mutations are synchronous store actions. They must become API calls and handle network errors, loading, and retries.
8. The current demo seed includes historical illustrative analytics. Production dashboards must calculate from real events or clearly labelled imported historical data.

### Assumptions that must be confirmed during implementation

- Initial tenant is UOL only, but the schema includes universityId for future multi-university support.
- Node.js matching is the v1 implementation; a separate Python service is an optional later enhancement, not a dependency for launch.
- n8n handles outbound email and workflow automation, but Express remains authoritative for all permissions and data mutation.
- S3-compatible storage is a proposed implementation detail. The exact provider can be selected during deployment.
- Access JWT is preferably held in frontend memory; refresh token uses an HttpOnly cookie. Cross-site deployment requires carefully configured credentialed CORS and CSRF protection.
