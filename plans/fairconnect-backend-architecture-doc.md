# Plan: write `docs/BACKEND_ARCHITECTURE.md` for FairConnect

## 0. Summary

The task adds one Markdown file, `docs/BACKEND_ARCHITECTURE.md`. It specifies a production-minded backend for FairConnect, sized for a BSCS FYP: a MERN modular monolith that replaces the browser-only prototype store. The work is documentation only. It adds no code and no packages, and it edits no other file. The brief says not to ask clarifying questions, so this plan settles every product and technical decision below as a labelled default. The doc states each one as an assumption and lists the reversible ones under Open Decisions.

## 1. Scope and guardrails

- **Only change:** create `docs/` (it does not exist) and the single file `docs/BACKEND_ARCHITECTURE.md`. No other file is created or edited, and no packages are installed.
- Label every proposed component **MVP**, **Later** or **Optional**. Never claim something is implemented today. Describe today's behavior only as "prototype" behavior.
- No credentials, real personal data or invented vendor access. Env vars are listed by name and purpose only. The design works with no external AI key.
- Target length is roughly 2,500–3,500 lines. Prefer tables, Mermaid diagrams and JSON examples over prose. Every enum, field name, error code and endpoint must match the canonical lists in §5–§7 of this plan.

## 2. Repository findings the doc must encode (section 2 of the doc: audit)

Sources read: `plans/fairconnect-product-plan.md`, `plans/fairconnect-remaining-build-cd4fa9a0.md`, `src/app/router.jsx`, `src/store/store.js`, `src/data/seed.js`, `src/lib/{match,qr,format,csv}.js`, `Guards.jsx`, `StudentProfileView.jsx`, `ScoreBreakdown` in `src/components/ui/index.jsx`, and the page files. Before writing the matching sections, the implementer must also read `src/lib/schemas.js` (Yup rules, to mirror in the server-side Zod rules), `ResumeUploader.jsx`, `ScheduleModal.jsx` (to confirm the interview `mode` literals) and `Pipeline.jsx` (the CSV columns).

**Documentation inconsistencies to list:**
- `docs/FRONTEND_GUIDE.md` is missing because `docs/` does not exist. The doc records this as missing and does not use it as a source.
- `AGENTS.md` describes `main.tsx`, `App.tsx`, `vite.config.ts` and TypeScript. The real project is JS/JSX: `main.jsx`, `App.jsx`, `vite.config.js`, `jsconfig.json`. Do not copy the AGENTS.md guidance.
- `plans/fairconnect-js-conversion.md` and `plans/fairconnect-remaining-build.md` are empty (0 bytes).
- The remaining-build plan says the recruiter and admin pages are placeholders. All of those files now exist and are routed, so that status is outdated.

**Prototype facts (keep as product spec):**
- `login` blocks `suspended` users and unverified emails. Domains are `uol.edu.pk` and `student.uol.edu.pk`.
- New students start with `verification: 'pending'` and `cgpa: 0`. Recruiter registration creates a company with status `pending`. The admin is seeded.
- `validateShare` checks in this order: QR valid → not revoked → code matches the current one (`expired`) → signed in → role is student → fair live → academic verification when `policy.requireVerification` → fair not in `hiddenFairs` → no duplicate.
- An interaction stores `jobId`, `score`, `breakdown`, `matchedSkills`, `missingSkills`, a `weights` snapshot, `status`, `history` and `notes`.
- Interaction statuses are `pending`, `reviewed`, `shortlisted`, `interview_invited`, `interview_scheduled`, `interview_completed` and `rejected`. `rejected` is labelled "Skipped" for recruiters and "Not progressed" for students.
- Interview statuses are `invited`, `scheduled`, `declined` and `completed`. The `proposedTime` field is free text. Slots are `{companyId, fairId, time: "HH:MM", location, interviewId}`. A booked slot cannot be removed.
- Fair `policy` is `{allowCgpaHiding, shareLinks, retentionDays: 90, requireVerification}`. Each fair has its own `weights`, and `updateWeights` rejects totals other than 100.
- `runRegistrarMatch` verifies a student when the roll number matches, the CGPA differs by less than 0.02 and the department matches. Otherwise it flags the student with a note.
- Recruiters never see phone or roll number. Student email is not shown to recruiters either: `StudentProfileView` doesn't render it.
- When CGPA is hidden, the recruiter UI hides the CGPA bar, but the total score still includes CGPA. A `minCgpa` filter excludes students with hidden CGPA.
- `PoolStats` builds CGPA bands only from students with `showCgpa`. The rule "Opening the drawer moves pending → reviewed" is silent (no student notification).
- Only `shortlisted` and the interview events notify the student.

**Prototype-only or simulated behavior** (list it separately; the backend replaces or drops it):
- `DemoPanel`, `resetDemo`, `simulateScan`, `loginAs` and the Login demo accounts.
- The Scan page camera, which is simulated with `setTimeout`.
- `ResumeUploader`, which fakes parsing with sample skills.
- VerifyEmail (`verifyEmail(userId)` signs the user in directly) and ForgotPassword (no action).
- Feedback (a static form with no persistence), InterviewPrep (static tips), recruiter Settings (static) and student Account (logout only).
- Admin Reports and Analytics (sample/illustrative `fair24.totals`), the LiveMonitor "simulate" control, and Audit (seeded entries).
- `localStorage`, `sessionStorage` and `BroadcastChannel` sync. Every student's PII sits in every browser.

**Security and logic gaps to call out** (the backend must fix each one):
1. `actions.*` have no role checks; admin actions can be called from the browser console.
2. Mass assignment: `updateStudent`, `updateCompany`, `updateFair` and `updateUniversity` accept arbitrary patches. A student could set `verification`, a recruiter could set `status`, and fair weights could bypass the 100 rule.
3. `validateShare` accepts a missing code. QR codes look like `ARB-14-X7K2`: about 20 bits, guessable, with a company prefix.
4. `proposeTime`, `declineInvite`, `deleteJob` and `removeSlot` skip ownership checks. `respondToInvite` doesn't check that the slot is one of the offered slots or belongs to the same company and fair.
5. `registerRecruiter` adds pending companies to active fairs. `inviteTeammate` creates accounts with password `demo1234`.
6. Fair status changes are arbitrary, more than one fair can be live, and `currentFair` simply picks the first live one.
7. The gate check-in URL carries no token, and check-in is allowed while a fair is `upcoming`.
8. Interactions don't record an algorithm version. `match.js` has a skill bug: `matchedSkills` isn't deduplicated by normalized value, so the skills component can exceed 100%. The FYP tokenizer drops tokens of two characters or fewer before applying synonyms, so `ml` and `js` are lost.
9. Notifications are addressed by channel (`company:<id>`, `admin`) and read state is shared by the whole channel. A fair going live fans a notification out to every student.

## 3. Decisions most worth reviewing

1. **Email verification is required before login**, matching the prototype. There is no restricted pre-verification session. Accepting an invite counts as email verification. Email links never sign the user in.
2. **Hidden CGPA still counts in the score (`match-v1` keeps prototype behavior).** Recruiter responses leave out `cgpa` and set `breakdown.cgpa: null` with `cgpaHidden: true`. The Privacy page and consent preview disclose this. The doc documents the remaining risk: a recruiter can approximately back out `min(cgpa/minCgpa, 1)` from the total. The alternative (exclude CGPA and renormalize) is listed under Open Decisions.
3. **Interaction status `rejected` is renamed `skipped`** in the API and DB. Labels stay "Skipped" for recruiters and "Not progressed" for students. This avoids confusion with company `rejected` and with "AI never rejects". The frontend `STATUS` key needs a one-line rename during integration.
4. **A company with no active jobs gets `match.score: null`** with `match.status: 'no_active_jobs'`, not 0. Missing data is not a judgement, and null ranks last.
5. **The 99 cap stays in `match-v1`**; the doc explains why and the compatibility impact. Only the clear defects are fixed (skill dedupe, clamping each component to [0, 1], null-safety). The tokenizer quirk is documented and deferred to `match-v2`.
6. **Recruiters never receive student email.** Recruiters may get the resume file only when a new `privacy.shareResume` setting allows it (default `true`). The consent screen warns that the file is shared as uploaded.
7. **Registration returns a generic 202** for duplicate emails and roll numbers, and the real owner gets an "account exists" email. This prevents account enumeration and replaces the prototype's `exists` error.
8. **Single-origin deployment** (`/api` and `/socket.io` on the same site as the SPA), so the refresh cookie can use `SameSite=Strict`.

## 4. Decision register (doc section 1 and applied throughout)

### 4.1 Stack and structure (MVP)
- Node.js 22 LTS, Express 5, Mongoose 8, MongoDB 7+ on a replica set (needed for transactions; Atlas, or a single-node `rs0` locally), Zod for strict validation, and pino/pino-http for logging.
- Socket.IO 4, an S3-compatible client, Nodemailer through an adapter, `argon2`, `jose`, `rate-limiter-flexible` (Mongo store), `multer` (memory storage, 5 MB), `pdf-parse` or `unpdf` for PDF, `mammoth` for DOCX, and `csv-parse`.
- Language: JavaScript ESM, matching the frontend. TypeScript is **Later**.
- Layout: a proposed `server/` folder with `src/modules/<module>/{routes,controller,schema,service,model}.js` for these modules: auth, users, students, companies, jobs, fairs, stalls, qr, shares, interactions, interviews, notifications, checkins, verification, analytics, ai, files, audit, admin, university. Shared code lives in `src/lib/` (errors, auth middleware, serializers, rate limiters, request ID), plus `src/realtime/` and `src/jobs/`.
- Request flow: route → auth/role/ownership middleware → Zod `.strict()` parse → controller → service (business rules and transactions) → model. A serializer shapes every response.
- One process runs Express, Socket.IO and an in-process worker that polls a `ProcessingJob` collection. There is no Redis, Kafka, Kubernetes or microservices.
- A Python/FastAPI service is **Optional/Later**, only for embeddings or NLP, behind an internal HTTP contract (`POST /v1/embed`, `POST /v1/parse`, shared-secret header).
- Alternatives to compare briefly in the doc: Firebase/Supabase Auth (rejected: two sources of auth truth), NestJS (heavier), SSE (one-way and lacks rooms), BullMQ+Redis (adds infrastructure), Cloudinary for resumes (media-oriented; private raw files are awkward), and LLM-first matching (cost and explainability).

### 4.2 Authentication and sessions (MVP)
- **Passwords:** Argon2id with m=19456 KiB, t=2, p=1. Fall back to bcrypt cost 12 only if the native build fails. Length 8–128, checked against a small common-password list, mirroring `src/lib/schemas.js`.
- **Access token:** a JWT (HS256, `JWT_ACCESS_SECRET`) that lasts 15 minutes, with claims `{sub, role, sid, tv, iss, aud, iat, exp}`. The frontend keeps it in memory only.
- On every request, a lean lookup checks `User.status === 'active'` and that `tokenVersion === tv`. This makes suspension, logout-all and password changes take effect immediately. After single-session logout, an access token can still work for up to 15 minutes; the doc states this.
- **Refresh token:** 32 random bytes, base64url, stored as a SHA-256 hash in `RefreshSession`.
  - Cookie: `__Secure-fc_rt` with `HttpOnly; Secure; SameSite=Strict; Path=/api/v1/auth; Max-Age=604800`. In local HTTP dev, the name is `fc_rt` when `COOKIE_SECURE=false`.
  - Lifetime: 7 days idle, 30 days absolute.
  - Rotation: every refresh issues a new token in the same `familyId`.
  - Reuse detection: presenting a token that was already rotated revokes the whole family and writes the audit event `security.refresh_reuse`. There is a 10-second grace window: the previous token is accepted once and issues a sibling token, which covers tabs refreshing at the same moment.
- **CSRF:** only `/auth/refresh` and `/auth/logout` read the cookie. Protection is `SameSite=Strict`, an Origin allowlist check and a required header `X-FC-CSRF: 1`. Every other endpoint uses a Bearer header, so it is not CSRF-able. CORS is effectively off in production (same origin); development origins come from an explicit allowlist.
- **Axios contract (document precisely):**
  - A shared instance uses `withCredentials: true` and a request interceptor that attaches the Bearer token.
  - On a 401 with `TOKEN_EXPIRED`, the client runs one shared refresh promise. The Web Locks API (`navigator.locks`, lock name `fc-refresh`) gives cross-tab single-flight. Requests queue until the refresh finishes, and the original request is retried once (`config._retry`).
  - The client never refreshes on `/auth/login` or `/auth/refresh`.
  - If refresh fails (`REFRESH_EXPIRED`), the client clears memory, disconnects the socket, broadcasts logout to other tabs (BroadcastChannel is used for UX only) and redirects to `/login?returnTo=…` with an "expired session" toast.
  - On app boot, the client calls `POST /auth/refresh` and then `GET /auth/me`. A 401 means the visitor is anonymous.
- **Lifecycle:**
  - Email verification token: 24 hours. Resend has a 60-second cooldown and a limit of 5 per day.
  - Password reset token: 30 minutes. Forgot-password always returns 202. A successful reset bumps `tokenVersion`, revokes all sessions and sends a "password changed" email.
  - Invites (admin and recruiter): 72 hours.
  - All of these use one `ActionToken` collection. Single use is enforced by a conditional `findOneAndUpdate` on `{consumedAt: null, expiresAt > now}`, and issuing a new token supersedes older ones for the same purpose.
  - Verification errors return `TOKEN_INVALID` with `details.reason` set to `expired`, `used` or `invalid` (email verification only). Reset errors stay generic. Using an already-verified token returns 200 and is idempotent.
- **Gates:**
  - Login checks the password first, then `ACCOUNT_SUSPENDED`, then `EMAIL_NOT_VERIFIED`. Invited users who haven't accepted get `INVALID_CREDENTIALS`.
  - Recruiters from pending or rejected companies can log in. They can use only `/auth/*`, `GET /recruiter/company` (status and reason) and `/notifications`. Everything else returns `COMPANY_PENDING` or `COMPANY_REJECTED`.
  - Students with unverified academic records can log in and edit their profile, but they cannot share when the fair requires verification (`ACADEMIC_UNVERIFIED`).
  - Suspension revokes all sessions, bumps `tokenVersion` and emits `session:revoked`. Admins cannot suspend themselves or the last active admin (`CONFLICT`).
- **Provisioning:**
  - The first admin comes from a CLI, `npm run admin:invite -- --email … --name …`, which prints a one-time accept URL. There is no public admin route.
  - Admins invite other admins, who must use a university domain.
  - A company owner (`companyRole: owner`, the registrant) invites recruiters, whose email domain must be in `Company.emailDomains`. Owners also remove members (the account is deactivated and its sessions revoked). Members can do all candidate and interview work, and owners additionally manage the team and the company profile.
- **Recruiter email:** blocked against `UniversitySettings.recruiterBlockedEmailDomains`, seeded with common free-mail providers, plus the university's own domains. The admin approval view flags when the email domain doesn't match the website domain.
- **Rate limits** (Mongo-backed, returning `RATE_LIMITED` with `Retry-After`):
  - Login: 5 per 15 minutes per email+IP, and 20 per 15 minutes per IP.
  - Forgot-password: 3 per hour per email, and 10 per hour per IP.
  - Verification resend: as above.
  - Refresh: 60 per minute per session. Share: 10 per minute per student. QR resolve: 60 per minute per IP. Resume upload: 10 per hour.
  - Global: 300 per minute per IP.
- **Sequence diagrams:** register+verify, login, refresh rotation with reuse detection, forgot/reset, invite acceptance, and logout/logout-all.

### 4.3 Data, IDs and conventions (MVP)
- IDs are MongoDB ObjectIds exposed as hex strings in `id`; a `toJSON` transform removes `_id` and `__v`. Seed IDs such as `st1`, `arb` and `fair25` are prototype-only. The development seed recreates the personas (Ayesha, Usman, Bilal, Sana) with fresh ObjectIds, found by email.
- Fields are camelCase. Foreign keys are `userId`, `studentId` (which points to `StudentProfile._id`, not `User._id`), `companyId`, `fairId`, `jobId`, `stallId`, `qrId`, `interactionId`, `interviewId` and `slotId`. Recruiter responses never include `studentId`; recruiters always reach candidates through `interactionId`.
- Dates are stored in UTC and sent as ISO strings. Fair-local time is `Asia/Karachi` (`FAIR_TIMEZONE`). Slots use `startsAt: Date`; the prototype's `HH:MM` is combined with the fair date.
- There is a single university. `UniversitySettings` is a singleton (`key: 'default'`), and there is no `universityId` in the MVP. The doc notes a Later migration path to multi-tenancy (add `universityId` to the root collections).
- Fair participation: a separate `FairParticipation` collection. When a fair is created, all approved companies are enrolled (prototype parity). When a company is approved, it is enrolled in every `upcoming` or `live` fair. This replaces the prototype's enrol-on-registration, so pending companies never appear. Admins can add or remove participants.
- Jobs have `status: draft|active|closed` plus a soft-delete `deletedAt`. Only `active`, non-deleted jobs are matched or listed. Interactions keep a `job` snapshot `{id, title}`.
- `StudentProfile.name` is denormalized from `User.name` and updated in the same service call.
- Changing `cgpa` or `department` resets `verification` to `pending`, with a notification. Only admins can change `rollNo`, `email` and the verification fields.
- `phone` and `rollNo` are declared with `select: false`; recruiter queries never request them. Serializers use allowlists on top of that, and tests prove neither field leaks.
- Response envelopes:
  - Success: `{ "data": …, "meta": { "requestId", "page"?: {…} } }`.
  - Error: `{ "error": { "code", "message", "details"?: [{ "path", "issue" }], "requestId" } }`.
  - `X-Request-Id` is accepted from a trusted proxy or generated (UUIDv4), echoed in the response header, and included in every log line.
- Pagination: cursor (`limit` ≤ 100, opaque `cursor`) for feeds such as candidates, notifications and audit; offset (`page`, `pageSize` ≤ 100) for admin tables. Sort and filter parameters are allowlisted per endpoint. `mongoose.set('sanitizeFilter', true)` is on, and query params pass through strict Zod. Do not use `express-mongo-sanitize`, which is incompatible with Express 5's `req.query`.

### 4.4 QR, consent and sharing (MVP)
- **Stall QR token:** `base64url(HMAC-SHA256(QR_TOKEN_SECRET, qrId))`. The raw token is never stored; `tokenHash = sha256(token)` is stored with a unique index. The poster endpoint recomputes the token, so recruiters and admins can re-download it. Rotating `QR_TOKEN_SECRET` invalidates every poster; the doc says so.
- **QR URL:** keeps the prototype route, `/c/:companyId/:fairId?t=<token>`. The path IDs are hints that must match the token's binding, otherwise the response is `QR_INVALID`. A missing token is `QR_INVALID`, which tightens the prototype. QR payloads contain no personal data.
- **StallQR status:** `active`, `revoked` or `superseded`. `expiresAt` is the end of the fair's calendar day in Asia/Karachi.
  - Revoked → `QR_REVOKED`. Superseded or past `expiresAt` → `QR_EXPIRED`.
  - A partial unique index allows one `active` QR per stall.
  - Regeneration runs in one transaction: supersede the old QR, insert the new one. Recruiter regeneration requests create an admin notification and an audit entry, limited to 3 per day.
- **Consent:**
  - `GET /qr/stall/resolve` is public and returns the company, fair, stall and QR state, so the consent page works before login.
  - `GET /shares/preview` (student) returns eligibility and `disclosedFields`, computed from current privacy settings and fair policy.
  - `POST /shares` requires `consent: {accepted: true, textVersion}`.
  - If `fair.policy.allowCgpaHiding=false`, the preview discloses that CGPA will be shared and the student must accept it. If `shareLinks=false`, links are never shown to recruiters for that fair.
  - Consent is embedded in Interaction as `consent{acceptedAt, textVersion, qrId, qrVersion, disclosedFields[], ipHash}` and recorded in the audit event `share.created`.
- **Share algorithm** (diagram and list in the doc):
  1. Authenticate; check role student and an active account.
  2. Resolve the QR by hash and check the binding.
  3. Check QR status.
  4. Check the company is approved, participation is active and the stall is assigned to the company.
  5. Check the fair is live (`FAIR_NOT_LIVE`).
  6. Check academic verification if required (`ACADEMIC_UNVERIFIED`).
  7. Check the fair isn't hidden (`PROFILE_HIDDEN`).
  8. Check consent.
  9. Run a transaction (`withTransaction`, which retries on transient errors):
     - Conditional `StallQR.updateOne({_id, status:'active', fairStatus:'live', expiresAt:{$gt:now}}, {$inc:{shareCount:1}})`. If nothing matches, re-read and return the specific error.
     - Read the profile, active jobs and fair weights inside the session, then compute the match.
     - Insert the Interaction. The unique index on `{fairId, companyId, studentId}` turns a duplicate (E11000) into a 409 `ALREADY_SHARED` with `details.interactionId`.
     - Insert per-recruiter notifications and the AuditLog entry, then commit.
  10. Emit socket events.
- **Fair state changes** update `CareerFair.status` and run `StallQR.updateMany({fairId}, {$set:{fairStatus}})` in the same transaction. This denormalized `fairStatus` causes write conflicts that serialize shares against go-live and end-fair. The same conditional write serializes revocation against shares.
- **Hiding a fair** (`hiddenFairs`) blocks new shares and excludes the student from that fair's pool statistics. Existing shares stay visible, because consent was explicit. A per-share "withdraw" is **Later**: it would redact the profile for the recruiter and keep a minimal record.

### 4.5 Matching, AI and resume processing
- **`match-v1` (MVP, a port of `src/lib/match.js`):**
  - Same synonyms, stop words, tokenizer and weights (default 40/20/25/15).
  - skills = |normalized job skills ∩ normalized student skills| / |unique normalized job skills| (the dedupe fix); 0 if the job lists no skills.
  - cgpa = `minCgpa > 0 ? min(cgpa/minCgpa, 1) : 1`; a missing student CGPA counts as 0.
  - fyp = `fyp.title ? min(1, overlap / max(3, round(0.8·|jobSkills|))) : 0`.
  - certs: if the job lists certifications, `min(1, hits / min(3, |jobCerts|))`, where a hit means a case-insensitive substring match; otherwise `min(1, |studentCerts| / 3)`.
  - Each component is clamped to [0, 1]. total = `round(Σ c·w / (Σw/100))`, then `min(99, total)`. Breakdown values are rounded per component, so they may not add up exactly to the total; the doc explains this.
  - The best job is chosen by score descending, then job `createdAt` ascending, then `_id` ascending (prototype parity).
  - Snapshot: `match{algorithmVersion:'match-v1', weights, weightsVersion, score, breakdown, matchedSkills, missingSkills, status:'scored'|'no_active_jobs', computedAt}`.
  - The doc includes a boundary-case table: no active jobs, job with no skills, `minCgpa` absent or 0, student CGPA 0, no FYP, no required certifications, duplicate synonyms, hidden CGPA. It also includes golden test vectors to compute with the current `match.js` during implementation.
- **Weights:** `PUT /admin/fairs/:fairId/weights` accepts integers 0–100 that must total exactly 100 (`WEIGHTS_NOT_100`). Weights are editable while a fair is `upcoming` or `live` and locked once it is `ended` or `archived`. `weightsVersion` increments and `weightsHistory[]` (embedded, at most 50 entries) records each change, which is also audited. New shares only.
- **Re-scoring** is **Later**: `POST /admin/fairs/:fairId/rescore` with a dry-run diff, explicit confirmation, a `scoreHistory[]` append and an audit entry. It is never automatic and never runs while a fair is live.
- **Recommendations** (MVP, student only): `GET /student/fairs/:fairId/recommendations` computes the best job per approved participating company on demand and returns the top 10 with score, matched and missing skills. Nothing is persisted, and no recruiter route reads it.
- **Recruiter summary** (MVP): `summary-template-v1`, a deterministic port of `aiSummary`. It is computed at read time from the snapshot and recruiter-visible fields only, and labelled "Decision support — you decide".
- **Interview prep** (MVP): `GET /student/interviews/:id/prep` returns static tips plus the student's own matched and missing skills. Summaries and prep generated by an LLM are **Optional**.
- **Resume pipeline** (MVP):
  - Upload with `POST /student/resume` (multipart, 5 MB, PDF or DOCX). The server checks the extension, the declared MIME type and the magic bytes (`%PDF-`; for DOCX, a ZIP containing `[Content_Types].xml` and `word/`).
  - Files are stored privately at `resumes/{studentId}/{fileId}.{ext}`, and the upload returns 202.
  - A `resume_parse` ProcessingJob extracts text (capped at 50k characters) and runs a deterministic skill extractor. Its taxonomy is the synonym keys and values, every job skill and a seed skill list. Matching uses word boundaries, with confidence 0.9 for an exact multi-word match, 0.7 via a synonym and 0.5 for a short single token, plus an evidence snippet of at most 80 characters.
  - Parse status is `queued`, `processing`, `parsed`, `failed` or `confirmed`, with up to 3 retries and exponential backoff. The student is notified with `resume:parse_updated`.
  - The student confirms suggestions with `POST …/confirm`. Parsed data never changes the profile without that confirmation.
  - Extracted text is deleted on confirm or after 30 days.
  - Malware scanning (ClamAV) is **Later**. In the MVP, files are never executed or rendered server-side, and downloads use 5-minute signed URLs with `Content-Disposition: attachment`.
  - Storage defaults to S3-compatible (S3 or R2 in production, MinIO locally), compared briefly with Cloudinary in the doc.
- **AI provider** (Optional): an `AiProvider` interface with `extractResumeFields`, `summarizeCandidate` and `interviewPrep`.
  - `NoopProvider` is the default (`AI_PROVIDER=none`); everything works without keys. `OpenAICompatibleProvider` uses `AI_BASE_URL`, `AI_API_KEY` and `AI_MODEL`.
  - Limits: 15-second timeout, 1 retry, input token cap and `AI_DAILY_REQUEST_LIMIT`.
  - Output is validated as strict JSON with Zod. An extracted value is dropped unless it appears verbatim in the source.
  - Resume and job text is wrapped as untrusted, delimited data. Email, phone, roll number and names are redacted before sending. Only metadata is logged, never prompts. On any failure, the deterministic path takes over.
- **Embeddings** are **Later** and adopted only if NDCG@10 improves by at least 0.05 on the evaluation set without a fairness regression.
- **Evaluation:**
  - Labelled data: 30–50 anonymized student×job pairs, labelled 0–3 by two Career Services staff.
  - Metrics: Spearman ρ, NDCG@10, precision@5, determinism tests, and fairness checks comparing score and shortlist rates by department and by CGPA hidden vs shown. No protected attributes are collected.
  - Every score is labelled "Experimental decision support".
- **Human in the loop:** AI never changes a status, books, verifies, invites or shortlists. Each of those actions has a human actor recorded in `statusHistory`.

### 4.6 Interviews and slots (MVP)
- **InterviewSlot** `{companyId, fairId, startsAt, durationMinutes (default 15), location, interviewId|null, bookedAt}`.
  - Unique index on `{companyId, fairId, startsAt}`; partial unique index on `interviewId` where it is an ObjectId. The service rejects overlapping durations.
  - Booking uses `findOneAndUpdate({_id, companyId, fairId, interviewId:null}, {$set:{interviewId, bookedAt}})` inside a transaction that also updates the Interview and Interaction. No match returns `SLOT_TAKEN`.
  - Offered slots are not held: the first student to accept wins, as in the prototype. A booked slot cannot be offered.
  - An accepted slot must be one of `offeredSlotIds` and belong to the same company and fair. If the student already has a scheduled interview that overlaps, the response is `SLOT_CONFLICT`.
- **Interview status:** `invited`, `scheduled`, `declined`, `completed` or `cancelled`, plus `isOpen` (true when invited or scheduled). A partial unique index on `{interactionId}` where `isOpen:true` allows one open interview per interaction.
  - `mode` is `in-person` or the second literal found in `ScheduleModal.jsx`; use that exact string.
  - `proposal{message ≤200, preferredTime?, proposedAt}` keeps status `invited`.
- **Transitions:**
  - invite (1–3 slots) → `invited`, and the interaction moves to `interview_invited`.
  - Student accepts, or recruiter schedules directly → `scheduled` (`interview_scheduled`).
  - Reschedule: book the new slot and free the old one in one transaction.
  - Student declines (from invited, or from scheduled before `startsAt`) → `declined`; the slot is freed and the interaction returns to `shortlisted` (actor student, reason `interview_declined`).
  - Recruiter cancels with a reason → `cancelled`; the slot is freed and the interaction returns to `shortlisted`.
  - Complete, or "interview now" (no slot) → `completed` (`interview_completed`); the notes are also added to the interaction notes.
  - The recruiter can answer a proposal by replacing `offeredSlotIds` through `PATCH /recruiter/interviews/:id/offer`.
  - Removing an unbooked slot pulls it from pending offers. Removing a booked slot returns `SLOT_TAKEN`.
- Email notification for invites is **Later**. In-app and socket notifications are MVP.

### 4.7 Real-time and notifications (MVP)
- Socket.IO runs on the same origin at `/socket.io`. The handshake carries `auth: {token}` (the access JWT), and the client's auth callback always supplies the current token. The server disconnects a socket when its token expires (the client reconnects) and on `session:revoked`.
- **Rooms** are joined by the server from DB state only; there is no client `join` event:
  - `user:{userId}`.
  - `company:{companyId}`, for active recruiters of approved companies only.
  - `admins`.
  - `fair:{fairId}`, for non-PII fair state.
- **Envelope:** `{event, id, occurredAt, data}`. Events are emitted only after commit. Notifications are persisted in the same transaction as the domain write. An outbox pattern is **Later**.
- **Event catalogue:**
  - `notification:new` and `notification:read`.
  - `interaction:created` (company room; the same privacy-filtered card as the REST list).
  - `interaction:status_changed` (company room with the recruiter shape, student room with the student shape).
  - `interview:invited`, `interview:updated` (accepted, proposed, declined, rescheduled, cancelled, completed).
  - `slot:booked` and `slot:released` (company room).
  - `checkin:created` (admins, counts only).
  - `fair:status_changed` (fair room and all users).
  - `company:status_changed` (the company's recruiters and admins).
  - `stats:fair_counters` (admins, throttled to every 5 seconds).
  - `resume:parse_updated` (student) and `session:revoked`.
- **Resilience:** Socket.IO `connectionStateRecovery` covers disconnects of up to 2 minutes. On reconnect the client refetches with `updatedSince` / `since`. If the socket has been down for more than 30 seconds, it polls every 15 seconds. REST is always the source of truth. Multiple instances via a Redis adapter are **Later**.
- **Notification** is per user: `{recipientUserId, kind, title, body, link, data, readAt, createdAt}`, fanned out on write to each active recruiter and admin. This deliberately changes the prototype's shared channel read state.
  - The go-live student fan-out runs as a `notification_fanout` job with batches of 500.
  - Kinds: `info`, `verify`, `fair`, `stall`, `company`, `visitor`, `status`, `interview`, `security`.
  - Retention: 180-day TTL.
  - Preferences are stored as `User.preferences.notifications`. In-app delivery is always on; email preferences apply only to the Later interview emails.

### 4.8 Admin operations (MVP unless noted)
- **Fair lifecycle:** upcoming→live, live→ended, ended→archived, plus a corrective ended→live that requires a reason and is audited.
  - A partial unique index on `{status}` where `status:'live'` allows only one live fair.
  - A transition also requires the weights to total 100.
  - Going live notifies students (fan-out job) and participating companies.
  - Archived fairs are read-only, and the retention timer starts.
  - `PATCH` accepts only these fields: name, date, startTime, endTime, venue, description, registrationOpen, registrationClose, policy, stallCount (only increases, or decreases that leave assigned stalls untouched).
- **Stalls:** unique `{fairId, number}` and partial unique `{fairId, companyId}`. Assignment moves a company out of its old stall in one transaction (returns `movedFrom`), resets the QR to none and notifies the company.
- **Check-in:** each fair embeds `gateQr{tokenHash, version, status, rotatedAt}`, and the URL is `/fair/:fairId/checkin?t=<token>`. Check-in is allowed when the fair is live, or upcoming on its calendar date. Email verification is required; academic verification is not. `CheckIn` is unique per `{fairId, studentId}` with `method: 'qr'|'manual'` and `checkedInBy`. Recruiter stall check-in is out of scope.
- **Registrar:**
  - Upload a CSV (≤ 2 MB, ≤ 10k rows; columns `rollNo, name, department, cgpa`). This creates a `RegistrarImport`, and a background job upserts `RegistrarRecord` by normalized roll number and then auto-runs matching.
  - `POST /admin/registrar/match` re-runs matching for pending students. It uses the prototype rule with a conditional update on `verification:'pending'`, so it never overwrites a concurrent manual decision.
  - Imports report `matched`, `verified`, `flagged`, `notFound` and `invalidRows`, plus the first 100 row errors.
  - Records are purged 90 days after import. Registrar data is admin-only.
  - Consent to academic verification (`consents.academicVerification{acceptedAt, textVersion}`) is required at registration.
- **Analytics:** on-demand aggregation pipelines backed by indexes; admin counters are cached in memory for 5–10 seconds.
  - Recruiter analytics are scoped to the recruiter's own company.
  - Pool stats cover email-verified students not hiding the fair. Buckets with fewer than 5 students are suppressed (shown as "<5"). CGPA bands use only students with `showCgpa`.
  - The seeded historical `totals` are illustrative; importing a `FairHistoricalSummary` is **Optional**.
  - Reports: CSV in the MVP (PDF **Later**). Every CSV escapes formula injection by prefixing cells that start with `= + - @ \t \r` with `'`.
- **Audit:** `AuditLog{actorUserId, actorRole, action (dot-namespaced, e.g. company.approved), targetType, targetId, summary, meta, ipHash, requestId, at}`. It is append-only, with no update or delete API, and has a 365-day TTL. Every prototype `audit()` call maps to an action name, plus security events.

### 4.9 Security, operations and deployment
- **Threat model:** a STRIDE-style table and a checklist covering every item in brief §9.
  - Headers: `helmet` with a strict CSP for the SPA.
  - Body limits: 100 kB JSON; multipart only on upload routes.
  - Errors: generic in production, with no stack traces.
  - Configuration: secrets come from env vars, validated at boot with Zod; the app fails fast when they are missing.
  - `TRUST_PROXY` is set correctly so rate limiting sees real client IPs.
- **Retention:**
  - Interactions are anonymized at `archivedAt + policy.retentionDays` (90 by default). Notes and consent `ipHash` are deleted, and `studentId` is set to null while keeping `studentSnapshot{department, batch}` for aggregates. The unique interaction index is therefore partial (`studentId` of ObjectId type).
  - Account erasure is **Later** as an endpoint and an MVP manual admin runbook.
  - Backups contain PII. They are encrypted, kept for 14 days and access-restricted, so erased data ages out with them.
- **Development-only routes:** `/api/v1/dev/*` (reset seed, simulate share) are mounted only when `NODE_ENV !== 'production'` and `ENABLE_DEV_ROUTES=true`. Boot fails if they are enabled in production. The seed script refuses to run in production. `DemoPanel` and the demo logins are removed from production builds.
- **Deployment (MVP):** one origin behind HTTPS. Caddy, Nginx or the platform router sends `/api/*` and `/socket.io/*` to Node; everything else is served from the static `dist/`.
  - Database: MongoDB Atlas (a replica set).
  - Files: an S3-compatible bucket.
  - Email: an SMTP provider. Development uses Mailpit and the console provider.
  - Local `docker-compose`: api, mongo (single-node replica set), minio, mailpit.
  - Hosting: any Node host with WebSocket support. Sticky sessions are not needed while there is a single instance.
- **Operations:**
  - Health: `GET /api/v1/health` (liveness) and `/api/v1/ready` (Mongo ping and storage check).
  - Logging: pino with redaction paths for authorization, cookie, `password`, `token`, `phone`, `rollNo` and `cgpa`. Logs are kept for 30 days.
  - Metrics: AI latency, cost and error counters, notification fan-out and failed jobs. Alerts on 5xx rate, readiness failures and job failures. Prometheus `/metrics` is **Later**.
  - Migrations: `migrate-mongo`. A release step runs `syncIndexes()`, and `autoIndex` is off in production.
  - CI: GitHub Actions running lint, unit and integration tests and `npm audit`.
  - Backups: Atlas backups, or a nightly `mongodump` to a private bucket on the free tier, with a restore drill before the demo.
  - Rollback: redeploy the previous image; migrations are forward-only with documented down steps.
- **Env var inventory** (names and purpose only):
  - Core: `NODE_ENV`, `PORT`, `APP_PUBLIC_URL`, `MONGODB_URI`, `FAIR_TIMEZONE`, `TRUST_PROXY`, `LOG_LEVEL`, `ENABLE_DEV_ROUTES`, `WORKER_ENABLED`, `RATE_LIMIT_ENABLED`.
  - Auth: `JWT_ACCESS_SECRET`, `JWT_ISSUER`, `JWT_AUDIENCE`, `ACCESS_TOKEN_TTL`, `REFRESH_TOKEN_IDLE_TTL`, `REFRESH_TOKEN_ABSOLUTE_TTL`, `COOKIE_SECURE`, `CORS_ALLOWED_ORIGINS`, `QR_TOKEN_SECRET`.
  - Email: `EMAIL_PROVIDER`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM`.
  - Storage: `STORAGE_ENDPOINT`, `STORAGE_REGION`, `STORAGE_BUCKET`, `STORAGE_ACCESS_KEY_ID`, `STORAGE_SECRET_ACCESS_KEY`, `STORAGE_FORCE_PATH_STYLE`, `SIGNED_URL_TTL_SECONDS`.
  - AI: `AI_PROVIDER`, `AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL`, `AI_TIMEOUT_MS`, `AI_DAILY_REQUEST_LIMIT`.

## 5. Canonical vocabulary (use verbatim everywhere)

- **Roles:** `student`, `recruiter`, `admin`. Recruiter `companyRole`: `owner`, `member`.
- **Statuses:**
  - `User.status`: `invited`, `active`, `suspended`.
  - `Company.status`: `pending`, `approved`, `rejected` (`rejectReason` required, 10–500 characters).
  - `CareerFair.status`: `upcoming`, `live`, `ended`, `archived`.
  - `StudentProfile.verification`: `pending`, `verified`, `flagged`.
  - `StallQR.status`: `active`, `revoked`, `superseded`.
  - `Job.status`: `draft`, `active`, `closed`.
  - `Interview.status`: `invited`, `scheduled`, `declined`, `completed`, `cancelled`.
  - `ResumeFile.parse.status`: `queued`, `processing`, `parsed`, `failed`, `confirmed`.
  - `ProcessingJob.type`: `resume_parse`, `registrar_import`, `notification_fanout`, `email_send`, `retention_purge`. `ProcessingJob.status`: `queued`, `running`, `succeeded`, `failed`.
  - `ActionToken.purpose`: `email_verify`, `password_reset`, `admin_invite`, `recruiter_invite`.
- **`Interaction.status`:** `pending`, `reviewed`, `shortlisted`, `skipped`, `interview_invited`, `interview_scheduled`, `interview_completed`.
  - Direct recruiter changes:
    - pending→reviewed: automatic and silent on open, via `/review`.
    - pending, reviewed or skipped → shortlisted.
    - pending, reviewed, shortlisted or interview_completed → skipped.
    - skipped→reviewed (undo).
  - The `interview_*` statuses change only through interview endpoints. Moving from an open interview to `skipped` requires cancelling the interview first (`INVALID_STATUS_TRANSITION`).
  - `statusHistory[]` holds `{from, to, at, actor:{type:'recruiter'|'student'|'system', userId}, reason?}`. The system actor is used only for retention, never for AI.
- **Error codes** (doc table with HTTP status and client behavior):
  - 400: `VALIDATION_ERROR`, `WEIGHTS_NOT_100`, `TOKEN_INVALID`.
  - 401: `UNAUTHENTICATED`, `INVALID_CREDENTIALS`, `TOKEN_EXPIRED` (the client refreshes), `REFRESH_EXPIRED` (the client logs out).
  - 403: `FORBIDDEN`, `EMAIL_NOT_VERIFIED`, `ACCOUNT_SUSPENDED`, `COMPANY_PENDING`, `COMPANY_REJECTED`, `ACADEMIC_UNVERIFIED`.
  - 404: `NOT_FOUND` (also returned for resources in another company's scope, so their existence doesn't leak), `QR_INVALID`.
  - 409: `FAIR_NOT_LIVE`, `PROFILE_HIDDEN`, `ALREADY_SHARED`, `SLOT_TAKEN`, `SLOT_CONFLICT`, `INVALID_STATUS_TRANSITION`, `CONFLICT`.
  - 410: `QR_REVOKED`, `QR_EXPIRED`.
  - 413: `PAYLOAD_TOO_LARGE`. 415: `UNSUPPORTED_FILE_TYPE`.
  - 429: `RATE_LIMITED`.
  - 500: `INTERNAL_ERROR`. 503: `SERVICE_UNAVAILABLE`.
  - Mapping from prototype `fail` codes: invalid→`QR_INVALID`, revoked→`QR_REVOKED`, expired→`QR_EXPIRED`, signed_out→`UNAUTHENTICATED`, not_student→`FORBIDDEN`, not_live→`FAIR_NOT_LIVE`, unverified→`ACADEMIC_UNVERIFIED` / `EMAIL_NOT_VERIFIED`, hidden→`PROFILE_HIDDEN`, already→`ALREADY_SHARED`, taken→`SLOT_TAKEN`, sum→`WEIGHTS_NOT_100`, suspended→`ACCOUNT_SUSPENDED`, exists→generic 202.

## 6. Collection catalogue (doc section 6: a full schema table for each)

For each collection the doc gives: purpose, fields (type, required, enum, validation), relationships, embedded vs referenced and why, timestamps, indexes, and retention.

| Collection | Key embedded data | Key indexes |
|---|---|---|
| `User` | `preferences`, `companyRole`, `tokenVersion`, `emailVerifiedAt`, `suspension{reason, at, by}` | unique `email` (lowercased); `{role, status}`; `{companyId, status}` |
| `RefreshSession` | `familyId`, `tokenHash`, `rotatedFrom`, `rotatedAt`, `revokedAt`, `revokeReason`, `userAgent`, `ipHash`, `lastUsedAt` | unique `tokenHash`; `{userId, revokedAt}`; `{familyId}`; TTL `expiresAt` |
| `ActionToken` | `purpose`, `tokenHash`, `userId`, `email`, `meta`, `consumedAt` | unique `tokenHash`; `{userId, purpose, consumedAt}`; TTL `expiresAt` + 7 days |
| `UniversitySettings` | `domains[]`, `departments[]`, `recruiterBlockedEmailDomains[]`, `defaultFairPolicy`, `careerOffice`, `contactEmail` | unique `key` |
| `StudentProfile` | `fyp{title, abstract, stack[], supervisor}`, `links`, `privacy{showCgpa, showLinks, shareResume, hiddenFairs[]}`, `consents`, `bookmarks[]` (≤ 100), `onboardedAt`, `verification*`; `phone`/`rollNo` with `select:false`; computed `completeness` (same weights as `completeness()`) | unique `userId`; unique `rollNo`; `{verification, createdAt}`; `{department}` |
| `Company` | `emailDomains[]`, `perks[]`, `rejectReason`, `reviewedBy`, `reviewedAt`, `submittedAt` | `{status, submittedAt}`; `{name}` (collation strength 2) |
| `Job` | `skills[]`, `certifications[]`, `departments[]`, `minCgpa` (0–4), `capacity`, `deletedAt` | `{companyId, status, createdAt}` |
| `CareerFair` | `policy`, `weights`, `weightsVersion`, `weightsHistory[]`, `gateQr`, `startsAt`, `endsAt`, `archivedAt` | partial unique `{status}` where `live`; `{date}` |
| `FairParticipation` | `status: active\|withdrawn`, `addedBy` | unique `{fairId, companyId}`; `{companyId}` |
| `Stall` | `number`, `zone`, `companyId?` | unique `{fairId, number}`; partial unique `{fairId, companyId}` |
| `StallQR` | `tokenHash`, `version`, `fairStatus`, `expiresAt`, `shareCount`, revoke fields | unique `tokenHash`; partial unique `{stallId}` where `active`; `{fairId, companyId, status}` |
| `Interaction` | `consent`, `match`, `job`, `statusHistory[]`, `notes[]` (≤ 100, private to the company), `studentSnapshot` | partial unique `{fairId, companyId, studentId}`; `{companyId, fairId, 'match.score':-1, createdAt}`; `{companyId, fairId, status, updatedAt}`; `{studentId, createdAt}`; `{fairId, createdAt}` |
| `InterviewSlot` | `startsAt`, `durationMinutes`, `location`, `interviewId?` | unique `{companyId, fairId, startsAt}`; partial unique `{interviewId}` |
| `Interview` | `offeredSlotIds[]` (1–3), `slotId`, `mode`, `message`, `proposal`, `notes`, `isOpen` | partial unique `{interactionId}` where `isOpen`; `{studentId, status}`; `{companyId, fairId, status}` |
| `Notification` | `kind`, `link`, `data`, `readAt` | `{recipientUserId, createdAt}`; `{recipientUserId, readAt}`; TTL 180 days |
| `CheckIn` | `method`, `checkedInBy` | unique `{fairId, studentId}`; `{fairId, at}` |
| `RegistrarImport` | `summary`, `errors[]` (≤ 100), `status` | `{createdAt}` |
| `RegistrarRecord` | `rollNo`, `department`, `cgpa`, `importId`, `purgeAt` | unique `rollNo`; `{importId}`; TTL `purgeAt` |
| `ResumeFile` | `storageKey`, `mime`, `size`, `sha256`, `isCurrent`, `parse{status, suggestions, error, attempts, extractorVersion}` | partial unique `{studentId}` where `isCurrent`; `{studentId, createdAt}` |
| `ProcessingJob` | `type`, `ref`, `payload`, `attempts`, `runAfter`, `lockedUntil`, `lastError` | `{status, runAfter}`; `{type, 'ref.id'}`; TTL `finishedAt` + 30 days |
| `AuditLog` | see §4.8 | `{at}`; `{action, at}`; `{actorUserId, at}`; `{targetType, targetId, at}`; TTL 365 days |

Also required in section 6:
- A Mermaid `erDiagram`.
- A "transactions and atomic updates" subsection covering: share creation, QR regeneration and revocation, fair transitions, slot booking and rescheduling, stall assignment, registrar conditional updates, weight edits, and the recruiter registration transaction (Company + User).
- The note that a replica set is required.

## 7. API catalogue (doc section 7)

All paths are under `/api/v1`. The doc's master table has these columns: method, path, purpose, roles/scope, auth, rules, request, response, errors. Detailed JSON examples are required for: register, login, refresh, `/auth/me`, QR resolve, share preview, POST share (201 and 409), candidate list, candidate detail (CGPA visible vs hidden), status change, bulk status, invite, accept slot (200 and `SLOT_TAKEN`), weights (`WEIGHTS_NOT_100`), resume upload and parse status, registrar import status, pool stats, and an error envelope.

- **Auth:**
  - `POST /auth/register/student`, `POST /auth/register/recruiter`, `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `POST /auth/logout-all`.
  - `GET /auth/me`, `PATCH /auth/me` (name, title), `GET|PATCH /auth/me/preferences`.
  - `GET /auth/sessions`, `DELETE /auth/sessions/:sessionId`.
  - `POST /auth/email/verify`, `POST /auth/email/resend`.
  - `POST /auth/password/forgot`, `POST /auth/password/reset`, `POST /auth/password/change`.
  - `POST /auth/invites/preview`, `POST /auth/invites/accept`.
- **Public:**
  - `GET /university`.
  - `GET /fairs`, `GET /fairs/current` (live, otherwise the next upcoming; mirrors `currentFair`), `GET /fairs/:fairId`, `GET /fairs/:fairId/companies`, `GET /fairs/:fairId/stalls`.
  - `GET /companies/:companyId` (approved only), `GET /companies/:companyId/jobs`.
  - `GET /qr/stall/resolve?companyId&fairId&t`.
- **Share and check-in (student):** `GET /shares/preview?companyId&fairId&t`, `POST /shares`, `POST /fairs/:fairId/checkins` (gate token).
- **Student:**
  - Profile: `GET|PATCH /student/profile`, `POST /student/onboarding/complete`, `GET /student/profile/preview`, `PATCH /student/privacy`.
  - Bookmarks: `GET /student/bookmarks`, `PUT|DELETE /student/bookmarks/:companyId`.
  - Resume: `POST /student/resume`, `GET /student/resume`, `GET /student/resume/parse/:jobId`, `POST /student/resume/parse/:jobId/retry`, `POST /student/resume/parse/:jobId/confirm`, `GET /student/resume/download`, `DELETE /student/resume`.
  - Fairs and activity: `GET /student/fairs/:fairId/recommendations`, `GET /student/interactions`, `GET /student/interactions/:interactionId`.
  - Interviews: `GET /student/interviews`, `GET /student/interviews/:id`, `POST /student/interviews/:id/accept|propose|decline`, `GET /student/interviews/:id/prep`.
  - Check-ins: `GET /student/checkins`.
  - Later: `POST /student/fairs/:fairId/feedback`, `DELETE /student/interactions/:id/share` (withdraw), `POST /student/account/deletion-request`.
- **Recruiter** (approved company scope unless noted):
  - Company: `GET /recruiter/company` (any status), `PATCH /recruiter/company` (owner).
  - Fairs and stall: `GET /recruiter/fairs`, `GET /recruiter/fairs/:fairId/stall`, `GET /recruiter/fairs/:fairId/stall/qr`, `POST /recruiter/fairs/:fairId/stall/qr/regeneration-requests`.
  - Jobs: `GET|POST /recruiter/jobs`, `GET|PATCH|DELETE /recruiter/jobs/:jobId`.
  - Fair data: `GET /recruiter/fairs/:fairId/pool-stats`, `GET /recruiter/fairs/:fairId/candidates`, `GET /recruiter/fairs/:fairId/candidates/export.csv`.
  - Candidates: `GET /recruiter/candidates/:interactionId`, `POST /recruiter/candidates/:interactionId/review`, `POST /recruiter/candidates/:interactionId/status`, `POST /recruiter/candidates/bulk-status` (≤ 100 IDs, per-item results), `POST /recruiter/candidates/:interactionId/notes`, `GET /recruiter/candidates/:interactionId/resume`.
  - Slots: `GET|POST /recruiter/fairs/:fairId/slots`, `DELETE /recruiter/slots/:slotId`.
  - Interviews: `POST /recruiter/candidates/:interactionId/interviews/invite|schedule|complete`, `GET /recruiter/interviews`, `PATCH /recruiter/interviews/:id/offer`, `POST /recruiter/interviews/:id/reschedule|cancel|complete`.
  - Analytics: `GET /recruiter/fairs/:fairId/analytics`.
  - Team: `GET /recruiter/team`, `POST /recruiter/team/invites`, `DELETE /recruiter/team/invites/:inviteId`, `DELETE /recruiter/team/members/:userId`.
- **Notifications (all roles):** `GET /notifications`, `GET /notifications/unread-count`, `POST /notifications/:id/read`, `POST /notifications/read-all`.
- **Admin:**
  - Overview: `GET /admin/overview`.
  - Fairs: `GET|POST /admin/fairs`, `GET|PATCH /admin/fairs/:fairId`, `POST /admin/fairs/:fairId/transitions`, `PUT /admin/fairs/:fairId/weights`, `GET /admin/fairs/:fairId/weights/history`, `POST /admin/fairs/:fairId/participants`, `DELETE /admin/fairs/:fairId/participants/:companyId`.
  - Companies: `GET /admin/companies`, `GET /admin/companies/:companyId`, `POST /admin/companies/:companyId/approve|reject`.
  - Stalls and QR: `GET /admin/fairs/:fairId/stalls`, `PUT|DELETE /admin/fairs/:fairId/stalls/:number/assignment`, `POST /admin/stalls/:stallId/qr`, `POST /admin/stalls/:stallId/qr/revoke`, `GET /admin/stalls/:stallId/qr`.
  - Students and registrar: `GET /admin/students`, `GET /admin/students/:studentId`, `POST /admin/students/:studentId/verify|flag`, `POST|GET /admin/registrar/imports`, `GET /admin/registrar/imports/:importId`, `POST /admin/registrar/match`.
  - Check-in: `GET /admin/fairs/:fairId/gate-qr`, `POST /admin/fairs/:fairId/gate-qr/rotate`, `GET|POST /admin/fairs/:fairId/checkins`.
  - Live and reporting: `GET /admin/fairs/:fairId/live`, `GET /admin/fairs/:fairId/analytics`, `GET /admin/fairs/:fairId/reports/summary`, `GET /admin/fairs/:fairId/reports/summary.csv`.
  - AI: `GET /admin/ai/config`; `POST /admin/fairs/:fairId/rescore` (Later).
  - Users: `GET /admin/users`, `POST /admin/users/:userId/suspend|reactivate`, `GET|POST /admin/admin-invites`, `DELETE /admin/admin-invites/:inviteId`.
  - Settings and audit: `GET|PATCH /admin/university`, `GET /admin/audit`.
- **Platform:** `GET /health`, `GET /ready`; development only: `POST /dev/reset-seed`, `POST /dev/simulate-share`.

## 8. Frontend mapping (doc section 8)

- **Route table:** one row for every path in `src/app/router.jsx`, across public, auth, student, recruiter and admin. Each row gives the screen ID from the remaining-build plan, the endpoints on load, the endpoints for actions, socket events, and a status of "working in prototype", "static", "simulated" or "prototype-only".
- **Store action table:** one row for every key in `actions` (44 of them), plus the selectors and libs (`validateShare`, `currentFair`, `stallFor`, `homeFor`, `completeness`, `bestJobMatch`, `aiSummary`, `downloadCSV`, `stallUrl`, `checkinUrl`), each mapped to an endpoint or server responsibility. `loginAs`, `resetDemo` and `simulateScan` map to development-only routes or are removed.
- **Integration notes:**
  - Vite `server.proxy` for `/api` and `/socket.io` (a future change, not made now).
  - The `STATUS.rejected` → `skipped` rename.
  - `score: null` handling.
  - QR posters use the server-provided `stallUrl`.
  - Data that is currently derived client-side (pool stats, recommendations, CSV) moves to the server.

## 9. Required document outline

1. Executive summary and architecture decisions, including the decision register and the MVP/Later/Optional legend.
2. Current frontend/prototype audit and assumptions (§2 findings).
3. Architecture diagram (Mermaid flowchart) and request lifecycle (sequence diagram), plus the module layout.
4. Roles and permissions matrix: the product-plan matrix extended with endpoint scopes and a pending/rejected company column.
5. Authentication flows: six sequence diagrams, a lifetimes table, cookie and header examples, and the Axios algorithm.
6. MongoDB schema catalogue, indexes, transactions and the ER diagram.
7. API catalogue with conventions (envelope, pagination, request ID), the error code table and JSON examples.
8. Frontend route/action → endpoint mapping.
9. QR consent and profile-sharing sequence diagram, with the check order and concurrency.
10. AI and resume processing: formulas, boundary table, versioning, provider interface, safeguards and evaluation.
11. Interview scheduling: the interview state machine (Mermaid `stateDiagram`), the booking sequence and concurrency.
12. Socket events and notifications: rooms, the event catalogue table and the reconnect strategy.
13. Security, privacy and threat model: STRIDE table, serializer rules, a field-visibility matrix (field × viewer × condition) and retention.
14. Environment variables, deployment diagram, logging, metrics, backup and rollback.
15. Testing matrix and implementation phases.
16. Open decisions, risks and out-of-scope items.

Also include the fair-lifecycle and interaction-status `stateDiagram`s and a deployment flowchart.

## 10. Testing and phases content (doc section 15)

- **Tooling:** Vitest, Supertest, `mongodb-memory-server` in replica-set mode and `socket.io-client`. Browser E2E with Playwright is **Later**. An API-level E2E of the demo spine is MVP.
- **The matrix must include every case in brief §10:**
  - Auth and sessions: registration, login, refresh, expired refresh, refresh reuse, logout and logout-all, email verification (expired, used, invalid), forgot/reset (generic responses), suspension.
  - Gates: role enforcement, pending and rejected companies, onboarding.
  - QR: invalid, missing, mismatched, revoked, expired, wrong fair and not-live cases.
  - Sharing: concurrent duplicate shares (`Promise.all` of N requests → exactly 1 `Interaction`), a share racing a revoke, a share racing the fair ending.
  - Privacy: hidden fair; phone, roll number and email never appear in any recruiter response, socket payload or CSV (schema-walk assertion); hidden CGPA and links absent.
  - Scoping: cross-company access returns `NOT_FOUND`; no pre-fair identities in pool stats; k-anonymity suppression.
  - Matching: invalid weights, no-job matching (`null` score), golden vectors versus `match.js`.
  - Processing: parse failure and retry, registrar mismatch and not-found cases.
  - Status transitions, notification scoping, CSV formula escaping.
  - Real-time: reconnect and refetch.
  - Slots: simultaneous booking of the same slot (exactly one 200, others `SLOT_TAKEN`), student slot conflict.
- **Phases** (each lists modules, prerequisites, deliverables, acceptance criteria and API tests):
  - P0 Foundations: config, errors, logging, health, CI, seed scaffolding.
  - P1 Auth and accounts.
  - P2 University, companies, fairs, participation, stalls, QR.
  - P3 Student profile, privacy, jobs, `match-v1`, recommendations, pool stats.
  - P4 Shares, interactions, recruiter candidate views, serializers, notifications, Socket.IO (demo spine steps 1–4).
  - P5 Interviews and slots (spine step 5).
  - P6 Verification, check-in, analytics, reports, audit (spine step 6).
  - P7 Resume upload and parsing.
  - P8 Frontend integration contract (API client, store replacement order).
  - P9 Hardening: retention jobs, backups, an optional AI provider, a load smoke test.

## 11. Writing procedure

1. Re-read the files listed in §2, including the four still to check (`schemas.js`, `ResumeUploader.jsx`, `ScheduleModal.jsx`, `Pipeline.jsx`). Record the exact Yup limits, CSV columns and mode literals.
2. Create `docs/BACKEND_ARCHITECTURE.md` with the outline in §9. Fill it using §2–§8, keeping the vocabulary from §5 verbatim.
3. Compute 4–6 golden match vectors by reasoning through `match.js` with seed-like inputs and include them as expected outputs. Mark them as "to be confirmed by unit test during implementation".
4. Self-review against the brief's final checklist and fix any inconsistencies.

## 12. Verification

- `git status --porcelain` shows exactly `?? docs/`, and `git ls-files --others --exclude-standard` lists only `docs/BACKEND_ARCHITECTURE.md`. `git diff --stat` for tracked files is empty.
- Coverage checks by script (no installs):
  - Every router path from `src/app/router.jsx` appears in the doc.
  - Every `actions` key from `src/store/store.js` appears in the doc.
  - Every error code in §5 appears in both the error table and its usages.
  - `rejected` is never used as an interaction status, only for company status and the label mapping.
  - Every endpoint in the §7 list appears in the master table.
- Manual check: every Mermaid block opens and closes with fences and uses a valid diagram keyword (`flowchart`, `sequenceDiagram`, `erDiagram`, `stateDiagram-v2`). Every component carries an MVP, Later or Optional label.
- Final response: a concise summary of the decisions, the list of sections created, and the exact changed-file list.

## 13. Out of scope (state explicitly in doc section 16)

- Multi-university SaaS, super admin and payments.
- Recruiter-scans-student flows, student QR codes, and recruiter stall check-in.
- Automatic AI decisions of any kind.
- Native mobile apps, PDF reports in the MVP, email interview notifications in the MVP, malware scanning in the MVP.
- Multi-instance scaling (Redis adapter), embeddings, and an LLM provider enabled by default.
- Implementing any backend code or frontend changes as part of this task.
